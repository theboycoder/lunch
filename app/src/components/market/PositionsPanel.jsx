import { useEffect, useState } from "react";
import { BRAND, BRAND_TINT, CARD, BORDER, BSOFT, TEXT, MUTED, RED, SF } from "../../constants/theme";
import { coinOf } from "../../constants/config";
import { haptic } from "../../utils";
import { money } from "../social/CallRow";
import { chanceOf } from "../../hooks/useLive";
import { useRoomy } from "../../hooks/useWide";
import { cache } from "../../contracts/api";
import { titleFor } from "../agents/plays";
import Orb from "../common/Orb";
import Reveal from "../common/Reveal";
import { eitherWay, worth } from "../../utils/quote";
import { Rows } from "../perps/Ticket";
import { Cell } from "../perps/Held";
import { solid } from "../agents/AgentCard";
import Busy, { Usdc } from "../common/Busy";

const GOOD = "#15803d"; // the green that reads on white at this size

// What a call says right now: ahead or behind while its round runs, then who won the moment it closes. feed: { rounds, coins }.
export function status(p, feed, now) {
  const at = `${p.side === "up" ? "Up" : "Down"} at ${Math.round(p.entryPct)}%`,
    prize = `${money(p.toWin - p.amt)} on ${money(p.amt)}`;
  if (p.placing) return { main: "Placing it", sub: at, color: TEXT, busy: true };
  if (p.pricing) return { main: "Matched", sub: `${at}. Pays ${money(p.toWin)}`, color: GOOD };
  if (!p.ended) {
    const round = Object.values(feed?.rounds ?? {})
        .flatMap(r => [r, r.next])
        .find(r => r?.question === p.question),
      chance = chanceOf(round, feed?.coins[coinOf(p.roundKey).id].price, now)?.[p.side === "up" ? 0 : 1];
    const early = round && round.open * 1000 > now;
    if (chance == null || early || !round.openPrice) return { main: at, sub: `Pays ${prize}`, color: TEXT };
    return {
      main: chance > 5000 ? "Winning" : "Losing",
      sub: `${at}. ${Math.round(chance / 100)}% to win ${prize}`,
      color: chance > 5000 ? GOOD : RED,
    };
  }
  if (!p.lean) return { main: "Getting the result", sub: at, color: MUTED, busy: true, dots: true };
  if (p.lean === "tie") return { main: "Tie", sub: "Half back, " + money(p.toWin / 2), color: MUTED };
  return p.lean === p.side
    ? { main: "Won " + money(p.toWin - p.amt), sub: `${at}. Paying ${money(p.toWin)} now`, color: GOOD }
    : { main: "Lost " + money(p.amt), sub: at, color: RED };
}

/** What a call is worth right now, which is what closing it brings in. `late`: it's too close to the end to close it. */
export function saleOf(p, feed, now) {
  const round =
    !p.placing &&
    !p.pricing &&
    !p.ended &&
    Object.values(feed?.rounds ?? {})
      .flatMap(r => [r, r.next])
      .find(r => r?.question === p.question);
  if (!round) return { value: null, late: false };
  const late = now >= round.stops * 1000;
  return {
    late,
    value: worth(round, p.side, p.toWin, chanceOf(round, feed.coins[coinOf(p.roundKey).id].price, now, true)),
  };
}

const left = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** What to call an agent of yours beside something it did: its own name, or "Agent" (the market is already said there). */
export const tagOf = a => titleFor(a).replace(/^(Bitcoin and XLM|Bitcoin|XLM) agent/, "Agent");
/** The agent of yours that made this call, or null when you did. */
export function callerOf(p) {
  if (!p.agentName) return null;
  const a = cache.agents?.find(a => a.id === p.agent);
  return { name: a ? tagOf(a) : "Agent", face: a?.face ?? p.agent };
}

const inkOf = n => (n > 0 ? GOOD : n < 0 ? RED : TEXT),
  plus = n => (n > 0 ? "+" : "") + money(n);

/** Several calls on one round, yours and your agents', as the one bet they add up to. */
function Both({ calls }) {
  const [up, down] = eitherWay(calls),
    cell = (label, n) => (
      <div style={{ flex: 1, padding: "14px 18px 15px" }}>
        <div style={{ fontSize: 14, color: MUTED }}>{label}</div>
        <div style={{ fontSize: 24, fontWeight: 760, letterSpacing: "-0.035em", color: inkOf(n), marginTop: 2 }}>
          {plus(n)}
        </div>
      </div>
    );
  return (
    <div style={{ display: "flex", borderBottom: "1px solid " + BSOFT }}>
      {cell("If Up wins", up)}
      <div style={{ width: 1, background: BSOFT }} />
      {cell("If Down wins", down)}
    </div>
  );
}

