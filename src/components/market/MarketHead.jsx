import { useEffect, useState } from "react";
import { TEXT, MUTED, GREEN, GREENL, RED, REDL, SF } from "../../constants/theme";
import { pad, fmtUSD } from "../../utils";

// Settling: the ring turns into an orange arc chasing round, and three dots hop in turn in the middle.
const CSS = `
.mh-spin { animation: mh-spin 1s cubic-bezier(0.7,-0.01,0.32,0.98) infinite; transform-origin: center; }
.mh-dot { display: inline-block; width: 4.5px; height: 4.5px; border-radius: 50%; background: #ea580c; margin: 0 1.5px; animation: mh-hop .9s cubic-bezier(0.34,1.56,0.64,1) infinite; }
.mh-dot:nth-child(2) { animation-delay: .15s } .mh-dot:nth-child(3) { animation-delay: .3s }
@keyframes mh-spin { to { transform: rotate(360deg) } }
@keyframes mh-hop { 0%,60%,100% { transform: translateY(0) } 30% { transform: translateY(-4px) } }
@media (prefers-reduced-motion: reduce) { .mh-spin, .mh-dot { animation: none } }
`;
if (typeof document !== "undefined") {
  let el = document.getElementById("mh-css");
  if (!el) { el = document.createElement("style"); el.id = "mh-css"; document.head.appendChild(el); }
  el.textContent = CSS;
}

// Time left in the round in ms, redrawn each frame so the ring drains smoothly.
function useLeft(endsAt) {
  const [left, setLeft] = useState(() => Math.max(0, endsAt - Date.now()));
  useEffect(() => {
    let id;
    const f = () => { setLeft(Math.max(0, endsAt - Date.now())); id = requestAnimationFrame(f); };
    id = requestAnimationFrame(f);
    return () => cancelAnimationFrame(id);
  }, [endsAt]);
  return left;
}

/** A kitchen-timer ring: drains over the round, minutes and seconds in the middle, red for the last 10 seconds. */
/** The round timer, the same on every page: a ring that empties as the round runs out. */
export function Ring({ left, total, size, settling }) {
  const stroke = 3, r = size / 2 - stroke, c = 2 * Math.PI * r;
  const late = left <= 10_000;
  const color = settling ? "#ea580c" : late ? RED : TEXT;
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }} aria-label={settling ? "settling" : "time left"}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eeeef1" strokeWidth={stroke} />
        {settling
          ? <circle className="mh-spin" cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * 0.28} ${c}`} />
          : <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, left / total))} />}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontFamily: SF, fontVariantNumeric: "tabular-nums",
        fontSize: Math.round(size * (left >= 600_000 ? 0.2 : 0.23)), fontWeight: 700, color, letterSpacing: 0 }}>
        {settling ? <span><i className="mh-dot" /><i className="mh-dot" /><i className="mh-dot" /></span> : Math.floor(left / 60000) + ":" + pad(Math.floor(left / 1000) % 60)}
      </div>
    </div>
  );
}

/**
 * The live round, read as one sentence: what Up needs, the price to beat (dashed, like its line on the chart),
 * where BTC is now and how far from the line, with the round's time draining in a ring beside it.
 */
export default function MarketHead({ logo, label, openPrice, price, settling, startsAt, endsAt, fmtT, mobile }) {
  const left = useLeft(endsAt);
  const diff = openPrice != null && price != null ? price - openPrice : null;
  const flat = diff == null || Math.abs(diff) < 0.005;
  const tone = flat ? TEXT : diff > 0 ? GREEN : RED;
  return (
    <div style={{ fontFamily: SF }}>
      {/* what and when, with the clock beside it */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <img src={logo} alt="" style={{ width: mobile ? 36 : 40, height: mobile ? 36 : 40, borderRadius: "50%", flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: mobile ? 16 : 17, fontWeight: 750, color: TEXT, letterSpacing: "-0.01em" }}>Bitcoin, {label} round</div>
          <div style={{ fontSize: 13, fontWeight: 550, color: MUTED, marginTop: 1, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {fmtT(new Date(startsAt))} to {fmtT(new Date(endsAt))}
          </div>
        </div>
        <Ring left={left} total={endsAt - startsAt} size={mobile ? 52 : 58} settling={settling} />
      </div>
      {/* the question, with the price to beat */}
      <h1 style={{ margin: mobile ? "16px 0 0" : "20px 0 0", fontSize: mobile ? 26 : 32, fontWeight: 750, color: TEXT, letterSpacing: "-0.03em", lineHeight: 1.25, fontVariantNumeric: "tabular-nums" }}>
        {settling ? <>Settling the round<div style={{ fontSize: 14, fontWeight: 500, color: MUTED, letterSpacing: 0, marginTop: 6 }}>Reading Pyth's signed close price. Winners are paid right after.</div></> : <>Will it end above <span style={{ whiteSpace: "nowrap" }}>{openPrice ? fmtUSD(openPrice) : "the price to beat"}</span>?</>}
      </h1>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 10, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
        <span style={{ fontSize: 14, color: MUTED }}>Now</span>
        <span style={{ fontSize: mobile ? 17 : 19, fontWeight: 700, color: tone }}>{price ? fmtUSD(price) : "\u2014"}</span>
        {diff != null && (
          <span style={{ alignSelf: "center", padding: "3px 9px", borderRadius: 999, fontSize: 12.5, fontWeight: 700, background: flat ? "#f1f1f4" : diff > 0 ? GREENL : REDL, color: tone }}>
            {flat ? "on the line" : (diff > 0 ? "\u25B2 " : "\u25BC ") + fmtUSD(Math.abs(diff))}
          </span>
        )}
      </div>
    </div>
  );
}
