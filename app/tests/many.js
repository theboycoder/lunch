// Reads made around the same moment travel as one. node tests/many.js
import assert from "node:assert/strict";
const sent = [];
let answer = {};
globalThis.fetch = async (url, init) => {
  sent.push([new URL(url, "http://x").searchParams.getAll("ask"), init.headers.Authorization]);
  return { ok: true, json: async () => answer };
};
const { together } = await import("../src/contracts/many.js");

answer = { "/price": { price: 5 }, "/me": { cash: 1 }, "/runs": { hour: 1 } };
const [price, me, one, two, late] = await Promise.all([
  together("/price"),
  together("/me", "t1"),
  together("/runs"),
  together("/runs"),
  together("/rounds"),
]);
assert.deepEqual([price, me, one, late], [{ price: 5 }, { cash: 1 }, { hour: 1 }, undefined]); // what didn't come is asked for by itself
assert.deepEqual(sent, [[["/price", "/me", "/runs", "/rounds"], "Bearer t1"]]);
one.hour = 9;
assert.equal(two.hour, 1); // nobody shares an answer they might change
assert.equal(await together("/me/usdc", "t1"), undefined);
assert.equal(await together("/price"), undefined);
assert.equal(sent.length, 1); // heavy, or alone: no bundle
globalThis.fetch = async () => {
  throw new Error("offline");
};
assert.deepEqual(await Promise.all([together("/price"), together("/runs")]), [undefined, undefined]);
console.log("many: all checks pass");
