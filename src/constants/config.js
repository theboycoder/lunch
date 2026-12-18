export const WIN_MS = 2 * 60 * 1000;

// Round lengths on offer. One price history feeds all of them.
export const ROUNDS = [
  // stop: betting closes this many seconds before the end (the engine's stop plus the 10 s it keeps to price a call), so nobody bets once the price has nearly decided it
  { key: "2m", ms: 2 * 60 * 1000, name: "2m BTC", label: "2 min", stop: 30 },
  { key: "15m", ms: 15 * 60 * 1000, name: "15m BTC", label: "15 min", stop: 70 },
  { key: "1h", ms: 60 * 60 * 1000, name: "1h BTC", label: "1 hour", stop: 190 },
];

// The traded asset: Pyth's BTC/USD (feed 1), read by the engine and served at /api/price. Oil waits on Pyth access.
export const ASSET = { symbol: "BTC", name: "Bitcoin" };
export const ASSET_LOGO = "/logos/btc.png";
export const ASSET_INIT = 0;
export const MAX_AMT = 1000000;

// Static logo paths — served from /public/logos/
export const XLM_LOGO  = "/logos/xlm.png";
export const BTC_LOGO  = "/logos/btc.png";
export const USDC_LOGO = "/logos/usdc.png";
export const AQUA_LOGO = "/logos/aqua.png";
