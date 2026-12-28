import { BORDER, BSOFT, CARD, CARD2, DIM, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils";
import Knob from "../common/Knob";
import Reveal from "../common/Reveal";
import Ruler from "../common/Ruler";

const Turn = ({ label, sub, on, onTap, disabled }) => (
  <button
    role="switch"
    aria-checked={on}
    disabled={disabled}
    onClick={() => {
      haptic.light();
      onTap();
    }}
    style={{
      display: "flex",
      alignItems: "center",
      gap: 14,
      width: "100%",
      minHeight: sub ? 64 : 54,
      padding: "10px 16px",
      border: "none",
      background: "none",
      fontFamily: SF,
      textAlign: "left",
      cursor: "pointer",
    }}
  >
    <span style={{ flex: 1, minWidth: 0 }}>
      <b style={{ display: "block", fontSize: 15.5, fontWeight: 650, color: TEXT }}>{label}</b>
      {sub && (
        <span style={{ display: "block", marginTop: 1, fontSize: 13.5, lineHeight: 1.35, color: DIM }}>{sub}</span>
      )}
    </span>
    <Knob on={on} />
  </button>
);
/** When it stops by itself, for good: up this many dollars, or down this many. Off until you turn one on. give: what it plays with.
 *  day: the most it may lose in a day, which its owner signed and Stellar holds it to. Said when a loss it stops at doesn't come first. */
export function Stops({ goal, loss, onChange, give, day, both, style }) {
  const row = (k, label, value, first, most) => {
    const on = value !== null && value !== undefined,
      turn = () => {
        haptic.light();
        onChange({ goal, loss, [k]: on ? null : Math.max(1, Math.round(give * first)) }, k);
      };
    return (
      <div style={{ display: "flex", alignItems: "center", minHeight: 56, paddingRight: 16 }}>
        <button
          role="switch"
          aria-checked={on}
          onClick={turn}
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 56,
            padding: "0 0 0 16px",
            border: "none",
            background: "none",
            fontFamily: SF,
            fontSize: 15.5,
            fontWeight: 650,
            color: TEXT,
            textAlign: "left",
            cursor: "pointer",
          }}
        >
          {label}
        </button>
        {on && (
          <label
            className="field"
            style={{
              display: "flex",
              alignItems: "center",
              width: 88,
              height: 40,
              padding: "0 12px",
              marginRight: 12,
              borderRadius: 12,
              border: "1.5px solid " + BORDER,
              background: CARD,
              fontSize: 16,
              fontWeight: 700,
              color: TEXT,
              cursor: "text",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <span aria-hidden="true">$</span>
            <input
              type="text"
              inputMode="numeric"
              aria-label={`${label}, dollars`}
              value={value || ""}
              placeholder="0"
              onChange={e =>
                onChange({ goal, loss, [k]: Math.min(most, parseInt(e.target.value.replace(/\D/g, ""), 10) || 0) }, k)
              }
              style={{
                flex: 1,
                width: "100%",
                minWidth: 0,
                padding: 0,
                border: "none",
                outline: "none",
                background: "none",
                font: "inherit",
                color: "inherit",
              }}
            />
          </label>
        )}
        <button
          tabIndex={-1}
          aria-hidden="true"
          onClick={turn}
          style={{ minHeight: 44, padding: 0, border: "none", background: "none", cursor: "pointer" }}
        >
          <Knob on={on} />
        </button>
      </div>
    );
  };
  return (
    <div style={{ borderRadius: 20, background: CARD2, fontFamily: SF, ...style }}>
      {row("goal", "Stop at a profit", goal, 0.5, 100_000)}
      <div style={{ height: 1, margin: "0 16px", background: BSOFT }} />
      {row("loss", "Stop at a loss", loss, 0.25, give)}
      {day > 0 && !(loss && loss <= day) && (
        <>
          <div style={{ height: 1, margin: "0 16px", background: BSOFT }} />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              minHeight: 56,
              padding: "0 16px",
              fontSize: 15.5,
              fontWeight: 650,
              color: TEXT,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {both ? "Most it can lose in a day on Bitcoin" : "Most it can lose in a day"}
            <b style={{ fontWeight: 700 }}>${day.toLocaleString("en-US")}</b>
          </div>
        </>
      )}
    </div>
  );
}

/** Letting an agent change its own strategy, and on XLM the most leverage it may use. value: null when it's off, or { most }. */
export default function Auto({ value, onChange, xlm, most = 5, disabled, style }) {
  return (
    <div style={{ borderRadius: 20, background: CARD2, fontFamily: SF, ...style }}>
      <Turn
        label="Adjusts itself"
        sub={`It can change its strategy${xlm ? " and leverage" : ""}, not its money`}
        on={!!value}
        disabled={disabled}
        onTap={() => onChange(value ? null : { most })}
      />
      {xlm && (
        <Reveal show={!!value}>
          <div style={{ margin: "0 16px", padding: "12px 0 10px", borderTop: "1px solid " + BSOFT }}>
            <div style={{ fontSize: 13.5, color: DIM, marginBottom: 8 }}>Most leverage</div>
            <Ruler value={value?.most ?? 5} onChange={n => onChange({ most: n })} max={19} label="Most leverage" />
          </div>
        </Reveal>
      )}
    </div>
  );
}
