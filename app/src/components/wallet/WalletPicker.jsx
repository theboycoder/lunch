import CloseBtn from "../layout/CloseBtn";
import { RISE } from "../layout/Pop";
import { useEffect, useState } from "react";
import { motion, useIsPresent, useReducedMotion } from "motion/react";
import { CARD, CARD2, BSOFT, TEXT, MUTED, GREEN, BRAND, BRAND_TINT, SF } from "../../constants/theme";
import { GUEST_WALLET, listWallets, PASSKEY_WALLET } from "../../contracts/wallet";
import { canPasskey, knowsPasskey } from "../../contracts/passkey";
import Busy, { Usdc } from "../common/Busy";
import { useBack } from "../../utils/route";

const big = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 10,
  width: "100%",
  minHeight: 56,
  border: "none",
  borderRadius: 999,
  fontFamily: SF,
  fontSize: 17,
  fontWeight: 700,
  cursor: "pointer",
};
const Print = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M5 9.5A7.4 7.4 0 0 1 12 4.500a7.400 7.400 0 0 1 7.400 7.400c0 1.600-.1 3-.4 4.400M8.200 19.200c.6-1.700.9-3.800.9-7.200a2.900 2.900 0 0 1 5.800 0c0 3.200-.3 5.700-1 7.900M12 12c0 3.500-.3 5.900-1.100 8.300M5 13.300c0 1.400-.1 2.400-.4 3.500" />
  </svg>
);

