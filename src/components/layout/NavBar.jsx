import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { BG, CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, DIM, GREEN, BLUE, BRAND, SF, BRAND_TINT } from '../../constants/theme';
import { Logo } from '../common/Wordmark';
import { ASSET_LOGO } from '../../constants/config';
import { haptic } from '../../utils';
import { isMuted, setMuted } from '../../utils/sfx';
import WalletMenu from '../wallet/WalletMenu';

/**
 * Top navigation bar — desktop + mobile variants.
 * Handles view switching, wallet button, hamburger menu, sound toggle, and how-it-works.
 */
export default function NavBar({
  activeView, setActiveView, mobile, narrow,
  wallet, me, onMe, onConnect, onDisconnect,
  onOpenOnboarding, marketsReset, setMarketsReset,
}) {
  const [sfxMuted, setSfxMuted]       = useState(() => isMuted());
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);
  const [hamburgerOpen, setHamburgerOpen]   = useState(false);

  useEffect(() => {
    if (!hamburgerOpen) return;
    const k = e => { if (e.key === "Escape") setHamburgerOpen(false); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [hamburgerOpen]);

  const toggleMute = () => {
    const next = !sfxMuted;
    setSfxMuted(next);
    setMuted(next);
  };

  const navigate = v => {
    haptic.select();
    if (v === "markets" && activeView === "markets") setMarketsReset(k => k + 1);
    setActiveView(v);
    window.scrollTo(0, 0);
  };

  return (
    <>
      <nav style={{
        height: 52, display: "flex", alignItems: "center",
        padding: "0 clamp(14px,4vw,28px)",
        borderBottom: "1px solid " + BORDER,
        background: "rgba(255,255,255,0.94)",
        backdropFilter: "blur(18px)",
        position: "sticky", top: 0, zIndex: 200,
      }}>
        {/* Logo */}
        <button className="nav-item" aria-label="lunch home" onClick={() => { haptic.select(); setActiveView("home"); window.scrollTo(0, 0); }}
          style={{ border: "none", background: "transparent", padding: 0, flexShrink: 0, display: "flex", alignItems: "center" }}>
          <Logo height={18} />
        </button>

        {/* Desktop: centered nav links */}
        {!mobile && (
          <div style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", display: "flex", alignItems: "center", gap: 6 }}>
            {[
              { v: "market", label: "Trade" },
              { v: "markets", label: "Markets" },
              { v: "explore", label: "Explore" },
              { v: "agents", label: "Agents" },
              { v: "profile", label: "Profile" },
            ].map(({ v, label }) => {
              const isActive = v === "market" ? activeView === "market" : activeView === v;
              return (
                <button key={v} className="nav-item" onClick={() => navigate(v)} style={{
                  padding: narrow ? "6px 12px" : "6px 18px", borderRadius: 8, border: "none",
                  background: isActive ? CARD2 : "transparent",
                  color: isActive ? TEXT : MUTED,
                  fontSize: 14, fontWeight: 600,
                  cursor: "pointer", fontFamily: SF, letterSpacing: "-0.01em",
                  transition: "background 0.15s, color 0.15s", whiteSpace: "nowrap",
                }}>
                  {label}
                </button>
              );
            })}
          </div>
        )}

        <div style={{ flex: 1 }} />

        {/* How it Works + Sound toggle (desktop only) */}
        {!mobile && (
          <>
            <button className="nav-item" onClick={() => { haptic.select(); onOpenOnboarding(); }} title="How it Works" style={{
              display: "flex", alignItems: "center", justifyContent: narrow ? "center" : "flex-start",
              gap: 5, padding: narrow ? "6px" : "6px 12px",
              width: narrow ? 32 : undefined, height: narrow ? 32 : undefined,
              borderRadius: 8, border: "none", background: "transparent",
              color: MUTED, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: SF,
              marginRight: 2, transition: "color 0.12s", whiteSpace: "nowrap", flexShrink: 0,
            }}
            onMouseEnter={e => e.currentTarget.style.color = TEXT}
            onMouseLeave={e => e.currentTarget.style.color = MUTED}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
              {!narrow && "How it Works"}
            </button>
            <button className="nav-item" onClick={toggleMute} title={sfxMuted ? "Sound off" : "Sound on"} style={{
              display: "flex", alignItems: "center", justifyContent: "center",
              width: 32, height: 32, borderRadius: 8, border: "none", background: "transparent",
              color: sfxMuted ? MUTED : TEXT, cursor: "pointer", transition: "color 0.12s",
              marginRight: 8, flexShrink: 0,
            }}
            onMouseEnter={e => e.currentTarget.style.color = TEXT}
            onMouseLeave={e => e.currentTarget.style.color = sfxMuted ? MUTED : TEXT}>
              {sfxMuted ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
              )}
            </button>
          </>
        )}

        {/* Wallet button */}
        {wallet ? (
          <div style={{ position: "relative" }}>
            <button className="nav-item" onClick={() => setWalletMenuOpen(v => !v)} style={{
              display: "flex", alignItems: "center", gap: 7, padding: "6px 12px",
              borderRadius: 999, border: "1px solid " + BORDER, background: CARD2,
              color: TEXT, fontSize: 12, fontWeight: 500, cursor: "pointer",
              maxWidth: "48vw", overflow: "hidden", fontFamily: SF,
            }}>
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: GREEN, flexShrink: 0 }} />
              <span title={wallet} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", letterSpacing: "-0.01em", maxWidth: "22vw" }}>{wallet}</span>
              <svg width="10" height="6" viewBox="0 0 10 6" fill="none" style={{ flexShrink: 0, marginLeft: 2 }}><path d="M1 1L5 5L9 1" stroke={DIM} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </button>
            {walletMenuOpen && (
              <WalletMenu
                wallet={wallet} me={me} onMe={onMe}
                onDisconnect={() => { onDisconnect(); setWalletMenuOpen(false); }}
                onClose={() => setWalletMenuOpen(false)}
              />
            )}
          </div>
        ) : (
          <button className="nav-item" onClick={onConnect} style={{
            padding: "7px 18px", borderRadius: 999, border: "1px solid rgba(36,92,60,0.16)",
            background: BRAND_TINT, color: BRAND, fontSize: 13, fontWeight: 700,
            cursor: "pointer", whiteSpace: "nowrap", fontFamily: SF, letterSpacing: "-0.01em",
          }}>
            Log in
          </button>
        )}

        {/* Mobile: Hamburger */}
        {mobile && (
          <div style={{ marginLeft: 10 }}>
            <button onClick={() => setHamburgerOpen(v => !v)} style={{
              width: 36, height: 36, borderRadius: 8, border: "none", background: "transparent",
              display: "flex", flexDirection: "column", alignItems: "center",
              justifyContent: "center", gap: 4, cursor: "pointer", flexShrink: 0,
            }}>
              {[0, 1, 2].map(i => (
                <span key={i} style={{
                  width: 15, height: 1.8, borderRadius: 1, background: MUTED, display: "block",
                  transition: "transform 0.18s ease, opacity 0.18s ease",
                  transform: hamburgerOpen && i === 0 ? "translateY(5.8px) rotate(45deg)" :
                            hamburgerOpen && i === 2 ? "translateY(-5.8px) rotate(-45deg)" : "none",
                  opacity: hamburgerOpen && i === 1 ? 0 : 1,
                }} />
              ))}
            </button>
          </div>
        )}
      </nav>

      {/* Mobile menu: drops from under the bar, the bar itself stays clear */}
      <AnimatePresence>
        {mobile && hamburgerOpen && (
          <>
            <motion.div key="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
              onClick={() => setHamburgerOpen(false)}
              style={{ position: "fixed", top: 52, left: 0, right: 0, bottom: 0, zIndex: 298, background: "rgba(0,0,0,0.18)" }} />
            <motion.div key="menu" role="menu"
              initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.14 } }}
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
              style={{ position: "fixed", top: 52, left: 0, right: 0, zIndex: 299, background: CARD, borderBottom: "1px solid " + BORDER,
                borderRadius: "0 0 22px 22px", boxShadow: "0 16px 40px rgba(0,0,0,0.10)", padding: "10px 12px 14px", fontFamily: SF }}>
              {[
                { v: "market", label: "Trade", icon: <img src={ASSET_LOGO} style={{ width: 22, height: 22, borderRadius: "50%" }} alt="" /> },
                { v: "markets", label: "Markets", icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /></svg> },
                { v: "explore", label: "Explore", icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></svg> },
                { v: "agents", label: "Agents", icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4"/><circle cx="12" cy="3" r="1"/><circle cx="9" cy="14" r="1.2"/><circle cx="15" cy="14" r="1.2"/></svg> },
                { v: "profile", label: "Profile", icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" /></svg> },
              ].map(({ v, label, icon }, i) => {
                const on = activeView === v;
                return (
                  <motion.button key={v} role="menuitem" className="nav-item" onClick={() => { navigate(v); setHamburgerOpen(false); }}
                    initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 + i * 0.035, type: "spring", stiffness: 500, damping: 34 }}
                    style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "13px 14px", borderRadius: 14, border: "none",
                      background: on ? CARD2 : "transparent", color: TEXT, fontFamily: SF, fontSize: 16, fontWeight: on ? 650 : 500, letterSpacing: "-0.01em", marginBottom: 2 }}>
                    <span style={{ width: 24, display: "flex", justifyContent: "center", color: on ? TEXT : MUTED }}>{icon}</span>
                    <span style={{ flex: 1, textAlign: "left" }}>{label}</span>
                    {on && <span style={{ width: 7, height: 7, borderRadius: "50%", background: BRAND }} />}
                  </motion.button>
                );
              })}
              <div style={{ height: 1, background: BORDER, margin: "8px 14px" }} />
              <motion.button role="menuitem" className="nav-item" onClick={() => { haptic.select(); onOpenOnboarding(); setHamburgerOpen(false); }}
                initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14, type: "spring", stiffness: 500, damping: 34 }}
                style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "13px 14px", borderRadius: 14, border: "none", background: "transparent", color: TEXT, fontFamily: SF, fontSize: 16, fontWeight: 500, letterSpacing: "-0.01em" }}>
                <span style={{ width: 24, display: "flex", justifyContent: "center", color: MUTED }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
                </span>
                <span style={{ flex: 1, textAlign: "left" }}>How it works</span>
              </motion.button>
              <motion.button role="menuitemcheckbox" aria-checked={!sfxMuted} className="nav-item" onClick={toggleMute}
                initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.175, type: "spring", stiffness: 500, damping: 34 }}
                style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "13px 14px", borderRadius: 14, border: "none", background: "transparent", color: TEXT, fontFamily: SF, fontSize: 16, fontWeight: 500, letterSpacing: "-0.01em" }}>
                <span style={{ width: 24, display: "flex", justifyContent: "center", color: MUTED }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />{sfxMuted ? <><line x1="23" y1="9" x2="17" y2="15" /><line x1="17" y1="9" x2="23" y2="15" /></> : <><path d="M19.07 4.93a10 10 0 0 1 0 14.14" /><path d="M15.54 8.46a5 5 0 0 1 0 7.07" /></>}</svg>
                </span>
                <span style={{ flex: 1, textAlign: "left" }}>Sound</span>
                <span aria-hidden style={{ position: "relative", width: 42, height: 26, borderRadius: 13, background: sfxMuted ? CARD2 : TEXT, transition: "background 0.2s" }}>
                  <motion.span animate={{ x: sfxMuted ? 3 : 19 }} transition={{ type: "spring", stiffness: 600, damping: 32 }}
                    style={{ position: "absolute", top: 3, left: 0, width: 20, height: 20, borderRadius: "50%", background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }} />
                </span>
              </motion.button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
