import { coinOf } from "../../constants/config";
import { BRAND, BSOFT, CARD2, GREEN, GREENL, MUTED, RED, REDL, SF, TEXT } from "../../constants/theme";
import { fmtUSD } from "../../utils";
import Roll from "../common/Roll";
import { fmtLeft, Spark } from "./RoundCard";

/** A round in a list: how long is left, where its price is, and straight in on a side. */
export default function RoundRow({ r, first, mobile, onEnter }) {
  return (
    <div
      className="arow"
      role="button"
      tabIndex={0}
      onClick={() => onEnter(r)}
      onKeyDown={e => e.key === "Enter" && onEnter(r)}
      style={{
        display: "grid",
        gridTemplateColumns: mobile ? "1fr auto" : "1fr 110px 96px auto",
        alignItems: "center",
        gap: mobile ? 8 : 14,
        padding: mobile ? "16px" : "18px 22px",
        borderTop: !first ? "1px solid " + BSOFT : "none",
        cursor: "pointer",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: mobile ? 9 : 12, minWidth: 0 }}>
        <img src={coinOf(r.key).logo} alt="" style={{ width: 34, height: 34, borderRadius: "50%", flexShrink: 0 }} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: TEXT, whiteSpace: "nowrap" }}>
            {coinOf(r.key).id} {r.label}
          </div>
          <div
            style={{
              fontSize: 13,
              ...(r.early ? { color: BRAND, fontWeight: 650 } : { color: MUTED }),
              marginTop: 2,
              fontVariantNumeric: "tabular-nums",
              whiteSpace: "nowrap",
            }}
          >
            {fmtLeft(r)}
          </div>
        </div>
      </div>
      {!mobile && <Spark pts={r.pts} up={r.up >= 50} />}
      {!mobile && (
        <div style={{ fontSize: 13, color: MUTED, fontVariantNumeric: "tabular-nums", lineHeight: 1.5 }}>
          {r.open && (
            <>
              to beat<div style={{ color: TEXT }}>{fmtUSD(r.open)}</div>
            </>
          )}
        </div>
      )}
      <div style={{ display: "flex", gap: 6 }}>
        {r.shut && (
          <span
            style={{
              minWidth: mobile ? undefined : 178,
              minHeight: 36,
              lineHeight: "36px",
              textAlign: "center",
              padding: "0 12px",
              boxSizing: "border-box",
              borderRadius: 999,
              background: CARD2,
              color: MUTED,
              fontSize: 13,
              fontWeight: 650,
              whiteSpace: "nowrap",
            }}
          >
            {r.pending ? "Opens in a moment" : "Next round soon"}
          </span>
        )}
        {!r.shut &&
          [
            ["up", "Up", r.up, GREEN, GREENL],
            ["down", "Down", r.down, RED, REDL],
          ].map(([side, label, pct, color, wash]) => (
            <button
              key={side}
              onClick={e => {
                e.stopPropagation();
                onEnter(r, side);
              }}
              style={{
                minWidth: side === "up" ? (mobile ? 70 : 78) : mobile ? 86 : 94,
                minHeight: 36,
                padding: mobile ? "0 9px" : "0 12px",
                borderRadius: 999,
                border: "none",
                background: wash,
                color,
                fontFamily: SF,
                fontSize: 13,
                fontWeight: 650,
                cursor: "pointer",
                fontVariantNumeric: "tabular-nums",
                whiteSpace: "nowrap",
              }}
            >
              {label}
              {r.known && (
                <>
                  &nbsp;
                  <Roll text={pct + "%"} />
                </>
              )}
            </button>
          ))}
      </div>
    </div>
  );
}
