import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { coinOf, XLM_LOGO } from "../../constants/config";
import { BG, BORDER, BRAND, BRAND_TINT, BSOFT, CARD, DIM, GREEN, NIGHT, RED, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils";
import {
  ago,
  cache,
  cancelOrder,
  doPerp,
  getAgents,
  getCopies,
  getMyPerps,
  getOrders,
  getPastPerps,
  getPerps,
  short,
  stopCopy,
} from "../../contracts/api";
import { ASIDE, toast, useDock } from "../common/Toast";
import Sheet from "../layout/Sheet";
import { callerOf, saleOf, status, tagOf } from "../market/PositionsPanel";
import { money } from "../social/CallRow";
import { box, quiet, signed } from "../agents/AgentCard";
import Orb from "../common/Orb";
import { at, sideOf } from "../perps/Ticket";
import { Cell, gain } from "../perps/Held";
import useWide from "../../hooks/useWide";
import useXlm, { Live, every } from "../perps/live";
import Busy, { Usdc } from "../common/Busy";
import Raised, { kindOf } from "../common/Tag";

const NONE = { perps: [], waiting: [], copies: [], orders: [], price: 0 };

/** Everything you have running, on every market: calls, trades, orders still waiting, and what your agents trade. Asked for
 *  more often while you're looking (`show`), and right after you do something. `ended`: a trade that closed while you were on another
 *  page (a stop, a take profit, liquidation, or your own close going through). XLM's page (`onXlm`) shows its own. */
export function useOpen(me, calls, onXlm) {
  const [held, setHeld] = useState(NONE),
    [show, setShow] = useState(false),
    [ended, setEnded] = useState(null),
    address = me?.address;
  const last = useRef({ open: [], t: 0 }),
    since = useRef({}),
    away = useRef(false);
  away.current = !onXlm;
  useEffect(() => {
    cache.past = cache.agents = null;
    setHeld(NONE);
    setEnded(null);
    last.current = { open: [], t: 0 };
    since.current = {};
  }, [address]);
  const missed = (now, on) => {
    const { open, t: seen } = last.current,
      t = open.find(o => !now.some(x => x.way === o.way));
    last.current = { open: now, t: Date.now() };
    const from = t && since.current[t.way];
    since.current = Object.fromEntries(now.map(o => [o.way, since.current[o.way] ?? Date.now()]));
    if (t && away.current)
      Promise.all([getPastPerps(), getPerps().catch(() => null)]).then(
        ([all, look]) => {
          const path = (look?.live ?? []).filter(([at]) => at > from),
            e = all.find(
              e => !e.agent && e.way === t.way && (e.kind === "close" || e.kind === "wiped") && e.t > seen - 60_000,
            );
          if (e && on())
            setEnded({
              id: e.t,
              tx: e.tx,
              amount: e.profit,
              put: t.put,
              title: `${sideOf(t.way)} XLM ${Math.round(t.boost)}x${e.kind === "wiped" ? ", liquidated" : ""}`,
              from: at(t.entry),
              to: at(e.price),
              entry: t.entry,
              way: t.way,
              line: path.length
                ? [...path.filter(([at]) => at < e.t), [e.t, e.price]]
                : [
                    [0, t.entry],
                    [1, e.price],
                  ],
            });
        },
        () => {},
      );
  };
  useEffect(() => {
    if (!address) return;
    getPastPerps().catch(() => {});
    getAgents().catch(() => {}); // ready before Profile asks
    let on = true;
    const load = () =>
      Promise.allSettled([getMyPerps(), getCopies(), getOrders()]).then(([p, c, o]) => {
        if (!on) return;
        if (p.value) missed(p.value.open, () => on);
        setHeld(was => ({
          perps: p.value?.open ?? was.perps,
          waiting: p.value?.waiting ?? was.waiting,
          price: p.value?.price ?? was.price,
          copies: c.value?.filter(x => x.state !== "done") ?? was.copies,
          orders: o.value
            ? Object.values(o.value).filter(x => x?.id && (x.state === "open" || x.state === "filling"))
            : was.orders,
        }));
      });
    const stop = every(show ? 4_000 : 15_000, load);
    window.addEventListener("lunch:moved", load);
    return () => {
      on = false;
      stop();
      window.removeEventListener("lunch:moved", load);
    };
  }, [address, show]);
  // Ending one of them from the list: a trade, someone you copy, or an order still waiting.
  const [closing, setClosing] = useState(null);
  const end = (key, work) => async () => {
    if (closing) return;
    haptic.light();
    setClosing(key);
    try {
      await work();
      haptic.success();
    } catch (e) {
      haptic.error();
      toast.error(e.message);
    } finally {
      setClosing(null);
    }
  };
  const mine = address ? { ...held, calls } : { ...NONE, calls: [] };
  return {
    ...mine,
    closing,
    close: way => end("perp" + way, () => doPerp({ do: "close", way }))(),
    stop: id => end(id, () => stopCopy(id))(),
    cancel: id => end(id, () => cancelOrder(id))(),
    unwait: id => end("w" + id, () => doPerp({ do: "cancel", id }))(),
    show,
    setShow,
    ended,
    seen: () => setEnded(null),
    count:
      mine.calls.length +
      mine.perps.length +
      mine.waiting.length +
      mine.copies.filter(inTrade).length +
      mine.orders.length,
  };
}

const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const whose = name => name.replace(/^Agent\b/, "Your agent");
const ink = n => (n > 0.004 ? "#15803d" : n < -0.004 ? RED : TEXT);

const Way = ({ up, children }) => <span style={{ color: up ? GREEN : RED }}>{children}</span>;
/** What it's on, or the agent that put it there with that small in its corner, as in Live trades. part: how much of its round is left, as a ring that runs out. */
function Pic({ logo, face, part, size = 44 }) {
  const ring = part != null,
    inner = ring ? size - 8 : size - 2,
    r = size / 2 - 1.25,
    round = 2 * Math.PI * r;
  return (
    <span
      aria-hidden="true"
      style={{ position: "relative", display: "grid", placeItems: "center", width: size, height: size, flexShrink: 0 }}
    >
      {ring && (
        <svg width={size} height={size} style={{ position: "absolute", inset: 0, transform: "rotate(-90deg)" }}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={BSOFT} strokeWidth="2.5" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={BRAND}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={`${round * Math.max(0, Math.min(1, part))} ${round}`}
            style={{ transition: "stroke-dasharray 1s linear" }}
          />
        </svg>
      )}
      {face ? (
        <Orb seed={face} size={inner} />
      ) : (
        <img src={logo} alt="" width={inner} height={inner} style={{ borderRadius: "50%" }} />
      )}
      {face && (
        <img
          src={logo}
          alt=""
          width={18}
          height={18}
          style={{
            position: "absolute",
            right: -3,
            bottom: -2,
            boxSizing: "content-box",
            borderRadius: "50%",
            border: "2px solid " + CARD,
            background: CARD,
          }}
        />
      )}
    </span>
  );
}

function Line({ logo, face, part, title, sub, main, tone = TEXT, small, onOpen, first }) {
  const one = { display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
  return (
    <button
      onClick={onOpen}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 13,
        width: "100%",
        minHeight: 74,
        padding: "11px 0",
        borderStyle: "solid",
        borderColor: BSOFT,
        borderWidth: first ? 0 : "1px 0 0",
        background: "none",
        textAlign: "left",
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
        cursor: "pointer",
      }}
    >
      <Pic {...{ logo, face, part }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ ...one, fontSize: 16, fontWeight: 650, letterSpacing: "-0.015em", color: TEXT }}>{title}</span>
        <span style={{ ...one, fontSize: 13.5, color: DIM, marginTop: 3 }}>{sub}</span>
      </span>
      <span style={{ textAlign: "right", flexShrink: 0 }}>
        <span
          style={{
            display: "block",
            fontSize: 17,
            fontWeight: 750,
            letterSpacing: "-0.02em",
            color: tone,
            transition: "color .3s",
          }}
        >
          {main}
        </span>
        {small && <span style={{ display: "block", fontSize: 13.5, color: DIM, marginTop: 2 }}>{small}</span>}
      </span>
    </button>
  );
}

