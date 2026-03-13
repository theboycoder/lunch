/**
 * Trade event stream interface.
 *
 * CURRENT: Mock — generates fake trades with random wallets.
 * REPLACE WITH: Real trade events from:
 *   1. Soroban contract events (via Stellar Horizon streaming)
 *   2. Mercury indexer for historical events
 *   3. WebSocket from your own backend
 */

const MOCK_WALLETS = ["GD7K...F2A", "GCRY...B3D", "GDRM...C1E", "0xcf...91d", "GXYZ...8FA", "GBE2...D1C"];
let _eventId = 0;

function mockTradeEvent(yPct) {
  return {
    id: _eventId++,
    w: MOCK_WALLETS[~~(Math.random() * MOCK_WALLETS.length)],
    up: Math.random() < yPct / 100,
    amt: +(Math.random() * 490 + 10).toFixed(0),
    s: ~~(Math.random() * 55 + 2),
  };
}

/**
 * Subscribe to live trade events for the current market.
 * @param {{ getYPct: () => number, onTrade: (event) => void, intervalMs?: number }} opts
 * @returns {{ unsubscribe: () => void }}
 */
export function subscribeToTrades({ getYPct, onTrade, intervalMs }) {
  // --- MOCK ---
  // Replace: EventSource or WebSocket to Horizon streaming events
  //   const es = new EventSource(`${HORIZON_URL}/effects?cursor=now`);
  //   es.onmessage = (e) => onTrade(parseContractEvent(JSON.parse(e.data)));
  //   return { unsubscribe: () => es.close() };
  const interval = intervalMs || (2200 + Math.random() * 2000);
  const id = setInterval(() => onTrade(mockTradeEvent(getYPct())), interval);
  return { unsubscribe: () => clearInterval(id) };
}

/**
 * Get recent trades for a market.
 * @param {string} marketId
 * @param {number} [limit=20]
 * @returns {Promise<Array>}
 */
export async function getRecentTrades(marketId, limit = 20) {
  // --- MOCK ---
  // Replace: fetch(`${API_URL}/markets/${marketId}/trades?limit=${limit}`)
  return Array.from({ length: limit }, () => mockTradeEvent(50));
}

/**
 * Get historical data for a past market window.
 * @param {{ windowStart: Date, windowEnd: Date }} params
 * @returns {Promise<{ resolved, openP, closeP, upPct, volume, chartPoints, trades }>}
 */
export async function getMarketHistory({ windowStart, windowEnd }) {
  // --- MOCK: deterministic synthetic data ---
  // Replace: fetch from API / indexer
  const WIN_MS = 15 * 60 * 1000;
  const seed = Math.abs(windowStart.getTime()) % 1000;
  const resolved = ((seed) % 3) === 0 ? "down" : "up";
  const BASE = 0.3812;
  const openP = BASE * (1 + ((seed % 20) - 10) * 0.001);
  const closeP = openP * (1 + (resolved === "up" ? 1 : -1) * ((seed % 8) + 2) * 0.0005);
  const upPct = resolved === "up" ? ~~((seed % 20) + 55) : ~~((seed % 20) + 25);
  const volume = ~~((seed * 89 + 200) % 900 + 150);

  const chartPoints = Array.from({ length: 60 }, (_, j) => ({
    t: windowStart.getTime() + j * (WIN_MS / 60),
    v: openP * (1 + Math.sin(j * 0.35 + seed) * 0.0025 * (j / 15 + 1) + Math.cos(j * 0.7 + seed * 2) * 0.001),
  }));

  const trades = Array.from({ length: 8 }, (_, k) => {
    const ks = (k + 1) * (seed + 3);
    return { id: "hist_" + k, w: MOCK_WALLETS[ks % MOCK_WALLETS.length], up: (ks % 3) !== 0, amt: ~~((ks * 37) % 490 + 10), s: ~~((ks * 11) % 55 + 2) };
  });

  return { resolved, openP, closeP, upPct, volume, chartPoints, trades };
}
