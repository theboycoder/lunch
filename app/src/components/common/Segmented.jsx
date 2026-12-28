import { useLayoutEffect, useRef } from "react";
import { BRAND, CARD, CARD2, NIGHT, TEXT, MUTED, SF } from "../../constants/theme";

const CURVE = "0.32s cubic-bezier(0.32,0.72,0,1)";

// Pill switch. options: [[value, label, disabled?]]. The white thumb slides to the picked option.
export default function Segmented({ options, value, onChange, size = 13, night, full }) {
  const thumb = useRef(null),
    placed = useRef(false);
  // Placed by the button's spot inside the switch, never its spot on screen, so it can't fly in when the drawer moves.
  useLayoutEffect(() => {
    const t = thumb.current,
      on = t.parentElement.querySelector("[aria-pressed=true]");
    t.style.opacity = on ? 1 : 0;
    if (!on) {
      placed.current = false;
      return;
    }
    if (!placed.current) t.style.transition = "none";
    t.style.width = on.offsetWidth + "px";
    t.style.transform = `translateX(${on.offsetLeft}px)`;
    if (!placed.current) {
      t.getBoundingClientRect();
      t.style.transition = `transform ${CURVE}, width ${CURVE}`;
      placed.current = true;
    }
  });
  return (
    <div
      style={{
        position: "relative",
        display: full ? "flex" : "inline-flex",
        padding: 4,
        borderRadius: 999,
        background: night ? "rgba(255,255,255,.14)" : CARD2,
        transition: "background .5s",
        fontFamily: SF,
      }}
    >
      <span
        ref={thumb}
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 0,
          top: 4,
          bottom: 4,
          borderRadius: 999,
          background: CARD,
          boxShadow: "0 1px 3px rgba(0,0,0,0.12)",
        }}
      />
      {options.map(([v, label, disabled]) => (
        <button
          key={v}
          disabled={disabled}
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          title={disabled && !full ? "Coming later" : undefined}
          style={{
            position: "relative",
            flex: full ? 1 : undefined,
            minHeight: full ? 46 : 40,
            padding: `${size * 0.5}px ${size * 1.15}px`,
            borderRadius: 999,
            border: "none",
            background: "transparent",
            fontSize: size,
            fontWeight: 600,
            color: value === v ? (night ? BRAND : TEXT) : night ? NIGHT.soft : MUTED,
            opacity: disabled ? 0.45 : 1,
            cursor: disabled ? "not-allowed" : "pointer",
            whiteSpace: "nowrap",
            transition: "color .3s",
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
