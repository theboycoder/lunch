import { useEffect, useState } from "react";
import { BSOFT, CARD2, DIM, GREEN, GREENL, RED, REDL, TEXT } from "../../constants/theme";
import { ago, cache, getBars, getCalls, getFeed, getPerps, getTraders, short } from "../../contracts/api";
import Circle from "../common/Face";
import Skeleton from "../common/Skeleton";
import { fast } from "../perps/Copy";
import Who, { callerOf, readWho, traderOf } from "../social/Who";
import Crowd from "../perps/Crowd";
import { FeedRows } from "../perps/Feed";
import { often, riskOf, worst } from "../perps/danger";
import { every } from "../perps/live";
import { sideOf } from "../perps/Ticket";
import { winnersIn, winnersSay } from "../perps/winners";
import { box, quiet, signed, solid } from "./AgentCard";
import ChartCard from "./ChartCard";
import { chartOf, keyOf, readKey, saysOf } from "./charts";
import Screen, { Enter } from "./Talk";

const whole = n => "$" + Math.round(n).toLocaleString("en-US"),
  BOOSTS = [2, 5, 10, 19];
const away = (o, price) => Math.abs(o.out / price - 1) * 100,
  far = n => `${n < 10 ? n.toFixed(1) : Math.round(n)}%`;
/** What a trader just did, in words. */
export const moved = e =>
  `${sideOf(e.way)} ${whole(e.size)}, ${{ open: "opened", more: "added", less: "trimmed", close: "closed", wiped: "liquidated" }[e.kind]}`; // side first, then what happened, as every row reads

/** Everything the desk knows, kept fresh while Agents is open: { market, feed, look, calls }. */
export function useDesk() {
  const [market, setMarket] = useState(cache.traders),
    [feed, setFeed] = useState(cache.feed),
    [look, setLook] = useState(cache.perps),
    [calls, setCalls] = useState(cache.calls);
  useEffect(() => {
    const stops = [
      every(20_000, () => getTraders().then(setMarket, () => {})),
      every(5_000, () => getFeed().then(setFeed, () => {})),
      every(60_000, () => getPerps().then(setLook, () => {})),
      every(20_000, () => getCalls().then(setCalls, () => {})),
    ];
    return () => stops.forEach(s => s());
  }, []);
  return { market, feed, look, calls: calls?.calls };
}
/** Which way the money leans, in a few words. */
export const lean = m => {
  const s = m.up / (m.up + m.down || 1);
  return s > 0.55 ? "More money is long" : s < 0.45 ? "More money is short" : "Split about even";
};

// Each question: what you'd say, how it's heard, and what it answers from the live numbers. Its picture is drawn under the answer.
const best = d =>
  d.market.board
    .slice(0, 5)
    .map(week => ({
      id: week.who,
      who: week.who,
      week,
      record: d.feed?.find(e => e.who === week.who)?.record ?? null,
    }));
export const ASKS = [
  {
    k: "close",
    say: "Who's close to liquidation?",
    hears: /\b(liq\w*|wiped?|rekt|blow\w*)\b/,
    ready: d => d.market,
    text: ({ market: { open, price } }) => {
      const o = [...open].sort((a, b) => away(a, price) - away(b, price))[0];
      return !o
        ? "Nobody has a trade open."
        : away(o, price) < 3
          ? `One is close. If XLM ${o.way > 0 ? "falls" : "rises"} ${far(away(o, price))}, a ${whole(o.size)} ${sideOf(o.way).toLowerCase()} is gone.`
          : "Nobody's close.";
    },
  },
  {
    k: "boost",
    say: "How risky is leverage?",
    hears: /\b(leverage|safe|risky?|wild|volatil\w*|\d+x)\b/,
    ready: d => d.look?.swings,
    text: ({ look }, said) => {
      const b = Math.max(1, Math.min(look.rules.most, Number(said.match(/(\d+)\s*x\b/i)?.[1] ?? 10))),
        n = worst(look, b);
      return n < 0.005
        ? `${b}x is calm. In ${Math.round(look.swings.days / 30)} months, XLM never moved enough in a week to liquidate you.`
        : `At ${b}x, XLM moved enough to liquidate you in ${often(n).replace("of", "of past")}.`;
    },
  },
  {
    k: "winners",
    say: "What are the winners doing?",
    hears: /\b(win\w*|best|top|profit\w*|good|copy|follow|leader\w*)\b/,
    ready: d => d.market?.board.length,
    text: ({ market }) =>
      `${winnersSay(winnersIn(market))} ${market.board.filter(b => b.net > 0).length} of ${market.board.length} traders made money, after fees.`,
  },
  {
    k: "latest",
    say: "What just happened?",
    hears: /\b(latest|new\w*|just|happen\w*|recent\w*|feed|trades)\b/,
    ready: d => d.feed,
    text: () => "The latest trades, newest first.",
  },
  {
    k: "crowd",
    say: "Where's the crowd?",
    hears: /\b(crowd|open interest|oi|side|cap|room|funding|sentiment|everyone|longs?|shorts?|full)\b/,
    ready: d => d.market,
    text: ({ market: m }, said) =>
      /\b(room|cap|full)\b/i.test(said) && m.room
        ? `There's room for ${whole(m.room.up)} more long and ${whole(m.room.down)} more short.`
        : `${lean(m)}.${m.carry?.up < 0 ? " Longs get paid to hold." : m.carry?.down < 0 ? " Shorts get paid to hold." : ""}`,
  },
];

