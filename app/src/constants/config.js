// Rounds on offer, the first one up front. Bitcoin's, unless they say.
export const ROUNDS = [
  // stop: betting closes this many seconds before the end (the engine's stop plus the 10 s it keeps to price a call), so nobody bets once the price has nearly decided it
  { key: "5m", ms: 5 * 60 * 1000, name: "5m BTC", label: "5 min", stop: 40 },
  { key: "15m", ms: 15 * 60 * 1000, name: "15m BTC", label: "15 min", stop: 70 },
  { key: "1h", ms: 60 * 60 * 1000, name: "1h BTC", label: "1 hour", stop: 190 },
  { key: "hype5m", coin: "HYPE", ms: 5 * 60 * 1000, name: "5m HYPE", label: "5 min", stop: 40 },
  { key: "hype15m", coin: "HYPE", ms: 15 * 60 * 1000, name: "15m HYPE", label: "15 min", stop: 70 },
  { key: "hype1h", coin: "HYPE", ms: 60 * 60 * 1000, name: "1h HYPE", label: "1 hour", stop: 190 },
];
/** The ones an agent plays: Bitcoin's, from 5 minutes up. */
export const AGENT_ROUNDS = ROUNDS.filter(r => !r.coin);

// Pages that aren't ready: the menu says Soon, the page says so, and nothing else links to them. Remove a key to open it.
export const SOON = {};

// The coins rounds are on. The engine serves their live prices at /api/price.
export const ASSET_LOGO = "/logos/btc.png";
export const COINS = {
  BTC: { id: "BTC", name: "Bitcoin", logo: ASSET_LOGO },
  HYPE: { id: "HYPE", name: "HYPE", logo: "/logos/hype.png" },
};
/** The coin a round is on, by the round's key. */
export const coinOf = key => COINS[ROUNDS.find(r => r.key === key)?.coin ?? "BTC"];
export const ASSET_INIT = 0;

// Static logo paths — served from /public/logos/
export const XLM_LOGO = "/logos/xlm.png";
export const USDC_LOGO = "/logos/usdc.png";
