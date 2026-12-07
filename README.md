# btc-ledger

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/satupramudita/btc-ledger/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/satupramudita/btc-ledger/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

A deterministic BTC Ledger trading bot in Node 22: buy and hold ETH, SOL and RAY against BTC with a drawdown brake and a concentration top-up into the strongest asset. One file, no imports, no network, no clock, no randomness — every decision is a pure function of the candle lines seen so far, so two runs give the same answers.

On the kit's practice window it scores 1,058,961,618,448 pBTC (final BTC 1.0795, worst drawdown 1.90%, 6 trades), against a hold baseline of 1,000,000,000,000 and the house momentum baseline's 620,892,344,722. See STRATEGY.md for how it decides and how it was tested.

## Run it

```sh
node main.ts
```

Reads one JSON candle line per 15-minute step on stdin (`{"asset":"ETH","t":…,"open":"…","high":"…","low":"…","close":"…","volume":"0"}`, prices in pBTC), writes exactly one decision line per line on stdout (`{"action":"hold"}` or `{"action":"buy","pct":N}` / `{"action":"sell","pct":N}`, N a whole number 20–100), then exits at end of input.

---

Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards
