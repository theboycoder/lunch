import useWide from "../../hooks/useWide";
import { useState, useRef } from "react";
import { AnimatePresence } from "motion/react";
import { CARD2, BORDER, TEXT, MUTED, DIM, GREEN, BRAND, SF, BRAND_TINT } from "../../constants/theme";
import { Logo } from "../common/Wordmark";
import { SOON } from "../../constants/config";
import { haptic } from "../../utils";
import { isMuted, setMuted } from "../../utils/sfx";
import WalletMenu from "../wallet/WalletMenu";
import { money } from "../social/CallRow";
import Busy, { Usdc } from "../common/Busy";
import { Live } from "../perps/live";
import { UNDER } from "./Tabs";

const Soon = () => (
  <span
    style={{
      marginLeft: 6,
      padding: "2px 7px",
      borderRadius: 999,
      background: BRAND_TINT,
      color: BRAND,
      fontSize: 10.5,
      fontWeight: 700,
      verticalAlign: "1px",
    }}
  >
    Soon
  </span>
);

/**
 * Top navigation bar — desktop + mobile variants.
 * Wallet button, sound toggle and how-it-works, and on a desktop the pages. A phone has those along the bottom (Tabs.jsx).
 */
export default function NavBar({
  activeView,
  setActiveView,
  mobile,
  narrow,
  tight,
  wallet,
  me,
  onMe,
  onConnect,
  onDisconnect,
  step,
  open,
  feed,
  closed,
  dock,
  onOpenOnboarding,
  onMove,
  onPack,
  marketsReset,
  setMarketsReset,
}) {
  const roomy = useWide(600),
    wide = useWide(690),
    big = useWide(1500),
    mid = useWide(1000),
    room = useWide(860),
    running = open.count > 0 && !step && !dock;
  const packWords = tight || (running && !mid) || !room ? null : "Daily Pack"; // only its picture when there is no room beside the pages
  const [sfxMuted, setSfxMuted] = useState(() => isMuted());
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);

  const fresh = useRef(false);
  if (step) fresh.current = true; // just logged in: the balance counts up from nothing

  const toggleMute = () => {
    const next = !sfxMuted;
    setSfxMuted(next);
    setMuted(next);
  };

  const navigate = v => {
    haptic.select();
    if (v === "markets" && activeView === "markets") setMarketsReset(k => k + 1);
    if (v === activeView) window.scrollTo(0, 0);
    else setActiveView(v);
  };

  return (
    <>
      <nav
        className="menu"
        style={{
          height: 52,
          display: "flex",
          alignItems: "center",
          padding: tight ? "0 12px" : "0 clamp(14px,4vw,28px)",
          borderBottom: "1px solid " + BORDER,
          background: "rgba(255,255,255,0.97)",
          position: "sticky",
          top: 0,
          zIndex: 200,
        }}
      >
        {/* Logo. The two outer groups share the leftover space, so the links sit in the middle and never run into them. */}
        <div style={{ flex: tight ? "0 0 auto" : "1 1 0", display: "flex" }}>
          <button
            className="nav-item"
            aria-label="lunch home"
            onClick={() => {
              navigate("home");
            }}
            style={{
              border: "none",
              background: "transparent",
              padding: 0,
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
            }}
          >
            <Logo height={18} />
          </button>
        </div>

        {/* Desktop: centered nav links */}
        {!mobile && (
          <div
            className="hush"
            style={{
              display: "flex",
              alignItems: "center",
              gap: narrow ? 0 : 6,
              ...(tight
                ? { flex: "1 1 0", minWidth: 0, justifyContent: "safe center", overflowX: "auto", padding: "0 2px" }
                : { flexShrink: 0, padding: "0 10px" }),
            }}
          >
            {[
              { v: "home", label: "Home" },
              { v: "markets", label: "Markets" },
              { v: "explore", label: "Explore" },
              { v: "agents", label: "Agents" },
              { v: "profile", label: "Profile" },
            ].map(({ v, label }) => {
              const isActive = v === (UNDER[activeView] ?? activeView);
              return (
                <button
                  key={v}
                  className="nav-item"
                  onClick={() => navigate(v)}
                  style={{
                    padding: tight ? "6px clamp(4px,calc((100vw - 500px) / 16),10px)" : narrow ? "6px 9px" : "6px 18px",
                    borderRadius: 8,
                    flexShrink: 0,
                    border: "none",
                    background: isActive ? CARD2 : "transparent",
                    color: isActive ? TEXT : MUTED,
                    fontSize: tight ? 13.5 : 14,
                    fontWeight: 600,
                    cursor: "pointer",
                    fontFamily: SF,
                    letterSpacing: "-0.01em",
                    transition: "background 0.15s, color 0.15s",
                    whiteSpace: "nowrap",
                  }}
                >
                  {label}
                  {SOON[v] && !tight && <Soon />}
                </button>
              );
            })}
          </div>
        )}

        <div
          style={{
            flex: tight ? "0 0 auto" : "1 1 0",
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
          }}
        >
          {/* How it Works and Sound. In a small desktop window they're in Settings, and How it Works stays until you log in. */}
          {!mobile && (!tight || !wallet || wide) && (
            <>
              {(!onPack || big) && (
                <button
                  className="nav-item"
                  onClick={() => {
                    haptic.select();
                    onOpenOnboarding();
                  }}
                  title="How it Works"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: narrow ? "center" : "flex-start",
                    gap: 5,
                    padding: narrow ? "6px" : "6px 12px",
                    width: narrow ? 32 : undefined,
                    height: narrow ? 32 : undefined,
                    borderRadius: 8,
                    border: "none",
                    background: "transparent",
                    color: MUTED,
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                    fontFamily: SF,
                    marginRight: 2,
                    transition: "color 0.12s",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                  onMouseEnter={e => (e.currentTarget.style.color = TEXT)}
                  onMouseLeave={e => (e.currentTarget.style.color = MUTED)}
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                  {!narrow && "How it Works"}
                </button>
              )}
              {!tight && (!onPack || big) && (
                <button
                  className="nav-item"
                  onClick={toggleMute}
                  title={sfxMuted ? "Sound off" : "Sound on"}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    border: "none",
                    background: "transparent",
                    color: sfxMuted ? MUTED : TEXT,
                    cursor: "pointer",
                    transition: "color 0.12s",
                    marginRight: 8,
                    flexShrink: 0,
                  }}
                  onMouseEnter={e => (e.currentTarget.style.color = TEXT)}
                  onMouseLeave={e => (e.currentTarget.style.color = sfxMuted ? MUTED : TEXT)}
                >
                  {sfxMuted ? (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                      <line x1="23" y1="9" x2="17" y2="15" />
                      <line x1="17" y1="9" x2="23" y2="15" />
                    </svg>
                  ) : (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    </svg>
                  )}
                </button>
              )}
            </>
          )}

          {/* Today's free pack, from any page, until it's opened. onPack: only while it waits, and never on a phone. */}
          {onPack && !step && (
            <button
              className="nav-item"
              onClick={() => {
                haptic.light();
                onPack();
              }}
              aria-label="Daily Pack. Open it"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                height: 40,
                marginRight: tight ? 6 : 8,
                padding: packWords ? "0 16px 0 12px" : "0 10px",
                borderRadius: 999,
                border: "none",
                background: BRAND,
                color: "#fff",
                fontFamily: SF,
                fontSize: 14,
                fontWeight: 700,
                letterSpacing: "-0.01em",
                whiteSpace: "nowrap",
                flexShrink: 0,
                cursor: "pointer",
              }}
            >
              <span
                aria-hidden="true"
                className="eager"
                style={{
                  width: 20,
                  height: 28,
                  background: "url(/looks/pack.webp) center/contain no-repeat",
                  flexShrink: 0,
                }}
              />
              {packWords}
            </button>
          )}

          {/* Wallet button */}
          {/* Everything you have running, from any page */}
          {running && (
            <button
              className="nav-item"
              onClick={() => {
                haptic.light();
                open.setShow(true);
              }}
              aria-label={`${open.count} ${open.waiting.length === open.count ? "waiting" : "open"}. See them`}
              style={{
                minHeight: tight ? 30 : 34,
                minWidth: 30,
                marginRight: tight ? 5 : 8,
                padding: tight ? "0 8px" : "0 13px",
                borderRadius: 999,
                border: "none",
                background: BRAND_TINT,
                color: BRAND,
                fontFamily: SF,
                fontSize: 14,
                fontWeight: 700,
                whiteSpace: "nowrap",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {open.count}
              {!tight && (open.waiting.length === open.count ? " waiting" : " open")}
            </button>
          )}
          {step ? (
            <span
              style={{
                display: "flex",
                alignItems: "center",
                minHeight: 34,
                padding: "0 14px",
                borderRadius: 999,
                background: CARD2,
                color: TEXT,
                fontFamily: SF,
                fontSize: 14,
                fontWeight: 650,
              }}
            >
              <Busy>{/USDC/.test(step) ? "Adding $1,000" : "Logging in"}</Busy>
            </span>
          ) : wallet ? (
            <div style={{ position: "relative" }}>
              <button
                className="nav-item"
                aria-expanded={walletMenuOpen}
                aria-label="Your money"
                onClick={() => setWalletMenuOpen(v => !v)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: tight ? 7 : 8,
                  minHeight: tight ? 38 : 40,
                  padding: tight ? "0 11px" : "0 13px",
                  borderRadius: 999,
                  border: "1px solid " + BORDER,
                  background: CARD2,
                  color: TEXT,
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: "pointer",
                  maxWidth: "48vw",
                  overflow: "hidden",
                  fontFamily: SF,
                }}
              >
                {me ? (
                  <Usdc size={18} />
                ) : (
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: GREEN, flexShrink: 0 }} />
                )}
                <span
                  title={wallet}
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontSize: me ? 14 : 12,
                    fontWeight: me ? 700 : 500,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {me ? <Live value={me.cash ?? 0} from={fresh.current ? 0 : undefined} format={money} /> : wallet}
                </span>
                <svg
                  width="10"
                  height="6"
                  viewBox="0 0 10 6"
                  fill="none"
                  style={{ flexShrink: 0, marginLeft: 2, display: roomy ? undefined : "none" }}
                >
                  <path d="M1 1L5 5L9 1" stroke={DIM} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <AnimatePresence>
                {walletMenuOpen && (
                  <WalletMenu
                    key="menu"
                    wallet={wallet}
                    me={me}
                    onMe={onMe}
                    open={open}
                    feed={feed}
                    closed={closed}
                    onSettings={() => {
                      setWalletMenuOpen(false);
                      setActiveView("settings");
                    }}
                    onDisconnect={() => {
                      onDisconnect();
                      setWalletMenuOpen(false);
                    }}
                    onAgents={
                      SOON.agents
                        ? undefined
                        : () => {
                            setWalletMenuOpen(false);
                            setActiveView("agents");
                          }
                    }
                    onMove={() => {
                      setWalletMenuOpen(false);
                      onMove();
                    }}
                    onClose={() => setWalletMenuOpen(false)}
                  />
                )}
              </AnimatePresence>
            </div>
          ) : (
            <button
              className="nav-item"
              onClick={onConnect}
              style={{
                minHeight: 40,
                padding: "0 18px",
                borderRadius: 999,
                border: "1px solid rgba(36,92,60,0.16)",
                background: BRAND_TINT,
                color: BRAND,
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
                whiteSpace: "nowrap",
                fontFamily: SF,
                letterSpacing: "-0.01em",
              }}
            >
              Log in
            </button>
          )}

          {mobile && (
            <button
              className="nav-item"
              aria-label="How it works"
              onClick={() => {
                haptic.select();
                onOpenOnboarding();
              }}
              style={{
                width: 44,
                height: 44,
                margin: "0 -10px 0 4px",
                border: "none",
                background: "transparent",
                color: MUTED,
                display: "grid",
                placeItems: "center",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <svg
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9.5" />
                <path d="M9.3 9.2a2.8 2.8 0 0 1 5.4.9c0 1.9-2.7 2.7-2.7 2.7" />
                <path d="M12 16.6v.01" />
              </svg>
            </button>
          )}
        </div>
      </nav>
    </>
  );
}
