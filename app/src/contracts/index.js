/**
 * Contract integration layer.
 *
 * Each module below wraps a concern with a clean async interface.
 * Currently all return mock data. When real contracts/APIs are ready,
 * swap the implementation inside each file — the hooks and UI won't change.
 *
 * wallet.js  → Freighter/Albedo wallet adapter
 * oracle.js  → Price feed (WebSocket / Chainlink / CoinGecko)
 * market.js  → Soroban contract calls (open/close/settle positions)
 * events.js  → Trade event stream (Horizon / Mercury indexer)
 */
export * from './wallet';
export * from './oracle';
export * from './market';
export * from './events';
