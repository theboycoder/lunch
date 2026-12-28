// Round lengths on offer. Every one is a multiple of 5 minutes.
export const ROUNDS = [
  // stop: betting closes this many seconds before the end (the engine's stop plus the 10 s it keeps to price a call), so nobody bets once the price has nearly decided it
  { key: "5m", ms: 5 * 60 * 1000, name: "5m BTC", label: "5 min", stop: 40 },
  { key: "15m", ms: 15 * 60 * 1000, name: "15m BTC", label: "15 min", stop: 70 },
  { key: "1h", ms: 60 * 60 * 1000, name: "1h BTC", label: "1 hour", stop: 190 },
];

// Pages that aren't ready: the menu says Soon, the page says so, and nothing else links to them. Remove a key to open it.
export const SOON = {};

// The traded asset. The engine serves its live price at /api/price and its price at each 5-minute mark at /api/marks.
export const ASSET = { symbol: "BTC", name: "Bitcoin" };
export const ASSET_LOGO = "/logos/btc.png";
export const ASSET_INIT = 0;
export const MAX_AMT = 1000000;

// Static logo paths — served from /public/logos/
export const XLM_LOGO  = "/logos/xlm.png";
export const BTC_LOGO  = "/logos/btc.png";
export const USDC_LOGO = "/logos/usdc.png";
export const AQUA_LOGO = "/logos/aqua.png";
