import { motion } from "motion/react";
import { CARD, CARD2, BORDER, TEXT, MUTED, GREEN, RED, SF } from '../../constants/theme';
import { ASSET_LOGO } from '../../constants/config';
import { pad, priceAt } from '../../utils';
import { oddsOf } from '../../hooks/useLive';

export const fmtLeft = ms => Math.floor(ms / 60000) + ":" + pad(Math.floor(ms / 1000) % 60) + " left";

/** A live round's state, read off the price history: time left, odds, and its points so far. */
export function liveRound(r, data, price, now, engine) {
  const start = Math.floor(now / r.ms) * r.ms;
  // The engine's round, when it is this window, gives the exact Pyth open and the pool's odds.
  const same = engine && engine.open * 1000 === start;
  const open = (same && engine.openPrice) || priceAt(data, start) || price;
  const [up] = oddsOf(same ? engine : null, price, now);
  const inside = data.filter(p => p.t >= start);
  const step = Math.max(1, Math.floor(inside.length / 48));
  return { ...r, start, open, left: start + r.ms - now, up, down: 100 - up, pts: [...inside.filter((_, i) => i % step === 0).map(p => p.v), price] };
}

function Side({ label, pct, color }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 500, color: TEXT, marginBottom: 8 }}>{label}</div>
        <div style={{ height: 5, borderRadius: 3, background: CARD2 }}>
          <motion.div animate={{ width: pct + "%" }} transition={{ type: "spring", stiffness: 200, damping: 30 }}
            style={{ height: "100%", borderRadius: 3, background: color }} />
        </div>
      </div>
      <div style={{ minWidth: 76, padding: "10px 0", borderRadius: 999, textAlign: "center", fontSize: 15, fontWeight: 600, fontVariantNumeric: "tabular-nums", background: color, color: "#fff" }}>{pct}%</div>
    </div>
  );
}

export function Spark({ pts, up, w = 96, h = 30 }) {
  if (pts.length < 2) return null;
  const lo = Math.min(...pts), hi = Math.max(...pts);
  const d = pts.map((v, i) => (i ? "L" : "M") + ((i / (pts.length - 1)) * w).toFixed(1) + "," + (h - 2 - ((v - lo) / (hi - lo || 1)) * (h - 4)).toFixed(1)).join("");
  return (
    <svg width={w} height={h} style={{ display: "block" }} aria-hidden>
      <path d={d} fill="none" stroke={up ? GREEN : RED} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The live round card used on Markets and under a market as a related market. */
export default function RoundCard({ r, selected, onClick, i = 0 }) {
  return (
    <motion.button onClick={onClick}
      initial={false}
      whileHover={{ y: -2 }} whileTap={{ scale: 0.99 }}
      style={{ textAlign: "left", padding: 24, borderRadius: 26, border: "1px solid " + (selected ? TEXT : BORDER), background: CARD, boxShadow: "0 1px 4px rgba(0,0,0,0.05)", cursor: "pointer", fontFamily: SF, display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <img src={ASSET_LOGO} alt="" style={{ width: 36, height: 36, borderRadius: "50%" }} />
        <span style={{ fontSize: 17, fontWeight: 600, color: TEXT, flex: 1 }}>{r.name}</span>
        <span style={{ fontSize: 14, fontWeight: 500, color: MUTED, fontVariantNumeric: "tabular-nums" }}>{fmtLeft(r.left)}</span>
      </div>
      <Side label="Up" pct={r.up} color={GREEN} />
      <Side label="Down" pct={r.down} color={RED} />
    </motion.button>
  );
}
