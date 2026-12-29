// What a signature may do, checked in the browser before the key is used. lunch's server makes each transaction, so a hacked or broken one
// could ask for anything: this is what makes "only you can move your money" true on this side too. No React here: tests/sign.js runs it.
import deployment from "../../../deployment.json" with { type: "json" };

const PASSPHRASE = "Test SDF Network ; September 2015";
const ISSUER = deployment.issuer; // lunch's testnet USDC (engine/usdc.js)
export const USDC = deployment.usdc; // its contract
export const JUDGE = deployment.judge; // decides rounds, on two signed prices that Reflector agrees with (contracts/price-rounds)
export const OLD_JUDGE = "CDT2HUTATKFCQKKEXE5UKCJJ7PN2COLT72SRZVH6TPOJRHXEW74JVO56"; // the one before 28 Dec 2026, 21:00: for the rounds that were open then
export const BOOK = deployment.book; // the order book (contracts/signed)
const AGENTS = deployment.agents; // the key agents bet with, each from its own account and inside its own daily limit
const MARKET = deployment.market; // lunch's own copy of Zenex's XLM market, on testnet
const CALLS = {
  [BOOK]: ["open_account", "fund", "withdraw", "set_trader"],
  [MARKET]: ["create_order", "cancel_order", "claim_credit"],
};
const FEE = 5e7; // 5 testnet XLM at the very most

/** Throws unless signing `xdr` as `address` does only what was asked. want: { trust: true } adds USDC to the wallet, and may bring some with it from lunch, { pay } sends exactly
 *  that much to an agent, { most } moves at most that much USDC, and only into the book or the market. limit: the daily limit it sets, to the dollar.
 *  key: the one that will bet with it, this browser's own. account: the account it may go into. agent: that account is an agent's, or a new one for an agent. */
export function check(S, xdr, address, want) {
  if (want?.agent) want = { ...want, key: AGENTS };
  const no = why => {
      throw new Error(`Nothing was signed. lunch asked for something you didn't: ${why}.`);
    },
    usdc = new S.Asset("USDC", ISSUER);
  const tx = S.TransactionBuilder.fromXDR(xdr, PASSPHRASE),
    [op, ...more] = tx.operations ?? [];
  const [gift] = more,
    given =
      want?.trust &&
      more.length === 1 &&
      gift.type === "payment" &&
      gift.source === ISSUER &&
      gift.destination === address &&
      gift.asset.equals(usdc); // lunch pays them: nothing leaves the wallet
  if (
    !op ||
    (more.length && !given) ||
    tx.source !== address ||
    (op.source && op.source !== address) ||
    !(Number(tx.fee) <= FEE)
  )
    no("more than one step, another account, or a high fee");
  if (want?.trust)
    return op.type === "changeTrust" && op.line.code === "USDC" && op.line.issuer === ISSUER
      ? tx
      : no("a different coin");
  if (want?.pay)
    return op.type === "payment" && op.asset.equals(usdc) && Number(op.amount) === want.pay
      ? tx
      : no("a different payment");
  if (!(want?.most >= 0) || op.type !== "invokeHostFunction") no("a different action");
  // A contract can only take what the signature allows, and all of that is spelled out here: every call, and every payment inside it.
  let out = 0n;
  const token = usdc.contractId(PASSPHRASE),
    limit = v => want.limit >= 0 && v === BigInt(want.limit) * 10_000_000n;
  const walk = ({ function: f, subInvocations }, inside) => {
    if (!f.contractFn) no("a new contract");
    const at = S.Address.fromScAddress(f.contractFn.contractAddress).toString(),
      name = String(f.contractFn.functionName),
      args = f.contractFn.args.map(a => S.scValToNative(a));
    if (at === token) {
      if (name !== "transfer" || args[0] !== address || !inside || args[1] !== inside) no("USDC to somebody else");
      if (args[2] < 0n) no("a payment below zero");
      out += args[2];
    } else if (
      !CALLS[at]?.includes(name) ||
      (!["withdraw", "fund", "set_trader"].includes(name) && args[0] !== address)
    )
      no("another contract");
    else if ((name === "open_account" || name === "set_trader") && (!want.key || args[1] !== want.key))
      no("somebody else betting with your money");
    else if ((name === "open_account" && !limit(args[4])) || (name === "fund" && !limit(args[3])))
      no("a different daily limit");
    else if (name === "fund" && (want.account == null || args[0] !== BigInt(want.account))) no("a different account");
    subInvocations.forEach(sub => walk(sub, at));
  };
  for (const { credentials, rootInvocation } of op.auth ?? []) {
    if (credentials.type !== "sorobanCredentialsSourceAccount") no("a signature for later");
    walk(rootInvocation);
  }
  if (out > BigInt(Math.round(want.most * 1e7))) no("more USDC than you put in");
  return tx;
}
