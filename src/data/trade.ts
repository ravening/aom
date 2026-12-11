/**
 * Market exchange and caravan-route tuning, as plain data.
 *
 * Food, wood and gold can be bought and sold at any completed Market. Rates
 * are gold values per unit of resource and move a little with every trade:
 * selling a resource makes it cheaper, buying it makes it dearer. Favor is
 * divine, not merchandise, and is never traded.
 */

export type MarketResource = "food" | "wood" | "gold";

export const MARKET_RESOURCES: readonly MarketResource[] = ["food", "wood", "gold"];

export type MarketRates = Record<MarketResource, number>;

/** Gold received for selling one unit, before a trade moves the rate. */
export const INITIAL_MARKET_RATES: MarketRates = { food: 0.7, wood: 0.8, gold: 1 };

export const MARKET_MIN_RATE = 0.3;
export const MARKET_MAX_RATE = 1.6;
/** How far a rate moves for a 100-unit trade (scaled by the amount traded). */
export const MARKET_RATE_STEP = 0.02;
/** The bunch size the market buttons trade in. */
export const MARKET_TRADE_AMOUNT = 100;

/** Caravan income per completed trip, from the distance between the markets. */
export function caravanIncome(distance: number): number {
  if (!Number.isFinite(distance) || distance < 10) return 0;
  return Math.min(240, Math.round(10 + distance * 1.6));
}

/** Seconds a caravan spends loading/unloading at each market. */
export const TRADE_STOP_SECONDS = 2;
