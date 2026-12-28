// "Show me the 10 minute btc chart, 10 second candles", turned into a chart: which coin, how long each candle is, and how many.

// Every candle there is for each coin, in seconds. Bitcoin's short ones are made from the prices lunch reads itself.
export const EVERY = {
  btc: { "10s": 10, "30s": 30, "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "6h": 21_600, "1D": 86_400 },
  xlm: { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "4h": 14_400, "1D": 86_400 },
};
/** The spans you can tap: [which candle, how many]. */
export const SPANS = {
  btc: { "10M": ["10s", 60], "1H": ["1m", 60], "1D": ["15m", 96], "1W": ["6h", 28], "1M": ["1D", 30] },
  xlm: { "1H": ["1m", 60], "1D": ["15m", 96], "1W": ["4h", 42], "1M": ["1D", 30] },
};
export const NAME = { btc: "Bitcoin", xlm: "XLM" };

const UNIT = { s: 1 / 60, m: 1, h: 60, d: 1440, w: 10_080, mo: 43_200 },
  WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, thirty: 30, half: 0.5 };
const LONG =
  /\b(\d+(?:\.\d+)?(?=[ -]?[a-z])|(?:half an|an?|one|two|three|four|five|six|ten|thirty)(?=[ -]))[ -]?(s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?|d|days?|w|weeks?|mo|months?)\b([ -](?:candles?(?:ticks?)?|bars?))?/g;
const unitOf = u => UNIT[u.startsWith("mo") ? "mo" : u[0]];
const near = (list, want) =>
  Object.entries(list).sort((a, b) => Math.abs(Math.log(a[1] / want)) - Math.abs(Math.log(b[1] / want)))[0][0];

/** What a message asks to see, as { coin, every, n, line, short }, or null when it isn't asking for a chart. xlm: the chat is about XLM, for when no coin is named.
 *  last: the chart they're looking at, so "and xlm this week" is another one. short: the candles asked for don't come that small, so these are the closest. */
export function chartOf(text, xlm, last) {
  const t = text.toLowerCase().replace(/[\u2018\u2019]/g, "'"),
    word = /\b(charts?|candles?(ticks?)?|graph|price (history|action))\b/.test(t);
  const bare =
    /^\W*(can you |please |pls )?(show|pull up|open|let me see|give)( me| us)?( the)? (btc|bitcoin|xlm|stellar)('?s)?( price)?( (for|over|in|from))?( the)?( (last|past))?( [\w.]+){0,2}\W*(please|pls)?\W*$/.test(
      t,
    );
  const more =
    last &&
    t.split(/\s+/).length < 8 &&
    !/\?/.test(t) &&
    (/\b(btc|bitcoin|xlm|stellar|line|today|hour|day|week|month)\b/.test(t) || new RegExp(LONG).test(t));
  // A rule can talk about candles too, a chart of your own calls isn't a price, and "what does this chart mean" wants words.
  if (
    !(word || bare || more) ||
    /\b(bet|call|calls|buy|sell|when|if|after|before|then|every time|stop|pin|unpin|my|your|mean|explain|why|leader|traders?)\b/.test(
      t,
    )
  )
    return null;
  if (
    word &&
    !/\b(show|see|pull|open|give|draw|view|plot|display|get|look|use|make|chart|graph|btc|bitcoin|xlm|stellar)\b/.test(
      t,
    )
  )
    return null;
  const coin = /\b(btc|bitcoin)\b/.test(t)
      ? "btc"
      : /\b(xlm|stellar|lumens?)\b/.test(t)
        ? "xlm"
        : last
          ? last.coin
          : xlm
            ? "xlm"
            : "btc",
    sizes = EVERY[coin],
    line = /\bline\b/.test(t) || (!!last?.line && !/\bcandles?\b/.test(t));
  let span = 0,
    size = 0;
  for (const [, n, u, candle] of t.matchAll(LONG)) {
    const min = (Number(n) || WORDS[n.replace(" an", "")]) * unitOf(u);
    if (candle) size ||= min * 60;
    else span ||= min;
  }
  if (!span)
    span = /\bhour(ly)?\b/.test(t)
      ? 60
      : /\b(today|24 ?h|day|daily)\b/.test(t)
        ? 1440
        : /\b(week|weekly)\b/.test(t)
          ? 10_080
          : /\b(month|monthly)\b/.test(t)
            ? 43_200
            : size
              ? 0
              : coin === "btc"
                ? 60
                : 1440;
  const usual = !size && Object.values(SPANS[coin]).find(([e, n]) => Math.round((sizes[e] * n) / 60) === span);
  if (usual) return { coin, every: usual[0], n: usual[1], line, short: false };
  const every = size ? near(sizes, size) : (Object.keys(sizes).find(k => (span * 60) / sizes[k] <= 72) ?? "1D"),
    secs = sizes[every];
  return {
    coin,
    every,
    n: Math.round(Math.min(120, Math.max(12, span ? (span * 60) / secs : 60))),
    line,
    short: !!size && size < secs * 0.9,
  };
}

/** How long that is, in words: "10 minutes", "hour", "day". */
export function spanOf(coin, every, n) {
  const min = (EVERY[coin][every] * n) / 60,
    [unit, size] =
      min < 1
        ? ["second", 1 / 60]
        : min < 60
          ? ["minute", 1]
          : min < 1440
            ? ["hour", 60]
            : min < 10_080
              ? ["day", 1440]
              : min < 40_000
                ? ["week", 10_080]
                : ["month", 43_200],
    k = Math.round(min / size);
  return k === 1 ? unit : `${k} ${unit}s`;
}
export const candleOf = every => {
  const n = parseInt(every, 10),
    u = every.replace(/\d+/, "");
  return `${n} ${{ s: "second", m: "minute", h: "hour", D: "day" }[u]} candles`;
};
/** The same chart as one word, so a chat can keep it, and back. */
export const keyOf = c => `chart:${c.coin}:${c.every}:${c.n}:${c.line ? "line" : "candles"}`;
export const readKey = k => {
  const [, coin, every, n, kind] = k.split(":");
  return EVERY[coin]?.[every] && Number(n) > 0
    ? { coin, every, n: Math.min(300, Number(n)), line: kind === "line" }
    : null;
};
const usd = (coin, n) =>
  "$" +
  Math.abs(n).toLocaleString(
    "en-US",
    coin === "btc"
      ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
      : { minimumFractionDigits: 5, maximumFractionDigits: 5 },
  );
/** What the agent says over it: how far it went. bars: [ms, open, high, low, close]. */
export function saysOf(c, bars) {
  const list = bars.slice(-c.n),
    moved = list.at(-1)[4] - list[0][1],
    flat = Math.abs(moved) / list[0][1] < 0.00005;
  return `${NAME[c.coin]} is ${flat ? "flat" : `${moved > 0 ? "up" : "down"} ${usd(c.coin, moved)}`} over the last ${spanOf(c.coin, c.every, list.length)}.${c.short ? ` My shortest ${NAME[c.coin]} candles are ${candleOf(c.every).replace(" candles", "")}${parseInt(c.every, 10) > 1 ? "s" : ""}.` : ""}`;
}
