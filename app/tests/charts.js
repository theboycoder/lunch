// Which chart a message asks for. Run: node tests/charts.js
import assert from "node:assert/strict";
import { candleOf, chartOf, keyOf, readKey, saysOf, spanOf, SPANS, EVERY } from "../src/components/agents/charts.js";
import { barsFrom } from "../../engine/replay.js";

const is = (text, coin, every, n, more = {}) => {
  const c = chartOf(text, more.xlm);
  assert.ok(c, "no chart: " + text);
  assert.deepEqual([c.coin, c.every, c.n, c.line, c.short], [coin, every, n, !!more.line, !!more.short], text);
};
is("show me the 10 minute btc chart use 10 second candles", "btc", "10s", 60);
is("Show me the 10-minute BTC chart, 10s candles", "btc", "10s", 60);
is("btc chart", "btc", "1m", 60);
is("chart", "xlm", "15m", 96, { xlm: true });
is("xlm chart this week", "xlm", "4h", 42);
is("pull up bitcoin", "btc", "1m", 60);
is("show me xlm price for the last 4 hours", "xlm", "5m", 48);
is("give me a line chart of xlm over the last day", "xlm", "15m", 96, { line: true });
is("xlm with 10 second candles", "xlm", "1m", 60, { short: true });
is("can i see the 1h candles on xlm", "xlm", "1h", 60);
is("graph bitcoin for the past month", "btc", "1D", 30);
is("open the 2 hour btc chart", "btc", "5m", 24);
for (const no of [
  "bet up after 3 green candles",
  "when the chart breaks out go long",
  "go long",
  "show me xlm traders",
  "show me my chart",
  "what does this chart mean?",
  "pin the chart",
  "who's winning?",
  "make me 1000 usdc",
  "show me btc rounds you lost",
  "use 10",
  "back the leader",
  "stop",
])
  assert.equal(chartOf(no), null, no);
const last = chartOf("btc chart");
for (const [text, coin, every, n] of [
  ["and xlm this week", "xlm", "4h", 42],
  ["1 day", "btc", "15m", 96],
  ["make it 5 minutes", "btc", "10s", 30],
  ["as a line", "btc", "1m", 60],
]) {
  const c = chartOf(text, false, last);
  assert.deepEqual([c?.coin, c?.every, c?.n], [coin, every, n], text);
}
for (const no of ["what should I do today?", "bet up for an hour", "thanks", "start with 50"])
  assert.equal(chartOf(no, false, last), null, no);
for (const [coin, spans] of Object.entries(SPANS))
  for (const [name, [every, n]] of Object.entries(spans)) assert.ok(EVERY[coin][every] && n <= 120, coin + name);
assert.equal(spanOf("btc", "10s", 60), "10 minutes");
assert.equal(spanOf("btc", "1m", 60), "hour");
assert.equal(spanOf("btc", "6h", 28), "week");
assert.equal(spanOf("btc", "1D", 30), "month");
assert.equal(candleOf("10s"), "10 second candles");
const c = chartOf("btc chart 10 minutes");
assert.deepEqual(readKey(keyOf(c)), { coin: "btc", every: "10s", n: 60, line: false });
assert.equal(readKey("chart:btc:7s:3:line"), null);

const bars = barsFrom(
  [
    [0, 5],
    [4000, 7],
    [9000, 6],
    [12000, 4],
    [90_000, 9],
  ].map(([t, v]) => ({ t, v })),
  10,
);
assert.deepEqual(bars, [
  [0, 5, 7, 5, 6],
  [10_000, 6, 6, 4, 4],
  [90_000, 9, 9, 9, 9],
]); // the second opens where the first closed. After a gap it opens at its own price
assert.equal(saysOf(c, bars), "Bitcoin is up $4.00 over the last 30 seconds.");
console.log("charts: all checks pass");
