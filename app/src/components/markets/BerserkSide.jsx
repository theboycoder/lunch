import { memo, useEffect, useState } from "react";
import { motion } from "motion/react";
import { BRAND, BRAND_TINT, BSOFT, CARD, CARD2, DIM, GREEN, RED, SF, TEXT } from "../../constants/theme";
import { LEAST, MOST, PER } from "../../../../engine/stakes.js";
import { ago, short } from "../../contracts/api";
import { haptic } from "../../utils/haptic";
import { box, tone } from "../agents/AgentCard";
import Face from "../common/Face";
import InfoTip from "../common/InfoTip";
import { cash as usd, gain, payOf } from "./berserkSays";

/** "$25", and any other amount you type. */
export function Amount({ value, onChange, size, ink }) {
  const [draft, setDraft] = useState(null),
    shown = draft ?? String(value);
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "baseline",
        fontSize: size,
        fontWeight: 820,
        letterSpacing: "-0.04em",
        color: ink,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      $
      <input
        aria-label="Bet amount"
        inputMode="numeric"
        value={shown}
        onFocus={e => {
          setDraft(shown);
          e.target.select();
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={e => e.key === "Enter" && e.target.blur()}
        onChange={e => {
          const n = e.target.value.replace(/\D/g, "").slice(0, 3);
          setDraft(n);
          if (+n >= LEAST) onChange(Math.min(MOST, +n));
        }}
        style={{
          width: `${Math.max(1, shown.length) * 0.64 + 0.08}em`,
          padding: 0,
          border: "none",
          outline: "none",
          background: "none",
          font: "inherit",
          letterSpacing: "inherit",
          color: "inherit",
        }}
      />
    </span>
  );
}

/** The bet card on a computer: how much, and Up or Down (children). */
export function Ticket({ says, value, most, onChange, left, limit, children }) {
  return (
    <section aria-label="Your bet" style={{ ...box, padding: 20, flexShrink: 0, fontFamily: SF, color: TEXT }}>
      <div role="status" style={{ fontSize: 19, fontWeight: 740, letterSpacing: "-0.025em", textAlign: "center" }}>
        {says}
      </div>
      <label style={{ display: "grid", justifyItems: "center", padding: "12px 0 14px", cursor: "text" }}>
        <Amount value={value} onChange={onChange} size={62} ink={TEXT} />
        <span style={{ fontSize: 15.5, fontWeight: 600, color: DIM }}>
          Win and get <b style={{ fontWeight: 740, color: GREEN }}>{usd(payOf(value))}</b>
        </span>
      </label>
      <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
        {[5, 10, 25, 50, 100].map(n => (
          <button
            key={n}
            className="soft"
            aria-pressed={value === n}
            disabled={n > most}
            onClick={() => {
              haptic.select();
              onChange(n);
            }}
            style={{
              flex: 1,
              minHeight: 42,
              padding: 0,
              border: "none",
              borderRadius: 999,
              background: value === n ? BRAND_TINT : CARD2,
              color: n > most ? "#b9b9bf" : value === n ? BRAND : TEXT,
              fontFamily: SF,
              fontSize: 15,
              fontWeight: 650,
              cursor: "pointer",
            }}
          >
            ${n}
          </button>
        ))}
      </div>
      {children}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: 16,
          fontSize: 15,
          fontWeight: 600,
          color: DIM,
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          Left to bet{" "}
          <InfoTip
            text={`Your limit is $${limit}, and what you win adds to it. When you stop, it's all back in your wallet.`}
          />
        </span>
        <b style={{ fontWeight: 740, color: TEXT, fontVariantNumeric: "tabular-nums" }}>{usd(Math.max(0, left))}</b>
      </div>
    </section>
  );
}

/** Everybody's latest bet on this market, as they happen. who: which of them are on lunch; the others play on Flyby itself, with its test XLM. */
export const Bets = memo(function Bets({ live, who, me }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick(n => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  // Everybody's latest before anybody's second, so one busy player isn't the whole list.
  const firsts = live.filter((b, i) => live.findIndex(x => x.who === b.who) === i),
    list = [...firsts, ...live.filter(b => !firsts.includes(b))].slice(0, 9).sort((a, b) => b.since - a.since);
  if (!list.length) return null;
  return (
    <section
      aria-label="Live bets"
      style={{
        ...box,
        flex: 1,
        minHeight: 0,
        padding: "16px 0 6px",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        fontFamily: SF,
        color: TEXT,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <h2 style={{ margin: "0 20px 6px", fontSize: 18, fontWeight: 700, letterSpacing: "-0.02em" }}>Live bets</h2>
      {/* as many whole rows as fit: the rest would start a second column, out of sight */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          flexWrap: "wrap",
          overflow: "hidden",
        }}
      >
        {list.map(b => {
          const p = who.find(w => w.who === b.who),
            sum = n => (p ? usd(Math.round(n * PER * 100) / 100) : `${Math.round(n * 100) / 100} XLM`),
            left = Math.ceil((b.ends - Date.now()) / 1000),
            made = b.over ? b.paid - b.stake : null;
          return (
            <motion.div
              key={b.id}
              layout="position"
              initial={{ opacity: 0, y: -14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              style={{
                width: "100%",
                height: 58,
                background: CARD,
                flexShrink: 0,
                boxSizing: "border-box",
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "0 20px",
                borderTop: "1px solid " + BSOFT,
              }}
            >
              <Face seed={p?.account ?? b.who} size={36} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 15, fontWeight: 680 }}>
                  <span style={{ color: b.up ? GREEN : RED }}>{b.up ? "Up" : "Down"}</span> {sum(b.stake)}
                </span>
                <span
                  style={{
                    display: "block",
                    marginTop: 2,
                    fontSize: 13.5,
                    color: DIM,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {!p
                    ? `${b.who.slice(0, 4)} on Flyby`
                    : p.account === me
                      ? "You"
                      : p.name
                        ? "@" + p.name
                        : short(p.account)}
                </span>
              </span>
              <span style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                <span
                  style={{ display: "block", fontSize: 15, fontWeight: 720, color: made === null ? TEXT : tone(made) }}
                >
                  {made === null
                    ? "Live"
                    : made === 0
                      ? "Returned"
                      : p
                        ? gain(made * PER)
                        : `${made > 0 ? "+" : ""}${Math.round(made * 100) / 100} XLM`}
                </span>
                <span style={{ display: "block", marginTop: 2, fontSize: 13.5, color: DIM }}>
                  {made === null ? (left > 0 ? `${left}s left` : "Ending") : ago(b.ends)}
                </span>
              </span>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
});
