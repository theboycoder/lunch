// Before this browser signs for a round, Stellar has to say it's the one on screen. Run: node tests/chain.js
import assert from "node:assert/strict";
import * as S from "@stellar/stellar-sdk";
import { BOOK, JUDGE, USDC } from "../src/contracts/check.js";
import { onStellar } from "../src/contracts/chain.js";
import { FEED } from "../../engine/live.js";
import { rulesOf } from "../../engine/book.js";

const x = S.xdr,
  open = 1_798_350_300,
  close = open + 300,
  round = { market: 7, coin: "BTC", open, close, fee: 175 },
  sym = k => x.ScVal.scvSymbol(k),
  u64 = n => S.nativeToScVal(BigInt(n), { type: "u64" });
const real = {
  close: u64(close - 40),
  creator: u64(1),
  fee: S.nativeToScVal(175, { type: "u32" }),
  resolver: S.Address.fromString(JUDGE).toScVal(),
  result: x.ScVal.scvVoid(),
  rules: x.ScVal.scvBytes(rulesOf({ open, close })),
  token: S.Address.fromString(USDC).toScVal(),
  void_at: u64(close + 172_800),
};
let market = real,
  down = 0,
  asked = [];
globalThis.fetch = async (_, { body }) => {
  const { method, params } = JSON.parse(body);
  asked.push(method);
  if (down-- > 0) throw new Error("offline");
  if (method === "getLatestLedger") return { json: async () => ({ result: { sequence: 500 } }) };
  const key = x.LedgerKey.fromXDR(params.keys[0], "base64").contractData;
  assert.equal(S.Address.fromScAddress(key.contract).toString(), BOOK);
  const val = x.ScVal.scvMap(Object.entries(market ?? {}).map(([k, v]) => new x.ScMapEntry({ key: sym(k), val: v })));
  const data = x.LedgerEntryData.contractData(
    new x.ContractDataEntry({
      ext: x.ExtensionPoint.v0(),
      contract: key.contract,
      key: key.key,
      durability: key.durability,
      val,
    }),
  );
  return {
    json: async () => ({ result: { latestLedger: 400, entries: market ? [{ xdr: data.toXDR("base64") }] : [] } }),
  };
};
// A hacked server's round: another judge, another coin, other times, a bigger fee, one that's decided already, one that can be called a draw before it ends, or none at all.
const other = S.StrKey.encodeContract(Buffer.alloc(32, 3)),
  wrong = /isn't the one on your screen/;
for (const [k, v] of Object.entries({
  resolver: S.Address.fromString(other).toScVal(),
  token: S.Address.fromString(other).toScVal(),
  rules: x.ScVal.scvBytes(rulesOf({ open, close: close + 300 })),
  close: u64(close + 1),
  fee: S.nativeToScVal(900, { type: "u32" }),
  result: S.nativeToScVal(1000, { type: "u32" }),
  void_at: u64(close - 10),
})) {
  market = { ...real, [k]: v };
  await assert.rejects(onStellar(S, round), wrong, k);
}
market = { ...real, rules: x.ScVal.scvBytes(Buffer.concat([Buffer.alloc(16), rulesOf({ open, close }).subarray(16)])) };
await assert.rejects(onStellar(S, round), wrong, "another price feed");
market = null;
await assert.rejects(onStellar(S, round), /isn't on Stellar yet/);
// The real one, and then only how new the ledger is matters: asked once, kept a few seconds.
market = real;
assert.equal(await onStellar(S, round), 400);
asked = [];
assert.equal(await onStellar(S, round), 400);
assert.equal(await onStellar(S), 400);
assert.deepEqual(asked, []);
await assert.rejects(
  onStellar(S, { ...round, open: open + 300, close: close + 300 }),
  wrong,
  "the same number, shown as another round",
);
const now = Date.now;
Date.now = () => now() + 11_000;
assert.equal(await onStellar(S, round), 500);
assert.deepEqual(asked.at(-1), "getLatestLedger");
// Each coin is its own market. A round that doesn't say which is refused: closing a HYPE bet once left it out, and it was taken for Bitcoin.
Date.now = now;
for (const coin of ["BTC", "HYPE"]) {
  market = { ...real, rules: x.ScVal.scvBytes(rulesOf({ open, close, coin })) };
  const its = { ...round, market: coin.length, coin };
  assert.equal(await onStellar(S, its), 400, coin);
  await assert.rejects(onStellar(S, { ...its, market: 90, coin: undefined }), wrong, `${coin}, unsaid`);
  await assert.rejects(
    onStellar(S, { ...its, market: 91, coin: coin === "BTC" ? "HYPE" : "BTC" }),
    wrong,
    `${coin}, said to be the other`,
  );
}
// One missed answer is asked again. No answer means nothing is signed.
Date.now = () => now() + 30_000;
down = 1;
assert.equal(await onStellar(S), 500);
Date.now = () => now() + 60_000;
down = 9;
await assert.rejects(onStellar(S), /Can't reach Stellar/);
assert.equal(
  FEED.subarray(0, 16).toString("hex"),
  Buffer.from(rulesOf({ open, close })).subarray(0, 16).toString("hex"),
);
console.log("chain: all checks pass");
