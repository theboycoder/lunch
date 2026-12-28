import { position } from "../../../../engine/perps.js";

/** How often XLM moved far enough within a week to liquidate a trade like this, from any hour of the last six months: 0 to 1. */
export function danger(look, way, price, boost, margin = 5) {
  if (!look?.swings) return null;
  const far = Math.abs(position({ way, price, margin, boost }, look.rules).out / price - 1);
  return look.swings[way > 0 ? "down" : "up"][Math.min(500, Math.floor(far * 1000))];
}
/** The side it's worse for, since a leverage is picked before a side. */
export const worst = (look, boost) => Math.max(danger(look, 1, look.price, boost), danger(look, -1, look.price, boost));
export const riskOf = share =>
  share === null ? "" : share < 0.04 ? "Low risk" : share < 0.2 ? "Medium risk" : "High risk";
/** 0.366 is "37% of weeks". */
export const often = share => (share < 0.005 ? "Never" : `${Math.round(share * 100)}% of weeks`);
