// "Put XLM on my board": what gets pinned, and everything else that isn't about the board.
import assert from "node:assert/strict";
import { pinSays, pinsIn } from "../src/components/board/ask.js";
const ids = (t, c) => {
    const r = pinsIn(t, c);
    return r && (r.off ? "-" : "+") + r.pins.map(p => p.id).join(",");
  },
  now = { k: "rule", id: "abc" };
for (const [t, want] of [
  ["put xlm on my board", "+xlm"],
  ["pin bitcoin", "+5m"],
  ["pin the 15 min and the hourly", "+15m,1h"],
  ["add xlm and btc to my board", "+xlm,5m"],
  ["show me the 5m round on my board", "+5m"],
  ["pin this", "+abc"],
  ["save this to my board", "+abc"],
  ["take xlm off my board", "-xlm"],
  ["unpin the 1h", "-1h"],
  ["remove btc from my board", "-5m"],
  ["put 100 on up", null],
  ["add $50", null],
  ["take 20 out", null],
  ["bet on the leader", null],
  ["what works on xlm?", null],
  ["save my money", null],
  ["show me the 15 minute rounds", null],
  ["stop when im up 20", null],
])
  assert.equal(ids(t, now), want, t);
assert.equal(ids("pin something"), "+");
assert.match(pinSays({ pins: [] }), /Which one/);
assert.equal(
  pinSays({
    off: false,
    pins: [
      { k: "xlm", id: "xlm" },
      { k: "round", id: "1h" },
    ],
  }),
  "XLM and Bitcoin's hourly round are on your board.",
);
assert.equal(pinSays({ off: true, pins: [now] }), "This strategy is off your board.");
assert.equal(ids("put hype 15 min on my board"), "+hype15m");
assert.equal(ids("add hype to my board"), "+hype5m");
console.log("board: all checks pass");