// Your calls on their round's page: how much each is up or down, and closing it, the same way a trade on XLM works.
// With several, your agents' among them, each is one line that opens, under what the round makes you either way.
// wide: there's a ticket beside the chart, so each is one row across the page.
// onFriend(p): a link for a friend to bet on the same round.
export default function PositionsPanel({ positions, feed, onSell, onFriend, wide }) {
  const roomy = useRoomy(),
    [now, setNow] = useState(Date.now()),
    [open, setOpen] = useState(null),
    many = positions.length > 1,
    on = positions.filter(p => !p.ended && !p.placing && !p.pricing);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  if (!positions.length) return null;
  return (
    <section style={{ marginTop: 20, fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
      <h2 style={{ fontSize: 18, fontWeight: 700, color: TEXT, letterSpacing: "-0.02em", margin: "0 2px 10px" }}>
        {positions.length > 1 ? "Your calls" : "Your call"}
      </h2>
      <div
        style={{
          background: CARD,
          border: "1px solid " + BORDER,
          borderRadius: 24,
          overflow: "hidden",
          boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
        }}
      >
        <Reveal show={on.length > 1}>
          <Both calls={on} />
        </Reveal>
        {positions.map((p, i) => {
          const s = status(p, feed, now),
            { value, late } = saleOf(p, feed, now),
            made = value === null ? null : Math.round((value - p.amt) * 100) / 100,
            side = p.side === "up" ? "Up" : "Down";
          const by = callerOf(p),
            tone = made === null ? s.color : inkOf(made),
            result = made === null ? s.busy ? <Busy dots={s.dots}>{s.main}</Busy> : s.main : plus(made),
            time =
              p.settlesAt > now &&
              (p.start > now ? "Starts in " + left((p.start - now) / 1000) : left((p.settlesAt - now) / 1000));
          const face = by ? (
            <Orb seed={by.face} size={36} pace={p.ended ? "on" : "busy"} />
          ) : (
            <img
              src={coinOf(p.roundKey).logo}
              alt=""
              style={{ width: 36, height: 36, borderRadius: "50%", flexShrink: 0 }}
            />
          );
          const friend = look =>
            onFriend &&
            !by &&
            !late &&
            !p.selling && (
              <button
                onClick={() => onFriend(p)}
                style={{ ...solid, background: BRAND_TINT, color: BRAND, fontWeight: 700, ...look }}
              >
                Bet with a friend
              </button>
            );
          if (wide)
            return (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  minHeight: 82,
                  padding: "12px 14px 12px 18px",
                  borderTop: i ? "1px solid " + BSOFT : "none",
                  whiteSpace: "nowrap",
                  boxSizing: "border-box",
                }}
              >
                {face}
                <span style={{ flex: "0 0 auto", minWidth: roomy ? 128 : 84 }}>
                  <span
                    style={{ display: "block", fontSize: 16, fontWeight: 650, letterSpacing: "-0.015em", color: TEXT }}
                  >
                    {side} {money(p.amt).replace(".00", "")}
                  </span>
                  <span style={{ display: "block", marginTop: 3, fontSize: 13.5, color: MUTED }}>
                    {by ? by.name : "You"}
                  </span>
                </span>
                {s.busy || p.ended || p.pricing ? (
                  <span
                    style={{
                      flex: 1,
                      minWidth: 0,
                      fontSize: 15,
                      color: MUTED,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {s.sub}
                  </span>
                ) : (
                  <>
                    {roomy && <Cell k="Called at">{Math.round(p.entryPct)}%</Cell>}
                    <Cell k={`Pays if ${side}`}>{money(p.toWin)}</Cell>
                    <Cell k={p.start > now ? "Starts in" : "Ends in"}>
                      {left(Math.max(0, ((p.start > now ? p.start : p.settlesAt) - now) / 1000))}
                    </Cell>
                  </>
                )}
                {made === null || p.ended ? (
                  <span style={{ fontSize: 16, fontWeight: 700, color: tone, paddingRight: 6 }}>{result}</span>
                ) : (
                  <Cell k="Profit" ink={tone}>
                    {result}
                  </Cell>
                )}
                {!(s.busy || p.ended || p.pricing) &&
                  friend({ minHeight: 46, padding: "0 18px", borderRadius: 999, fontSize: 15, flexShrink: 0 })}
                {!(s.busy || p.ended || p.pricing) &&
                  (late ? (
                    <span style={{ minWidth: 148, fontSize: 14, color: MUTED, textAlign: "center" }}>
                      Too late to close
                    </span>
                  ) : (
                    <button
                      disabled={p.selling || value === null}
                      onClick={() => onSell({ pos: p, value })}
                      style={{
                        ...solid,
                        minWidth: 148,
                        minHeight: 46,
                        padding: "0 16px",
                        borderRadius: 999,
                        fontSize: 15,
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {p.selling ? <Busy>Closing it</Busy> : value === null ? "Close it" : `Close ${money(value)}`}
                    </button>
                  ))}
              </div>
            );
          const more = (
            <>
              <Reveal show={!!(p.ended || p.placing || p.pricing)}>
                <div style={{ fontSize: 14, color: MUTED, paddingTop: 3 }}>
                  {s.sub}
                  {by && !many ? `, by ${by.name.replace(/^Agent\b/, "your agent")}` : ""}
                </div>
              </Reveal>
              <Reveal show={!(p.ended || p.placing || p.pricing)}>
                <>
                  <div style={{ margin: "10px 0 14px" }}>
                    <Rows
                      rows={[
                        [by ? "It called" : "You called", `${side} at ${Math.round(p.entryPct)}%`],
                        by && !many && ["Called by", by.name.replace(/^Agent\b/, "Your agent")],
                        [by ? "It put in" : "You put in", money(p.amt)],
                        [`Pays if ${side}`, money(p.toWin)],
                      ]}
                    />
                  </div>
                  {late ? (
                    <div style={{ fontSize: 14, color: MUTED, textAlign: "center", padding: "6px 0" }}>
                      Too late to close. The result is almost in.
                    </div>
                  ) : (
                    <button
                      disabled={p.selling || value === null}
                      onClick={() => onSell({ pos: p, value })}
                      style={{
                        ...solid,
                        width: "100%",
                        minHeight: 54,
                        borderRadius: 18,
                        fontSize: 16.5,
                        fontWeight: 700,
                      }}
                    >
                      {p.selling ? (
                        <Busy>Closing it</Busy>
                      ) : value === null ? (
                        "Close it"
                      ) : (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                          Close <Usdc size={19} />
                          {money(value)}
                        </span>
                      )}
                    </button>
                  )}
                  {friend({ width: "100%", minHeight: 54, marginTop: 10, borderRadius: 18, fontSize: 16.5 })}
                </>
              </Reveal>
            </>
          );
          return (
            <div
              key={i /* the same card from placing it to its result, so it grows instead of being swapped */}
              style={{ padding: many ? "0 18px" : 18, borderTop: i ? "1px solid " + BSOFT : "none" }}
            >
              {many ? (
                <>
                  <button
                    aria-expanded={open === p.id}
                    onClick={() => {
                      haptic.light();
                      setOpen(o => (o === p.id ? null : p.id));
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      width: "100%",
                      minHeight: 68,
                      padding: 0,
                      border: "none",
                      background: "none",
                      fontFamily: SF,
                      textAlign: "left",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {face}
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span
                        style={{
                          display: "block",
                          fontSize: 15.5,
                          fontWeight: 700,
                          letterSpacing: "-0.01em",
                          color: TEXT,
                        }}
                      >
                        {side} {money(p.amt).replace(".00", "")}
                      </span>
                      <span
                        style={{
                          display: "block",
                          fontSize: 14,
                          color: MUTED,
                          marginTop: 2,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {by ? by.name.replace(/^./, l => l.toUpperCase()) : "You"}
                      </span>
                    </span>
                    <span
                      style={{
                        fontSize: 17,
                        fontWeight: 750,
                        letterSpacing: "-0.02em",
                        color: tone,
                        transition: "color .35s",
                      }}
                    >
                      {result}
                    </span>
                  </button>
                  <Reveal show={open === p.id}>
                    <div style={{ paddingBottom: 16 }}>{more}</div>
                  </Reveal>
                </>
              ) : (
                <>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      justifyContent: "space-between",
                      gap: 12,
                      whiteSpace: "nowrap",
                    }}
                  >
                    <span
                      style={{
                        fontSize: made === null ? 24 : 32,
                        fontWeight: 760,
                        letterSpacing: "-0.035em",
                        color: tone,
                        transition: "color .35s",
                      }}
                    >
                      {result}
                    </span>
                    {time && <span style={{ fontSize: 15.5, fontWeight: 650, color: MUTED }}>{time}</span>}
                  </div>
                  {more}
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
