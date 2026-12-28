import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { toast } from "../common/Toast";
import { BRAND, CARD, CARD2, BORDER, TEXT, MUTED, GREEN, RED, SF } from "../../constants/theme";
import { nameCheck, setName } from "../../contracts/api";

const box = {
  background: CARD,
  border: "1px solid " + BORDER,
  borderRadius: 24,
  boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
};
const field = {
  width: "100%",
  padding: "11px 13px",
  borderRadius: 12,
  border: "1px solid " + BORDER,
  background: CARD,
  fontFamily: SF,
  fontSize: 15,
  color: TEXT,
  outline: "none",
};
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
const quiet = {
  padding: "11px 16px",
  borderRadius: 12,
  border: "none",
  background: CARD2,
  color: TEXT,
  fontFamily: SF,
  fontSize: 14,
  fontWeight: 600,
  cursor: "pointer",
};

/** Profile, with a wallet that hasn't signed in to lunch yet. Your name and wallet live in Settings. */
export default function AccountPanel({ walletState }) {
  const { signingIn, hunchSignIn } = walletState;
  return (
    <section style={{ ...box, padding: 22, marginBottom: 14, fontFamily: SF }}>
      <div style={{ fontSize: 16, fontWeight: 650, color: TEXT }}>Sign in to lunch</div>
      <div style={{ fontSize: 14, color: MUTED, margin: "6px 0 14px" }}>
        Your wallet signs a one-time message to prove it is yours. Nothing is sent on-chain and nothing is spent.
      </div>
      <button style={{ ...black, opacity: signingIn ? 0.6 : 1 }} disabled={signingIn} onClick={() => hunchSignIn()}>
        {signingIn ? "Waiting for your wallet…" : "Sign in"}
      </button>
    </section>
  );
}

export function NameCard({ me, setMe, onPublic }) {
  const [draft, setDraft] = useState(me.name ?? "");
  const [check, setCheck] = useState(null);
  const [saving, setSaving] = useState(false);
  const value = draft.trim().toLowerCase();
  const changed = value !== (me.name ?? "");

  useEffect(() => {
    if (!value || !changed) {
      setCheck(null);
      return;
    }
    let alive = true;
    const id = setTimeout(
      () =>
        nameCheck(value)
          .then(r => alive && setCheck(r))
          .catch(e => alive && setCheck({ available: false, reason: e.message })),
      300,
    );
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [value, changed]);

  async function save(name) {
    setSaving(true);
    try {
      const next = await setName(name);
      setMe(next);
      setDraft(next.name ?? "");
      toast.success(next.name ? "You are @" + next.name : "Name removed");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <motion.section initial={false} style={{ ...box, padding: 22, marginBottom: 14, fontFamily: SF }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
        <div style={{ fontSize: 16, fontWeight: 650, color: TEXT }}>Your name</div>
        <div style={{ fontSize: 13, color: MUTED, fontVariantNumeric: "tabular-nums" }}>
          {me.rank ? "Rank " + me.rank : ""}
        </div>
      </div>
      <div style={{ fontSize: 13.5, color: MUTED, margin: "4px 0 14px" }}>
        Optional. Without one, other traders see your wallet address.
      </div>
      <form
        onSubmit={e => {
          e.preventDefault();
          if (changed && (check?.available || !value)) save(value || null);
        }}
        style={{ display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}
      >
        <div style={{ flex: "1 1 220px", position: "relative" }}>
          <span style={{ position: "absolute", left: 13, top: 11, fontSize: 15, color: MUTED, fontFamily: SF }}>@</span>
          <input
            aria-label="Username"
            value={draft}
            maxLength={20}
            spellCheck={false}
            autoCapitalize="none"
            placeholder="yourname"
            onChange={e => setDraft(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
            style={{ ...field, paddingLeft: 30 }}
          />
          <div
            aria-live="polite"
            style={{
              minHeight: 18,
              fontSize: 12.5,
              marginTop: 6,
              color: check ? (check.available ? GREEN : RED) : MUTED,
            }}
          >
            {check
              ? check.available
                ? "@" + value + " is available"
                : check.reason
              : "3 to 20 characters: a to z, 0 to 9 and _"}
          </div>
        </div>
        <button
          type="submit"
          disabled={saving || !changed || (value && !check?.available)}
          style={{ ...black, opacity: saving || !changed || (value && !check?.available) ? 0.35 : 1 }}
        >
          {value || !me.name ? "Save" : "Remove name"}
        </button>
        <button type="button" style={quiet} onClick={onPublic}>
          Public profile
        </button>
      </form>
    </motion.section>
  );
}
