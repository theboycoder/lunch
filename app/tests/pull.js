// Taking money out of all your agents at once. Run: node tests/pull.js
import assert from "node:assert/strict";
import { pull, spares } from "../src/components/agents/pull.js";
const btc = (id, cash) => ({ id, kind: "playbook", budget: 100, cash }),
  xlm = (id, free) => ({ id, kind: "xlm", budget: null, xlm: { state: "on", free } });
const fifty = Array.from({ length: 50 }, (_, i) => (i % 2 ? btc(i, 12 + i) : xlm(i, i))),
  of = n => pull(fifty, n),
  sum = l => l.reduce((s, [, n]) => s + n, 0),
  all = fifty.reduce((s, a) => s + spares(a), 0);
assert.deepEqual(
  of(60).map(([a, n]) => [a.id, n]),
  [
    [49, 51],
    [47, 9],
  ],
);
assert.equal(sum(of(all)), all);
assert.equal(sum(of(all + 500)), all);
for (const [a, n] of of(all)) assert(a.xlm ? n <= a.xlm.free : a.cash - n >= 10, "every one of them plays on");
assert.deepEqual(
  [of(0), pull([], 10), pull([btc(1, 10), { id: 2, kind: "xlm", xlm: { state: "stopping", free: 90 } }], 10)],
  [[], [], []],
);
console.log("pull: all checks pass");
