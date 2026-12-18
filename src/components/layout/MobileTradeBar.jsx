import { BG, GREEN, RED, SF } from '../../constants/theme';
import { fmtUSD, haptic } from '../../utils';
import { calcTotalPnl } from '../../utils/position';
import { money } from '../social/CallRow';

/**
 * Mobile fixed bottom bar with Up/Down buttons and optional position summary.
 */
export default function MobileTradeBar({ positions, yPct, nPct, setSide, setTradeMode, setDrawer }) {
  return (
    <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 220, padding: "10px 14px", paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)", background: "linear-gradient(to top," + BG + " 70%,transparent)" }}>
      {/* Position indicator pill */}
      {positions.length > 0 && (
        <button onClick={() => setDrawer(true)} style={{
          width: "100%", marginBottom: 8, padding: "8px 14px",
          borderRadius: 10, border: "none",
          background: "rgba(10,10,11,0.9)", backdropFilter: "blur(10px)",
          color: "#fff", fontFamily: SF, fontSize: 12, fontWeight: 600,
          cursor: "pointer", display: "flex", alignItems: "center", gap: 8,
          letterSpacing: "-0.01em",
        }}>
          <span style={{
            minWidth: 18, height: 18, borderRadius: 999,
            background: GREEN, color: "#fff", fontSize: 10, fontWeight: 800,
            display: "flex", alignItems: "center", justifyContent: "center",
            flexShrink: 0, padding: "0 4px",
          }}>{positions.length}</span>
          <span style={{ flex: 1, textAlign: "left" }}>
            {positions.length === 1 ? "1 open call" : positions.length + " open calls"}
          </span>
          {positions[0].question != null ? (
            positions.some(p => p.ended)
              ? <span style={{ color: "#fff", fontWeight: 800 }}>Round over</span>
              : <span style={{ color: GREEN, fontWeight: 800 }}>Pays {money(positions.reduce((sum, p) => sum + p.toWin, 0))}</span>
          ) : (() => {
            const totalPnl = calcTotalPnl(positions, yPct, nPct);
            return (
              <span style={{ color: totalPnl >= 0 ? GREEN : "#ff6b6b", fontWeight: 800 }}>
                {totalPnl >= 0 ? "+" : "-"}{fmtUSD(Math.abs(totalPnl))}
              </span>
            );
          })()}
          <span style={{ color: "#aaa", fontSize: 11 }}>View ›</span>
        </button>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <button onClick={() => { haptic.light(); setSide("up"); setTradeMode("buy"); setDrawer(true); }} style={{ padding: "14px 8px", borderRadius: 12, fontFamily: SF, fontSize: 15, fontWeight: 700, cursor: "pointer", border: "none", background: GREEN, color: "#fff", letterSpacing: "-0.01em" }}>
          Up {yPct}%
        </button>
        <button onClick={() => { haptic.light(); setSide("down"); setTradeMode("buy"); setDrawer(true); }} style={{ padding: "14px 8px", borderRadius: 12, fontFamily: SF, fontSize: 15, fontWeight: 700, cursor: "pointer", border: "none", background: RED, color: "#fff", letterSpacing: "-0.01em" }}>
          Down {nPct}%
        </button>
      </div>
    </div>
  );
}