/** How to end it, right where you see it. */
function Act({ label, value, run, busy, tight }) {
  return (
    <button
      disabled={!!busy}
      onClick={run}
      style={{
        ...quiet,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 7,
        width: "100%",
        minHeight: tight ? 46 : 48,
        padding: "0 12px",
        marginBottom: tight ? 0 : 14,
        whiteSpace: "nowrap",
        borderRadius: 999,
        background: BRAND_TINT,
        color: BRAND,
        opacity: 1,
        fontSize: 15.5,
        fontWeight: 700,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {busy ? (
        <Busy>{busy}</Busy>
      ) : (
        <>
          {label}
          {value !== undefined && (
            <>
              <Usdc size={18} />
              <Live value={value} format={money} />
            </>
          )}
        </>
      )}
    </button>
  );
}

const inTrade = c => c.open?.length > 0; // a copy that's waiting has nothing open

/** The same, on this second's prices. A call also gets `value`, what closing it brings in, and `late` when it can't be closed any more.
 *  `stands`: what it's worth to you. Once the round is over that's what it pays, and until the result is in, what it was worth last. */
function useNow(open, feed) {
  const { price } = useXlm(open.perps.length > 0),
    [now, setNow] = useState(Date.now()),
    last = useRef({});
  const stand = (p, value) => {
    const at =
      value ??
      (p.lean ? (p.lean === p.side ? p.toWin : p.lean === "tie" ? p.toWin / 2 : 0) : last.current[p.id]) ??
      null;
    if (at !== null) last.current[p.id] = at;
    return at;
  };
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return {
    ...open,
    now,
    calls: open.calls.map(p => {
      const sale = saleOf(p, feed, now);
      return { ...p, ...sale, stands: stand(p, sale.value) };
    }),
    ...(price && { price, perps: open.perps.map(p => ({ ...p, profit: gain({ ...p, seenAt: open.price }, price) })) }),
  };
}

/** One row for each thing that's open: what it is, how it's going, and where it lives. */
function useRows({ open: all, feed, onRound, onXlm, onAgent, onSell }) {
  const open = useNow(all, feed),
    { now } = open;
  return [
    ...open.calls
      .toSorted((a, b) => a.settlesAt - b.settlesAt)
      .map(p => {
        const s = status(p, feed, now),
          left = (p.settlesAt - now) / 1000,
          side = p.side === "up" ? "Up" : "Down",
          flat = s.main.startsWith(side + " at"),
          when =
            p.start > now
              ? `starts in ${clock((p.start - now) / 1000)}`
              : left > 0
                ? `${clock(left)} left`
                : "round over",
          its = callerOf(p),
          made = p.value == null ? null : Math.round((p.value - p.amt) * 100) / 100;
        return {
          key: p.id,
          logo: coinOf(p.roundKey).logo,
          face: its?.face,
          part: p.start <= now && left > 0 ? left / ((p.settlesAt - p.start) / 1000) : null,
          title: (
            <>
              {money(p.amt).replace(".00", "")} on <Way up={side === "Up"}>{side}</Way>
            </>
          ),
          sub: `${its ? whose(its.name) : p.late && left > 0 ? "Locked in" : `At ${Math.round(p.entryPct)}%`}, ${when}`,
          main:
            made !== null ? (
              signed(made)
            ) : flat ? (
              `Pays ${money(p.toWin)}`
            ) : s.busy ? (
              <Busy dots={s.dots}>{s.main}</Busy>
            ) : (
              s.main
            ),
          tone: made !== null ? ink(made) : flat ? TEXT : s.color,
          small: flat ? "" : `Pays ${money(p.toWin)}`,
          under: its ? whose(its.name) : `${coinOf(p.roundKey).name} round`,
          cells: [
            ["Bought at", `${Math.round(p.entryPct)}%`],
            ["Time left", left > 0 ? clock(left) : "Over"],
            made !== null
              ? ["Profit", signed(made), ink(made)]
              : flat
                ? ["Pays", money(p.toWin)]
                : ["Now", s.main, s.color],
          ],
          act: p.selling
            ? { busy: "Closing it" }
            : p.late
              ? null
              : made !== null && { label: "Close", value: p.value, run: () => onSell(p, p.value) },
          go: () => onRound({ key: p.roundKey, early: p.start > now, start: p.start }),
        };
      }),
    ...open.perps.map(p => ({
      key: "perp" + p.way,
      logo: XLM_LOGO,
      title: (
        <>
          <Way up={p.way > 0}>{sideOf(p.way)}</Way> XLM {Math.round(p.boost)}x
        </>
      ),
      sub: `Entry ${at(p.entry)}, now ${at(open.price)}`,
      brief: `Now ${at(open.price)}`,
      main: signed(p.profit),
      tone: ink(p.profit),
      small: `${p.profit < 0 ? "-" : "+"}${Math.abs((p.profit / p.put) * 100).toFixed(1)}%`,
      go: onXlm,
      under: `${money(Math.round(p.put)).replace(".00", "")} in`,
      cells: [
        ["Entry", at(p.entry)],
        ["Now", at(open.price)],
        ["Profit", signed(p.profit), ink(p.profit)],
      ],
      act:
        open.closing === "perp" + p.way
          ? { busy: p.free > now ? `Closing in ${Math.ceil((p.free - now) / 1000)}s` : "Closing it" }
          : { label: "Close", value: Math.max(0, p.put + p.profit), run: () => open.close(p.way) },
    })),
    ...open.copies.map(c => {
      const made = Math.round((c.worth + (c.taken ?? 0) - c.budget) * 100) / 100,
        p = c.open?.[0],
        agent = cache.agents?.find(a => a.id === c.agent);
      return {
        key: c.id,
        idle: !p,
        logo: XLM_LOGO,
        face: agent?.face ?? c.agent,
        title: p ? (
          <>
            {money(p.size).replace(".00", "")} <Way up={p.way > 0}>{sideOf(p.way)}</Way> on XLM
          </>
        ) : (
          `Copying ${short(c.who ?? "")}`
        ),
        sub:
          c.state === "stopping" ? (
            <Busy>Stopping</Busy>
          ) : c.who ? (
            p ? (
              `Copying ${short(c.who)}`
            ) : (
              "Waiting for their next trade"
            )
          ) : (
            whose(agent ? tagOf(agent) : "Agent")
          ),
        main: signed(made),
        tone: ink(made),
        small: `Worth ${money(c.worth)}`,
        cells: [
          ["Worth", money(c.worth)],
          ["Profit", signed(made), ink(made)],
        ],
        go: () => onAgent(c.agent),
        act:
          !c.who || c.agent || c.state === "stopping"
            ? null
            : open.closing === c.id
              ? { busy: "Stopping" }
              : { label: "Stop agent", run: () => open.stop(c.id) },
      };
    }),
    ...open.waiting.map(w =>
      w.at && !w.late
        ? {
            key: "w" + w.id,
            logo: XLM_LOGO,
            title: (
              <>
                <Way up={w.way > 0}>{sideOf(w.way)}</Way> XLM at {at(w.at)}
              </>
            ),
            sub: "Waiting for that price",
            main: money(w.margin),
            small: "Limit order",
            name: (
              <>
                <Way up={w.way > 0}>{sideOf(w.way)}</Way> XLM
              </>
            ),
            cells: [
              ["Opens at", at(w.at)],
              ["Now", at(open.price)],
              ["Held", money(w.margin)],
            ],
            act:
              open.closing === "w" + w.id
                ? { busy: "Taking it back" }
                : { label: "Cancel it", run: () => open.unwait(w.id) },
            go: onXlm,
          }
        : {
            key: "w" + w.id,
            logo: XLM_LOGO,
            title: `${sideOf(w.way)} XLM`,
            sub: w.late ? "Didn't fill. Take your money back" : <Busy>Placing it</Busy>,
            main: money(w.margin),
            small: "Held",
            cells: [["Held", money(w.margin)]],
            go: onXlm,
          },
    ),
    ...open.orders.map(o => ({
      key: o.id,
      logo: coinOf(o.round).logo,
      title: `${o.side} at ${Math.round(o.maxChance / 100)}% or less`,
      sub: "Waiting for that price",
      main: money(o.amount),
      small: "Limit order",
      cells: [["Held", money(o.amount)]],
      act: open.closing === o.id ? { busy: "Taking it back" } : { label: "Cancel it", run: () => open.cancel(o.id) },
      go: () => onRound(o.round),
    })),
  ];
}
/** Only what's open: one that's waiting for its next trade is on the Agents page, unless this is the only place to stop it. */
export function OpenList({ most = 99, wide, ...rest }) {
  const rows = useRows(rest)
      .filter(r => !r.idle || r.act)
      .slice(0, most),
    roomy = useWide(1000);
  if (wide)
    return (
      <div style={{ ...box, overflow: "hidden" }}>
        {rows.map((r, i) => (
          <Across key={r.key} {...r} first={!i} roomy={roomy} />
        ))}
      </div>
    );
  return rows.map(({ key, go, act, idle, ...r }, i) => (
    <div key={key}>
      <Line {...r} first={!i} onOpen={go} />
      {act && <Act {...act} />}
    </div>
  ));
}
/** One of them on a computer, like a trade under XLM's chart: its numbers in columns and its button at the end. roomy: there's space for all of them, not only the last. */
function Across({ logo, face, part, title, name, sub, under, cells, act, go, first, roomy }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "0 14px 0 18px",
        borderTop: first ? "none" : "1px solid " + BSOFT,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <button
        onClick={go}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          flex: 1,
          minWidth: 0,
          minHeight: 82,
          padding: 0,
          border: "none",
          background: "none",
          color: TEXT,
          fontFamily: SF,
          textAlign: "left",
          whiteSpace: "nowrap",
          cursor: "pointer",
        }}
      >
        <Pic {...{ logo, face, part }} size={40} />
        <span style={{ flex: roomy ? "0 0 190px" : 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 16, fontWeight: 650, letterSpacing: "-0.015em" }}>
            {(roomy && name) || title}
          </span>
          <span style={{ display: "block", marginTop: 3, fontSize: 13.5, color: DIM }}>{(roomy && under) || sub}</span>
        </span>
        {(roomy
          ? [
              ...cells.slice(0, -1),
              ...Array(3 - cells.length).fill([]),
              cells.at(-1),
            ] /* always three, so they line up down the card */
          : cells.slice(-1)
        ).map(([k, v, tone], i) => (
          <span key={i} style={roomy ? { display: "flex", flex: "1 1 0", minWidth: 0 } : { display: "flex" }}>
            <Cell k={k} ink={tone}>
              {v}
            </Cell>
          </span>
        ))}
      </button>
      <span style={{ display: "flex", flex: "0 0 196px" }}>{act && <Act {...act} tight />}</span>
    </div>
  );
}

