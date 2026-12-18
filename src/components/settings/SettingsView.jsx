import { useState } from "react";
import { CARD, CARD2, BORDER, TEXT, MUTED, RED, SF } from "../../constants/theme";
import { NameCard } from "../social/AccountPanel";
import UsdcPanel from "../wallet/UsdcPanel";
import { isMuted, setMuted } from "../../utils/sfx";
import { short } from "../../contracts/api";

const box = { background: CARD, border: "1px solid " + BORDER, borderRadius: 24, boxShadow: "0 1px 4px rgba(0,0,0,0.05)", padding: 22, marginBottom: 14, fontFamily: SF };
const h = { fontSize: 16, fontWeight: 650, color: TEXT };
const sub = { fontSize: 13.5, color: MUTED, margin: "4px 0 14px", lineHeight: 1.45 };
const black = { padding: "11px 18px", borderRadius: 12, border: "none", background: TEXT, color: "#fff", fontFamily: SF, fontSize: 14, fontWeight: 650, cursor: "pointer" };

/** Your settings as a trader: name, wallet and USDC, lunch money, sound. */
export default function SettingsView({ walletState, mobile, onPublic, onBack }) {
  const { walletInfo, me, setMe, signingIn, hunchSignIn, connect, disconnect } = walletState;
  const [muted, setMutedState] = useState(() => isMuted());
  return (
    <div style={{ maxWidth: 640, margin: "0 auto", padding: mobile ? "20px 16px 90px" : "32px 28px 80px", fontFamily: SF }}>
      {onBack && <button className="nav-item" onClick={onBack} style={{ border: "none", background: "transparent", padding: "6px 0", marginBottom: 8, color: MUTED, fontFamily: SF, fontSize: 13.5, fontWeight: 600, cursor: "pointer" }}>← Profile</button>}
      <h1 style={{ margin: "0 0 18px", fontSize: mobile ? 28 : 34, fontWeight: 800, color: TEXT, letterSpacing: "-0.03em" }}>Settings</h1>
      {!walletInfo && (
        <section style={box}>
          <div style={h}>Log in</div>
          <div style={sub}>Connect a Stellar wallet to set your name and lunch money.</div>
          <button style={black} onClick={connect}>Log in</button>
        </section>
      )}
      {walletInfo && !me && (
        <section style={box}>
          <div style={h}>Sign in to lunch</div>
          <div style={sub}>Your wallet signs a one-time message to prove it's yours. Nothing is spent.</div>
          <button style={{ ...black, opacity: signingIn ? 0.6 : 1 }} disabled={signingIn} onClick={() => hunchSignIn()}>{signingIn ? "Waiting for your wallet…" : "Sign in"}</button>
        </section>
      )}
      {me && <NameCard me={me} setMe={setMe} onPublic={onPublic} />}
      {me && (
        <section style={box}>
          <div style={h}>Wallet and USDC</div>
          <div style={sub}>{walletInfo?.name ? walletInfo.name + ", " : ""}{short(me.address)}. Calls spend testnet USDC from this wallet, up to your lunch money.</div>
          <UsdcPanel me={me} onMe={setMe} />
        </section>
      )}
      <section style={{ ...box, display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={h}>Sound</div>
          <div style={{ ...sub, margin: "3px 0 0" }}>Ticks, fills and wins.</div>
        </div>
        <button role="switch" aria-checked={!muted} aria-label="Sound" onClick={() => { setMuted(!muted); setMutedState(!muted); }}
          style={{ width: 52, height: 30, borderRadius: 999, border: "none", background: muted ? CARD2 : TEXT, position: "relative", cursor: "pointer", transition: "background 0.2s" }}>
          <span style={{ position: "absolute", top: 3, left: muted ? 3 : 25, width: 24, height: 24, borderRadius: 999, background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.2)", transition: "left 0.2s cubic-bezier(0.22,1,0.36,1)" }} />
        </button>
      </section>
      {walletInfo && (
        <button onClick={disconnect} style={{ width: "100%", padding: "13px 0", borderRadius: 16, border: "1px solid " + BORDER, background: CARD, color: RED, fontFamily: SF, fontSize: 14, fontWeight: 650, cursor: "pointer" }}>
          Disconnect wallet
        </button>
      )}
    </div>
  );
}
