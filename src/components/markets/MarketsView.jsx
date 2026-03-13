import { useState, useMemo, useRef, useEffect } from "react";
import { CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, GREEN, GREENL, RED, REDL, BLUE, SF } from '../../constants/theme';
import { XLM_LOGO, BTC_LOGO, WIN_MS } from '../../constants/config';
import AnimatedHistChart from '../charts/AnimatedHistChart';
import { fmtT, fmtUSD, haptic } from '../../utils';
import Skeleton from '../common/Skeleton';
import FadeIn, { StaggerIn, StaggerChild } from '../common/FadeIn';

const MIN_PRICE = 0.0001;
const PRICE_BIAS = 0.0001;

/* ── tiny inline sparkline ── */
function MiniSparkline({ pts, isUp, w = 64, h = 24 }) {
  if (!pts || pts.length < 2) return null;
  const mn = Math.min(...pts), mx = Math.max(...pts);
  const range = mx - mn || 1;
  const d = pts.map((v, i) => {
    const x = (i / (pts.length - 1)) * w;
    const y = h - ((v - mn) / range) * (h - 2) - 1;
    return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" style={{ display: "block" }}>
      <path d={d} stroke={isUp ? GREEN : RED} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

/* ── generate sparkline data for a past window ── */
function genSparkPts(w) {
  const seed = parseInt((w.id || "0").replace(/[^0-9]/g, "")) || 0;
  const n = 20;
  const pts = [];
  let p = w.openP;
  for (let i = 0; i < n; i++) {
    const bias = w.resolved === "up" ? PRICE_BIAS : -PRICE_BIAS;
    const noise = Math.sin((i + seed) * 2.3 + seed * 0.7) * 0.00004 + Math.cos((i + seed) * 1.1) * 0.00003;
    p = Math.max(MIN_PRICE, p + bias + noise);
    pts.push(p);
  }
  pts[pts.length - 1] = w.closeP;
  return pts;
}

export default function MarketsView({ wStart, wEnd, yPct, nPct, vol, closedPositions, mobile, resetSignal, onEnter }) {
  const [filter, setFilter] = useState("all");
  const [resolvedPage, setResolvedPage] = useState(0);
  const RESOLVED_PER_PAGE = 8;
  const [selected, setSelected] = useState(null);
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);
  useEffect(() => { if (resetSignal) setSelected(null); }, [resetSignal]);
  const [coinDropOpen, setCoinDropOpen] = useState(false);
  const coinDropRef = useRef(null);
  useEffect(() => {
    if (!coinDropOpen) return;
    const h = e => { if (coinDropRef.current && !coinDropRef.current.contains(e.target)) setCoinDropOpen(false); };
    document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h);
  }, [coinDropOpen]);
  const now = new Date();

  const upcoming = useMemo(() => Array.from({ length: 8 }, (_, i) => ({
    id: "up" + i, type: "upcoming",
    start: new Date(wEnd.getTime() + i * WIN_MS),
    end: new Date(wEnd.getTime() + (i + 1) * WIN_MS),
    vol: ~~(((i * 7 + 3) * 137) % 600 + 80),
    upPct: ~~(((i * 13 + 5) * 97) % 30 + 35),
  })), [wEnd]);

  const syntheticPast = useMemo(() => Array.from({ length: 20 }, (_, i) => {
    const end = new Date(wStart.getTime() - (i + 1) * WIN_MS);
    const start = new Date(end.getTime() - WIN_MS);
    const resolved = ((i * 7 + 2) % 3) === 0 ? "down" : "up";
    const openP = 0.35 + (((i * 11 + 3) * 53) % 100) / 1000;
    const closeP = openP * (1 + (((i * 17 + 7) % 20) - 10) * 0.003);
    const upPct = resolved === "up" ? ~~(((i * 13 + 5) % 20) + 55) : ~~(((i * 11 + 3) % 20) + 25);
    return { id: "past" + i, type: "past", start, end, resolved, openP, closeP, vol: ~~(((i * 11 + 7) * 89) % 900 + 150), upPct };
  }), [wStart]);

  // Sparkline data cache for resolved rows
  const sparkData = useMemo(() => {
    const m = {};
    syntheticPast.forEach(w => { m[w.id] = genSparkPts(w); });
    return m;
  }, [syntheticPast]);

  const PILL = { padding: "5px 12px", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: SF, border: "1px solid " + BORDER, transition: "all 0.12s" };

  // Chart pts for detail view
  const histPts = useMemo(() => {
    if (!selected || selected.type !== "past") return [];
    const w = selected.data;
    const seed = parseInt((w.id || "0").replace(/[^0-9]/g, "")) || 0;
    const n = 60; const pts = []; let p = w.openP;
    for (let i = 0; i < n; i++) {
      const t = w.start.getTime() + (i / (n - 1)) * (w.end.getTime() - w.start.getTime());
      const bias = w.resolved === "up" ? PRICE_BIAS : -PRICE_BIAS;
      const noise = Math.sin((i + seed) * 2.3 + seed * 0.7) * 0.00004 + Math.cos((i + seed) * 1.1) * 0.00003;
      p = Math.max(MIN_PRICE, p + bias + noise);
      pts.push({ t, v: +p.toFixed(7) });
    }
    if (pts.length > 0) pts[pts.length - 1].v = w.closeP;
    return pts;
  }, [selected]);

  // ── Detail panel ──
  if (selected) {
    const { type, data: w } = selected;
    const isPast = type === "past";
    const isUp = w.resolved === "up";
    const msAway = !isPast ? w.start.getTime() - now.getTime() : 0;
    const mAway = ~~(msAway / 60000);
    const changePct = isPast ? ((w.closeP - w.openP) / w.openP * 100) : 0;

    return (
      <div style={{ maxWidth: 600, margin: "0 auto", padding: mobile ? "14px 14px 100px" : "28px 28px 64px", width: "100%" }}>
        <button onClick={() => setSelected(null)} style={{
          display: "flex", alignItems: "center", gap: 6, background: "none", border: "none",
          cursor: "pointer", fontFamily: SF, fontSize: 13, fontWeight: 600, color: MUTED,
          padding: "0 0 20px", letterSpacing: "-0.01em",
        }}>{"\u2190"} Back to Markets</button>

        <FadeIn>
          <div style={{ background: CARD, border: "1px solid " + BORDER, borderRadius: 18, padding: "20px", marginBottom: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.03)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
              <img src={XLM_LOGO} style={{ width: 42, height: 42, borderRadius: "50%", background: "#fff", border: "1px solid " + BSOFT }} alt="XLM" />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 22, fontWeight: 700, color: TEXT, fontFamily: SF, letterSpacing: "-0.02em" }}>XLM Up or Down</div>
                <div style={{ fontSize: 12, color: MUTED, fontFamily: SF, marginTop: 2 }}>{fmtT(w.start)} {"\u2013"} {fmtT(w.end)} {"\u00B7"} 15 Min</div>
              </div>
              {isPast ? (
                <span style={{ padding: "4px 12px", borderRadius: 999, fontSize: 12, fontWeight: 800, background: isUp ? GREENL : REDL, color: isUp ? GREEN : RED, fontFamily: SF }}>
                  {isUp ? "\u2191 Up" : "\u2193 Down"}
                </span>
              ) : (
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 11, color: MUTED, fontFamily: SF }}>Opens in</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: TEXT, fontFamily: SF }}>{mAway}m</div>
                </div>
              )}
            </div>

            {/* Odds bar */}
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <span style={{ fontSize: 15, fontWeight: 800, color: GREEN, fontFamily: SF, letterSpacing: "-0.01em" }}>{"\u2191"} Up  {w.upPct}{"\u00A2"}</span>
                  <span style={{ fontSize: 10, fontWeight: 700, color: GREEN, background: GREENL, borderRadius: 5, padding: "2px 6px", fontFamily: SF }}>{(100 / Math.max(1, w.upPct)).toFixed(2)}{"\u00D7"}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <span style={{ fontSize: 10, fontWeight: 700, color: RED, background: REDL, borderRadius: 5, padding: "2px 6px", fontFamily: SF }}>{(100 / Math.max(1, 100 - w.upPct)).toFixed(2)}{"\u00D7"}</span>
                  <span style={{ fontSize: 15, fontWeight: 800, color: RED, fontFamily: SF, letterSpacing: "-0.01em" }}>{100 - w.upPct}{"\u00A2"}  Down {"\u2193"}</span>
                </div>
              </div>
              <div style={{ height: 10, borderRadius: 99, background: REDL, overflow: "hidden" }}>
                <div style={{ height: "100%", width: w.upPct + "%", background: GREEN, borderRadius: 99, transition: "width 0.6s" }} />
              </div>
            </div>

            {/* Stats row */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8 }}>
              {[
                ["Volume", "$" + w.vol.toLocaleString()],
                isPast ? ["Open", "$" + w.openP.toFixed(5)] : ["Window", "15 Min"],
                isPast ? ["Close", "$" + w.closeP.toFixed(5)] : ["Est. Open", fmtT(w.start)],
              ].map(([label, val]) => (
                <div key={label} style={{ background: CARD2, borderRadius: 10, padding: "10px 12px", border: "1px solid " + BSOFT }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: MUTED, textTransform: "uppercase", letterSpacing: "0.06em", fontFamily: SF, marginBottom: 3 }}>{label}</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: TEXT, fontFamily: SF }}>{val}</div>
                </div>
              ))}
            </div>
          </div>
        </FadeIn>

        {/* Historical chart */}
        {isPast && histPts.length > 1 && (
          <FadeIn delay={0.1}>
            <div style={{ background: CARD, border: "1px solid " + BORDER, borderRadius: 16, marginBottom: 16, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.03)" }}>
              <div style={{ height: 200, position: "relative" }}>
                <AnimatedHistChart allPts={histPts} openP={w.openP} />
                <div style={{ position: "absolute", top: 10, left: 10, padding: "4px 10px", borderRadius: 999, fontSize: 11, fontWeight: 800, fontFamily: SF, background: isUp ? GREENL : REDL, color: isUp ? "#16a34a" : "#dc2626", pointerEvents: "none" }}>
                  {isUp ? "\u25B2 Resolved Up" : "\u25BC Resolved Down"}
                </div>
              </div>
            </div>
          </FadeIn>
        )}

        {/* Resolution detail (past only) */}
        {isPast && (
          <FadeIn delay={0.15}>
            <div style={{ background: CARD, border: "1px solid " + BORDER, borderRadius: 14, padding: "16px 18px", marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: MUTED, textTransform: "uppercase", letterSpacing: "0.07em", fontFamily: SF, marginBottom: 12 }}>Resolution</div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <span style={{ fontSize: 13, color: MUTED, fontFamily: SF }}>Opening price:</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: TEXT, fontFamily: SF }}>${w.openP.toFixed(5)}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <span style={{ fontSize: 13, color: MUTED, fontFamily: SF }}>Closing price:</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: TEXT, fontFamily: SF }}>${w.closeP.toFixed(5)}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 13, color: MUTED, fontFamily: SF }}>Change:</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: isUp ? GREEN : RED, fontFamily: SF }}>
                  {isUp ? "\u25B2" : "\u25BC"} {Math.abs(changePct).toFixed(3)}%
                </span>
                <span style={{ padding: "2px 8px", borderRadius: 5, fontSize: 11, fontWeight: 800, background: isUp ? GREENL : REDL, color: isUp ? GREEN : RED, fontFamily: SF }}>
                  {isUp ? "Resolved Up" : "Resolved Down"}
                </span>
              </div>
            </div>
          </FadeIn>
        )}

        {/* CTA */}
        <button onClick={onEnter} style={{
          width: "100%", padding: "14px", borderRadius: 12, border: "none", fontFamily: SF,
          fontSize: 15, fontWeight: 700, color: "#fff", cursor: "pointer",
          background: isPast ? "rgba(59,130,246,0.9)" : GREEN,
          boxShadow: isPast ? "0 2px 12px rgba(59,130,246,0.3)" : "0 2px 12px rgba(22,163,74,0.3)",
        }}>
          {isPast ? "Trade Current Market \u2192" : "Trade When Live \u2192"}
        </button>
      </div>
    );
  }

  // ── Main list view ──
  const visibleUpcoming = showAllUpcoming ? upcoming : upcoming.slice(0, 4);

  return (
    <div style={{ maxWidth: 860, margin: "0 auto", padding: mobile ? "14px 14px 100px" : "28px 28px 64px", width: "100%" }}>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
        <div style={{ fontSize: mobile ? 20 : 24, fontWeight: 700, color: TEXT, fontFamily: SF, letterSpacing: "-0.03em", lineHeight: 1.1 }}>Markets</div>
        <div ref={coinDropRef} style={{ position: "relative" }}>
          <button onClick={() => { haptic.select(); setCoinDropOpen(v => !v); }} style={{
            display: "flex", alignItems: "center", gap: 8,
            padding: "7px 12px", borderRadius: 12, border: "1px solid " + BORDER,
            background: CARD, cursor: "pointer", transition: "all 0.15s",
          }}>
            <img src={XLM_LOGO} style={{ width: 22, height: 22, borderRadius: "50%", background: "#fff", border: "1px solid " + BSOFT }} alt="XLM" />
            <span style={{ fontSize: 14, fontWeight: 700, color: TEXT, fontFamily: SF }}>XLM</span>
            <svg width="10" height="6" viewBox="0 0 10 6" fill="none" style={{ marginLeft: 2, opacity: 0.4 }}>
              <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {coinDropOpen && (
            <div style={{
              position: "absolute", top: "100%", right: 0, marginTop: 6, zIndex: 50,
              background: CARD, border: "1px solid " + BORDER, borderRadius: 14,
              padding: 5, minWidth: 180, boxShadow: "0 4px 24px rgba(0,0,0,0.1)",
            }}>
              <button onClick={() => setCoinDropOpen(false)} style={{
                display: "flex", alignItems: "center", gap: 10, width: "100%",
                padding: "9px 12px", borderRadius: 10, border: "none",
                background: CARD2, cursor: "pointer", fontFamily: SF, marginBottom: 2,
              }}>
                <img src={XLM_LOGO} style={{ width: 22, height: 22, borderRadius: "50%", background: "#fff", border: "1px solid " + BSOFT }} alt="XLM" />
                <span style={{ fontSize: 13, fontWeight: 700, color: TEXT }}>XLM</span>
              </button>
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderRadius: 10, opacity: 0.4, cursor: "not-allowed" }}>
                <img src={BTC_LOGO} style={{ width: 22, height: 22, borderRadius: "50%", objectFit: "contain" }} alt="BTC" />
                <span style={{ fontSize: 13, fontWeight: 700, color: MUTED, fontFamily: SF }}>BTC</span>
                <span style={{ marginLeft: "auto", fontSize: 10, fontWeight: 700, color: MUTED, background: CARD2, borderRadius: 5, padding: "2px 7px", fontFamily: SF }}>Soon</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Filter pills */}
      <div style={{ display: "flex", gap: 6, marginBottom: 24 }}>
        {[["all", "All"], ["live", "Live"], ["upcoming", "Upcoming"], ["resolved", "Resolved"]].map(([k, l]) => (
          <button key={k} onClick={() => { setFilter(k); setResolvedPage(0); }} style={{
            ...PILL,
            background: filter === k ? TEXT : CARD,
            color: filter === k ? "#fff" : MUTED,
            border: "1px solid " + (filter === k ? TEXT : BORDER),
          }}>{l}</button>
        ))}
      </div>

      <div style={{ minHeight: 500 }}>
        <>
          {/* ── LIVE ── */}
          {(filter === "all" || filter === "live") && (
            <FadeIn>
              <div style={{ marginBottom: 28 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: MUTED, textTransform: "uppercase", letterSpacing: "0.07em", fontFamily: SF, marginBottom: 10 }}>Live Now</div>
                <div onClick={onEnter} style={{
                  background: CARD, border: "1px solid " + BORDER, borderRadius: 16, padding: "18px 20px",
                  cursor: "pointer", boxShadow: "0 1px 4px rgba(0,0,0,0.03)",
                  transition: "box-shadow 0.15s",
                }}
                  onMouseEnter={e => e.currentTarget.style.boxShadow = "0 2px 8px rgba(0,0,0,0.06)"}
                  onMouseLeave={e => e.currentTarget.style.boxShadow = "0 1px 4px rgba(0,0,0,0.03)"}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
                    <img src={XLM_LOGO} style={{ width: 36, height: 36, borderRadius: "50%", background: "#fff", border: "1px solid " + BSOFT }} alt="XLM" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: TEXT, fontFamily: SF, letterSpacing: "-0.01em" }}>XLM Up or Down</div>
                      <div style={{ fontSize: 12, color: MUTED, fontFamily: SF }}>{fmtT(wStart)} {"\u2013"} {fmtT(wEnd)}</div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span className="live-dot" style={{ width: 7, height: 7, borderRadius: "50%", background: GREEN, display: "inline-block" }} />
                      <span style={{ fontSize: 12, fontWeight: 700, color: GREEN, fontFamily: SF }}>Live</span>
                    </div>
                  </div>
                  <div style={{ marginBottom: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ fontSize: 17, fontWeight: 800, color: GREEN, fontFamily: SF, letterSpacing: "-0.01em" }}>{"\u2191"} Up  {yPct}{"\u00A2"}</span>
                        <span style={{ fontSize: 11, fontWeight: 700, color: GREEN, background: GREENL, borderRadius: 5, padding: "2px 5px", fontFamily: SF }}>{(100 / Math.max(1, yPct)).toFixed(2)}{"\u00D7"}</span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: RED, background: REDL, borderRadius: 5, padding: "2px 5px", fontFamily: SF }}>{(100 / Math.max(1, nPct)).toFixed(2)}{"\u00D7"}</span>
                        <span style={{ fontSize: 17, fontWeight: 800, color: RED, fontFamily: SF, letterSpacing: "-0.01em" }}>{nPct}{"\u00A2"}  Down {"\u2193"}</span>
                      </div>
                    </div>
                    <div style={{ height: 8, borderRadius: 99, background: REDL, overflow: "hidden" }}>
                      <div style={{ height: "100%", width: yPct + "%", background: GREEN, borderRadius: 99, transition: "width 0.6s" }} />
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 20 }}>
                    <div><span style={{ fontSize: 11, color: MUTED, fontFamily: SF }}>Volume</span><div style={{ fontSize: 13, fontWeight: 700, color: TEXT, fontFamily: SF }}>${vol.toLocaleString()}</div></div>
                    <div><span style={{ fontSize: 11, color: MUTED, fontFamily: SF }}>Window</span><div style={{ fontSize: 13, fontWeight: 700, color: TEXT, fontFamily: SF }}>15 Min</div></div>
                    <div style={{ marginLeft: "auto", display: "flex", alignItems: "center" }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: BLUE, fontFamily: SF }}>Trade {"\u2192"}</span>
                    </div>
                  </div>
                </div>
              </div>
            </FadeIn>
          )}

          {/* ── UPCOMING ── */}
          {(filter === "all" || filter === "upcoming") && (
            <FadeIn delay={0.1}>
              <div style={{ marginBottom: 28 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: MUTED, textTransform: "uppercase", letterSpacing: "0.07em", fontFamily: SF }}>Upcoming</div>
                  <span style={{ fontSize: 11, color: MUTED, fontFamily: SF }}>{upcoming.length} windows</span>
                </div>
                <StaggerIn stagger={0.04} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {visibleUpcoming.map((w) => {
                    const msAway = w.start.getTime() - now.getTime();
                    const mAway = ~~(msAway / 60000);
                    return (
                      <StaggerChild key={w.id}>
                        <div onClick={() => { setSelected({ type: "upcoming", data: w }); window.scrollTo(0, 0); }} style={{
                          background: CARD, border: "1px solid " + BORDER, borderRadius: 14, padding: "14px 18px",
                          display: "flex", alignItems: "center", gap: 14, cursor: "pointer", transition: "box-shadow 0.12s",
                        }}
                          onMouseEnter={e => e.currentTarget.style.boxShadow = "0 2px 8px rgba(0,0,0,0.05)"}
                          onMouseLeave={e => e.currentTarget.style.boxShadow = "none"}>
                          <img src={XLM_LOGO} style={{ width: 32, height: 32, borderRadius: "50%", background: "#fff", border: "1px solid " + BSOFT, flexShrink: 0 }} alt="XLM" />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 14, fontWeight: 700, color: TEXT, fontFamily: SF, letterSpacing: "-0.01em", marginBottom: 2 }}>XLM Up or Down</div>
                            <div style={{ fontSize: 12, color: MUTED, fontFamily: SF }}>{fmtT(w.start)} {"\u2013"} {fmtT(w.end)}</div>
                          </div>
                          <div style={{
                            padding: "4px 10px", borderRadius: 8, background: CARD2, border: "1px solid " + BSOFT,
                            fontSize: 13, fontWeight: 700, color: TEXT, fontFamily: SF, whiteSpace: "nowrap",
                          }}>{mAway}m</div>
                          <div style={{ width: 72 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: MUTED, fontFamily: SF, marginBottom: 3 }}>
                              <span style={{ color: GREEN }}>{w.upPct}{"\u00A2"}</span>
                              <span style={{ color: RED }}>{100 - w.upPct}{"\u00A2"}</span>
                            </div>
                            <div style={{ height: 5, borderRadius: 99, background: REDL, overflow: "hidden" }}>
                              <div style={{ height: "100%", width: w.upPct + "%", background: GREEN, borderRadius: 99 }} />
                            </div>
                          </div>
                        </div>
                      </StaggerChild>
                    );
                  })}
                </StaggerIn>
                {upcoming.length > 4 && (
                  <button onClick={() => setShowAllUpcoming(v => !v)} style={{
                    display: "block", width: "100%", padding: "10px", marginTop: 8,
                    borderRadius: 10, border: "1px solid " + BORDER, background: CARD,
                    fontSize: 13, fontWeight: 600, color: MUTED, fontFamily: SF,
                    cursor: "pointer", transition: "all 0.12s",
                  }}
                    onMouseEnter={e => { e.currentTarget.style.background = CARD2; }}
                    onMouseLeave={e => { e.currentTarget.style.background = CARD; }}>
                    {showAllUpcoming ? "Show less" : `Show ${upcoming.length - 4} more`}
                  </button>
                )}
              </div>
            </FadeIn>
          )}

          {/* ── RESOLVED ── */}
          {(filter === "all" || filter === "resolved") && (
            <FadeIn delay={0.2}>
              <div style={{ marginBottom: 28 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: MUTED, textTransform: "uppercase", letterSpacing: "0.07em", fontFamily: SF, marginBottom: 10 }}>Resolved</div>
                <div style={{ background: CARD, border: "1px solid " + BORDER, borderRadius: 16, overflow: "hidden" }}>
                  {/* Table header */}
                  <div style={{
                    display: "grid", gridTemplateColumns: mobile ? "1fr 72px 58px" : "1fr 64px 80px 70px 80px",
                    padding: "9px 18px", fontSize: 10, fontWeight: 700, color: MUTED, textTransform: "uppercase",
                    letterSpacing: "0.06em", borderBottom: "1px solid " + BSOFT, background: "rgba(0,0,0,0.015)", fontFamily: SF,
                  }}>
                    <span>Market</span>
                    {!mobile && <span style={{ textAlign: "center" }}>Chart</span>}
                    <span style={{ textAlign: "center" }}>Result</span>
                    <span style={{ textAlign: mobile ? "right" : "center" }}>Change</span>
                    {!mobile && <span style={{ textAlign: "right" }}>Volume</span>}
                  </div>
                  {syntheticPast.slice(resolvedPage * RESOLVED_PER_PAGE, (resolvedPage + 1) * RESOLVED_PER_PAGE).map((w) => {
                    const isUp = w.resolved === "up";
                    const changePct = ((w.closeP - w.openP) / w.openP * 100);
                    return (
                      <div key={w.id} className="arow" onClick={() => { setSelected({ type: "past", data: w }); window.scrollTo(0, 0); }} style={{
                        display: "grid", gridTemplateColumns: mobile ? "1fr 72px 58px" : "1fr 64px 80px 70px 80px",
                        padding: "11px 18px", borderBottom: "1px solid " + BSOFT, alignItems: "center", fontFamily: SF, cursor: "pointer",
                      }}>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: TEXT, letterSpacing: "-0.01em", marginBottom: 1, fontFamily: SF }}>XLM Up or Down</div>
                          <div style={{ fontSize: 11, color: MUTED }}>{fmtT(w.start)} {"\u2013"} {fmtT(w.end)}</div>
                        </div>
                        {!mobile && (
                          <div style={{ display: "flex", justifyContent: "center" }}>
                            <MiniSparkline pts={sparkData[w.id]} isUp={isUp} />
                          </div>
                        )}
                        <div style={{ textAlign: "center" }}>
                          <span style={{ padding: "3px 10px", borderRadius: 999, fontSize: 11, fontWeight: 800, background: isUp ? GREENL : REDL, color: isUp ? GREEN : RED, fontFamily: SF }}>
                            {isUp ? "\u2191 Up" : "\u2193 Down"}
                          </span>
                        </div>
                        <div style={{ textAlign: mobile ? "right" : "center", fontSize: 12, fontWeight: 700, color: changePct >= 0 ? GREEN : RED, fontFamily: SF }}>
                          {changePct >= 0 ? "+" : ""}{changePct.toFixed(2)}%
                        </div>
                        {!mobile && (
                          <div style={{ textAlign: "right", fontSize: 12, fontWeight: 600, color: TEXT, fontFamily: SF }}>${w.vol.toLocaleString()}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {/* Pagination */}
                {syntheticPast.length > RESOLVED_PER_PAGE && (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 0", marginTop: 4 }}>
                    <span style={{ fontSize: 12, color: MUTED, fontFamily: SF }}>
                      {resolvedPage * RESOLVED_PER_PAGE + 1}{"\u2013"}{Math.min((resolvedPage + 1) * RESOLVED_PER_PAGE, syntheticPast.length)} of {syntheticPast.length}
                    </span>
                    <div style={{ display: "flex", gap: 4 }}>
                      <button
                        onClick={() => setResolvedPage(p => Math.max(0, p - 1))}
                        disabled={resolvedPage === 0}
                        style={{
                          padding: "5px 12px", borderRadius: 8, border: "1px solid " + BORDER,
                          background: CARD, fontFamily: SF, fontSize: 12, fontWeight: 600,
                          color: resolvedPage === 0 ? BSOFT : TEXT, cursor: resolvedPage === 0 ? "default" : "pointer",
                          transition: "all 0.12s",
                        }}
                      >{"\u2190"} Prev</button>
                      {Array.from({ length: Math.ceil(syntheticPast.length / RESOLVED_PER_PAGE) }, (_, i) => (
                        <button key={i} onClick={() => setResolvedPage(i)} style={{
                          padding: "5px 10px", borderRadius: 8, border: "1px solid " + (resolvedPage === i ? TEXT : BORDER),
                          background: resolvedPage === i ? TEXT : CARD,
                          color: resolvedPage === i ? "#fff" : MUTED,
                          fontFamily: SF, fontSize: 12, fontWeight: 700, cursor: "pointer",
                          transition: "all 0.12s", minWidth: 32,
                        }}>{i + 1}</button>
                      ))}
                      <button
                        onClick={() => setResolvedPage(p => Math.min(Math.ceil(syntheticPast.length / RESOLVED_PER_PAGE) - 1, p + 1))}
                        disabled={resolvedPage >= Math.ceil(syntheticPast.length / RESOLVED_PER_PAGE) - 1}
                        style={{
                          padding: "5px 12px", borderRadius: 8, border: "1px solid " + BORDER,
                          background: CARD, fontFamily: SF, fontSize: 12, fontWeight: 600,
                          color: resolvedPage >= Math.ceil(syntheticPast.length / RESOLVED_PER_PAGE) - 1 ? BSOFT : TEXT,
                          cursor: resolvedPage >= Math.ceil(syntheticPast.length / RESOLVED_PER_PAGE) - 1 ? "default" : "pointer",
                          transition: "all 0.12s",
                        }}
                      >Next {"\u2192"}</button>
                    </div>
                  </div>
                )}
              </div>
            </FadeIn>
          )}

          {/* ── COMING SOON ── */}
          {filter === "all" && (
            <FadeIn delay={0.3}>
              <div style={{ marginBottom: 28 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: MUTED, textTransform: "uppercase", letterSpacing: "0.07em", fontFamily: SF, marginBottom: 10 }}>Coming Soon</div>
                <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 10 }}>
                  {[
                    { logo: BTC_LOGO, name: "BTC Up or Down", pair: "BTC/USD", desc: "Bitcoin 15-min windows" },
                    { logo: "https://cryptologos.cc/logos/ethereum-eth-logo.svg", name: "ETH Up or Down", pair: "ETH/USD", desc: "Ethereum 15-min windows" },
                  ].map(c => (
                    <div key={c.pair} style={{
                      background: CARD, border: "1px solid " + BSOFT, borderRadius: 14, padding: "16px 18px",
                      opacity: 0.55, position: "relative", overflow: "hidden",
                    }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                        <img src={c.logo} style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "contain" }} alt={c.pair} />
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 700, color: TEXT, fontFamily: SF }}>{c.name}</div>
                          <div style={{ fontSize: 11, color: MUTED, fontFamily: SF }}>{c.desc}</div>
                        </div>
                      </div>
                      <div style={{
                        display: "inline-block", padding: "3px 10px", borderRadius: 6,
                        background: CARD2, border: "1px solid " + BSOFT,
                        fontSize: 11, fontWeight: 700, color: MUTED, fontFamily: SF,
                      }}>Coming Soon</div>
                    </div>
                  ))}
                </div>
              </div>
            </FadeIn>
          )}
        </>
      </div>
    </div>
  );
}
