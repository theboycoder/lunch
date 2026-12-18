import { useId } from "react";
import { motion } from "motion/react";
import { CARD, CARD2, TEXT, MUTED, SF } from "../../constants/theme";

// Pill switch. options: [[value, label, disabled?]]. The white thumb slides to the picked option.
export default function Segmented({ options, value, onChange, size = 13 }) {
  const id = useId();
  return (
    <div style={{ display: "inline-flex", padding: 4, borderRadius: 999, background: CARD2, fontFamily: SF }}>
      {options.map(([v, label, disabled]) => (
        <button key={v} disabled={disabled} onClick={() => onChange(v)} title={disabled ? "Coming later" : undefined}
          style={{ position: "relative", padding: `${size * 0.5}px ${size * 1.15}px`, borderRadius: 999, border: "none", background: "transparent", fontSize: size, fontWeight: 600, color: value === v ? TEXT : MUTED, opacity: disabled ? 0.45 : 1, cursor: disabled ? "not-allowed" : "pointer", whiteSpace: "nowrap", transition: "color 0.15s" }}>
          {value === v && (
            <motion.span layoutId={id} transition={{ type: "spring", stiffness: 520, damping: 38 }}
              style={{ position: "absolute", inset: 0, borderRadius: 999, background: CARD, boxShadow: "0 1px 3px rgba(0,0,0,0.12)" }} />
          )}
          <span style={{ position: "relative" }}>{label}</span>
        </button>
      ))}
    </div>
  );
}
