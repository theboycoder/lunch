import { useCallback, useEffect, useState } from "react";
import Face from "../common/Face";
import { AnimatePresence, motion } from "motion/react";
import { BSOFT, DIM, GREEN, RED, SF, TEXT } from "../../constants/theme";
import { cache, agentOf, ago, getCalls, getCopies, getFeed, getMe, short } from "../../contracts/api";
import { coinOf, XLM_LOGO } from "../../constants/config";
import { box, Face as Agent, riding, roundLabel, signed, tone } from "../agents/AgentCard";
import Skeleton from "../common/Skeleton";
import { CopySheet } from "./Copy";
import { every } from "./live";

const whole = n => "$" + Math.round(n).toLocaleString("en-US");
/** What it was, the same way every time: the side in its colour, then how much. What they did with it goes under it. */
const Way = ({ up, name, size }) => (
    <>
      <span style={{ color: up ? GREEN : RED }}>{name}</span> {size}
    </>
  ),
  DID = { open: "opened", more: "added", less: "trimmed", close: "closed", wiped: "liquidated" };

/** Whose it is, with the coin it was on. */
const Who = ({ e }) => (
  <span style={{ position: "relative", flexShrink: 0, display: "inline-flex" }}>
    {e.agent ? <Agent name={e.face} size={40} /> : <Face seed={e.who} />}
    <img
      src={e.call ? coinOf(e.call.round).logo : XLM_LOGO}
      alt={e.call ? coinOf(e.call.round).name : "XLM"}
      width={18}
      height={18}
      style={{
        position: "absolute",
        right: -4,
        bottom: -3,
        borderRadius: "50%",
        border: "2px solid #fff",
        background: "#fff",
      }}
    />
  </span>
);
/** Bitcoin calls as feed rows: each caller's latest, newest first. */
export function callsOf(calls) {
  const seen = new Set();
  return calls
    .map(c => ({ id: c.id, call: c, who: c.account, name: c.name, agent: c.agent, face: c.face, t: c.time }))
    .filter(e => {
      const k = e.agent ?? e.who;
      return !seen.has(k) && seen.add(k);
    });
}
/** What a row says: what happened, when, and on the right how it went. */
function wordsOf(e, copying, me) {
  const by = e.agent ? agentOf(e.who, e.name, me) : e.who === me ? "You" : e.name ? "@" + e.name : e.who.slice(0, 4);
  if (e.call) {
    const c = e.call,
      live = riding(c),
      left = c.close * 1000 - Date.now();
    return [
      <Way up={c.side === "Up"} name={c.side} size={"$" + c.amount} />,
      `${by}, ${roundLabel(c.round)} round`,
      live ? "Live" : c.result === "open" ? "Waiting" : signed(c.profit),
      live ? (left < 60_000 ? "Finishing" : `${Math.ceil(left / 60_000)} min left`) : ago(e.t),
      live || c.result === "open" ? TEXT : tone(c.profit),
    ];
  }
  if (e.week)
    return [
      short(e.who),
      copying ? "You're copying them" : "Perps",
      signed(e.week.net),
      `Won ${e.week.won} of ${e.week.closed}`,
      tone(e.week.net),
    ];
  const r = e.record;
  return [
    <Way up={e.way > 0} name={e.way > 0 ? "Long" : "Short"} size={whole(e.size)} />,
    copying ? "You're copying them" : `${by} ${DID[e.kind]}, ${ago(e.t)}`,
    ...(e.profit !== null
      ? [signed(e.profit), "this trade", tone(e.profit)]
      : r?.closed
        ? [signed(r.net), "this week", tone(r.net)]
        : ["New", "no record", DIM]),
  ];
}

