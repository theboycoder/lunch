import { useEffect, useState } from 'react';
import { CARD, BORDER, TEXT, MUTED, GREEN, GREENL, RED, REDL, BLUE, SF } from '../../constants/theme';
import { pad, fmtUSD } from '../../utils';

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
// Time left in the round, to the hundredth, redrawn each frame.
function useLeft(endsAt) {
  const [left, setLeft] = useState(() => (endsAt ? Math.max(0, endsAt - Date.now()) : 0));
  useEffect(() => {
    if (!endsAt) return;
    let id;
    const f = () => { setLeft(Math.max(0, endsAt - Date.now())); id = requestAnimationFrame(f); };
    id = requestAnimationFrame(f);
    return () => cancelAnimationFrame(id);
  }, [endsAt]);
  return left;
}

export default function PriceStats({ openPrice, dispP, delta, price, settling, countdown, mobile, outcome, onGoLive, endsAt }) {
  const left = useLeft(endsAt);
  // Three columns: price to beat, the countdown, and where the price is now.
  const diff = openPrice != null && dispP != null ? dispP - openPrice : null;
  const tone = diff == null || Math.abs(diff) < 0.0005 ? TEXT : diff > 0 ? GREEN : RED;
  const label = { fontSize: "clamp(12px, 3.4cqi, 15px)", fontWeight: 450, color: MUTED, marginBottom: 8, fontFamily: SF, whiteSpace: "nowrap" };
  const big = { fontSize: "clamp(18px, 5.8cqi, 32px)", fontWeight: 500, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", fontFamily: SF, lineHeight: 1.1 };
  const sub = { fontSize: "clamp(12px, 3.2cqi, 14px)", fontWeight: 500, marginTop: 6, fontVariantNumeric: "tabular-nums", fontFamily: SF };
  return (
    <div className="price-stats" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", alignItems: "center", gap: "clamp(6px, 2.5cqi, 24px)", padding: mobile ? "16px 0 14px" : "26px 0 22px" }}>
      <div style={{ textAlign: "center" }}>
        <div style={label}>{outcome ? "Open price" : "Price to beat"}</div>
        <div style={{ ...big, color: TEXT }}>{openPrice ? fmtUSD(openPrice) : "\u2014"}</div>
        {/* Same height as the difference line under the current price, so both prices sit level. */}
        <div style={sub} aria-hidden="true">{"\u00A0"}</div>
      </div>

      <div style={{ display: "flex", justifyContent: "center" }}>
        {outcome && onGoLive ? (
          <button onClick={onGoLive} style={{
            display: "flex", alignItems: "center", gap: 8, padding: "9px 18px", borderRadius: 999,
            border: "1px solid " + BORDER, background: CARD, color: TEXT, fontSize: 13, fontWeight: 700,
            fontFamily: SF, whiteSpace: "nowrap",
          }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: RED, flexShrink: 0, animation: "redPing 1.2s ease-in-out infinite" }} />
            Go to live market
          </button>
        ) : settling ? (
          <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "10px 18px", borderRadius: 999, border: "1.5px dashed #ea580c", fontSize: 15, fontWeight: 800, color: "#ea580c", whiteSpace: "nowrap", fontFamily: SF, animation: "pulse 1s ease-in-out infinite" }}>
            Settling{"\u2026"}
          </div>
        ) : countdown ? (
          <div aria-label="time left" style={{
            padding: "clamp(8px, 2.4cqi, 14px) clamp(12px, 4cqi, 24px)", borderRadius: 999, border: "1px solid " + BORDER, background: CARD,
            fontSize: "clamp(15px, 4cqi, 22px)", fontWeight: 500, letterSpacing: "-0.01em", fontVariantNumeric: "tabular-nums",
            color: (endsAt ? left : countdown.m * 60000 + countdown.s * 1000) <= 10000 ? RED : TEXT, fontFamily: SF, whiteSpace: "nowrap",
            boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
          }}>
            {endsAt
              ? pad(Math.floor(left / 60000)) + ":" + pad(Math.floor(left / 1000) % 60) + "." + pad(Math.floor(left / 10) % 100)
              : pad(countdown.m) + ":" + pad(countdown.s)}
          </div>
        ) : null}
      </div>

      <div style={{ textAlign: "center" }}>
        <div style={label}>
          {outcome ? "Close price" : "Currently"}
        </div>
        <div style={{ ...big, color: tone }}>{dispP ? fmtUSD(dispP) : "\u2014"}</div>
        <div style={{ ...sub, color: tone }}>{diff != null ? (diff >= 0 ? "+" : "\u2212") + fmtUSD(Math.abs(diff)) : "\u00A0"}</div>
      </div>
    </div>
  );
}
