import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { coinOf, XLM_LOGO } from "../../constants/config";
import { BRAND, BRAND_TINT, CARD2, CARD3, DIM, GREEN, RED, SF, TEXT } from "../../constants/theme";
import { agentOf, ago, short } from "../../contracts/api";
import { box, Face as Letter, quiet, roundLabel, signed, Slots, solid, tone } from "../agents/AgentCard";
import Art, { GREY, PAPER } from "../agents/Art";
import LiveCall from "../agents/LiveCall";
import Circle from "../common/Face";
import Reveal, { Fold } from "../common/Reveal";
import { useRoomy } from "../../hooks/useWide";
import { at, sideOf, usd } from "../perps/Ticket";
import { linesOf } from "./signals";

const whole = n => "$" + Math.round(n).toLocaleString("en-US"); // what they did lines up under their name where there's room
const pctOf = n =>
  n === null ? null : `${n < 0 ? "-" : "+"}${Math.abs(n) < 10 ? Math.abs(n).toFixed(1) : Math.round(Math.abs(n))}%`;
const line = { display: "flex", alignItems: "center", gap: 12, whiteSpace: "nowrap" },
  tap = {
    display: "block",
    width: "100%",
    border: "none",
    textAlign: "left",
    fontFamily: SF,
    color: TEXT,
    cursor: "pointer",
  };
const calm = { ...tap, padding: "13px 15px", borderRadius: 20, background: CARD2 };
const Way = ({ way, children }) => <span style={{ color: way > 0 ? GREEN : RED }}>{children}</span>;
const Made = ({ n, pct, size = 17 }) => (
  <span style={{ textAlign: "right" }}>
    <span style={{ display: "block", fontSize: size, fontWeight: 750, letterSpacing: "-0.025em", color: tone(n) }}>
      {signed(n)}
    </span>
    {pct && (
      <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: tone(n), marginTop: 1 }}>{pct}</span>
    )}
  </span>
);

/** A trade that's on: one row. Close to liquidation, it shows how much of the way there the price is, and both prices. */
function Open({ p, onOpen }) {
  const t = p.trade,
    still = useReducedMotion();
  return (
    <button className="arow" onClick={onOpen} style={calm}>
      <span style={line}>
        <img src={XLM_LOGO} alt="" width={38} height={38} style={{ borderRadius: "50%" }} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 16.5, fontWeight: 700, letterSpacing: "-0.015em" }}>
            <Way way={t.way}>{sideOf(t.way)}</Way> {whole(t.size)}
          </span>
          <span style={{ display: "block", fontSize: 13.5, color: DIM, marginTop: 1 }}>
            XLM at {Math.round(t.boost)}x
          </span>
        </span>
        <Made n={p.profit} pct={pctOf(p.pct)} />
      </span>
      {p.near !== null && (
        <span style={{ display: "block", marginTop: 16, fontVariantNumeric: "tabular-nums" }}>
          <span
            aria-hidden="true"
            style={{ display: "block", position: "relative", height: 8, borderRadius: 99, background: CARD3 }}
          >
            <motion.span
              initial={still ? false : { width: "0%" }}
              animate={{ width: Math.max(4, p.near * 100) + "%" }}
              transition={{ duration: 0.8, ease: [0.32, 0.72, 0, 1] }}
              style={{ position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 99, background: RED }}
            >
              <span
                style={{
                  position: "absolute",
                  right: -4,
                  top: "50%",
                  width: 18,
                  height: 18,
                  marginTop: -9,
                  boxSizing: "border-box",
                  borderRadius: "50%",
                  border: "4px solid #fff",
                  background: RED,
                  boxShadow: "0 1px 4px rgba(0,0,0,.25)",
                }}
              />
            </motion.span>
          </span>
          <span style={{ display: "flex", justifyContent: "space-between", marginTop: 11 }}>
            {[
              ["Now", p.price, TEXT],
              ["Liquidation", t.out, RED],
            ].map(([k, v, ink], i) => (
              <span key={k} style={{ textAlign: i ? "right" : "left" }}>
                <span style={{ display: "block", fontSize: 13.5, color: DIM }}>{k}</span>
                <span
                  style={{
                    display: "block",
                    marginTop: 1,
                    fontSize: 17,
                    fontWeight: 700,
                    letterSpacing: "-0.02em",
                    color: ink,
                  }}
                >
                  {at(v)}
                </span>
              </span>
            ))}
          </span>
        </span>
      )}
    </button>
  );
}