/** What you have open, live, along the bottom of every page. A tap slides the whole list up. One thing shows itself; more
 *  than one shows how many, what they're worth and how the trades are doing together. */
export function OpenBar({ open: all, flat, ...go }) {
  const open = useNow(all, go.feed);
  const rows = useRows({ open, ...go }).filter(r => !r.idle),
    [one] = rows;
  if (!one) return null;
  const many = rows.length > 1,
    made =
      open.perps.reduce((s, p) => s + p.profit, 0) +
      open.copies.reduce((s, c) => s + c.worth + (c.taken ?? 0) - c.budget, 0) +
      open.calls.reduce((s, p) => s + (p.stands == null ? 0 : p.stands - p.amt), 0),
    counted =
      open.perps.length + open.copies.filter(inTrade).length + open.calls.filter(p => p.stands != null).length > 0,
    pics = many
      ? [...new Set(rows.map(r => r.logo))].map(logo => ({ logo }))
      : [{ logo: one.logo, face: one.face, part: one.part }];
  const waits = rows.every(r => r.small === "Limit order"),
    show = many
      ? {
          title: `${rows.length} ${waits ? "limits" : "open"}`,
          sub: waits ? "Waiting for your price" : `${money(inPlay(open))} in play`,
          main: counted ? signed(Math.round(made * 100) / 100) : "",
          tone: ink(made),
          small: "",
        }
      : one;
  const line = { display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
  return (
    <button
      onClick={() => {
        haptic.light();
        open.setShow(true);
      }}
      aria-label={`${rows.length} ${waits ? "waiting" : "open"}. See ${many ? "them" : "it"}`}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        width: "100%",
        minHeight: 56,
        padding: "7px 16px 7px 11px",
        border: "1px solid " + BORDER,
        borderRadius: 22,
        background: CARD,
        boxShadow: flat ? "none" : "0 6px 24px rgba(0,0,0,.12)",
        textAlign: "left",
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
        cursor: "pointer",
      }}
    >
      <span style={{ display: "flex", flexShrink: 0 }}>
        {pics.map((x, i) => (
          <span
            key={i}
            style={{ marginLeft: i ? -15 : 0, borderRadius: "50%", boxShadow: i ? "0 0 0 2px " + CARD : "none" }}
          >
            <Pic {...x} size={38} />
          </span>
        ))}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ ...line, fontSize: 15.5, fontWeight: 700, color: TEXT }}>{show.title}</span>
        <span style={{ ...line, fontSize: 13.5, color: DIM, marginTop: 1 }}>{show.brief ?? show.sub}</span>
      </span>
      <span style={{ textAlign: "right", flexShrink: 0 }}>
        <span
          style={{
            display: "block",
            fontSize: 16,
            fontWeight: 750,
            letterSpacing: "-0.02em",
            color: show.tone,
            transition: "color .3s",
          }}
        >
          {show.main}
        </span>
        {show.small && <span style={{ display: "block", fontSize: 13, color: DIM, marginTop: 1 }}>{show.small}</span>}
      </span>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke={DIM}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <path d="M6 15l6-6 6 6" />
      </svg>
    </button>
  );
}
/** The bar's place on a page without buttons of its own at the bottom. It comes and goes on the drawer's curve. wide: on a computer it's a card of its own, floating over the page. aside: under the left side of it. */
export function OpenDock({ on, wide, aside, ...rest }) {
  const still = useReducedMotion(),
    dock = useDock(on),
    down = { transform: "translateY(120%)" };
  return (
    <AnimatePresence>
      {on && (
        <motion.div
          key="bar"
          ref={dock}
          {...(still
            ? {}
            : {
                initial: down,
                animate: { transform: "translateY(0%)", transition: { duration: 0.42, ease: [0.32, 0.72, 0, 1] } },
                exit: { ...down, transition: { duration: 0.32, ease: [0.65, 0, 0.35, 1] } },
              })}
          style={{
            position: "fixed",
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 210,
            ...(wide
              ? { padding: "0 20px 20px", pointerEvents: "none" }
              : {
                  padding: "0 10px calc(env(safe-area-inset-bottom, 0px) + 12px)",
                  background: `linear-gradient(to top, ${BG} 80%, transparent)`,
                }),
          }}
        >
          <div
            className={wide ? undefined : "tab-row"}
            style={
              wide
                ? {
                    position: "relative",
                    left: aside ? -ASIDE : 0,
                    transition: "left .42s cubic-bezier(.32,.72,0,1)",
                    width: "min(100%, 400px)",
                    margin: "0 auto",
                    pointerEvents: "auto",
                  }
                : undefined
            }
          >
            <OpenBar {...rest} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** What all of it is worth right now. */
const inPlay = o =>
  o.calls.reduce((s, p) => s + (p.stands ?? p.amt), 0) +
  o.perps.reduce((s, p) => s + Math.max(0, p.put + p.profit), 0) +
  o.copies.filter(inTrade).reduce((s, c) => s + c.worth, 0) +
  o.waiting.reduce((s, w) => s + w.margin, 0); // a limit order hasn't left your balance yet

/** The same total, for a heading. */
export function InPlay({ open, feed }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        fontSize: 15,
        fontWeight: 650,
        color: TEXT,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <Usdc size={17} />
      {money(inPlay(useNow(open, feed)))}
    </span>
  );
}

/** Everything you have, moving with the prices, and where it is: `cash` you can use, `yours` on your own bets and trades, and the rest with
 *  your agents. The three always add up to `all`. today: what it made since midnight. */
export function useWorth({ me, open, feed, calls }) {
  const now = useNow(open, feed),
    done = useFinished(calls, me.address, open.perps.length),
    dawn = new Date().setHours(0, 0, 0, 0),
    cents = n => Math.round(n * 100) / 100;
  const riding =
      now.calls.reduce((s, p) => s + (p.stands == null ? 0 : p.stands - p.amt), 0) +
      now.perps.reduce((s, p) => s + p.profit, 0),
    worth =
      me.cash +
      (cache.mine?.credit ?? 0) /* what Zenex owes for holding */ +
      (me.pot ?? 0) +
      (me.held ?? 0) +
      inPlay(now) +
      now.copies.reduce((s, c) => s + (inTrade(c) ? 0 : c.worth), 0) -
      now.calls.reduce((s, p) => s + (p.placing || (p.pricing && p.agent) ? (p.stands ?? p.amt) : 0), 0),
    today = cents(done.reduce((s, p) => s + (p.closedAt >= dawn ? p.pnl : 0), 0) + riding);
  // A bet leaves your balance and lands in play a beat apart: the total waits for both, so it never blinks.
  const own = now.calls.filter(p => !p.agent && !p.placing),
    yours = inPlay({ ...now, calls: own, copies: [] }),
    cash = me.cash;
  const [seen, setSeen] = useState({ all: worth, cash, yours });
  useEffect(() => {
    const t = setTimeout(() => setSeen({ all: worth, cash, yours }), 260);
    return () => clearTimeout(t);
  }, [worth, cash, yours]);
  return { ...seen, agents: Math.max(0, seen.all - seen.cash - seen.yours), today };
}
/** What today made, under what it's all worth. */
export const Today = ({ n, good = GREEN, bad = RED, soft = DIM }) => {
  const cents = v => Math.round(v * 100) / 100;
  return (
    <span
      style={{
        display: "block",
        fontSize: 15.5,
        fontWeight: 650,
        color: n > 0 ? good : n < 0 ? bad : soft,
        marginTop: 3,
      }}
    >
      <Live value={n} format={v => signed(cents(v))} /> <span style={{ fontWeight: 500, color: soft }}>today</span>
    </span>
  );
};

/** The same, as the green card on Home. */
export function Worth({ onOpen, row, ...of }) {
  // row: what you have open, on its empty side
  const { all, today } = useWorth(of);
  return (
    <div style={{ position: "relative" }}>
      <button
        onClick={onOpen}
        aria-label="Account value. See your profile"
        style={{
          display: "block",
          width: "100%",
          marginBottom: 14,
          padding: "18px 22px 20px",
          border: "none",
          borderRadius: 26,
          background: BRAND,
          color: "#fff",
          fontFamily: SF,
          textAlign: "left",
          whiteSpace: "nowrap",
          fontVariantNumeric: "tabular-nums",
          cursor: "pointer",
        }}
      >
        <span style={{ display: "block", fontSize: 15, color: NIGHT.soft }}>Account value</span>
        <span style={{ display: "block", fontSize: 46, fontWeight: 760, letterSpacing: "-0.05em", lineHeight: 1.12 }}>
          <Live value={all} format={money} />
        </span>
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            minHeight: 28,
            marginTop: 7,
            fontSize: 15,
            color: NIGHT.soft,
          }}
        >
          {kindOf(today) === "flat" ? (
            "$0.00 "
          ) : (
            <Raised kind={kindOf(today)}>
              <Live value={today} format={v => signed(Math.round(v * 100) / 100)} />
            </Raised>
          )}
          today
        </span>
      </button>
      {row && (
        <div
          style={{
            position: "absolute",
            right: 20,
            top: 0,
            bottom: 14,
            width: "min(50%, 300px)",
            display: "flex",
            alignItems: "center",
          }}
        >
          {row}
        </div>
      )}
    </div>
  );
}

/** Your finished calls and XLM trades in one list, newest first. */
export function useFinished(calls, address, stamp) {
  const [trades, setTrades] = useState(() => (address && cache.past) || []);
  useEffect(() => {
    if (!address) return setTrades([]);
    let on = true;
    getPastPerps().then(
      l => on && setTrades(l),
      () => {},
    );
    return () => {
      on = false;
    };
  }, [address, stamp]);
  return [
    ...calls,
    ...trades.map(t => ({
      id: t.id,
      tx: t.tx,
      xlm: true,
      name: `${t.way > 0 ? "Long" : "Short"} XLM`,
      said: t.kind === "wiped" ? "Liquidated" : t.kind === "less" ? "Part closed" : `Closed at $${t.price.toFixed(5)}`,
      pnl: t.profit,
      won: t.profit > 0,
      amt: t.margin,
      closedAt: t.t,
      from: t.from,
      price: t.price,
      way: t.way,
      agent: t.agent ?? null,
      agentName: t.agent && "Agent",
    })),
  ].sort((a, b) => b.closedAt - a.closedAt);
}
/** One of them. onOpen: a tap shows how it went, the same card as when it ended. */
export function Finished({ p, first, pad = "0", onOpen }) {
  const side = p.side === "up" ? "Up" : "Down",
    said = p.xlm
      ? p.said
      : p.sold
        ? `${side}, closed early`
        : `${side} ${p.void ? (p.pnl ? "tied, paid half" : "void, refunded") : p.won ? "won" : "lost"}`;
  const Tag = onOpen && !p.void && (!p.xlm || p.from) ? "button" : "div";
  return (
    <Tag
      className={Tag === "button" ? "soft" : undefined}
      onClick={Tag === "button" ? () => onOpen(p) : undefined}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 13,
        width: "100%",
        minHeight: 64,
        padding: pad,
        borderStyle: "solid",
        borderColor: BSOFT,
        borderWidth: first ? 0 : "1px 0 0",
        background: "none",
        textAlign: "left",
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
        cursor: Tag === "button" ? "pointer" : undefined,
      }}
    >
      <img
        src={p.xlm ? XLM_LOGO : coinOf(p.roundKey).logo}
        alt=""
        style={{ width: 34, height: 34, borderRadius: "50%", flexShrink: 0 }}
      />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 15.5, fontWeight: 650, color: TEXT }}>
          {p.xlm ? p.name : `${coinOf(p.roundKey).name}, ${p.round || "5 min"}`}
        </span>
        <span style={{ display: "block", fontSize: 13.5, color: DIM, marginTop: 2 }}>{said}</span>
      </span>
      <span style={{ textAlign: "right" }}>
        <span
          style={{ display: "block", fontSize: 16, fontWeight: 700, color: p.pnl > 0 ? GREEN : p.pnl < 0 ? RED : TEXT }}
        >
          {signed(p.pnl)}
        </span>
        <span style={{ display: "block", fontSize: 13, color: DIM, marginTop: 2 }}>{ago(p.closedAt)}</span>
      </span>
    </Tag>
  );
}

