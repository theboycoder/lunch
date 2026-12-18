import { useState } from "react";
import { toast } from "sonner";
import { CARD2, BORDER, TEXT, MUTED, DIM, BRAND, BRAND_TINT, SF } from "../../constants/theme";
import { getMe, getTestUsdc, setLunchMoney } from "../../contracts/api";
import { money } from "../social/CallRow";

const LUNCH = [10, 25, 50];

/** Your testnet USDC: what's in the wallet, the lunch money lunch may spend on calls, and a free top-up. */
export default function UsdcPanel({ me, onMe, compact = false }) {
  const [busy, setBusy] = useState(null);
  if (!me) return <div style={{ fontSize: 12.5, color: MUTED, lineHeight: 1.45 }}>Sign in on Profile to call with testnet USDC.</div>;
  const run = (key, work, done) => async () => {
    setBusy(key);
    try { const result = await work(); onMe(await getMe()); toast.success(typeof done === "function" ? done(result) : done); }
    catch (e) {
      // When the free USDC is busy, Circle's own faucet is the way forward: copy the address, open it.
      const circle = /faucet\.circle\.com/.test(e.message);
      toast.error(e.message, circle ? { duration: 12000, action: { label: "Copy address, open Circle", onClick: () => {
        navigator.clipboard?.writeText(me.address).catch(() => {});
        window.open("https://faucet.circle.com", "_blank", "noopener");
      } } } : undefined);
    }
    finally { setBusy(null); }
  };
  const hasUsdc = Number(me.usdc) > 0;
  const faucet = (
    <button disabled={!!busy} onClick={run("faucet", getTestUsdc, claim => money(claim?.amount ?? 10) + " of test USDC is in your wallet")} style={hasUsdc
      ? { padding: 0, border: "none", background: "none", color: DIM, fontSize: 12.5, fontWeight: 650, fontFamily: SF, cursor: busy ? "wait" : "pointer", textAlign: "left" }
      : { padding: "11px 0", borderRadius: 12, border: "none", background: BRAND, color: "#fff", fontSize: 13.5, fontWeight: 750, fontFamily: SF, cursor: busy ? "wait" : "pointer" }}>
      {busy === "faucet" ? "Getting USDC…" : hasUsdc ? "Need more test USDC?" : me.usdc == null ? "1. Add USDC and get some free" : "1. Get free test USDC"}
    </button>
  );
  const row = { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, fontSize: 13 };
  const chip = on => ({ flex: 1, padding: "10px 0", borderRadius: 10, border: "1px solid " + (on ? BRAND : BORDER), background: on ? BRAND_TINT : CARD2,
    color: on ? BRAND : TEXT, fontSize: 13, fontWeight: 700, fontFamily: SF, cursor: busy ? "wait" : hasUsdc ? "pointer" : "not-allowed", opacity: hasUsdc ? 1 : 0.4 });
  return (
    <div style={{ display: "grid", gap: 10, fontFamily: SF }}>
      <div style={row}><span style={{ fontWeight: 600, color: TEXT }}>USDC in wallet</span><b style={{ fontVariantNumeric: "tabular-nums" }}>{me.usdc == null ? "None yet" : money(me.usdc)}</b></div>
      <div style={row}><span style={{ fontWeight: 600, color: TEXT }}>Lunch money</span><b style={{ fontVariantNumeric: "tabular-nums", color: me.lunch ? BRAND : MUTED }}>{me.lunch ? money(me.lunch) : "Not set"}</b></div>
      {!hasUsdc && faucet}
      {!compact && <div style={{ fontSize: 11.5, color: MUTED, lineHeight: 1.45 }}>{hasUsdc ? "" : "2. "}Lunch money is what lunch may spend on your calls. It stays in your wallet until you make a call, and a call that is handed back gives it back. Your wallet shows $20 more: a cushion only handed-back calls can use.</div>}
      <div style={{ display: "flex", gap: 6 }}>
        {LUNCH.map(n => (
          <button key={n} disabled={!!busy || !hasUsdc} onClick={run("lunch" + n, () => setLunchMoney(n), `Lunch money set to ${money(n)}`)} style={chip(me.lunch === n)}>
            {busy === "lunch" + n ? "…" : "$" + n}
          </button>
        ))}
        {!!me.lunch && <button disabled={!!busy} onClick={run("lunch0", () => setLunchMoney(0), "Lunch money cleared")} style={{ ...chip(false), color: DIM }}>{busy === "lunch0" ? "…" : "Off"}</button>}
      </div>
      {hasUsdc && faucet}
      {!compact && <div style={{ fontSize: 11, color: MUTED, lineHeight: 1.45 }}>Testnet USDC, free to play with. Not real money.</div>}
    </div>
  );
}