/** How something ended: the price as it went, cut out like a sticker, and what it made. Green for a win, grey for a loss. */
function Ended({ p, bars, price, paths, onOpen }) {
  const { trade: t, call: c } = p,
    won = p.profit > 0,
    path = c?.openPrice && c.closePrice && paths?.[`${c.open}-${c.close}`]?.map(([s, v]) => [s * 1000, v]);
  const real = t
      ? linesOf(t, bars, price)
      : path
        ? [[c.open * 1000, c.openPrice], ...path.slice(1, -1), [c.close * 1000, c.closePrice]]
        : null,
    rose = t
      ? t.way * p.profit > 0
      : c.openPrice && c.closePrice
        ? c.closePrice >= c.openPrice
        : won === (c.side === "Up");
  return (
    <button
      className="arow"
      onClick={onOpen}
      style={{
        ...tap,
        background: "none",
        padding: 0,
        color: "inherit",
        display: "grid",
        gridTemplateColumns: "minmax(0,1fr) auto",
        alignItems: "center",
        gap: 14,
      }}
    >
      <span style={{ maxWidth: 210 }}>
        <Art
          kind={rose ? "move" : "drop"}
          real={real}
          xlm={!!t}
          line={won ? "#5fbf83" : "#d98a84"}
          rim={won ? BRAND : "#4a4a52"}
        />
      </span>
      <span style={{ textAlign: "right", whiteSpace: "nowrap" }}>
        <span style={{ display: "block", fontSize: 14.5, fontWeight: 600, opacity: 0.8 }}>
          {t ? `${sideOf(t.way)} XLM${t.boost ? ` ${Math.round(t.boost)}x` : ""}` : `${c.side}, ${roundLabel(c.round)}`}
        </span>
        <span style={{ display: "block", fontSize: 34, fontWeight: 820, letterSpacing: "-0.055em", lineHeight: 1.12 }}>
          {signed(p.profit)}
        </span>
        {p.pct !== null && (
          <span style={{ display: "block", marginTop: 1, fontSize: 14.5, fontWeight: 600, opacity: 0.8 }}>
            {pctOf(p.pct)}
          </span>
        )}
      </span>
    </button>
  );
}

/** Someone's last calls, as wins and losses. */
const Run = ({ p, onOpen }) => (
  <button className="arow" onClick={onOpen} style={calm}>
    <span style={line}>
      <img src={coinOf(p.calls[0].round).logo} alt="" width={38} height={38} style={{ borderRadius: "50%" }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 16.5, fontWeight: 700, letterSpacing: "-0.015em" }}>Up or down</span>
        <span style={{ display: "block", fontSize: 13.5, color: DIM, marginTop: 1 }}>Last {p.calls.length} calls</span>
      </span>
      <Made n={p.profit} />
    </span>
    <span style={{ display: "block", marginTop: 14 }}>
      <Slots calls={p.calls} />
    </span>
  </button>
);

/** People who did the same thing together: a line for each. t is their trade, or their own post when it was a call. */
const Together = ({ p, me, onPerson }) => (
  <div style={{ ...calm, padding: "4px 0", cursor: "default", boxSizing: "border-box" }}>
    {p.list.slice(0, 4).map(t => (
      <button
        key={t.agent ?? t.who}
        className="arow"
        onClick={() => onPerson(t)}
        style={{ ...tap, ...line, display: "flex", minHeight: 56, padding: "6px 16px", background: "none" }}
      >
        {t.agent ? <Letter name={t.face ?? t.agent} size={34} /> : <Circle seed={t.who} size={34} />}
        <span style={{ flex: 1, minWidth: 0, fontSize: 15.5, fontWeight: 700 }}>
          {t.agent ? agentOf(t.who, t.name, me) : t.who === me ? "You" : short(t.who).slice(0, 4)}
          <span style={{ display: "block", fontSize: 13.5, fontWeight: 400, color: DIM, marginTop: 1 }}>
            {t.call ? (
              <>
                <Way way={t.call.side === "Up" ? 1 : -1}>{t.call.side}</Way> {usd(t.call.amount)} at{" "}
                {Math.round(t.call.chance / 100)}%
              </>
            ) : (
              <>
                <Way way={t.way}>{sideOf(t.way)}</Way> {whole(t.size)} at {Math.round(t.boost)}x
              </>
            )}
          </span>
        </span>
        <Made n={t.profit} size={16} />
      </button>
    ))}
  </div>
);