/** Everything you have open, and closing it, from any page. Under it, what just finished. `over`: a result card is up, so this makes way. */
export default function OpenSheet({ open, closed, over, onAll, ...go }) {
  const shut = () => open.setShow(false),
    then =
      f =>
      (...a) => {
        shut();
        f(...a);
      },
    { setShow } = open;
  useEffect(() => {
    if (over) setShow(false);
  }, [over, setShow]);
  return (
    <AnimatePresence>
      {open.show && (
        <Sheet key="open" label="Everything you have open" onClose={shut}>
          <Inside
            open={open}
            closed={closed}
            onAll={then(onAll)}
            {...go}
            onRound={then(go.onRound)}
            onXlm={then(go.onXlm)}
            onAgent={then(go.onAgent)}
          />
        </Sheet>
      )}
    </AnimatePresence>
  );
}
function Inside({ open, closed, onAll, ...go }) {
  const done = useFinished(closed, true, open.perps.length).slice(0, 3),
    head = { fontSize: 22, fontWeight: 750, letterSpacing: "-0.03em", color: TEXT };
  return (
    <div style={{ fontFamily: SF, minHeight: window.innerWidth < 600 ? "56dvh" : undefined }}>
      <div
        style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: 6 }}
      >
        <h2 style={head}>Open now</h2>
        {open.count > 0 && <InPlay open={open} feed={go.feed} />}
      </div>
      {open.count ? (
        <OpenList open={open} {...go} />
      ) : (
        <div style={{ padding: "14px 0 26px", fontSize: 15, color: DIM }}>Nothing open</div>
      )}
      {done.length > 0 && (
        <>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 14 }}>
            <h2 style={{ ...head, fontSize: 18 }}>Just finished</h2>
            <button
              onClick={onAll}
              style={{
                minHeight: 44,
                padding: 0,
                border: "none",
                background: "none",
                color: BRAND,
                fontFamily: SF,
                fontSize: 14.5,
                fontWeight: 650,
                cursor: "pointer",
              }}
            >
              See all
            </button>
          </div>
          {done.map((p, i) => (
            <Finished key={p.id} p={p} first={!i} onOpen={go.onResult} />
          ))}
        </>
      )}
    </div>
  );
}