// "What is CDX3 doing?": anyone, by the first four letters of their wallet.
const WALLET = /\b([CG][A-Z2-7]{3})\b/,
  isFor = (who, id) => who.startsWith(id);
const find = ({ market, feed, calls }, id) => {
  const t =
      feed?.find(e => isFor(e.who, id)) ??
      market?.open.find(o => isFor(o.who, id)) ??
      market?.board.find(b => isFor(b.who, id)),
    theirs = (calls ?? []).filter(c => !c.agent && isFor(c.account, id));
  return t
    ? { who: t.who, record: t.record ?? null, open: market?.open.filter(o => o.who === t.who) ?? [] }
    : theirs.length
      ? { who: theirs[0].account, calls: theirs }
      : null;
};
const DOING = {
  ready: d => d.market && d.calls,
  text: (d, said) => {
    const id = said.match(WALLET)[1],
      p = find(d, id);
    if (!p) return `I can't find anyone called ${id} this week.`;
    if (p.calls) {
      const over = p.calls.filter(c => c.result !== "open"),
        made = over.reduce((s, c) => s + c.profit, 0),
        last = p.calls[0];
      return `${id} plays predictions. ${over.length ? `Won ${over.filter(c => c.profit > 0).length} of the last ${over.length}, ${signed(made)} in all. ` : ""}Their last call was ${whole(last.amount)} on ${last.side}.`;
    }
    const now = p.open
        .map(
          o =>
            `${sideOf(o.way).toLowerCase()} ${whole(o.size)} at ${Math.round(o.boost)}x, ${o.profit < 0 ? "down" : "up"} $${Math.abs(o.profit).toFixed(2)}`,
        )
        .join(", and "),
      r = p.record;
    return `${id} is ${now || "not in a trade"}.${r?.closed ? ` This week they won ${r.won} of ${r.closed}, ${signed(r.net)}.` : ""}`;
  },
};
/** Their profile, under the answer. A player's is read when it's needed. */
function Person({ id, desk, copying }) {
  const p = find(desk, id),
    [caller, setCaller] = useState(null),
    who = p?.calls && p.who;
  useEffect(() => {
    if (who) readWho({ who }).then(setCaller, () => {});
  }, [who]);
  if (!p || (who && !caller)) return who ? <Skeleton h={300} /> : null;
  return (
    <div style={{ padding: 18 }}>
      <Who {...(who ? callerOf(caller.data) : traderOf(p.who, p.record, p.open))}>
        {!who && p.record?.closed > 0 && !fast(p.record) && (
          <button
            onClick={() => copying.look({ who: p.who, record: p.record })}
            style={{ ...solid, width: "100%", minHeight: 50, marginTop: 14, borderRadius: 18, fontSize: 16 }}
          >
            Copy this trader
          </button>
        )}
      </Who>
    </div>
  );
}

const Go = ({ onXlm }) => (
  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14 }}>
    {[
      [1, "Long", GREENL, "#15803d"],
      [-1, "Short", REDL, "#b91c1c"],
    ].map(([way, name, wash, ink]) => (
      <button
        key={name}
        onClick={() => onXlm(way)}
        style={{ ...quiet, minHeight: 50, background: wash, color: ink, fontSize: 16 }}
      >
        {name}
      </button>
    ))}
  </div>
);

