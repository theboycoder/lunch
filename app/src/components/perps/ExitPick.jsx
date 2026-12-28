import { useState } from "react";
import { BORDER, BRAND, CARD, DIM, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils";
import LiquidSlider from "../common/LiquidSlider";
import Segmented from "../common/Segmented";
import { signed } from "../agents/AgentCard";
import { picks, span } from "./exits";

const cash = n =>
  Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: Math.abs(n) % 1 < 0.005 || Math.abs(n) % 1 > 0.995 ? 0 : 2,
    maximumFractionDigits: 2,
  });
const stepOf = n => {
  const m = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 5, 10].map(k => k * m).find(k => k >= n * 0.999);
};

/** A number you can type over. What you type stays as you typed it until you leave; outside that it shows the real value. */
function Field({ label, before, value, onType, size, flex }) {
  const [draft, setDraft] = useState(null);
  return (
    <label
      style={{
        flex,
        minWidth: 0,
        display: "flex",
        alignItems: "center",
        height: 54,
        padding: "0 16px",
        borderRadius: 999,
        border: "1px solid " + BORDER,
        background: CARD,
        cursor: "text",
        fontSize: size,
        fontWeight: 650,
        letterSpacing: "-0.02em",
        color: TEXT,
      }}
    >
      <span aria-hidden="true" style={{ whiteSpace: "pre" }}>
        {before}
      </span>
      <input
        type="text"
        inputMode="decimal"
        aria-label={label}
        value={draft ?? value}
        onFocus={e => {
          setDraft(value);
          e.target.select();
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={e => e.key === "Enter" && e.currentTarget.blur()}
        onChange={e => {
          const text = e.target.value.replace(/[^\d.]/g, ""),
            n = parseFloat(text);
          setDraft(text);
          if (n > 0) onType(n);
        }}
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
    </label>
  );
}

/** What just opened comes into sight as it opens: under the chart while that's pinned, and clear of the bars at the bottom of a phone. */
export const bringUp = el =>
  el &&
  setTimeout(() => {
    // a moment later: motion puts the page back where it was while it measures
    const { top, bottom } = el.getBoundingClientRect(),
      chart = document.querySelector("[data-pinned]")?.getBoundingClientRect().bottom ?? 60,
      room = top - 66 - chart,
      over = bottom - (innerHeight - (innerWidth < 768 ? 150 : 20)); // 66: its own row, above it
    const by = room < 0 ? room : Math.min(room, Math.max(0, over));
    if (Math.abs(by) > 4) window.scrollBy({ top: by, behavior: "smooth" });
  }, 50);

/** Where a trade closes by itself: the money, or the price, whichever you think in. Changing one moves the other, and the line on the chart.
 *  side: see exits.js. at: the price it's on now. onPick gets what you chose, as { share }, { money } or { at }. */
export default function ExitPick({ name, put, side, at, onPick }) {
  const made = side.made(at),
    money = side.sign * made,
    [least, most] = span(put, side),
    wide = most - least,
    step = stepOf(put / 40),
    list = picks(put, side);
  return (
    <div style={{ padding: "2px 0 16px", fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Field
          label={`${name} in dollars`}
          before={made < 0 ? "-$" : "+$"}
          value={cash(made)}
          size={22}
          flex={1}
          onType={n => onPick({ money: n * side.sign * (made < 0 ? -1 : 1) })}
        />
        <span style={{ fontSize: 14, color: DIM }}>at</span>
        <Field
          label={`${name} price`}
          before="$"
          value={at.toFixed(5)}
          size={17}
          flex={1}
          onType={n => onPick({ at: n })}
        />
      </div>
      <div style={{ margin: "10px 4px 6px" }}>
        <LiquidSlider
          tone={BRAND}
          label={name}
          step={Math.max(1, (step / wide) * 100)}
          value={Math.min(100, Math.max(0, ((money - least) / wide) * 100))}
          onChange={v =>
            onPick({
              money:
                v >= 99.5
                  ? most
                  : v <= 0.5
                    ? least
                    : Math.min(most, Math.max(least, Math.round((least + (v / 100) * wide) / step) * step)),
            })
          }
        />
      </div>
      <Segmented
        full
        size={14}
        options={list.map(q => [q.share, signed(side.sign * q.money).replace(".00", ""), !q.ok])}
        value={list.find(q => q.ok && Math.abs(q.money - money) < 0.005)?.share ?? null}
        onChange={share => {
          haptic.light();
          const { money } = list.find(q => q.share === share);
          onPick(money === share * put ? { share } : { money });
        }}
      />
    </div>
  );
}
