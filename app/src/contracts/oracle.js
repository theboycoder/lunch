/**
 * Live price. The engine reads BTC/USD from Coinbase twice a second and serves it here, so every viewer sees
 * the same line. Rounds start and end on the same exchange's trades (getMarks in api.js).
 */

import { getPrice } from "./api";

/** The engine's recent prices, oldest first: [{ t: ms, v: price }]. Empty if the engine has none yet. */
export async function fetchHistory(sinceMs, coin = "BTC") {
  try {
    const r = await fetch(`/api/prices?since=${sinceMs}&coin=${coin}`, { cache: "no-store" });
    return r.ok ? (await r.json()).points : [];
  } catch {
    return [];
  }
}

/** Calls onPrice(price, timeMs, coin) for every new price: one request brings every coin's. */
export function subscribeToPriceFeed(onPrice, { pollMs = 500 } = {}) {
  let dead = false;
  const last = {};
  let asking = false;
  const tick = async () => {
    if (asking) return; // one at a time: asking again while it's slow only makes it slower
    asking = true;
    try {
      const { price, timestamp, others } = await getPrice();
      for (const [coin, [p, t]] of [["BTC", [price, timestamp]], ...Object.entries(others ?? {})])
        if (!dead && !(t <= last[coin])) {
          last[coin] = t;
          onPrice(p, t, coin);
        }
    } catch {
      /* the next tick tries again */
    } finally {
      asking = false;
    }
  };
  const id = setInterval(tick, pollMs);
  tick();
  return {
    unsubscribe: () => {
      dead = true;
      clearInterval(id);
    },
  };
}
