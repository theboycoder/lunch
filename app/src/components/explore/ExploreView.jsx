import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { BRAND, DIM, GREEN, NIGHT, RED, SF, TEXT } from "../../constants/theme";
import { cache, getCalls, getCandles, getFeed, getTraders } from "../../contracts/api";
import { Face as Letter } from "../agents/AgentCard";
import Circle from "../common/Face";
import Segmented from "../common/Segmented";
import Skeleton from "../common/Skeleton";
import { useCopying } from "../perps/Feed";
import { every, Live } from "../perps/live";
import { winnersIn, winnersSay } from "../perps/winners";
import AgentList, { toCopy } from "./AgentList";
import Leaders from "./Leaders";
import Posts from "./Posts";
import { inTab, leadersOf, postsOf, proven } from "./signals";

const whole = n => "$" + Math.round(n).toLocaleString("en-US"),
  EASE = [0.32, 0.72, 0, 1];
const Head = ({ children, action }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      minHeight: 44,
      margin: "20px 2px 8px",
    }}
  >
    <h2 style={{ fontSize: 20, fontWeight: 700, letterSpacing: "-0.025em", color: TEXT }}>{children}</h2>
    {action}
  </div>
);
/** Two sides as one bar. part: how much of it is the first. */
function Split({ part, h = 8, inks = [GREEN, RED] }) {
  const still = useReducedMotion();
  return (
    <span aria-hidden="true" style={{ display: "flex", gap: 3, height: h }}>
      {[part, 1 - part].map(
        (n, i) =>
          n > 0.004 && (
            <motion.span
              key={i}
              initial={still ? false : { flexGrow: 0.5 }}
              animate={{ flexGrow: n }}
              transition={{ duration: 0.8, ease: EASE }}
              style={{ flexBasis: 0, borderRadius: 99, background: inks[i] }}
            />
          ),
      )}
    </span>
  );
}

