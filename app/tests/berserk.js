// What Berserk mode says about a ten second bet, in dollars (src/components/markets/berserkSays.js). Run: node tests/berserk.js
import assert from "node:assert/strict";
import { ended, failed, gain, now, payOf, row } from "../src/components/markets/berserkSays.js";

assert.deepEqual(ended({ paid: 9.75 }, 5), { way: 1, makes: 4.75, text: "+$4.75" });
assert.deepEqual(ended({ paid: 5 }, 5), { way: 0, makes: 0, text: "Returned" });
assert.deepEqual(ended({ paid: 0 }, 5), { way: -1, makes: -5, text: "-$5" });
assert.equal(now({ up: true, from: 100 }, 101, 5, 9.75).text, "+$4.75"); // what it makes if it ended now, on both sides
assert.equal(now({ up: false, from: 100 }, 101, 5, 9.75).text, "-$5");
assert.equal(now({ up: true, from: null }, 101, 5, 9.75), null);
assert.equal(gain(-10.5), "-$10.50");
assert.deepEqual(
  [1, 0, 1, -1, 1].reduce((a, w) => [...a, row(a.at(-1), w)], [0]),
  [0, 1, 1, 2, 0, 1],
); // the same price keeps a streak, a loss ends it
assert.deepEqual([5, 37, 100].map(payOf), [9.75, 72.15, 195]); // any amount pays the same way
assert.match(failed(new Error("anything else")), /Nothing was spent/);
console.log("berserk: 10 checks pass");
