/**
 * Live price. The engine reads BTC/USD from Coinbase twice a second and serves it here, so every viewer sees
 * the same line. Rounds start and end on the same exchange's trades (getMarks in api.js).
 */

/** The engine's recent prices, oldest first: [{ t: ms, v: price }]. Empty if the engine has none yet. */
export async function fetchHistory(sinceMs) {
  try {
    const r = await fetch(`/api/prices?since=${sinceMs}`, { cache: "no-store" });
    return r.ok ? (await r.json()).points : [];
  } catch {
    return [];
  }
}

/** Calls onPrice(price, timeMs) for every new price. */
export function subscribeToPriceFeed(onPrice, { pollMs = 500 } = {}) {
  let dead = false;
  let last = 0, asking = false;
  const tick = async () => {
    if (asking) return; // one at a time: asking again while it's slow only makes it slower
    asking = true;
    try {
      const r = await fetch("/api/price", { signal: AbortSignal.timeout(8000) });
      if (!r.ok) return;
      const { price, timestamp } = await r.json();
      if (!dead && timestamp > last) {
        last = timestamp;
        onPrice(price, timestamp);
      }
    } catch { /* the next tick tries again */ } finally { asking = false; }
  };
  const id = setInterval(tick, pollMs);
  tick();
  return { unsubscribe: () => { dead = true; clearInterval(id); } };
}

/**
 * Get the on-chain oracle price for settlement verification.
 * @param {string} pair - e.g. "XLM/USD"
 * @param {number} timestamp - Unix ms of the settlement moment
 * @returns {Promise<{ price: number, source: string }>}
 */
export async function getOraclePrice(pair, timestamp) {
  // --- MOCK ---
  // Replace: read from Chainlink / Band Protocol oracle contract on Soroban
  return { price: INIT_PRICE, source: "mock" };
}
