import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CARD, CARD2, CARD3, BSOFT, TEXT, MUTED, GREEN, SF } from '../../constants/theme';
import { listWallets } from '../../contracts/wallet';

/** Wallet picker in the app's modal style: centered card on desktop, bottom sheet on phones. */
export default function WalletPicker({ onClose, onPick, mobile }) {
  const [wallets, setWallets] = useState(null);
  const [busy, setBusy] = useState(null);
  const still = useReducedMotion();
  // Ease out on the way in, ease in on the way out; the sheet rises on phones, the card settles on desktop.
  const OUT = [0.22, 1, 0.36, 1], IN = [0.55, 0, 0.75, 0.06];
  const card = still ? {} : mobile
    ? { initial: { y: "100%" }, animate: { y: 0, transition: { duration: 0.42, ease: OUT } }, exit: { y: "100%", transition: { duration: 0.26, ease: IN } } }
    : { initial: { opacity: 0, y: 14, scale: 0.97 }, animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.34, ease: OUT } },
        exit: { opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.18, ease: IN } } };
  const row = i => still ? {} : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0, transition: { delay: 0.08 + Math.min(i, 8) * 0.035, duration: 0.3, ease: OUT } } };

  useEffect(() => { listWallets().then(setWallets).catch(() => setWallets([])); }, []);
  useEffect(() => {
    const k = e => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);

  async function choose(w) {
    if (!w.ready) return window.open(w.url, "_blank", "noopener,noreferrer");
    if (busy) return;
    setBusy(w.id);
    try { await onPick(w); } finally { setBusy(null); }
  }

  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Log in" onClick={onClose}
      initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.26, ease: "easeOut" } }}
      exit={{ opacity: 0, transition: { duration: 0.22, ease: "easeIn" } }} style={{
      position: "fixed", inset: 0, zIndex: 800, display: "flex",
      alignItems: mobile ? "flex-end" : "center", justifyContent: "center",
      background: "rgba(0,0,0,0.38)", fontFamily: SF,
    }}>
      <motion.div {...card} onClick={e => e.stopPropagation()} style={{
        background: CARD, width: mobile ? "100%" : "min(420px,92vw)", maxHeight: mobile ? "82vh" : "min(640px,86vh)",
        borderRadius: mobile ? "22px 22px 0 0" : 22, display: "flex", flexDirection: "column",
        boxShadow: "0 24px 64px rgba(0,0,0,0.14),0 4px 16px rgba(0,0,0,0.08)", overflow: "hidden",
      }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "22px 22px 14px" }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800, color: TEXT, letterSpacing: "-0.02em" }}>Log in</div>
            <div style={{ fontSize: 13, color: MUTED, marginTop: 3 }}>Stellar testnet. No real funds.</div>
          </div>
          <button className="nav-item" onClick={onClose} aria-label="Close" style={{
            marginLeft: "auto", width: 28, height: 28, borderRadius: "50%", border: "none", flexShrink: 0,
            background: CARD2, color: MUTED, display: "flex", alignItems: "center", justifyContent: "center",
          }}
          onMouseEnter={e => e.currentTarget.style.background = CARD3}
          onMouseLeave={e => e.currentTarget.style.background = CARD2}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
          </button>
        </div>

        <div style={{ overflowY: "auto", padding: "0 12px 16px", paddingBottom: mobile ? 28 : 16 }}>
          {wallets == null ? (
            [0, 1, 2, 3].map(i => (
              <div key={i} aria-hidden style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 10px" }}>
                <div className="skel" style={{ width: 36, height: 36, borderRadius: 10 }} />
                <div className="skel" style={{ width: 90 + (i % 2) * 30, height: 14 }} />
              </div>
            ))
          ) : wallets.map((w, i) => (
            <motion.button {...row(i)} key={w.id} className="nav-item" onClick={() => choose(w)} disabled={!!busy && busy !== w.id} style={{
              width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "10px 10px",
              border: "none", borderTop: i && wallets[i - 1].ready && !w.ready ? "1px solid " + BSOFT : "none",
              background: "transparent", borderRadius: 12, textAlign: "left", fontFamily: SF,
              opacity: busy && busy !== w.id ? 0.5 : 1, transition: "background 0.1s",
            }}
            onMouseEnter={e => e.currentTarget.style.background = CARD2}
            onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
              <img src={w.icon} alt="" width={32} height={32} loading="lazy" style={{ width: 32, height: 32, borderRadius: 9, objectFit: "contain", flexShrink: 0 }} />
              <span style={{ fontSize: 14, fontWeight: 700, color: TEXT, letterSpacing: "-0.01em" }}>{w.name}</span>
              <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 600, color: w.ready ? GREEN : MUTED, whiteSpace: "nowrap" }}>
                {busy === w.id ? "Connecting…" : w.ready ? "Detected" : "Install ↗"}
              </span>
            </motion.button>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}
