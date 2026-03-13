/**
 * Price oracle interface.
 *
 * CURRENT: Mock — fetches via Anthropic API hack + random-walk simulation.
 * REPLACE WITH: Real price feed — options:
 *   1. WebSocket to Binance/Coinbase for XLM/USD (lowest latency)
 *   2. Chainlink oracle on Stellar/Soroban (on-chain, for settlement)
 *   3. REST API to CoinGecko / CoinMarketCap (simple, rate-limited)
 *   4. Stellar DEX aggregated price from Aquarius / StellarDEX
 */

const INIT_PRICE = 0.3812;
const DRIFT_BIAS = 0.499;

/**
 * Fetch current XLM/USD price (single call).
 * @returns {Promise<number|null>} price or null on failure
 */
export async function fetchPrice() {
  // --- MOCK: Anthropic API workaround ---
  // Replace: const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=stellar&vs_currencies=usd');
  //          return res.json().then(d => d.stellar.usd);
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 256,
        tools: [{ type: "web_search_20250305", name: "web_search" }],
        messages: [{
          role: "user",
          content: "What is the current XLM/USD (Stellar Lumens) price in dollars right now? Reply with ONLY the numeric price, e.g. 0.3421 — nothing else."
        }]
      })
    });
    const data = await res.json();
    const text = (data?.content || [])
      .filter(b => b.type === "text")
      .map(b => b.text)
      .join(" ");
    const match = text.match(/\d+\.\d+/);
    const p = match ? parseFloat(match[0]) : null;
    return p && p > 0.001 && p < 1000 ? p : null;
  } catch { return null; }
}

/**
 * Subscribe to real-time price updates.
 *
 * @param {(price: number) => void} onPrice - Called with each new price tick
 * @param {Object} [opts]
 * @param {number} [opts.pollIntervalMs=12000]  - How often to poll REST API
 * @param {number} [opts.simIntervalMs=900]     - Micro-simulation tick between polls
 * @returns {{ unsubscribe: () => void }}
 */
export function subscribeToPriceFeed(onPrice, opts = {}) {
  const { pollIntervalMs = 12000, simIntervalMs = 900 } = opts;
  let dead = false;
  let seeded = false;
  let currentPrice = INIT_PRICE;

  const seed = (p) => {
    if (!p || isNaN(p) || dead) return;
    seeded = true;
    currentPrice = p;
    onPrice(p);
  };

  // Initial fetch
  fetchPrice().then(p => { if (p && !dead) seed(p); });

  // Poll for real price
  const pollId = setInterval(async () => {
    if (dead) return;
    const p = await fetchPrice();
    if (p && !dead) {
      if (!seeded) seed(p);
      else { currentPrice = p; onPrice(p); }
    }
  }, pollIntervalMs);

  // --- MOCK: micro random-walk between polls ---
  // Replace: remove this when using a WebSocket feed
  const simId = setInterval(() => {
    if (dead) return;
    const drift = seeded ? 0.00005 : 0.000072;
    currentPrice = +(currentPrice + (Math.random() - DRIFT_BIAS) * drift).toFixed(7);
    onPrice(currentPrice);
  }, simIntervalMs);

  return {
    unsubscribe: () => { dead = true; clearInterval(pollId); clearInterval(simId); },
    seed,
    isSeeded: () => seeded,
  };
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