/** The picture under an answer. It stays live, whenever it was asked. No onXlm: the ticket is already on the page. */
export function Picture({ k, desk, copying, onXlm }) {
  const { market, feed, look } = desk,
    pad = { padding: 16 };
  if (k === "crowd")
    return (
      <div style={pad}>
        <Crowd data={market} />
        {onXlm && <Go onXlm={onXlm} />}
      </div>
    );
  if (k === "winners") return <FeedRows list={best(desk)} copying={copying} />;
  if (k === "latest") return <FeedRows list={feed.slice(0, 5)} copying={copying} />;
  if (k === "close") {
    const rows = [...market.open].sort((a, b) => away(a, market.price) - away(b, market.price)).slice(0, 5);
    return (
      rows.length > 0 &&
      rows.map((o, i) => {
        const n = away(o, market.price),
          near = n < 3;
        return (
          <button
            key={o.who + o.way}
            className="arow"
            onClick={() => copying.look(o)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              width: "100%",
              minHeight: 70,
              padding: "10px 16px",
              border: "none",
              borderTop: i ? "1px solid " + BSOFT : "none",
              background: "none",
              textAlign: "left",
              fontFamily: "inherit",
              color: TEXT,
              cursor: "pointer",
            }}
          >
            <Circle seed={o.who} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 15.5,
                  fontWeight: 650,
                  whiteSpace: "nowrap",
                }}
              >
                <span>
                  <span style={{ color: o.way > 0 ? GREEN : RED }}>{sideOf(o.way)}</span> {whole(o.size)}
                </span>
                <span style={{ color: near ? RED : TEXT }}>{far(n)} away</span>
              </span>
              <span
                aria-hidden="true"
                style={{
                  display: "block",
                  height: 8,
                  marginTop: 8,
                  borderRadius: 99,
                  background: CARD2,
                  overflow: "hidden",
                }}
              >
                <span
                  style={{
                    display: "block",
                    height: "100%",
                    width: Math.max(4, Math.min(100, n * 5)) + "%",
                    borderRadius: 99,
                    background: near ? RED : GREEN,
                    transition: "width .4s",
                  }}
                />
              </span>
            </span>
          </button>
        );
      })
    );
  }
  return (
    <div style={pad}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5, color: DIM, marginBottom: 2 }}>
        <span>Leverage</span>
        <span>Would have liquidated you</span>
      </div>
      {BOOSTS.filter(b => b <= look.rules.most).map(b => {
        const n = worst(look, b),
          risk = riskOf(n);
        return (
          <div
            key={b}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              minHeight: 44,
              fontSize: 15.5,
              fontWeight: 650,
              color: TEXT,
              whiteSpace: "nowrap",
            }}
          >
            <span style={{ width: 40 }}>{b}x</span>
            <span
              style={{ flex: 1, color: risk === "High risk" ? RED : risk === "Medium risk" ? "#a16207" : "#15803d" }}
            >
              {risk}
            </span>
            <span style={{ color: DIM, fontWeight: 550 }}>{often(n)}</span>
          </div>
        );
      })}
      {onXlm && <Go onXlm={onXlm} />}
    </div>
  );
}
const Card = ({ children }) => (
  <div style={{ ...box, borderRadius: 22, overflow: "hidden", fontVariantNumeric: "tabular-nums" }}>{children}</div>
);

/** The question in a message, if it's one the market can answer. xlm: the chat is about XLM, so fewer words are needed to tell. */
export function askOf(text, xlm) {
  const wallet = text.match(WALLET)?.[1];
  if (wallet && /\b(what|who|how|doing|trading|about)\b/i.test(text)) return { ...DOING, k: "who:" + wallet };
  const t = text.toLowerCase(),
    a = ASKS.find(a => a.say === text) ?? ASKS.find(a => a.hears.test(t));
  if (a?.say !== text && /\b(should (i|we|you)|(do )?you think|would you|worth it|good (time|idea))\b/.test(t))
    return null; // wants the agent's own view, not a picture of the market
  const asks = /\?\s*$|^\s*(who|what|where|which|how|is|are|show)\b/.test(t),
    about = /\b(xlm|traders?|leverage|liq\w*|crowd|funding|open interest|longs?|shorts?|perps?|zenex)\b/.test(t);
  if (/\b(copy|mirror)\b.*\b(traders?|best|top|winners?|whales?|someone|somebody)\b/.test(t))
    return ASKS.find(a => a.k === "winners"); // the answer has a button to copy each of them
  return a && (a.say === text || (asks && (xlm || about))) ? a : null;
}
/** A chart someone asks for, and the agent's words over it. last: the k of the last thing said. null when the message isn't asking for one. */
export const chartFor = (text, xlm, last) => {
  const c = chartOf(text, xlm, last?.startsWith("chart:") ? readKey(last) : null);
  return (
    c &&
    (() =>
      getBars(c.coin, c.every).then(
        bars => ({ text: saysOf(c, bars), k: keyOf(c) }),
        () => ({ text: "I can't get that chart. Try again in a minute." }),
      ))
  );
};
/** What to add to a chat for a question: the words, and which picture goes under them. */
export const answerTo = (a, desk, said) =>
  a.ready(desk) ? { text: a.text(desk, said), k: a.k } : { text: "I can't get that. Try again in a minute." };
