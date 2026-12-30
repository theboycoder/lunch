// What Stellar itself says about a round, asked straight from this browser. lunch's server picks the rounds you see, so without this a hacked one could
// have you sign for a round that ends whenever it likes, or that somebody else decides. It says how new the ledger is too, which is how long a signature
// lasts, so nobody can stretch that either. No React here: tests/chain.js runs it.
import { BOOK, JUDGE, USDC } from "./check.js";
const RPC = "https://soroban-testnet.stellar.org",
  FEED = coin =>
    ("0003" + [...`${coin}/USD lunch`].map(c => c.charCodeAt(0).toString(16).padStart(2, "0")).join("")).padEnd(
      32,
      "0",
    );
const known = new Set(); // rounds that checked out. What a round is never changes
let ledger = { n: 0, at: -Infinity };

const at = n => n.toString(16).padStart(16, "0"),
  hex = bytes => [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
async function ask(method, params) {
  for (let left = 2; ; left--)
    try {
      const r = await fetch(RPC, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(6000),
      });
      const { result } = await r.json();
      if (!result) throw new Error("no answer");
      return result;
    } catch {
      if (!left) throw new Error("Can't reach Stellar right now. Nothing was signed. Try again.");
      await new Promise(done => setTimeout(done, 400));
    }
}

/** The newest ledger, once the round is the one on screen: same coin, same start, same end, same fee, in USDC, not to be called a draw until two days after it ended, and decided by lunch's judge, which takes two signed
 *  prices and nobody's word. round: { market, coin, open, close, fee }, or nothing when only the ledger matters. Throws when it isn't. */
export async function onStellar(S, round = null) {
  const id = round && `${round.market}:${round.coin}:${round.open}:${round.close}`;
  if ((!round || known.has(id)) && Date.now() - ledger.at < 10_000) return ledger.n;
  if (!round || known.has(id)) {
    ledger = { n: (await ask("getLatestLedger")).sequence, at: Date.now() };
    return ledger.n;
  }
  const x = S.xdr,
    key = x.LedgerKey.contractData(
      new x.LedgerKeyContractData({
        contract: S.Address.fromString(BOOK).toScAddress(),
        durability: x.ContractDataDurability.persistent,
        key: x.ScVal.scvVec([x.ScVal.scvSymbol("Market"), S.nativeToScVal(BigInt(round.market), { type: "u64" })]),
      }),
    ).toXDR("base64");
  const { entries, latestLedger } = await ask("getLedgerEntries", { keys: [key] });
  if (!entries?.length) throw new Error("This round isn't on Stellar yet. Try again in a few seconds.");
  const m = S.scValToNative(x.LedgerEntryData.fromXDR(entries[0].xdr, "base64").contractData.val);
  if (
    m.resolver !== JUDGE ||
    m.token !== USDC ||
    hex(m.rules) !== FEED(round.coin ?? "BTC") + at(round.open) + at(round.close) ||
    m.close > BigInt(round.close) ||
    m.fee !== (round.fee ?? 0) ||
    m.void_at !== BigInt(round.close + 172_800) ||
    m.result != null
  )
    throw new Error("Nothing was signed. This round on Stellar isn't the one on your screen.");
  known.add(id);
  ledger = { n: latestLedger, at: Date.now() };
  return latestLedger;
}
