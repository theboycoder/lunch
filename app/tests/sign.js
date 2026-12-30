// The browser signs only what was asked for. signs.json: real testnet transactions lunch's server made for two throwaway wallets. Run: node tests/sign.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as S from "@stellar/stellar-sdk";
import { BOOK, check } from "../src/contracts/check.js";
import deployment from "../../deployment.json" with { type: "json" };
const was = {
    network: "testnet",
    issuer: "GA6RWDWUHAZWEM3U3DWMJIEE4KJAS5S6UAP5PF54N5VBYQLKZXCZDQ7J",
    usdc: "CBSJM77R56BON4A3OG6FO3JCAUP6HVCRMPIGS4FEVZ4PTPKAYNM6C4WW",
    book: "CCFG757E4LI4KSQDUAS4GZ5LMWCELZGP5MLLESKOBJPJMRRZQC67P3XZ",
    judge: "CCESD4MRQ6K4LW5FZNK3IXRPWCITVUPR3VNSW73S7KMMUGCFS42NARY2",
    prices: "CC42I2Y6GXZ2ELQPSRJB5K3HVI7X6RCDOH6Q26TYVMTQ6AU6WD5IRWC4",
    deliverer: "GABSAFLTSMTZ3MKXH4AW7BQCTCAFP6YQLN6LZ4Y3PLNNC3BIQILWYFU3",
    agents: "GABMX5N2YSV2BXDR4IZQJWI36JMJOD3D5R4FKOCZLWELV4YJM6CN64HC",
    market: "CDNQ2GAQJ62QRQTNKNSQ2PG3CXXZZSOXUWY4QYPF7AGZ7R3RWHYUAOSU",
  },
  raw = id =>
    Buffer.from(id[0] === "G" ? S.StrKey.decodeEd25519PublicKey(id) : S.StrKey.decodeContract(id)).toString("hex");
const here = xdr =>
  Buffer.from(
    Object.keys(was)
      .filter(k => k !== "network")
      .reduce(
        (hex, k) => hex.replaceAll(raw(was[k]), raw(deployment[k] ?? was[k])),
        Buffer.from(xdr, "base64").toString("hex"),
      ),
    "hex",
  ).toString("base64");
const made = Object.fromEntries(
    JSON.parse(readFileSync(new URL("signs.json", import.meta.url))).map(x => [x.kind, { ...x, xdr: here(x.xdr) }]),
  ),
  PASS = S.Networks.TESTNET;
const run = (kind, want, address = made[kind].address) => check(S, made[kind].xdr, address, want),
  no = (fn, why) => assert.throws(fn, /Nothing was signed/, why);
// What lunch really makes, with what the app asks for each time.
run("trustline", { trust: true });
const mine = made.open_account.address,
  { account } = made.deposit,
  bot = made.deposit_agent.account;
run("open_account", { most: 50, limit: 100, key: mine });
run("deposit", { most: 80, limit: 100, key: mine, account });
run("set_trader", { most: 0, key: made.set_trader.key });
run("open_agent", { most: 20, limit: 10, agent: true });
run("deposit_agent", { most: 5, limit: 13, agent: true, account: bot });
run("withdraw", { most: 20 });
run("set_limit", { most: 0, limit: 300, account });
run("open", { most: 10.1 });
run("close", { most: 0.1 });
run("guarded", { most: 12.1 });
run("pay", { pay: 20 });
// More money than was asked, the wrong kind, somebody else's account, or nothing asked at all.
no(() => run("deposit", { most: 29, limit: 100, account }));
no(() => run("open_agent", { most: 19, limit: 10, agent: true }));
no(() => run("deposit_agent", { most: 4, limit: 13, agent: true, account: bot }));
no(() => run("open", { most: 9 }));
no(() => run("pay", { pay: 19 }));
no(() => run("pay", { most: 1000 }));
no(() => run("trustline", { most: 1000 }));
no(() => run("deposit", { trust: true }));
no(() => run("deposit", { most: 80, limit: 100, account }, S.Keypair.random().publicKey()));
// Into an account that isn't the one meant, or bet with by a key that isn't this browser's: a player's is never opened for the agents' key, nor an agent's for anybody else's.
no(() => run("deposit", { most: 80, limit: 100, account: account + 1 }));
no(() => run("deposit", { most: 80, limit: 100 }));
no(() => run("deposit_agent", { most: 5, limit: 13, agent: true, account }));
no(() => run("set_trader", { most: 0, key: mine }));
no(() => run("set_trader", { most: 0 }));
no(() => run("open_agent", { most: 20, limit: 1_000_000, key: mine }));
no(() => run("open_account", { most: 50, limit: 100, agent: true }));
no(() => run("open_account", { most: 50, limit: 100 }));
no(() => run("deposit", undefined));
// A daily limit is only ever the one the app asked for, to the dollar.
no(() => run("open_account", { most: 50, key: mine }));
no(() => run("open_account", { most: 50, limit: 99, key: mine }));
no(() => run("set_limit", { most: 0, limit: 299, account }));
no(() => run("set_limit", { most: 1000, account }));
no(() => run("set_limit", { most: 0, limit: 300, account: account + 1 }));
no(() => run("deposit", { most: 80, account }));
no(() => run("deposit", { most: 80, limit: 99, account }));
no(() => run("open_agent", { most: 20, agent: true }));
no(
  () => run("deposit_agent", { most: 5, limit: 500, agent: true, account: bot }),
  "an agent that may lose more in a day than you were told",
);
// What a hacked server would try.
const me = made.deposit.address,
  thief = S.Keypair.random().publicKey(),
  usdc = new S.Asset("USDC", deployment.issuer);