/** Copying someone. look opens their sheet: how they trade, and what copying them would do with your money. onChat: opens the agent that copies them, once it's on. */
export function useCopying({ me, onMe, login, onChat }) {
  const [copies, setCopies] = useState([]),
    [sheet, setSheet] = useState(null);
  const load = useCallback(() => getCopies().then(setCopies, () => {}), []);
  useEffect(() => {
    if (!me) return setCopies([]);
    return every(12_000, load);
  }, [!!me, load]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = agent => {
      setSheet(null);
      load();
      getMe().then(onMe, () => {});
      if (agent) onChat?.(agent);
    },
    on = new Set(copies.filter(c => c.state !== "done").map(c => c.who));
  return {
    me: me?.address,
    look: setSheet,
    copies,
    load,
    on,
    sheet: () => (
      <AnimatePresence>
        {sheet && (
          <CopySheet
            key="copy"
            t={sheet}
            on={on.has(sheet.who)}
            me={me}
            cash={(me?.cash ?? 0) + (me?.pot ?? 0)}
            login={login}
            onClose={() => setSheet(null)}
            onDone={done}
          />
        )}
      </AnimatePresence>
    ),
  };
}

/** The rows: each trader's latest move, newest first. A new one slides in at the top. Tapping one opens whoever made it: their page, or where copying.look goes. */
export function FeedRows({ list, copying, onOpen }) {
  return (
    <AnimatePresence initial={false}>
      {list.map((e, i) => {
        const [title, sub, right, under, ink] = wordsOf(e, copying.on.has(e.who), copying.me);
        return (
          <motion.div
            key={e.id}
            initial={{ height: 0 }}
            animate={{ height: "auto" }}
            exit={{ height: 0 }}
            transition={{ duration: 0.42, ease: [0.32, 0.72, 0, 1] }}
            style={{ overflow: "hidden" }}
          >
            <button
              className="arow"
              onClick={() =>
                onOpen
                  ? onOpen(e.call ? { agent: e.agent, who: e.who } : { trader: e.who, record: e.record })
                  : copying.look(e)
              }
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                width: "100%",
                minHeight: 72,
                padding: "10px 18px 10px 16px",
                border: "none",
                borderTop: i ? "1px solid " + BSOFT : "none",
                background: "none",
                textAlign: "left",
                fontFamily: "inherit",
                color: TEXT,
                cursor: "pointer",
              }}
            >
              <Who e={e} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span
                  style={{
                    display: "block",
                    fontSize: 15.5,
                    fontWeight: 650,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {title}
                </span>
                <span style={{ display: "block", fontSize: 13.5, color: DIM, marginTop: 3, whiteSpace: "nowrap" }}>
                  {sub}
                </span>
              </span>
              <span style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                <span style={{ display: "block", fontSize: 15.5, fontWeight: 700, color: ink }}>{right}</span>
                <span style={{ display: "block", fontSize: 13.5, color: DIM, marginTop: 3 }}>{under}</span>
              </span>
            </button>
          </motion.div>
        );
      })}
    </AnimatePresence>
  );
}

/** Home's live trades: Bitcoin calls on lunch and real XLM trades on Zenex, as they happen. only: just the calls, under a round. */
export default function Feed({ me, onMe, login, onAll, onOpen, only }) {
  const [trades, setTrades] = useState(cache.feed),
    [calls, setCalls] = useState(cache.calls?.calls),
    copying = useCopying({ me, onMe, login });
  useEffect(
    () =>
      every(5_000, () =>
        Promise.all([
          getFeed().then(setTrades, () => setTrades(l => l ?? [])),
          getCalls().then(
            d => setCalls(d.calls),
            () => setCalls(l => l ?? []),
          ),
        ]),
      ),
    [],
  );
  const list =
    trades &&
    calls &&
    [...(only ? [] : trades), ...callsOf(calls)]
      .filter(e => e.t > Date.now() - 86_400_000 && !(e.size < 1) /* a few cents of dust says "$0" */)
      .sort((a, b) => b.t - a.t)
      .slice(0, 6);
  if (list && !list.length) return null; // nothing to show is better than an empty box
  return (
    <section style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
      <div
        style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "34px 2px 12px" }}
      >
        <h2 style={{ fontSize: 20, fontWeight: 650, color: TEXT, letterSpacing: "-0.02em" }}>
          {only ? "Live calls" : "Live trades"}
        </h2>
        <button
          className="nav-item"
          onClick={onAll}
          style={{
            border: "none",
            background: "none",
            padding: "13px 8px",
            margin: "-13px -8px",
            fontFamily: SF,
            fontSize: 14,
            fontWeight: 600,
            color: DIM,
            cursor: "pointer",
          }}
        >
          See all →
        </button>
      </div>
      {list ? (
        <div style={{ ...box, borderRadius: 24, overflow: "hidden" }}>
          <FeedRows list={list} copying={copying} onOpen={onOpen} />
        </div>
      ) : (
        <Skeleton h={434} r={24} />
      )}
      {copying.sheet()}
    </section>
  );
}
