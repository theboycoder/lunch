import { useState } from "react";
import { BORDER, BRAND, BRAND_TINT, CARD, CARD2, DIM, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils";
import { money } from "../social/CallRow";
import { Usdc } from "./Busy";
import LiquidSlider from "./LiquidSlider";
import Segmented from "./Segmented";

const nice = n => (n < 20 ? Math.round(n) : n < 100 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10);

/** How much to put in: type it, drag it or tap it. Every ticket uses this one. Whole dollars, up to `most`. slim: without the slider, for a ticket that has another one. all: offer the most as a button too. aside: what it comes to, at the end of the slim one. */
export default function Amount({
  label = "Amount",
  value,
  onChange,
  most,
  cash = null,
  chips = [10, 50, 250],
  slim,
  all = true,
  aside,
}) {
  const top = Math.max(0, Math.floor(most)),
    set = n => {
      const next = Math.max(0, Math.min(top, n));
      if (next !== value) onChange(next);
    };
  // Whole dollars: a point is shown while you're typing, and what follows it isn't counted. Dropping the point made "10.50" into 1,050.
  const [point, setPoint] = useState(false),
    type = e => {
      const text = e.target.value.replace(/,$/, ".");
      setPoint(text.includes("."));
      set(parseInt(text.split(".")[0].replace(/\D/g, ""), 10) || 0);
    };
  const typed = (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      placeholder="0"
      value={point ? value.toLocaleString("en-US") + "." : value ? value.toLocaleString("en-US") : ""}
      onChange={type}
      onBlur={() => setPoint(false)}
      style={{
        flex: 1,
        width: "100%",
        minWidth: 0,
        padding: 0,
        border: "none",
        outline: "none",
        background: "transparent",
        font: "inherit",
        letterSpacing: "inherit",
        color: "inherit",
      }}
    />
  );
  if (slim)
    return (
      <div style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
        <label
          className="field"
          style={{
            display: "block",
            padding: "11px 16px 10px",
            borderRadius: 20,
            border: "1.5px solid " + BORDER,
            background: CARD,
            cursor: "text",
          }}
        >
          <span
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 10,
              fontSize: 13,
              color: DIM,
              whiteSpace: "nowrap",
            }}
          >
            <span style={{ fontWeight: 600 }}>{label}</span>
            {cash !== null && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                You have <Usdc size={15} />
                {money(cash)}
              </span>
            )}
          </span>
          <span
            style={{
              display: "flex",
              alignItems: "center",
              marginTop: 1,
              minHeight: 42,
              fontSize: 38,
              fontWeight: 800,
              letterSpacing: "-0.05em",
              lineHeight: 1,
              color: value ? TEXT : "#a4a6af",
            }}
          >
            <span aria-hidden="true">$</span>
            {typed}
            {aside && (
              <span
                style={{
                  flexShrink: 0,
                  alignSelf: "flex-end",
                  marginLeft: 10,
                  paddingBottom: 6,
                  fontSize: 14,
                  fontWeight: 400,
                  letterSpacing: 0,
                  color: DIM,
                }}
              >
                {aside}
              </span>
            )}
          </span>
        </label>
        <div
          role="group"
          aria-label="Quick amounts"
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${chips.length + (all ? 1 : 0)}, 1fr)`,
            gap: 6,
            marginTop: 8,
          }}
        >
          {[...chips, ...(all ? ["max"] : [])].map(n => {
            const v = n === "max" ? top : n,
              on = value > 0 && value === v && (n !== "max" || !chips.includes(v)),
              no = n === "max" ? top < 1 : n > top;
            return (
              <button
                key={n}
                aria-pressed={on}
                disabled={no}
                onClick={() => {
                  haptic.light();
                  set(v);
                }}
                style={{
                  minHeight: 40,
                  padding: 0,
                  border: "none",
                  borderRadius: 999,
                  background: on ? BRAND_TINT : CARD2,
                  color: on ? BRAND : TEXT,
                  fontFamily: SF,
                  fontSize: 14.5,
                  fontWeight: 650,
                  letterSpacing: "-0.01em",
                  cursor: "pointer",
                  opacity: no ? 0.45 : 1,
                  transition: "background .2s, color .2s",
                }}
              >
                {n === "max" ? "Max" : "$" + n}
              </button>
            );
          })}
        </div>
      </div>
    );
  return (
    <div style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
      <div
        style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, marginBottom: 10 }}
      >
        <span style={{ fontSize: 15, fontWeight: 650, color: TEXT }}>{label}</span>
        {cash !== null && (
          <span style={{ fontSize: 13.5, color: DIM, whiteSpace: "nowrap" }}>You have {money(cash)}</span>
        )}
      </div>
      <label
        style={{
          display: "flex",
          alignItems: "center",
          padding: "13px 22px",
          borderRadius: 999,
          border: "1px solid " + BORDER,
          background: CARD,
          cursor: "text",
          fontSize: 30,
          fontWeight: 600,
          letterSpacing: "-0.02em",
          lineHeight: 1,
          color: value ? TEXT : "#b4b4bd",
        }}
      >
        <span aria-hidden="true">$</span>
        {typed}
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
            fontSize: 16,
            fontWeight: 600,
            letterSpacing: 0,
            color: TEXT,
          }}
        >
          <Usdc size={24} />
          USDC
        </span>
      </label>
      {/* The first half of the slider covers the first quarter of the money, so small amounts are easy to hit. */}
      <div style={{ margin: "14px 4px 10px" }}>
        <LiquidSlider
          tone={BRAND}
          label={label}
          step={2}
          value={top ? Math.sqrt(Math.min(1, value / top)) * 100 : 0}
          onChange={v => set(v >= 99.5 ? top : nice(top * (v / 100) ** 2))}
        />
      </div>
      <div role="group" aria-label="Quick amounts">
        <Segmented
          full
          size={15}
          options={[...chips.map(n => [n, "$" + n, n > top]), ["max", "Max", top < 1]]}
          value={chips.includes(value) ? value : value > 0 && value === top ? "max" : null}
          onChange={v => {
            haptic.light();
            set(v === "max" ? top : v);
          }}
        />
      </div>
    </div>
  );
}