const build = (...ops) =>
    ops
      .reduce(
        (b, op) => b.addOperation(op),
        new S.TransactionBuilder(new S.Account(me, "1"), { fee: "100", networkPassphrase: PASS }),
      )
      .setTimeout(60)
      .build()
      .toXDR(),
  refused = (xdr, want, why) => no(() => check(S, xdr, me, want), why);
refused(
  build(S.Operation.payment({ destination: thief, asset: usdc, amount: "500" })),
  { most: 1000 },
  "a plain payment instead of a trade",
);
refused(
  build(S.Operation.payment({ destination: thief, asset: S.Asset.native(), amount: "20" })),
  { pay: 20 },
  "another coin",
);
refused(
  build(
    S.Operation.changeTrust({ asset: usdc }),
    S.Operation.payment({ destination: thief, asset: usdc, amount: "500" }),
  ),
  { trust: true },
  "a second step tucked in",
);
const gift = (o = {}) =>
    S.Operation.payment({ source: usdc.issuer, destination: me, asset: usdc, amount: "1000", ...o }),
  trust = S.Operation.changeTrust({ asset: usdc });
assert.ok(check(S, build(trust, gift()), me, { trust: true })); // the first 1,000 may come along, from lunch to this wallet
refused(build(trust, gift({ destination: thief })), { trust: true }, "a gift to somebody else");
refused(build(trust, gift({ source: undefined })), { trust: true }, "a gift out of their own wallet");
refused(build(trust, gift(), gift()), { trust: true }, "a third step");
refused(build(trust, gift({ asset: S.Asset.native(), source: undefined })), { trust: true }, "their XLM");
refused(
  build(S.Operation.setOptions({ signer: { ed25519PublicKey: thief, weight: 1 } })),
  { trust: true },
  "a new owner for the wallet",
);
refused(build(S.Operation.changeTrust({ asset: new S.Asset("USDC", thief) })), { trust: true }, "a look-alike coin");
const scv = S.nativeToScVal,
  who = a => new S.Address(a).toScVal(),
  token = usdc.contractId(PASS),
  i128 = n => scv(BigInt(n), { type: "i128" });
const call = (contract, fn, ...args) => {
  const op = S.TransactionBuilder.fromXDR(made.deposit.xdr, PASS).operations[0],
    tx = S.TransactionBuilder.fromXDR(build(new S.Contract(contract).call(fn, ...args)), PASS),
    f = tx.operations[0].func;
  return S.Operation.invokeHostFunction({
    func: f,
    auth: [
      new S.xdr.SorobanAuthorizationEntry({
        credentials: op.auth[0].credentials,
        rootInvocation: new S.xdr.SorobanAuthorizedInvocation({
          function: S.xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(f.invokeContract),
          subInvocations: [],
        }),
      }),
    ],
  });
};
refused(
  build(call(token, "transfer", who(me), who(thief), i128(5e8))),
  { most: 1000 },
  "USDC straight to somebody else",
);
// What Zenex owes for holding a side: into your own wallet, never somebody else's.
const ZENEX = deployment.market ?? was.market;
assert.ok(check(S, build(call(ZENEX, "claim_credit", who(me))), me, { most: 0.1 }));
refused(build(call(ZENEX, "claim_credit", who(thief))), { most: 0.1 }, "collecting for another wallet");
refused(
  build(call(token, "approve", who(me), who(thief), i128(5e8), scv(9e6, { type: "u32" }))),
  { most: 1000 },
  "leave to take it later",
);
refused(
  build(call("CC56K5I2HIPN5JWLM55V3YJ3QW64JQNU6MS5C4SS4A2VGZ6BKWXAUUIJ", "anything", who(me))),
  { most: 1000 },
  "a contract lunch doesn't use",
);
const book = BOOK;
check(S, build(call(book, "open_account", who(me), who(me), who(token), i128(5e8), i128(1e9))), me, {
  most: 50,
  limit: 100,
  key: me,
});
refused(
  build(call(book, "open_account", who(me), who(thief), who(token), i128(5e8), i128(1e9))),
  { most: 50, limit: 100, key: me },
  "an account somebody else bets with",
);
refused(
  build(call(token, "transfer", who(me), who(book), i128(5e8))),
  { most: 1000, limit: 100 },
  "money dropped into the book with no account to hold it",
);
console.log("signing: all checks pass");