/** Wallet picker in the app's modal style: centered card on desktop, bottom sheet on phones. */
export default function WalletPicker({ onClose, onPick, mobile }) {
  useBack(useIsPresent(), onClose);
  const [wallets, setWallets] = useState(null);
  const [busy, setBusy] = useState(null);
  const [pass, setPass] = useState(null),
    [known] = useState(knowsPasskey); // null while the browser says whether it can
  useEffect(() => {
    canPasskey().then(setPass, () => setPass(false));
  }, []);
  const still = useReducedMotion();
  // It rises solid from the bottom on both, and leaves the same way.
  const OUT = [0.22, 1, 0.36, 1],
    GLIDE = [0.65, 0, 0.35, 1];
  const card = still
    ? {}
    : mobile
      ? {
          initial: { transform: "translateY(100%)" },
          animate: { transform: "translateY(0%)", transition: { duration: 0.42, ease: OUT } },
          exit: { transform: "translateY(100%)", transition: { duration: 0.36, ease: GLIDE } },
        }
      : RISE;

  useEffect(() => {
    listWallets()
      .then(setWallets)
      .catch(() => setWallets([]));
  }, []);
  useEffect(() => {
    const k = e => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);

  async function choose(w, as = w.id) {
    if (!w.ready) return window.open(w.url, "_blank", "noopener,noreferrer");
    if (busy) return;
    setBusy(as);
    try {
      await onPick(w);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Log in"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 800,
        display: "flex",
        alignItems: mobile ? "flex-end" : "center",
        justifyContent: "center",
        fontFamily: SF,
      }}
    >
      {/* The dark behind fades on its own: with the sheet inside it, the sheet vanished before it could slide away. */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3, ease: GLIDE }}
        style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.38)" }}
      />
      <motion.div
        {...card}
        onClick={e => e.stopPropagation()}
        style={{
          position: "relative",
          background: CARD,
          width: mobile ? "100%" : "min(420px,92vw)",
          maxHeight: mobile ? "82vh" : "min(640px,86vh)",
          borderRadius: mobile ? "22px 22px 0 0" : 22,
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 24px 64px rgba(0,0,0,0.14),0 4px 16px rgba(0,0,0,0.08)",
          overflow: "hidden",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "20px 22px 14px" }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800, color: TEXT, letterSpacing: "-0.02em" }}>Log in</div>
          </div>
          <CloseBtn onClose={onClose} style={{ margin: "0 -8px 0 auto" }} />
        </div>

        <div style={{ padding: "2px 22px 16px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 16,
              fontSize: 16,
              fontWeight: 600,
              color: TEXT,
            }}
          >
            <Usdc size={20} />
            Start with 1,000 testnet USDC
          </div>
          {pass && (
            <button
              onClick={() => choose({ ...PASSKEY_WALLET, ready: true, make: !known }, "pass")}
              disabled={!!busy}
              style={{ ...big, background: BRAND, color: "#fff", opacity: busy && busy !== "pass" ? 0.5 : 1 }}
            >
              {busy === "pass" ? (
                <Busy>Waiting for your passkey</Busy>
              ) : (
                <>
                  <Print />
                  {known ? "Log in with your passkey" : "Create a passkey"}
                </>
              )}
            </button>
          )}
          <button
            onClick={() => choose({ ...GUEST_WALLET, ready: true }, "guest")}
            disabled={!!busy}
            style={{
              ...big,
              marginTop: pass ? 10 : 0,
              background: pass ? BRAND_TINT : BRAND,
              color: pass ? BRAND : "#fff",
              opacity: busy && busy !== "guest" ? 0.5 : 1,
            }}
          >
            {busy === "guest" ? <Busy>Making your account</Busy> : pass ? "Play without a passkey" : "Play now"}
          </button>
          {pass && (
            <button
              onClick={() => choose({ ...PASSKEY_WALLET, ready: true, make: known }, "other")}
              disabled={!!busy}
              style={{
                width: "100%",
                minHeight: 44,
                marginTop: 4,
                border: "none",
                background: "none",
                fontFamily: SF,
                fontSize: 15,
                fontWeight: 600,
                color: MUTED,
                cursor: "pointer",
              }}
            >
              {busy === "other" ? (
                <Busy>Waiting for your passkey</Busy>
              ) : known ? (
                "Create a new passkey"
              ) : (
                "I already have a passkey"
              )}
            </button>
          )}
          <div style={{ fontSize: 14, color: MUTED, marginTop: 18 }}>Or use a Stellar wallet, set to testnet</div>
        </div>
        <div style={{ overflowY: "auto", padding: "0 12px 16px", paddingBottom: mobile ? 28 : 16 }}>
          {wallets == null
            ? Array.from({ length: 9 }, (_, i) => (
                <div
                  key={i}
                  aria-hidden
                  style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 10px" }}
                >
                  <div className="skel" style={{ width: 32, height: 32, borderRadius: 9 }} />
                  <div className="skel" style={{ width: 90 + (i % 2) * 30, height: 14 }} />
                </div>
              ))
            : wallets.map((w, i) => (
                <button
                  key={w.id}
                  className="nav-item"
                  onClick={() => choose(w)}
                  disabled={!!busy && busy !== w.id}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "10px 10px",
                    border: "none",
                    borderTop: i && wallets[i - 1].ready && !w.ready ? "1px solid " + BSOFT : "none",
                    background: "transparent",
                    borderRadius: 12,
                    textAlign: "left",
                    fontFamily: SF,
                    opacity: busy && busy !== w.id ? 0.5 : 1,
                    transition: "background 0.1s",
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = CARD2)}
                  onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                >
                  <img
                    src={w.icon}
                    alt=""
                    width={32}
                    height={32}
                    loading="lazy"
                    style={{ width: 32, height: 32, borderRadius: 9, objectFit: "contain", flexShrink: 0 }}
                  />
                  <span style={{ fontSize: 14, fontWeight: 700, color: TEXT, letterSpacing: "-0.01em" }}>
                    {w.id === "varial" ? "Varial (was Freighter)" : w.name}
                  </span>
                  <span
                    style={{
                      marginLeft: "auto",
                      fontSize: 12,
                      fontWeight: 600,
                      color: w.ready ? GREEN : MUTED,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {busy === w.id ? <Busy>Connecting</Busy> : w.ready ? "Detected" : "Install ↗"}
                  </span>
                </button>
              ))}
        </div>
      </motion.div>
    </div>
  );
}
