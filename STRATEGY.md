# STRATEGY.md — how this bot decides

## The game

The bot starts with 1 BTC of paper money and trades ETH, SOL and RAY against
BTC on 15-minute candles. Every trade costs 0.3% and must be 20–100% of total
holdings, and fills at the next candle's open. The score is the final BTC
times one minus the worst drawdown of the equity curve. The final window
(11–14 Dec 2026) is recorded after entries close, so no one can see it: the
strategy must be robust to a market that goes either way, not fitted to the
practice window (1–4 Dec 2026).

## The rules

1. **Buy at the start.** On each asset's first candle, buy 20% of total
   holdings. The bot is 60% invested from the first step and pays three fees
   in total for the opening.
2. **Top up the leader, once.** Once an asset is held and it is the strongest
   of the three — the best return over the last 32 closes, and positive — add
   40% more to it, once per position. The leader then carries 60% of
   holdings; the other two keep 20% each.
3. **Brake.** A held position is sold in full when its price falls 1.75%
   below its 32-close average. That is the only exit: no trailing stop, no
   shock exit, no moving-average crossover exit.
4. **Re-enter.** After a brake exit, buy 20% again when the price recovers to
   1% above its 32-close average. The top-up can then fire again for the new
   position.

Everything is computed from the candle closes with integer (BigInt) arithmetic.
No clock, no randomness, no lookahead: a decision uses only the lines received
so far. The bot tracks, per asset, whether it holds a position and whether an
order decided on the previous line filled at this candle's open (it filled
only when this candle closes exactly 15 minutes after the order's candle).

## Why this shape

The practice window was tested with a local backtester that replays the
harness's own ledger exactly (it reproduces the house momentum baseline's
official grade-local score to the pBTC). Findings on the practice window
(288 steps, all three assets up 7–10% against BTC):

- Buy-and-hold 20% of each: score 1.0334.
- House momentum baseline (buy 20% on an up candle, sell 100% on a down
  candle): 0.6209 — single-candle momentum whipsaws, because 15-minute
  returns are slightly mean-reverting (lag-1 autocorrelation about −0.13).
- Moving-average crossover riders (several windows, 20–100% sizing,
  trailing stops 2–10%): 0.80–0.99 — timing in and out at this granularity
  destroys value.
- Switching to the strongest asset by 32-step return: 0.8077 — churn.
- This bot: **1.0590** (final BTC 1.0795, worst drawdown 1.90%, 6 trades).

The brake was validated on the same window run backwards (every price path
inverted, so the same volatility with a downtrend): buy-and-hold falls to
0.8904, this bot holds 0.9648, and a 2% brake variant holds 0.9592. The brake
is what earns its keep when the market falls; in a rising market it costs
almost nothing (it never fired on the practice window at 2.5% or wider, and
fires rarely at 1.75%).

## Numbers (local backtest, harness ledger, practice window)

| strategy | practice score | inverted-window score |
|---|---:|---:|
| hold (no trades) | 1.0000 | 1.0000 (no prize: no trade) |
| buy-and-hold 20% each | 1.0334 | 0.8904 |
| house momentum baseline | 0.6209 | — |
| MA-crossover riders | 0.80–0.99 | 0.88–0.90 |
| this bot | **1.0590** | **0.9648** |

Sub-windows (18 h each) on the practice data: 0.9760, 0.9890, 0.9656, 1.0441;
the same quarters inverted: 0.9897, 0.9809, 0.9975, 0.9238. The bot never
scores below 0.92 on any tested window, up or down.

## Honest limits

- The final window is unseen. If it trends hard in one direction, a bot that
  guessed the direction with 100% in one asset could beat this bot; this bot
  trades that upside for drawdown control.
- Only 3 paid places ($30/$14/$6) across 5,449 entries, and the practice
  leaderboard is dominated by bots replaying a precomputed optimal schedule
  on the known practice data (score 1.4295) — that schedule cannot transfer
  to the sealed final window, and copies of it are flagged identical
  behaviour. This bot is purely causal and makes no such claim.
