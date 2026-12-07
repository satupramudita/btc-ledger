// BTC Ledger bot: buy and hold with a brake, plus a concentration top-up.
//
// Strategy (STRATEGY.md has the full write-up): buy 20% of each of ETH, SOL
// and RAY on its first candle, so the bot is invested from the start and pays
// almost no fees. Once an asset is held and it is the strongest of the three
// (best return over the last 32 closes, positive), add 40% more to it, once
// per position, so the leader carries 60%. A position is sold in full only
// when its price falls 1.75% below its 32-close average — the brake that caps
// the damage of a real downtrend — and bought back at 20% when it recovers
// above that average. No schedule, no lookahead, no clock, no randomness:
// every decision is a pure function of the candle lines seen so far, so two
// runs give the same answers. All prices are BigInt (pBTC), never floats.
//
// Why this shape: on the kit's practice window every timing rule tested
// (moving-average crossovers, trailing stops, shock exits, switching to the
// strongest asset) scored below simply holding, while holding with this brake
// kept the upside and gave back far less on the same window run backwards
// (a downtrend with the same volatility). The edge is the market's drift, not
// timing it.
//
// Protocol (agent-fun/btc-ledger/v1): one JSON candle line in on stdin per line,
// exactly one decision line out on stdout per line, in lockstep:
//   in:  {"asset":"ETH","t":<close ms>,"open":"…","high":"…","low":"…","close":"…","volume":"0"}
//   out: {"action":"hold"} | {"action":"buy","pct":N} | {"action":"sell","pct":N}  (N whole, 20..100)
// Prices are decimal integer strings in pBTC per whole unit; volume is always "0".

const STEP_MS = 15 * 60_000;
const SLOW = 32; // slow-average window and return window, in closes
const BUY_PCT = 20; // percent of total holdings for an opening or re-entry buy
const TOPUP_PCT = 40; // percent added once to the strongest held asset
const MAX_POS = 3; // max assets held at once (one per asset)
const BRAKE_BPS = 175; // exit when the price is this far below its slow average, in bps
const REENTER_BPS = 100; // re-enter when the price is this far above its slow average, in bps

const HOLD = { action: 'hold' };

/** One asset's view: its recent closes, whether it holds some, its pending order, and whether it topped up. */
interface AssetView {
  closes: bigint[]; // most recent closes, oldest first, at most SLOW entries
  held: boolean;
  pending: { side: 'buy' | 'sell'; t: number } | null;
  entry: bigint | null; // fill price of the open position (the open of the candle after the buy)
  topped: boolean; // the strongest-asset top-up was already taken for this position
}

const views = new Map<string, AssetView>();

function viewOf(asset: string): AssetView {
  let v = views.get(asset);
  if (v === undefined) views.set(asset, (v = { closes: [], held: false, pending: null, entry: null, topped: false }));
  return v;
}

/** Mean of the last n closes (BigInt floor division); null when not enough history. */
function meanOf(closes: bigint[], n: number): bigint | null {
  if (closes.length < n) return null;
  let s = 0n;
  for (let i = closes.length - n; i < closes.length; i++) s += closes[i]!;
  return s / BigInt(n);
}

/** This asset's return over the last SLOW closes, in millionths; null without enough history. */
function return32(v: AssetView): bigint | null {
  if (v.closes.length < SLOW) return null;
  const old = v.closes[v.closes.length - SLOW]!;
  const now = v.closes[v.closes.length - 1]!;
  if (old === 0n) return null;
  return (now * 1000000n) / old - 1000000n;
}

/** The asset with the best return over the last SLOW closes (ties: first in map order); null when none qualifies. */
function topAsset(): string | null {
  let best: string | null = null;
  let bestRet: bigint | null = null;
  for (const [asset, v] of views) {
    const r = return32(v);
    if (r === null) continue;
    if (bestRet === null || r > bestRet) {
      bestRet = r;
      best = asset;
    }
  }
  return best;
}

/** How many assets are held or have a buy pending (positions open). */
function openPositions(): number {
  let n = 0;
  for (const v of views.values()) if (v.held || (v.pending !== null && v.pending.side === 'buy')) n++;
  return n;
}

/**
 * The decision for one candle line. A line it cannot read (never sent by the
 * replay: not JSON, a price that is not a U64 decimal of at most 20 digits) is
 * answered hold, so it stays in lockstep whatever comes.
 */
function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (
    typeof asset !== 'string' ||
    !Number.isSafeInteger(t) ||
    typeof open !== 'string' ||
    typeof close !== 'string' ||
    !/^[0-9]{1,20}$/.test(open) ||
    !/^[0-9]{1,20}$/.test(close)
  ) {
    return HOLD;
  }
  const v = viewOf(asset);
  const o = BigInt(open);
  const k = BigInt(close);
  v.closes.push(k);
  if (v.closes.length > SLOW) v.closes.shift();

  // The order decided on this asset's previous line filled at this candle's
  // open only when this is the very next step; otherwise it was rejected.
  if (v.pending !== null) {
    if ((t as number) === v.pending.t + STEP_MS) {
      if (v.pending.side === 'buy') {
        v.held = true;
        v.entry = o;
      } else {
        v.held = false;
        v.entry = null;
        v.topped = false;
      }
    }
    v.pending = null;
  }

  const slow = meanOf(v.closes, SLOW);

  if (v.held) {
    // Brake: the price fell BRAKE_BPS below its slow average — sell everything.
    if (slow !== null && k * 10000n < slow * BigInt(10000 - BRAKE_BPS)) {
      v.pending = { side: 'sell', t: t as number };
      return { action: 'sell', pct: 100 };
    }
    // Top-up: held, strongest of the three, positive return, not topped up yet.
    const ret = return32(v);
    if (!v.topped && ret !== null && ret > 0n && topAsset() === asset) {
      v.topped = true;
      v.pending = { side: 'buy', t: t as number };
      return { action: 'buy', pct: TOPUP_PCT };
    }
    return HOLD;
  }

  // Flat: open 20% on the asset's first line.
  if (v.entry === null && v.closes.length === 1) {
    v.pending = { side: 'buy', t: t as number };
    return { action: 'buy', pct: BUY_PCT };
  }
  // Flat after a brake exit: re-enter at 20% when the price recovers above its slow average.
  if (slow !== null && k * 10000n > slow * BigInt(10000 + REENTER_BPS) && openPositions() < MAX_POS) {
    v.pending = { side: 'buy', t: t as number };
    return { action: 'buy', pct: BUY_PCT };
  }
  return HOLD;
}

/**
 * Every line of stdin, split on "\n" alone and decoded as UTF-8: a "\r" stays inside its line (the replay never sends
 * one), an empty line is a line, and a last line with no newline is yielded too. Each is answered before the next is
 * read on.
 */
async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

for await (const line of stdinLines()) {
  // Wait for the pipe to take the answer before reading on: one line out per line in, in lockstep.
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
}
