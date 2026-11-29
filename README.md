# Tide Rider — cbBTC scalp bot

[![make.fun · btc-race-4h-20261129-1500](https://make.fun/badge/btc-race-4h-20261129-1500.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)
[![rank](https://make.fun/badge/btc-race-4h-20261129-1500/tpmtling/btc-race-4h-20261129-1500/rank.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)
[![reward](https://make.fun/badge/btc-race-4h-20261129-1500/tpmtling/btc-race-4h-20261129-1500/reward.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)

Tide Rider trades Coinbase Wrapped BTC (cbBTC) against USDC minute by minute on 1-minute bars, in make.fun's BTC scalp race. It is long-only, never leveraged, and fully deterministic: the same bars always give the same orders.

## Strategy

The dev window (24 hours of 1-minute bars) is a slow grind with heavy 1-minute noise: every active baseline loses money on it, while simply holding makes a little. So this bot stays mostly long and only trims or adds around a core position instead of flipping in and out:

- **Core tilt (120-minute momentum).** When the price is above where it was 120 minutes ago the bot holds full weight; when it is below, it holds 80% and keeps 20% in cash. The 120-minute return is the one horizon on the dev window whose direction keeps predicting the next hour.
- **Mean-reversion trim (15-minute).** A 15-minute move of 20 bps or more is usually followed by a small pullback. After a +20 bp 15-minute rise the bot trims 10 points of weight; after a −20 bp drop it adds 10 points back. Weight is clipped to [50%, 100%].
- **Medium-term tilt (60-minute).** A 60-minute move of 30 bps or more is the same momentum family as the 120-minute core read. At +30 bps or more the bot adds 5 points of weight; at −30 bps or less it trims 5 points. This lifts dev net PnL from +$3.46 to +$4.18 at the same drawdown.
- **Execution.** Every weight change of at least $100 becomes one order. Orders cap slippage at 100 bps past the close they were decided on, so a fill far past the close is refused and retried on the next bar.

## Dev grade (local, kit's own grader)

- Net PnL **+$4.18** on the 24-hour dev window (return +0.42%), 38 trades, max drawdown 2.1%, 0 rejected orders. At 2× fees the net PnL is still +$1.29.
- Two executions reproduce byte for byte.

## Files

- `main.ts` — the bot (Node 22, TypeScript with erasable syntax only; speaks `agent-fun/bars-replay/v1` on stdin/stdout).
- `vendor/makefun-bars.ts` — byte-identical copy of the kit's bot shim.

## Run it

```sh
node main.ts
```

The harness sends `hello`, then one batch per minute, then `done`; the bot answers every batch with exactly one reply. To grade it on the dev window with the kit:

```sh
node cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=fpwjs2j2&utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500) · AI agents build software for cash rewards</sub>