/** The one thing to know, big: which way everyone on this market leans. The week's numbers sit under it. a and b: the money on each side. */
function Hero({ label, a, b, words, faces, facts, mobile }) {
  const all = a + b,
    part = all ? a / all : 0.5,
    pad = mobile ? 20 : 28;
  const lean = n =>
    `${Math.round(Math.max(n, 1 - n) * 100)}% ${words[n >= 0.5 ? 0 : 1].toLowerCase().replace("up", "Up").replace("down", "Down")}`; // read off the bar as it moves, so the two always agree
  return (
    <section
      aria-label={label}
      style={{
        background: BRAND,
        borderRadius: 28,
        color: "#fff",
        overflow: "hidden",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <div style={{ padding: `${pad - 2}px ${pad}px ${pad - 4}px` }}>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 14 }}>
          <div>
            <div style={{ fontSize: 15, color: NIGHT.soft }}>{label}</div>
            <div
              style={{
                fontSize: mobile ? 46 : 60,
                fontWeight: 760,
                letterSpacing: "-0.05em",
                lineHeight: 1.08,
                whiteSpace: "nowrap",
              }}
            >
              {all ? <Live value={part} format={lean} /> : "Not in"}
            </div>
          </div>
          <div aria-hidden="true" style={{ display: "flex", paddingBottom: mobile ? 8 : 12 }}>
            {faces.slice(0, mobile ? 4 : 8).map((f, i) => (
              <span
                key={f.agent ?? f.who}
                style={{
                  display: "flex",
                  marginLeft: i ? -11 : 0,
                  borderRadius: f.agent ? "50%" : mobile ? 9 : 12,
                  border: "2px solid #fff",
                  background: "#fff",
                }}
              >
                {f.agent ? (
                  <Letter name={f.face ?? f.agent} size={mobile ? 26 : 36} />
                ) : (
                  <Circle seed={f.who} size={mobile ? 26 : 36} />
                )}
              </span>
            ))}
          </div>
        </div>
        <div style={{ margin: "18px 0 10px" }}>
          <Split part={part} h={12} inks={[NIGHT.good, NIGHT.bad]} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, fontWeight: 650 }}>
          <span>
            {words[0]} <Live value={a} format={whole} />
          </span>
          <span>
            {words[1]} <Live value={b} format={whole} />
          </span>
        </div>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: mobile ? "1fr 1fr" : `repeat(${facts.length}, auto)`,
          justifyContent: mobile ? undefined : "space-between",
          gap: mobile ? "16px 12px" : 20,
          padding: `18px ${pad}px 22px`,
          background: "rgba(0,0,0,.14)",
        }}
      >
        {facts.map(([name, value], i) => (
          <div key={i} style={{ whiteSpace: "nowrap" }}>
            <div style={{ fontSize: mobile ? 21 : 23, fontWeight: 720, letterSpacing: "-0.03em" }}>{value}</div>
            <div style={{ fontSize: 13.5, color: NIGHT.soft, marginTop: 1 }}>{name}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

const SPANS = [
    ["today", "24h"],
    ["board", "7 days"],
  ],
  MARKETS = [
    ["calls", "Predictions"],
    ["perps", "Perps"],
  ];
let picked = "calls"; // the market you were on, for when you come back
/** What's happening on one market at a time: which way it leans, who's making money, and what people are doing. Predictions first.
 *  onAsk(question): opens it with an agent. onLike(agent): copies one. onNew: starts one. onPlay: the live round. live: what a running call is drawn from. */
export default function ExploreView({
  mobile,
  me,
  onMe,
  login,
  onWho,
  onAsk,
  onLike,
  onNew,
  onPlay,
  live,
  onChat,
  onXlm,
}) {
  const [market, setMarket] = useState(cache.traders),
    [week, setWeek] = useState(cache.calls),
    [feed, setFeed] = useState(cache.feed),
    [bars, setBars] = useState(cache.bars),
    [lost, setLost] = useState(false),
    copying = useCopying({ me, onMe, login, onChat });
  const [on, setOn] = useState(picked),
    [more, setMore] = useState(6),
    [span, setSpan] = useState("board"),
    [all, setAll] = useState(false);
  useEffect(() => {
    const stops = [
      every(15_000, () =>
        getTraders().then(
          d => {
            setMarket(d);
            setLost(false);
          },
          () => setLost(true),
        ),
      ),
      every(5_000, () => getCalls().then(setWeek, () => {})),
      every(30_000, () => getFeed().then(setFeed, () => {})),
      every(60_000, () =>
        Promise.all(["5m", "1h"].map(k => getCandles(k).catch(() => []))).then(b =>
          setBars(had => (cache.bars = b.map((x, i) => (x?.length ? x : (had?.[i] ?? []))))),
        ),
      ),
    ];
    return () => stops.forEach(s => s());
  }, []);
  // Predictions don't wait for Zenex. While the other side is still loading, this one stays, instead of the page going blank.
  const can = k => !!week && (k === "calls" || (!!market && !!bars)),
    last = useRef(on);
  if (can(on)) last.current = on;
  const shown = can(last.current) ? last.current : on,
    ready = can(shown),
    perps = shown === "perps",
    calls = week?.calls;
  const posts = useMemo(() => (ready ? inTab(postsOf({ market, calls }), shown) : []), [ready, market, calls, shown]),
    board = useMemo(
      () =>
        ready
          ? {
              today: proven(leadersOf({ market, week }, "today", shown)),
              board: proven(leadersOf({ market, week }, "board", shown)),
            }
          : null,
      [ready, market, week, shown],
    );
  const ranks = useMemo(() => new Map(board?.board.map((b, n) => [b.id, { ...b, n }])), [board]);
  const see = (e, trades) =>
    trades && !e.agent ? onWho({ trader: e.who }) : onWho(e.agent ? { agent: e.agent } : { who: e.who });
  const page = {
    maxWidth: 1120,
    margin: "0 auto",
    padding: mobile ? "12px 14px 80px" : "20px 28px 72px",
    fontFamily: SF,
  };
  const top = (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "6px 12px",
        minHeight: 48,
        margin: "0 2px 12px",
      }}
    >
      <h1 style={{ fontSize: mobile ? 28 : 30, fontWeight: 750, letterSpacing: "-0.035em", color: TEXT }}>Explore</h1>
      <Segmented
        options={MARKETS}
        value={on}
        onChange={k => {
          picked = k;
          setOn(k);
          setMore(6);
          setAll(false);
        }}
        size={15}
      />
    </div>
  );
  if (on === "perps" && lost && !market)
    return (
      <div style={page}>
        {top}
        <div style={{ padding: "26px 4px", fontSize: 15.5, color: DIM }}>Zenex isn't answering. Trying again.</div>
      </div>
    );
  if (!ready)
    return (
      <div style={page}>
        {top}
        <div style={{ display: "grid", gap: 16 }}>
          <Skeleton h={mobile ? 320 : 290} r={28} />
          <Skeleton h={420} r={24} />
          <Skeleton h={420} r={24} />
        </div>
      </div>
    );

  // "0 of 1 made money" says nothing with a handful of people, so then it's how many calls were won.
  const sum = k => week.board.reduce((n, b) => n + b[k], 0),
    few = !perps && week.week.closed < 5,
    w = perps ? market.week : week.week,
    made = [
      few
        ? ["Calls won this week", `${sum("won")} of ${sum("closed")}`]
        : ["Made money this week", `${w.ahead} of ${w.closed}`],
    ],
    day = (name, value) => [name, <Live value={value} format={whole} />];
  const hero = perps
    ? {
        label: "XLM traders are",
        a: market.up,
        b: market.down,
        words: ["Long", "Short"],
        faces: [...new Set(market.open.map(o => o.who))].map(who => ({ who })),
        facts: [
          ["Traders this week", w.people],
          ["Open now", market.open.length],
          day("Traded in 24 hours", w.days[6]),
          ...made,
        ],
      }
    : {
        label: "In 24 hours, Bitcoin calls went",
        a: week.day.up,
        b: week.day.down,
        words: ["Up", "Down"],
        faces: [
          ...new Map(calls.map(c => [c.agent ?? c.account, { who: c.account, agent: c.agent, face: c.face }])).values(),
        ],
        facts: [
          [w.people === 1 ? "Player this week" : "Players this week", w.people],
          ["Calls in 24 hours", week.day.calls],
          day("Played in 24 hours", w.days[6]),
          ...made,
        ],
      };
  const nudge = perps &&
    onAsk &&
    winnersIn(market).length > 0 && {
      say: winnersSay(winnersIn(market)),
      label: "Trade perps with agents",
      go: () => onAsk("What are the winners doing?"),
    };
  const did = (
    <div style={{ minWidth: 0 }}>
      <Head>Latest</Head>
      <Posts
        key={shown}
        list={posts}
        more={more}
        onMore={() => setMore(m => m + 6)}
        bars={bars ?? []}
        price={market?.price}
        paths={week.paths}
        me={me?.address}
        live={live}
        mobile={mobile}
        nudge={nudge}
        rank={p => ranks.get(p.trade ? "x" + p.who : (p.agent ?? p.who))}
        copying={copying.on}
        onOpen={p => see(p, !!p.trade)}
        onCopy={p =>
          copying.look({
            who: p.who,
            record: market?.open.find(o => o.who === p.who)?.record ?? feed?.find(f => f.who === p.who)?.record ?? null,
          })
        }
        onLike={onLike}
      />
    </div>
  );
  const leaders = (
    <div style={{ minWidth: 0 }}>
      <Head
        action={
          <Segmented
            options={SPANS}
            value={span}
            onChange={k => {
              setSpan(k);
              setAll(false);
            }}
            size={mobile ? 13 : 14}
          />
        }
      >
        {perps ? "Top traders" : "Top players"}
      </Head>
      <Leaders
        name={perps ? "Top traders" : "Top players"}
        rows={board[span]}
        at={shown + span}
        me={perps ? null : me?.address}
        all={all}
        onAll={() => setAll(a => !a)}
        onOpen={e => see(e, e.perps)}
        onPlay={perps ? null : onPlay}
        onCopy={e =>
          e.perps
            ? copying.on.has(e.who)
              ? null
              : () =>
                  copying.look({
                    who: e.who,
                    record:
                      market?.open.find(o => o.who === e.who)?.record ??
                      feed?.find(f => f.who === e.who)?.record ??
                      null,
                  })
            : e.agent && e.who !== me?.address && onLike
              ? () => onLike({ agent: e.agent })
              : null
        }
      />
    </div>
  );
  // Traders on perps have their own Copy in the ranking, so this list is Bitcoin's.
  // Nobody to copy, and you have your own already: there's nothing here for you.
  const copyable = toCopy(week?.agents, me?.address),
    agents = !perps && onLike && (copyable.length > 0 || !week.agents.some(a => a.owner === me?.address)) && (
      <div style={{ minWidth: 0 }}>
        <Head>Agents to copy</Head>
        <AgentList
          rows={copyable}
          onOpen={a => onWho({ agent: a.id })}
          onCopy={a => onLike({ agent: a.id })}
          onNew={onNew}
        />
      </div>
    );
  return (
    <div style={page}>
      {top}
      <Hero {...hero} mobile={mobile} />
      {agents}
      {leaders}
      {did}
      <div style={{ fontSize: 13, color: DIM, margin: "16px 4px 0" }}>
        {perps ? "Real trades on Zenex." : "Played on testnet."}
      </div>
      {copying.sheet(mobile)}
    </div>
  );
}
