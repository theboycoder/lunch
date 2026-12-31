// The line under a live call must sit on the winning side exactly when the odds say that side is ahead.
import assert from "node:assert/strict";
import { eitherWay, fairChance, pathOf } from "../src/utils/quote.js";
const at = 50000,
  seconds = 300;
let v = at,
  seed = 7,
  crossed = 0;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
const points = Array.from({ length: 400 }, (_, i) => ({ t: (i - 50) * 1000, v: (v += rand() * 14 + (at - v) * 0.02) })),
  line = pathOf(points, 0, seconds * 1000);
assert.equal(line.length, 301, "the round's own seconds and no others");
line.forEach(([t, y], i) => {
  const [up] = fairChance(at, y, seconds - t / 1000, 0.00006, seconds);
  if (Math.abs(up - 5000) > 5) assert.equal(up > 5000, y > at, `second ${i}`);
  if (i && y > at !== line[i - 1][1] > at) crossed++;
});
assert.ok(crossed > 1, "the walk should cross, or this checks nothing");
// You and two agents on one round are one bet: $5 Up paying $9.60 and $4 Down paying $11 make $0.60 if it ends Up, and $2 if it ends Down.
assert.deepEqual(
  eitherWay([
    { side: "up", amt: 5, toWin: 9.6 },
    { side: "down", amt: 4, toWin: 11 },
  ]),
  [0.6, 2],
);
assert.deepEqual(
  eitherWay([
    { side: "up", amt: 2, toWin: 3 },
    { side: "up", amt: 2, toWin: 3 },
  ]),
  [2, -4],
  "two the same way are one bigger bet",
);
console.log("track: all checks pass");
