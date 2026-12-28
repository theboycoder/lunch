import { useState } from "react";
import { toast } from "../common/Toast";
import { BRAND, BRAND_TINT, CARD2, SF, TEXT } from "../../constants/theme";
import { freeIn, getMe, getTestUsdc, setLunchMoney, signing } from "../../contracts/api";
import Busy, { Usdc } from "../common/Busy";
import { money } from "../social/CallRow";
import { cashIn } from "../common/Stamp";

/** Your testnet USDC: one balance for everything, and 1,000 a day. button: only the way to get more, for where the balance already shows. out: also a way to take back what the rounds still hold, which only Settings needs: lunch moves it by itself when you trade. */
export default function UsdcPanel({ me, onMe, compact = false, out = false, button = false }) {
  const [busy, setBusy] = useState("");
  if (!me) return null;
  const run = (key, work, done) => async () => {
    setBusy(key);
    try {
      const result = await work();
      onMe(await getMe());
      const say = done(result);
      if (say) toast.success(say);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy("");
    }
  };
  const total = me.cash ?? 0,
    free = me.lunch ?? 0,
    plain = {
      minHeight: 46,
      padding: "0 16px",
      marginTop: 8,
      border: "none",
      borderRadius: 999,
      background: BRAND_TINT,
      color: BRAND,
      fontSize: 14.5,
      fontWeight: 650,
      fontFamily: SF,
      cursor: busy ? "wait" : "pointer",
      whiteSpace: "nowrap",
    };
  const wait = freeIn(me),
    row = {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      width: "100%",
      minHeight: 36,
      padding: 0,
      border: "none",
      background: "none",
      fontFamily: SF,
      fontSize: 15,
      color: TEXT,
    };
  const claim = run("claim", getTestUsdc, c => cashIn(c.amount));
  if (button && wait && total >= 1) return null;
  return (
    <div
      style={{
        display: "grid",
        gap: 6,
        marginTop: button ? 12 : 0,
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {!compact && !button && (
        <div style={row}>
          <span style={{ fontWeight: 600 }}>Cash</span>
          <b style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Usdc size={17} />
            {money(total)}
          </b>
        </div>
      )}
      {wait ? (
        (total < 1 || compact) && (
          <div
            style={{
              padding: "14px 16px",
              borderRadius: 16,
              background: CARD2,
              fontSize: 15,
              fontWeight: 600,
              color: TEXT,
              textAlign: "center",
            }}
          >
            Your next 1,000 testnet USDC is free {wait}
          </div>
        )
      ) : total < 1 || compact || button ? (
        <button
          disabled={!!busy}
          onClick={claim}
          style={{
            minHeight: 52,
            borderRadius: 999,
            border: "none",
            background: BRAND,
            color: "#fff",
            fontSize: 15.5,
            fontWeight: 700,
            fontFamily: SF,
            cursor: busy ? "wait" : "pointer",
          }}
        >
          {busy === "claim" ? <Busy>Adding 1,000 testnet USDC</Busy> : "Add 1,000 testnet USDC"}
        </button>
      ) : (
        <button disabled={!!busy} onClick={claim} style={plain}>
          {busy === "claim" ? <Busy>Adding 1,000 testnet USDC</Busy> : "Add 1,000 USDC"}
        </button>
      )}
      {out && free >= 0.01 && (
        <button
          disabled={!!busy}
          onClick={run(
            "out",
            () => setLunchMoney(0),
            () => "Sent to your wallet",
          )}
          style={{ ...plain, background: CARD2, color: TEXT, marginTop: 2 }}
        >
          {busy === "out" ? <Busy>{signing()}</Busy> : `Withdraw ${money(free)} from rounds`}
        </button>
      )}
    </div>
  );
}
