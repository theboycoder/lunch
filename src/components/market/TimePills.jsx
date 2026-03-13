import { useState, useRef, useEffect, useCallback } from "react";
import { CARD, CARD2, BORDER, TEXT, MUTED, GREEN, GREENL, RED, REDL, SF } from '../../constants/theme';
import { fmtT } from '../../utils';

/** Shared dropdown menu used by Earlier / Later buttons */
function DropMenu({ items, selectedPill, onSelect, onClose, align = "left" }) {
  return (
    <>
      <div style={{ position: "fixed", inset: 0, zIndex: 999 }} onClick={onClose} />
      <div style={{
        position: "absolute",
        bottom: "calc(100% + 6px)",
        ...(align === "right" ? { right: 0 } : { left: 0 }),
        zIndex: 1000, background: CARD, border: "1px solid " + BORDER,
        borderRadius: 12, padding: 4, minWidth: 170,
        maxHeight: 320, overflowY: "auto",
        boxShadow: "0 8px 32px rgba(0,0,0,0.18)",
      }}>
        {items.map(({ node, off }) => (
          <button key={off} onClick={() => onSelect(off)} style={{
            display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, width: "100%",
            padding: "8px 12px", borderRadius: 8, border: "none",
            background: off === selectedPill ? CARD2 : "transparent", cursor: "pointer", fontFamily: SF,
            fontSize: 12, fontWeight: off === selectedPill ? 700 : 500, color: off === selectedPill ? TEXT : MUTED,
          }}
          onMouseEnter={e => { if (off !== selectedPill) e.currentTarget.style.background = CARD2; }}
          onMouseLeave={e => { if (off !== selectedPill) e.currentTarget.style.background = "transparent"; }}>
            {node}
          </button>
        ))}
      </div>
    </>
  );
}

/**
 * Time pills bar — shows past/live/future market window selectors
 * with "Earlier ▾" and "Later ▾" dropdown menus.
 */
export default function TimePills({ pills, selectedPill, setSelectedPill }) {
  const [pastDrop, setPastDrop]     = useState(false);
  const [futureDrop, setFutureDrop] = useState(false);

  // Close dropdowns on scroll
  const closeAll = useCallback(() => { setPastDrop(false); setFutureDrop(false); }, []);
  useEffect(() => {
    if (!pastDrop && !futureDrop) return;
    window.addEventListener("scroll", closeAll, { passive: true });
    return () => window.removeEventListener("scroll", closeAll);
  }, [pastDrop, futureDrop, closeAll]);

  const farPast   = pills.filter(p => p.off < -2);
  const farFuture = pills.filter(p => p.off > 2);

  return (
    <div style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center", marginBottom: 18, paddingBottom: 4 }}>
      {/* "Earlier" dropdown — pills off < -2 */}
      {farPast.length > 0 && (
        <div style={{ position: "relative", flexShrink: 0 }}>
          <button onClick={() => { setPastDrop(v => !v); setFutureDrop(false); }}
            className={"pill" + (selectedPill < -2 ? " pill-on" : "")}
            style={{ fontWeight: selectedPill < -2 ? 700 : 500, display: "flex", alignItems: "center", gap: 4 }}>
            {selectedPill < -2 ? fmtT(pills.find(p => p.off === selectedPill)?.t || new Date()) : "Earlier"}
            <svg width="8" height="5" viewBox="0 0 8 5" fill="none" style={{ opacity: 0.5, transform: pastDrop ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}><path d="M1 1L4 4L7 1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {pastDrop && (
            <DropMenu
              align="left"
              selectedPill={selectedPill}
              onClose={() => setPastDrop(false)}
              onSelect={off => { setSelectedPill(off); setPastDrop(false); }}
              items={farPast.map(({ t, off }) => ({
                off,
                node: (
                  <>
                    <span>{fmtT(t)}</span>
                    <span style={{ fontSize: 10, fontWeight: 700, color: ((Math.abs(off) * 7 + off) % 3) === 0 ? RED : GREEN, background: ((Math.abs(off) * 7 + off) % 3) === 0 ? REDL : GREENL, padding: "2px 6px", borderRadius: 5 }}>
                      {((Math.abs(off) * 7 + off) % 3) === 0 ? "↓ No" : "↑ Yes"}
                    </span>
                  </>
                ),
              }))}
            />
          )}
        </div>
      )}

      {/* Visible past pills: -2, -1 */}
      {pills.filter(p => p.off >= -2 && p.off < 0).map(({ t, off }) => (
        <button key={off} onClick={() => setSelectedPill(off)}
          className={"pill" + (off === selectedPill ? " pill-on" : "")}
          style={{ fontWeight: off === selectedPill ? 700 : 500, flexShrink: 0 }}>
          {fmtT(t)}
        </button>
      ))}

      {/* Live pill */}
      <button onClick={() => setSelectedPill(0)}
        className={"pill" + (selectedPill === 0 ? " pill-on" : "")}
        style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: selectedPill === 0 ? 700 : 500, flexShrink: 0 }}>
        <span style={{
          width: 5, height: 5, borderRadius: "50%", flexShrink: 0,
          background: GREEN, boxShadow: "0 0 0 0 rgba(22,163,74,0.5)",
          animation: "livePing 1.4s ease-out infinite",
        }} />
        {fmtT(pills.find(p => p.off === 0)?.t || new Date())}
      </button>

      {/* Visible future pills: +1, +2 */}
      {pills.filter(p => p.off >= 1 && p.off <= 2).map(({ t, off }) => (
        <button key={off} onClick={() => setSelectedPill(off)}
          className={"pill" + (off === selectedPill ? " pill-on" : "")}
          style={{ fontWeight: off === selectedPill ? 700 : 500, flexShrink: 0, opacity: off === selectedPill ? 1 : 0.6 }}>
          {fmtT(t)}
        </button>
      ))}

      {/* "Later" dropdown — pills off > 2 */}
      {farFuture.length > 0 && (
        <div style={{ position: "relative", flexShrink: 0 }}>
          <button onClick={() => { setFutureDrop(v => !v); setPastDrop(false); }}
            className={"pill" + (selectedPill > 2 ? " pill-on" : "")}
            style={{ fontWeight: selectedPill > 2 ? 700 : 500, display: "flex", alignItems: "center", gap: 4, opacity: selectedPill > 2 ? 1 : 0.6 }}>
            {selectedPill > 2 ? fmtT(pills.find(p => p.off === selectedPill)?.t || new Date()) : "Later"}
            <svg width="8" height="5" viewBox="0 0 8 5" fill="none" style={{ opacity: 0.5, transform: futureDrop ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}><path d="M1 1L4 4L7 1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {futureDrop && (
            <DropMenu
              align="right"
              selectedPill={selectedPill}
              onClose={() => setFutureDrop(false)}
              onSelect={off => { setSelectedPill(off); setFutureDrop(false); }}
              items={farFuture.map(({ t, off }) => {
                const mAway = Math.max(0, ~~((t.getTime() - Date.now()) / 60000));
                return {
                  off,
                  node: (
                    <>
                      <span>{fmtT(t)}</span>
                      <span style={{ fontSize: 10, fontWeight: 600, color: MUTED }}>{mAway}m</span>
                    </>
                  ),
                };
              })}
            />
          )}
        </div>
      )}
    </div>
  );
}
