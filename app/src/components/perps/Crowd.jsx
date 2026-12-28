import { motion, useReducedMotion } from "motion/react";
import { CARD2, DIM, GREEN, RED, TEXT } from "../../constants/theme";

const whole = n => "$" + Math.round(n).toLocaleString("en-US");

/** Where the money is, as one bar. Longs grow from the middle to the left, shorts to the right, and each end is that side's cap. */
export default function Crowd({ data }) {
  const still = useReducedMotion(),
    sides = [
      ["Long", data.up, data.room?.up, GREEN, "#15803d"],
      ["Short", data.down, data.room?.down, RED, "#b91c1c"],
    ].map(([name, sum, room, fill, ink]) => ({
      name,
      sum,
      fill,
      ink,
      full: room >= 0 ? (sum / (sum + room || 1)) * 100 : null,
    }));
  const ends = { display: "flex", justifyContent: "space-between", whiteSpace: "nowrap" };
  return (
    <div style={{ fontVariantNumeric: "tabular-nums" }}>
      <div style={ends}>
        {sides.map(s => (
          <span key={s.name} style={{ fontSize: 17, fontWeight: 700, letterSpacing: "-0.02em", color: TEXT }}>
            <span style={{ color: s.ink }}>{s.name}</span> {whole(s.sum)}
          </span>
        ))}
      </div>
      <div
        role="img"
        aria-label={sides
          .map(s => `${s.name} ${whole(s.sum)}${s.full === null ? "" : `, ${Math.round(s.full)}% full`}`)
          .join(". ")}
        style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3, margin: "10px 0 8px" }}
      >
        {sides.map((s, i) => (
          <div
            key={s.name}
            style={{
              display: "flex",
              justifyContent: i ? "flex-start" : "flex-end",
              height: 16,
              borderRadius: i ? "3px 8px 8px 3px" : "8px 3px 3px 8px",
              background: CARD2,
              overflow: "hidden",
            }}
          >
            <motion.div
              initial={still ? false : { width: "0%" }}
              animate={{ width: Math.max(3, s.full ?? 0) + "%" }}
              transition={{ duration: 0.8, ease: [0.32, 0.72, 0, 1] }}
              style={{ background: s.fill, borderRadius: i ? "0 8px 8px 0" : "8px 0 0 8px" }}
            />
          </div>
        ))}
      </div>
      <div style={{ ...ends, fontSize: 13.5, color: DIM }}>
        {sides.map(s => (
          <span key={s.name}>{s.full === null ? "" : s.full >= 99.5 ? "Full" : `${Math.round(s.full)}% full`}</span>
        ))}
      </div>
    </div>
  );
}
