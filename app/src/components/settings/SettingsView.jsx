import Knob from "../common/Knob";
import { useState } from "react";
import { BRAND, BSOFT, CARD, CARD2, BORDER, DIM, TEXT, MUTED, RED, SF } from "../../constants/theme";
import { NameCard } from "../social/AccountPanel";
import UsdcPanel from "../wallet/UsdcPanel";
import { isMuted, setMuted } from "../../utils/sfx";
import { setLimit, short, signing } from "../../contracts/api";
import { toast } from "../common/Toast";
import Amount from "../common/Amount";
import Busy from "../common/Busy";
import Reveal from "../common/Reveal";

const box = {
  background: CARD,
  border: "1px solid " + BORDER,
  borderRadius: 24,
  boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
  padding: 22,
  marginBottom: 14,
  fontFamily: SF,
};
const h = { fontSize: 16, fontWeight: 650, color: TEXT };
const sub = { fontSize: 13.5, color: MUTED, margin: "4px 0 14px", lineHeight: 1.45 };
const row = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 14,
  width: "100%",
  minHeight: 62,
  padding: "0 22px",
  border: "none",
  borderTop: "1px solid " + BSOFT,
  background: "none",
  fontFamily: SF,
  fontSize: 16,
  fontWeight: 650,
  color: TEXT,
  textAlign: "left",
};
const arrow = (
  <svg width="8" height="13" viewBox="0 0 7 12" fill="none" aria-hidden="true">
    <path d="M1 1l5 5-5 5" stroke={DIM} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const black = {
  padding: "11px 18px",
  borderRadius: 12,
  border: "none",
  background: BRAND,
  color: "#fff",
  fontFamily: SF,
  fontSize: 14,
  fontWeight: 650,
  cursor: "pointer",
};

/** How much your own bets may lose in a day, whoever gets hold of this browser. The contract holds it to that, and only your wallet changes it. */
function Limit({ me, setMe }) {
  const [open, setOpen] = useState(false),
    [to, setTo] = useState(me.limit),
    [busy, setBusy] = useState("");
  const save = async () => {
    setBusy(signing());
    try {
      setMe(await setLimit(to));
      setOpen(false);
      toast.success(`Daily limit is $${to.toLocaleString("en-US")}`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy("");
    }
  };
  return (
    <section style={box}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={h}>
            Daily limit <span style={{ fontVariantNumeric: "tabular-nums" }}>${me.limit.toLocaleString("en-US")}</span>
          </div>
          <div style={{ ...sub, margin: "3px 0 0" }}>
            The most your own Bitcoin bets can lose in a day. Only you can change it.
          </div>
        </div>
        <button
          aria-expanded={open}
          onClick={() => {
            setTo(me.limit);
            setOpen(v => !v);
          }}
          style={{ ...black, minHeight: 44, background: CARD2, color: TEXT }}
        >
          {open ? "Cancel" : "Change"}
        </button>
      </div>
      <Reveal show={open}>
        <div style={{ paddingTop: 16 }}>
          <Amount
            slim
            all={false}
            label="A day"
            value={to}
            onChange={setTo}
            most={10_000}
            chips={[50, 100, 500, 1000]}
          />
          <button
            onClick={save}
            disabled={!!busy || to === me.limit}
            style={{
              ...black,
              width: "100%",
              minHeight: 50,
              marginTop: 12,
              opacity: !busy && to === me.limit ? 0.6 : 1,
            }}
          >
            {busy ? <Busy>{busy}</Busy> : "Save"}
          </button>
        </div>
      </Reveal>
    </section>
  );
}

/** Your settings as a trader: name, wallet and USDC, daily limit, sound. */
export default function SettingsView({ walletState, mobile, onPublic, onHow, onAgentDocs, onBack }) {
  const { walletInfo, me, setMe, signingIn, hunchSignIn, disconnect } = walletState;
  const [muted, setMutedState] = useState(() => isMuted());
  return (
    <div
      style={{ maxWidth: 640, margin: "0 auto", padding: mobile ? "20px 16px 90px" : "32px 28px 80px", fontFamily: SF }}
    >
      {onBack && (
        <button
          className="nav-item"
          onClick={onBack}
          style={{
            border: "none",
            background: "transparent",
            minHeight: 44,
            padding: "0 4px",
            marginBottom: 2,
            color: MUTED,
            fontFamily: SF,
            fontSize: 13.5,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          ← Profile
        </button>
      )}
      <h1
        style={{
          margin: "0 0 18px",
          fontSize: mobile ? 28 : 34,
          fontWeight: 800,
          color: TEXT,
          letterSpacing: "-0.03em",
        }}
      >
        Settings
      </h1>
      {walletInfo && !me && (
        <section style={box}>
          <div style={h}>Sign in to lunch</div>
          <div style={sub}>Your wallet signs a message. Nothing is spent.</div>
          <button style={{ ...black, opacity: signingIn ? 0.6 : 1 }} disabled={signingIn} onClick={() => hunchSignIn()}>
            {signingIn ? "Waiting for your wallet…" : "Sign in"}
          </button>
        </section>
      )}
      {me && <NameCard me={me} setMe={setMe} onPublic={onPublic} />}
      {me && (
        <section style={box}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 14,
              marginBottom: 14,
            }}
          >
            <div>
              <div style={h}>Wallet and USDC</div>
              <div style={{ ...sub, margin: "4px 0 0" }}>
                {walletInfo?.name ? walletInfo.name + ", " : ""}
                {short(me.address)}
              </div>
            </div>
            <a
              href={`https://stellar.expert/explorer/testnet/account/${me.address}`}
              target="_blank"
              rel="noreferrer"
              style={{
                ...black,
                display: "grid",
                placeItems: "center",
                minHeight: 44,
                padding: "0 18px",
                background: CARD2,
                color: TEXT,
                whiteSpace: "nowrap",
              }}
            >
              See it on Stellar
            </a>
          </div>
          <UsdcPanel me={me} onMe={setMe} out />
        </section>
      )}
      {me?.limit > 0 || me?.lunch > 0 ? <Limit me={me} setMe={setMe} /> : null}
      <section style={{ ...box, padding: 0, overflow: "hidden" }}>
        <div style={{ ...row, borderTop: "none", paddingRight: 16 }}>
          Sound
          <button
            role="switch"
            aria-checked={!muted}
            aria-label="Sound"
            onClick={() => {
              setMuted(!muted);
              setMutedState(!muted);
            }}
            style={{
              display: "grid",
              placeItems: "center",
              width: 52,
              height: 44,
              padding: 0,
              border: "none",
              background: "none",
              cursor: "pointer",
            }}
          >
            <Knob on={!muted} />
          </button>
        </div>
        <button className="soft" onClick={onHow} style={{ ...row, cursor: "pointer" }}>
          How it works{arrow}
        </button>
        <button className="soft" onClick={onAgentDocs} style={{ ...row, cursor: "pointer" }}>
          How agents work{arrow}
        </button>
        {walletInfo && (
          <button className="soft" onClick={disconnect} style={{ ...row, color: RED, cursor: "pointer" }}>
            Log out
          </button>
        )}
      </section>
    </div>
  );
}
