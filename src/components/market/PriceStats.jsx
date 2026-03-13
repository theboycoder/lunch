import { CARD, BORDER, TEXT, MUTED, GREEN, GREENL, RED, REDL, BLUE, SF } from '../../constants/theme';
import { pad } from '../../utils';

/**
 * Price stats row — shows "Price to beat", "Live price" with delta badge,
 * and either a countdown timer or settling indicator.
 * Used by both live market and future market views.
 *
 * @param {Object} props
 * @param {number|null} openPrice  - Opening price (null for future markets → shows "—")
 * @param {number|null} dispP      - Display price (smoothly interpolated)
 * @param {number}      delta      - Price change % from open
 * @param {number|null} price      - Raw price (for delta badge visibility)
 * @param {boolean}     settling   - Whether market is in settling phase
 * @param {{m:number, s:number}} countdown - Minutes/seconds remaining
 * @param {boolean}     mobile
 */
export default function PriceStats({ openPrice, dispP, delta, price, settling, countdown, mobile, outcome, onGoLive }) {
  return (
    <div className="price-stats" style={{ display: "flex", gap: 24, marginBottom: 16, alignItems: "flex-end", flexWrap: "wrap" }}>
      {/* Price to beat */}
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: MUTED, marginBottom: 3, textTransform: "uppercase", letterSpacing: "0.07em", fontFamily: SF }}>{outcome ? "Open price" : "Price to beat"}</div>
        <div style={{ fontSize: mobile ? 17 : 21, fontWeight: 700, color: TEXT, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", fontFamily: SF }}>
          {openPrice != null ? "$" + openPrice.toFixed(5) : "—"}
        </div>
      </div>

      {/* Live/Close price + delta badge */}
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: MUTED, textTransform: "uppercase", letterSpacing: "0.07em", fontFamily: SF }}>{outcome ? "Close price" : "Live price"}</span>
          {price != null && openPrice != null && (
            <span style={{ fontSize: 11, fontWeight: 700, color: delta >= 0 ? GREEN : RED, padding: "2px 6px", borderRadius: 5, background: delta >= 0 ? GREENL : REDL, fontFamily: SF }}>
              {delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(4)}%
            </span>
          )}
        </div>
        <div style={{ fontSize: mobile ? 17 : 21, fontWeight: 700, color: TEXT, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", fontFamily: SF }}>
          {dispP != null ? "$" + dispP.toFixed(5) : "—"}
        </div>
      </div>

      {/* Outcome badge / Timer / Settling indicator */}
      <div style={{ marginLeft: "auto" }}>
        {outcome && onGoLive ? (
          <button onClick={onGoLive} style={{
            display: "flex", alignItems: "center", gap: 8,
            padding: "7px 16px", borderRadius: 999, border: "1px solid " + BORDER,
            background: "#fff", color: TEXT, fontSize: 13, fontWeight: 700,
            cursor: "pointer", fontFamily: SF, letterSpacing: "-0.01em",
            transition: "background 0.13s", whiteSpace: "nowrap",
          }}
          onMouseEnter={e => e.currentTarget.style.background = "#f5f5f5"}
          onMouseLeave={e => e.currentTarget.style.background = "#fff"}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: RED, flexShrink: 0, animation: "redPing 1.2s ease-in-out infinite" }} />
            Go to live market
          </button>
        ) : settling ? (
          <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "7px 13px", borderRadius: 999, background: CARD, border: "1px solid " + BORDER, fontSize: 13, fontWeight: 800, color: "#ea580c", whiteSpace: "nowrap", fontFamily: SF, letterSpacing: "0.02em", animation: "pulse 1s ease-in-out infinite" }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#ea580c", flexShrink: 0, boxShadow: "0 0 6px #ea580c" }} />
            Settling…
          </div>
        ) : countdown ? (
          <div style={{ display: "flex", alignItems: "baseline", gap: 4, fontFamily: SF, fontVariantNumeric: "tabular-nums", color: TEXT }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 9, fontWeight: 600, color: MUTED, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 2 }}>min</div>
              <div style={{ fontSize: mobile ? 18 : 22, fontWeight: 600, letterSpacing: "-0.02em" }}>{pad(countdown.m)}</div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 9, fontWeight: 600, color: MUTED, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 2 }}>sec</div>
              <div style={{ fontSize: mobile ? 18 : 22, fontWeight: 600, letterSpacing: "-0.02em" }}>{pad(countdown.s)}</div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