/** What people are doing, newest first, straight on the page. Whoever is playing right now comes first. rank(post): { n, won, closed }, how
 *  their week is going. copying: who you copy already. onCopy(post) for a trader, onLike(post) for an agent: no button without them.
 *  nudge: { face, say, label, go }, something to do about it, after the second post. live: what a running call is drawn from. */
export default function Posts({
  list,
  more,
  onMore,
  bars,
  price,
  paths,
  me,
  live,
  mobile,
  nudge,
  rank,
  copying,
  onOpen,
  onCopy,
  onLike,
}) {
  const roomy = useRoomy();
  const post = p => {
    const r = rank(p),
      you = p.who === me && !p.trade && !p.agent,
      chip =
        r?.n < 3
          ? `#${r.n + 1} this week`
          : r?.closed && Math.round(r.net) && !(mobile && p.agent)
            ? `${r.net < 0 ? "-" : "+"}${usd(Math.abs(Math.round(r.net)))} overall`
            : null /* what they made, never how often: 6 wins of 8 can still be down $451 */,
      open = () => onOpen(p),
      group = p.kind === "group",
      ahead = r?.net > 0,
      copy =
        !ahead || p.near != null
          ? null
          : p.trade
            ? p.who !== me && (() => onCopy(p))
            : p.agent && p.rule && p.who !== me && onLike && (() => onLike(p));
    const button = copy && (
      <button
        onClick={copy}
        style={{
          ...quiet,
          minHeight: 40,
          padding: "0 18px",
          borderRadius: 999,
          flexShrink: 0,
          ...(p.kind === "end" && { background: "rgba(255,255,255,.85)", color: BRAND }),
        }}
      >
        {p.trade && copying.has(p.who) ? "Copying" : "Copy"}
      </button>
    );
    return (
      <article
        key={p.id}
        style={{
          ...(p.kind === "end" ? (p.profit > 0 ? PAPER : GREY) : { ...box, color: TEXT }),
          borderRadius: 26,
          padding: "14px 14px 15px",
          ...(roomy ? { display: "flex", flexDirection: "column", boxSizing: "border-box" } : { marginBottom: 10 }),
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
          <button
            className="arow"
            onClick={open}
            disabled={group}
            style={{
              ...tap,
              display: "flex",
              alignItems: "center",
              gap: 12,
              flex: 1,
              minWidth: 0,
              width: "auto",
              padding: 0,
              background: "none",
              cursor: group ? "default" : "pointer",
            }}
          >
            {group ? (
              <span aria-hidden="true" style={{ display: "flex", width: 44, flexShrink: 0 }}>
                {p.list.slice(0, 2).map((t, k) => (
                  <span
                    key={t.who}
                    style={{ display: "flex", marginLeft: k ? -14 : 0, borderRadius: 10, border: "2px solid #fff" }}
                  >
                    <Circle seed={t.who} size={28} />
                  </span>
                ))}
              </span>
            ) : p.agent ? (
              <Letter name={p.face ?? p.agent} size={42} />
            ) : (
              <Circle seed={p.who} size={42} />
            )}
            <span style={{ minWidth: 0, whiteSpace: "nowrap" }}>
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 16.5,
                  fontWeight: 700,
                  letterSpacing: "-0.015em",
                }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                  {group ? p.did : p.agent ? agentOf(p.who, p.name, me) : you ? "You" : short(p.who).slice(0, 4)}
                </span>
                {chip && !group && (
                  <span
                    style={{
                      padding: "3px 8px",
                      borderRadius: 99,
                      background: r?.net < 0 && r.n >= 3 ? "#fcefee" : BRAND_TINT,
                      color: r?.net < 0 && r.n >= 3 ? RED : BRAND,
                      ...(p.kind === "end" && { background: "rgba(255,255,255,.8)" }),
                      fontSize: 12.5,
                      fontWeight: 650,
                      letterSpacing: 0,
                    }}
                  >
                    {chip}
                  </span>
                )}
              </span>
              <span
                style={{
                  display: "block",
                  fontSize: 14.5,
                  color: p.kind === "end" ? "inherit" : DIM,
                  opacity: p.kind === "end" ? 0.75 : 1,
                  marginTop: 1,
                }}
              >
                {p.kind === "live" ? (
                  <>
                    <span className="livedot" aria-hidden="true" />
                    Playing now
                  </>
                ) : p.near != null ? (
                  <>
                    <span className="livedot hot" aria-hidden="true" />
                    {p.did}
                  </>
                ) : group ? (
                  `${p.call ? `${coinOf(p.call.round).name}, ${roundLabel(p.call.round)}` : "Perps"}, ${ago(p.t)}`
                ) : p.trade && !p.trade.from && !p.trade.to ? (
                  p.did
                ) : (
                  `${p.did}, ${ago(p.t)}`
                )}
              </span>
            </span>
          </button>
          {button}
        </div>
        <div style={roomy ? { flex: 1, display: "grid", gridTemplateColumns: "minmax(0,1fr)" } : undefined}>
          {p.kind === "live" ? (
            <LiveCall key={p.call.id} watching bare c={p.call} live={live} mobile={mobile} />
          ) : group ? (
            <Together p={p} me={me} onPerson={t => onOpen(p.call ? t : { ...p, who: t.who, trade: t })} />
          ) : p.kind === "open" ? (
            <Open p={p} onOpen={open} />
          ) : p.kind === "run" ? (
            <Run p={p} onOpen={open} />
          ) : (
            <Ended p={p} bars={bars} price={price} paths={paths} onOpen={open} />
          )}
        </div>
      </article>
    );
  };
  // With room for two, cards sit in even rows, and one with nobody beside it is left out: stretched over a whole row it falls apart. Whoever is playing now takes a row.
  const half = p => p.kind !== "live",
    odd = l => l.filter(half).length % 2 > 0,
    some = list.slice(0, more + (roomy && odd(list.slice(0, more)) ? 1 : 0)),
    lone = roomy && some.length > 1 && odd(some) ? some.findLast(half) : null,
    shown = some.filter(p => p !== lone);
  const ask = nudge && (
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "12px 14px",
          marginBottom: roomy ? 0 : 10,
          padding: "14px 16px",
          borderRadius: 26,
          background: BRAND_TINT,
        }}
      >
        <Letter name={nudge.face} size={40} />
        <span
          style={{
            flex: "999 1 210px",
            minWidth: 0,
            fontSize: 15.5,
            fontWeight: 650,
            lineHeight: 1.35,
            color: TEXT,
            textWrap: "balance",
          }}
        >
          {nudge.say}
        </span>
        <button
          onClick={nudge.go}
          style={{ ...solid, flex: roomy ? "none" : "1 0 auto", minHeight: 44, padding: "0 18px", borderRadius: 999 }}
        >
          {nudge.label}
        </button>
      </div>
    ),
    after = shown.findIndex((p, i) => i > 0 && (!roomy || !odd(shown.slice(0, i + 1)))); // it never splits a row
  return (
    <section aria-label="Latest" style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
      {!list.length ? (
        <div style={{ padding: "22px 2px 28px", fontSize: 15, color: DIM }}>Nothing big in the last two days.</div>
      ) : roomy ? (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 12 }}>
          {shown.flatMap((p, i) => [
            <motion.div
              key={p.id}
              layout="position"
              transition={{ duration: 0.42, ease: [0.32, 0.72, 0, 1] }}
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0,1fr)",
                minWidth: 0,
                gridColumn: half(p) ? undefined : "1 / -1",
              }}
            >
              {post(p)}
            </motion.div>,
            i === after && ask && (
              <div key="agent" style={{ gridColumn: "1 / -1" }}>
                {ask}
              </div>
            ),
          ])}
        </div>
      ) : (
        <AnimatePresence initial={false}>
          {shown.flatMap((p, i) => [
            <Fold key={p.id}>{post(p)}</Fold>,
            i === after && ask && <Fold key="agent">{ask}</Fold>,
          ])}
        </AnimatePresence>
      )}
      <Reveal show={list.length > some.length}>
        <button
          onClick={onMore}
          style={{ ...quiet, width: "100%", minHeight: 50, borderRadius: 999, marginTop: roomy ? 12 : 2 }}
        >
          Show more
        </button>
      </Reveal>
    </section>
  );
}