/** The questions worth a tap, minus the one just answered. */
export const askTaps = last => ASKS.filter(a => a.k !== last).map(({ say }) => ({ say, ask: true }));
/** The picture under an answer. */
export function Answer({ k, xlm, now }) {
  if (k.startsWith("chart:"))
    return (
      readKey(k) && (
        <Enter now={now} gap={12} tall>
          <Card>
            <ChartCard k={k} />
          </Card>
        </Enter>
      )
    );
  const { desk, copying, onTrader, onXlm } = xlm,
    id = k.startsWith("who:") && k.slice(4),
    a = ASKS.find(a => a.k === k);
  if (id)
    return (
      desk.market &&
      find(desk, id) && (
        <Enter now={now} gap={12} tall>
          <Card>
            <Person id={id} desk={desk} copying={copying} />
          </Card>
        </Enter>
      )
    );
  if (!a?.ready(desk) || !desk.look || (k === "close" && !desk.market?.open.length)) return null;
  return (
    <Enter now={now} gap={12} tall>
      <Card>
        <Picture k={k} desk={desk} copying={{ ...copying, look: t => onTrader(t.who) }} onXlm={onXlm} />
      </Card>
    </Enter>
  );
}

/** One trader: how they've really done, what they have open, and everything they did this week. */
export function Trader({ who, desk, following, onFollow, copying, onBack, mobile }) {
  const { market, feed } = desk,
    t = feed?.find(e => e.who === who) ?? market?.open.find(o => o.who === who),
    r = t?.record,
    open = market?.open.filter(o => o.who === who) ?? [];
  const did = (market?.recent ?? []).filter(e => e.who === who),
    on = copying.on.has(who),
    rush = fast(r),
    can = r?.closed > 0 && !rush && !on;
  if (!market || !feed)
    return (
      <div style={{ maxWidth: 680, margin: "0 auto", padding: 24 }}>
        <Skeleton h={320} />
      </div>
    );
  return (
    <Screen
      mobile={mobile}
      top
      onBack={onBack}
      face={<Circle seed={who} size={38} />}
      title={short(who)}
      sub={
        open.length
          ? open.map(o => `${sideOf(o.way)} ${whole(o.size)}`).join(", ")
          : did[0]
            ? `${moved(did[0])}, ${ago(did[0].t)}`
            : "Quiet this week"
      }
      action={
        <button
          onClick={() => onFollow(who)}
          aria-pressed={following}
          style={{ ...quiet, minHeight: 40, padding: "0 16px", borderRadius: 999 }}
        >
          {following ? "Following" : "Follow"}
        </button>
      }
    >
      <div style={{ paddingTop: 8 }}>
        <Card>
          <div style={{ padding: 18 }}>
            <Who bare {...traderOf(who, r, open)}>
              <button
                disabled={!can}
                onClick={() => copying.look({ ...t, who })}
                style={{
                  ...solid,
                  width: "100%",
                  minHeight: 54,
                  marginTop: 14,
                  borderRadius: 18,
                  fontSize: 16.5,
                  opacity: can ? 1 : 0.5,
                }}
              >
                {on
                  ? "Copying"
                  : rush
                    ? "Trades too fast to copy"
                    : !r
                      ? "Can't copy without a record"
                      : !r.closed
                        ? "Nothing to copy yet"
                        : "Copy this trader"}
              </button>
            </Who>
          </div>
        </Card>
      </div>
    </Screen>
  );
}
