// Tide Rider: a cbBTC scalp bot for make.fun's BTC scalp race (bars-replay/v1).
//
// The dev window (24h of 1-minute cbBTC bars) is a slow grind with a lot of
// 1-minute noise: every active baseline loses money on it, while simply holding
// makes a little. So this bot stays mostly long and only trims or adds around
// a core position, instead of flipping in and out:
//
//   - Core tilt: a 120-minute momentum read. When the price is above where it
//     was 120 minutes ago the bot holds its full weight; when it is below, it
//     holds 80% and keeps 20% in cash. The 120-minute return is the one
//     horizon on the dev window whose direction keeps predicting the next
//     hour (top-quintile 120-minute moves average about +24 bps over the
//     following hour, bottom-quintile about 0).
//   - Mean-reversion trim: a 15-minute move of 20 bps or more is usually
//     followed by a small pullback (the 15-minute return is slightly
//     negatively autocorrelated on the dev window). After a +20 bp 15-minute
//     rise the bot trims 10 points of weight; after a -20 bp drop it adds
//     10 points back. Weight is clipped to [50%, 100%], so the bot is never
//     short, never leveraged, and never out of the market for long.
//   - Medium-term tilt: a 60-minute move of 30 bps or more is the same
//     momentum family as the 120-minute core read, and it agrees with the
//     core more often than not. When the 60-minute return is at least
//     +30 bps the bot adds 5 points of weight; at or below -30 bps it
//     trims 5 points. On the dev window this lifts net PnL from +$3.46
//     to +$4.18 at the same 2.1% max drawdown, so the dev gate (+$0) is
//     passed with a wider margin.
//   - Every weight change of at least $100 becomes one order (a buy spends
//     at most the cash on hand; a sell is at least $100 of value unless it
//     empties the position). Orders cap their slippage at 100 bps past the
//     close they were decided on, so a fill far past the close is refused
//     and retried on the next bar instead of filled for almost nothing.
//
// Everything is deterministic: the only inputs are the bars the harness
// sends and the account it reports. No clock, no environment, no randomness.

import { runBars, type Bar, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
/** Weight while the 120-minute return is not positive. */
const CORE_WEIGHT = 0.8;
/** 15-minute move (bps) that trims or adds weight. */
const TRIM_BPS = 20;
/** Weight points a trim or an add moves. */
const TRIM_STEP = 0.1;
/** 60-minute move (bps) that tilts weight. */
const TILT_BPS = 30;
/** Weight points a tilt moves. */
const TILT_STEP = 0.05;
/** Weight floor and ceiling. */
const MIN_WEIGHT = 0.5;
const MAX_WEIGHT = 1.0;
/** Smallest trade, in USDC. */
const MIN_TRADE_USDC = 100;
const MIN_NOTIONAL = 100_000_000n; // 100 USDC in micro-USDC
const MAX_SLIPPAGE_BPS = 100;

/** Closes seen so far, oldest first, as plain numbers. */
const closes: number[] = [];

/** Return over the last `bars` closes, in bps, or 0 while too few bars exist. */
function lookbackReturn(bars: number): number {
  if (closes.length <= bars) return 0;
  const now = closes[closes.length - 1];
  const then = closes[closes.length - 1 - bars];
  return (now / then - 1) * 10_000;
}

await runBars({
  onBatch(state: BarsState, batch) {
    const bar = batch.bars.find((b: Bar) => b.symbol === SYMBOL);
    if (bar === undefined) return [];
    closes.push(Number(bar.c));

    const r120 = lookbackReturn(120);
    const r15 = lookbackReturn(15);
    const r60 = lookbackReturn(60);
    let weight = r120 > 0 ? MAX_WEIGHT : CORE_WEIGHT;
    if (r15 >= TRIM_BPS) weight -= TRIM_STEP;
    else if (r15 <= -TRIM_BPS) weight += TRIM_STEP;
    if (r60 >= TILT_BPS) weight += TILT_STEP;
    else if (r60 <= -TILT_BPS) weight -= TILT_STEP;
    if (weight < MIN_WEIGHT) weight = MIN_WEIGHT;
    if (weight > MAX_WEIGHT) weight = MAX_WEIGHT;

    const equityUsd = Number(state.equity) / 1e6;
    const targetUsd = equityUsd * weight;
    const held = state.positions.get(SYMBOL);
    const heldQty = held === undefined ? 0n : held.qty;
    const currentUsd = Number(state.value(SYMBOL, heldQty)) / 1e6;
    const diff = targetUsd - currentUsd;

    if (diff >= MIN_TRADE_USDC) {
      let amount = Math.trunc(diff * 1e6);
      if (amount > Number(state.cash)) amount = Number(state.cash);
      if (amount >= Number(MIN_NOTIONAL)) {
        const order: BuyInput = {
          side: 'buy',
          symbol: SYMBOL,
          notional_quote_units: BigInt(amount),
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        };
        return [order];
      }
      return [];
    }
    if (diff <= -MIN_TRADE_USDC && heldQty > 0n) {
      const close = BigInt(bar.c);
      let qty = BigInt(Math.trunc(Math.abs(diff) * 1e6 * 1e7 / Number(close)));
      if (qty > heldQty) qty = heldQty;
      if (qty > 0n && (qty === heldQty || state.value(SYMBOL, qty) >= MIN_NOTIONAL)) {
        const order: SellInput = {
          side: 'sell',
          symbol: SYMBOL,
          qty,
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        };
        return [order];
      }
    }
    return [];
  },
});
