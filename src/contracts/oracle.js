/**
 * Live price. The engine reads Pyth (BTC/USD) twice a second and serves it here, so the
 * Pyth key never reaches the browser and every viewer sees the same feed the rounds settle on.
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
  let last = 0;
  const tick = async () => {
    try {
      const r = await fetch("/api/price", { cache: "no-store" });
      if (!r.ok) return;
      const { price, timestamp } = await r.json();
      if (!dead && timestamp > last) {
        last = timestamp;
        onPrice(price, timestamp);
      }
    } catch { /* the next tick tries again */ }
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
