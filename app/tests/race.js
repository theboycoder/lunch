// Lunch runs on screen: who's in front, how far along, and why it called. Run: node tests/race.js
import assert from "node:assert/strict";
import { sawIt, standing } from "../src/components/agents/race.js";
const call = (profit, more) => ({
  open: 0,
  side: 0,
  chance: 6400,
  shares: 3,
  left: 231,
  gap: -14.2,
  last: 1,
  ...(profit === null ? {} : { won: profit > 0, profit }),
  ...more,
});
const run = {
  start: 0,
  entries: [
    { id: "a", made: 1.5, short: false, calls: [call(1.5)] },
    { id: "b", made: 1, short: false, calls: [call(1), call(null)] },
    { id: "c", made: 0, short: true, calls: [] },
  ],
};
const now = standing(run, { stake: 2 }, () => 0.8);
assert.deepEqual(
  now.entries.map(e => [e.id, e.worth]),
  [
    ["b", 1.8],
    ["a", 1.5],
    ["c", 0],
  ],
  "an open call counts at what it's worth now",
);
assert.equal(
  standing(run, { stake: 2 }, () => -9).entries.find(e => e.id === "b").worth,
  -1,
  "a call can't lose more than its stake",
);
assert.equal(
  standing({ ...run, entries: [{ id: "x", made: 0, calls: [call(null, { worth: 0.4 })] }] }, { stake: 2 }, () => null)
    .entries[0].worth,
  0.4,
  "between the end and the result, the engine's estimate",
);
assert.equal(
  sawIt(call(null, { side: 1 }), { play: "follow" }),
  "Called Down at 64% because BTC was down $14 with 3:51 left.",
);
assert.equal(
  sawIt(call(1), { play: "flip" }),
  "Called Up at 64% because the last round ended Down with 3:51 left. Won $1.00.",
);
assert.equal(sawIt(call(-2), { play: "up" }), "Called Up at 64% with 3:51 left. Lost $2.00.");
console.log("race: all checks pass");
