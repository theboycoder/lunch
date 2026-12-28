import assert from "node:assert/strict";
import { checkOf, leadOf } from "../src/components/agents/day.js";
const now = new Date(2026, 11, 27, 15).getTime(),
  hour = 3600e3,
  a = (results, more) => ({
    results: results.map(([h, ...r]) => [now - h * hour, ...r]),
    playbook: { amount: 12 },
    ...more,
  });
const bad = a([
  [20, 50, 12],
  [5, -12, 12],
  [4, 3, 12],
  [3, -12, 12],
  [1, 4, 6],
]);

assert.deepEqual(
  { ...checkOf(bad, 0, now), ask: null },
  { n: 4, won: 2, made: -17, today: [-12, 3, -12, 4], ask: null },
  "only since midnight",
);
assert.deepEqual(
  checkOf(bad, 0, now).ask,
  { kind: "smaller", size: 12, half: 6, then: [-6, 1.5, -6, 4] },
  "each bet from the size it really was",
);
assert.equal(checkOf({ ...bad, playbook: { amount: 1 } }, 0, now).ask, null, "already as small as it goes");
assert.equal(checkOf({ ...bad, playbook: null }, 0, now).ask, null, "a copied trader picks its size");
assert.equal(
  checkOf(
    a([
      [3, -1, 5],
      [2, -1, 5],
      [1, -9],
    ]),
    0,
    now,
  ).ask,
  null,
  "one without a size can't be redone at another",
);
assert.equal(
  checkOf(
    a([
      [2, 5, 12],
      [1, 5, 12],
    ]),
    0,
    now,
  ),
  null,
  "two is not a day",
);
assert.equal(checkOf({ ...bad, practice: true }, 0, now), null);

const good = a([
  [3, 9.4, 12],
  [2, -2, 12],
  [1, 4.2, 12],
]);
assert.deepEqual(checkOf(good, 40, now).ask, { kind: "take", put: 11 }, "whole dollars it made");
assert.equal(checkOf(good, 5, now).ask, null, "not what it needs to keep playing");
assert.equal(
  checkOf(
    a([
      [3, 0.5, 1],
      [2, 0.2, 1],
      [1, 0.1, 1],
    ]),
    40,
    now,
  ).ask,
  null,
  "under a dollar isn't worth asking about",
);
assert.equal(leadOf([good, bad, { results: [] }], () => 40, now).a, bad);
assert.equal(leadOf([], undefined, now), null);
console.log("check-in: all checks pass");
