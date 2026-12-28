import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "../common/Toast";
import { BORDER, BRAND, BRAND_TINT, CARD, CARD2, DIM, GREEN, NIGHT, RED, SF, TEXT } from "../../constants/theme";
import { cache, enterRun, getCrew, leaveRun, getRuns, tryRun, agentOf } from "../../contracts/api";
import { byScore, crewIn } from "../../../../engine/crew.js";
import { chanceOf } from "../../hooks/useLive";
import { haptic } from "../../utils/haptic";
import Busy from "../common/Busy";
import Orb, { runnerOf } from "../common/Orb";
import Party, { Coin } from "../common/Party";
import Tag from "../common/Tag";
import Reveal from "../common/Reveal";
import Roll from "../common/Roll";
import Skeleton from "../common/Skeleton";
import Sticker from "../common/Sticker";
import Sheet from "../layout/Sheet";
import { every, Live } from "../perps/live";
import { money } from "../social/CallRow";
import { box, quiet, Row, signed, solid, tone } from "./AgentCard";
import { sawIt, standing } from "./race";
import Segmented from "../common/Segmented";
import { hearAll, plainly, ruleFor, RUN_SAYS, titleFor, titleOf, WINDOWS } from "./plays";
import Screen from "./Talk";

const at = s =>
  new Date(s * 1000)
    .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    .replace(/:00(?=\s?[AP]M)/i, "");
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const doing = e => titleOf({ round: "5m", playbook: e.rule }),
  score = n => signed(Math.round(n * 100) / 100 || 0);

/** The race as it stands, asked for every few seconds and priced every second in between, so everyone moves with Bitcoin. */
export function useRuns(live, me) {
  const [runs, setRuns] = useState(cache.runs ?? null),
    [crew, setCrew] = useState(me ? cache.crew : undefined),
    [, beat] = useState(0);
  useEffect(() => {
    if (!me) return setCrew((cache.crew = undefined));
    return every(15_000, () => getCrew().then(setCrew, () => {}));
  }, [me?.address]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => every(4000, () => getRuns().then(setRuns, () => {})), []);
  useEffect(() => {
    const t = setInterval(() => document.hidden || beat(n => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  if (!runs) return null;
  const t = Date.now() / 1000,
    round = live.rounds["5m"],
    chance = round && chanceOf(round, live.price, t * 1000);
  const worth = call =>
      chance && round.open === call.open && t < round.close
        ? (chance[call.side] / 10_000) * call.shares - runs.stake
        : null,
    run = standing(runs.now, runs, worth);
  // Crews: the same calls, added up by seat. Yours carries its invite, and is there even while nobody in it is running.
  const asOf = c => crewIn(c, run, t, runs.seconds, call => Math.max(-runs.stake, worth(call) ?? call.worth ?? 0)),
    crews = (runs.crews ?? []).map(asOf).sort(byScore),
    mineIs = crew && { ...asOf(crew), code: crew.code };
  return {
    ...runs,
    t,
    run,
    mine: me && run.entries.find(e => e.by === me.address),
    waiting: !!me && runs.next.by.includes(me.address),
    over: Math.min(12, Math.floor((t - run.start) / runs.seconds)),
    crews,
    crew: mineIs,
    refresh: () => Promise.all([getRuns(true).then(setRuns, () => {}), me && getCrew().then(setCrew, () => {})]),
  };
}

/** Whose it is. What it does is its title, because that's what's racing. */
const whose = (e, me) => (e.letter ? null : agentOf(e.by, e.name, me?.address));
const lately = e => {
  const c = e.calls.find(c => c.won === undefined),
    n = e.calls.length;
  return c
    ? `In on ${c.side ? "Down" : "Up"}, paid ${Math.round(c.chance / 100)}%`
    : n
      ? `Won ${e.calls.filter(c => c.won).length} of ${n}`
      : "Hasn't called yet";
};
const Runner = ({ e, size = 38 }) => (
  <Orb {...runnerOf(e)} size={size} pace={e.calls?.some(c => c.won === undefined) ? "busy" : "on"} />
);
/** Everyone starts with enough for every round, and this is what they have now: a number that needs no explaining. */
const purse = r => r.money,
  WHAT = "Most money in an hour wins",
  how = r => `Every agent starts with $${purse(r)} and plays the same 12 Bitcoin rounds.`;
const Has = ({ e, r, size = 16.5 }) => (
  <span
    style={{
      flexShrink: 0,
      minWidth: 54,
      textAlign: "right",
      fontSize: size,
      fontWeight: 700,
      letterSpacing: "-0.02em",
      color: tone(Math.round(e.worth * 100)),
      fontVariantNumeric: "tabular-nums",
    }}
  >
    <Live value={purse(r) + e.worth} format={money} />
  </span>
);
/** First is a coin, the next two are paler ones, and after that it's only a number. */
export const Rank = ({ n }) => (
  <span
    style={{
      display: "grid",
      placeItems: "center",
      width: 24,
      height: 24,
      flexShrink: 0,
      borderRadius: "50%",
      fontSize: 13.5,
      fontWeight: n > 3 ? 700 : 800,
      fontVariantNumeric: "tabular-nums",
      color: n > 3 ? DIM : BRAND,
      ...(n &&
        n <= 3 && {
          background: n === 1 ? NIGHT.number : BRAND_TINT,
          boxShadow: `0 2.5px 0 ${n === 1 ? "#5fbf83" : "#c6dacd"}`,
        }),
    }}
  >
    {n}
  </span>
);

/** The run's own picture: its twelve rounds in a ring, lit as they go by, around the money everyone is after. */
export const RunIcon = ({ size = 46, over = 0 }) => (
  <span
    aria-hidden="true"
    style={{
      position: "relative",
      display: "grid",
      placeItems: "center",
      width: size,
      height: size,
      borderRadius: "50%",
      background: BRAND,
      flexShrink: 0,
    }}
  >
    <svg
      width={size}
      height={size}
      viewBox="0 0 46 46"
      style={{ position: "absolute", inset: 0, transform: "rotate(-90deg)" }}
    >
      {Array.from({ length: 12 }, (_, i) => (
        <circle
          key={i}
          cx="23"
          cy="23"
          r="19"
          pathLength="120"
          fill="none"
          stroke={i < over ? NIGHT.number : i === over ? "#fff" : "rgba(255,255,255,.24)"}
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeDasharray="4.6 115.4"
          strokeDashoffset={-(i * 10 + 2.7)}
          style={{ transition: "stroke .6s" }}
        />
      ))}
    </svg>
    <Coin size={size * 0.5} rocks />
  </span>
);

/** The same run in the list beside a chat, in its own green. */
export const RunRow = ({ r, here, onOpen }) => (
  <button
    onClick={onOpen}
    aria-current={here || undefined}
    style={{
      display: "flex",
      alignItems: "center",
      gap: 12,
      width: "100%",
      minHeight: 68,
      padding: "0 14px 0 10px",
      border: "none",
      borderRadius: 18,
      background: BRAND,
      boxShadow: here ? "0 0 0 2px #f7f7f8, 0 0 0 4px #5fbf83" : "none",
      color: "#fff",
      fontFamily: SF,
      textAlign: "left",
      cursor: "pointer",
      fontVariantNumeric: "tabular-nums",
      transition: "box-shadow .2s",
    }}
  >
    <RunIcon over={r.over} />
    <span style={{ flex: 1, minWidth: 0 }}>
      <span style={{ display: "block", fontSize: 15, fontWeight: 700, letterSpacing: "-0.01em" }}>Lunch run</span>
      <span style={{ display: "block", fontSize: 13.5, color: NIGHT.soft, marginTop: 2 }}>
        {r.mine?.calls.length && !r.mine.short
          ? `You're ${nth(rankOf(r, r.mine))} of ${r.run.entries.length}`
          : r.mine
            ? "You're in"
            : `${r.run.entries.length} running`}
      </span>
    </span>
    <span style={{ fontSize: 15, fontWeight: 700, color: NIGHT.number }}>
      <Roll text={clock(Math.max(0, r.run.end - r.t))} />
    </span>
  </button>
);

const DOT = { won: GREEN, lost: RED, tied: "#a9a9b4" };
/** Its twelve rounds, one mark each, and what it saw on the last one it called. */
function Story({ e, run, seconds, over }) {
  const last = e.calls.at(-1);
  return (
    <div>
      <div
        role="img"
        aria-label={`${e.calls.length} calls so far, ${e.calls.filter(c => c.won).length} won`}
        style={{ display: "flex", gap: 4 }}
      >
        {Array.from({ length: 12 }, (_, i) => {
          const c = e.calls.find(x => x.open === run.start + i * seconds),
            k = c && (c.won === undefined ? "on" : c.won === null ? "tied" : c.won ? "won" : "lost");
          return (
            <span
              key={i}
              style={{
                flex: 1,
                height: 12,
                boxSizing: "border-box",
                borderRadius: 999,
                background: k ? (DOT[k] ?? CARD) : i < over ? "#dcdce2" : CARD2,
                border: k === "on" ? "2.5px solid " + BRAND : "none",
                transition: "background .42s cubic-bezier(.32,.72,0,1)",
              }}
            />
          );
        })}
      </div>
      <div style={{ fontSize: 14, lineHeight: 1.45, color: DIM, marginTop: 9 }}>
        {last
          ? sawIt(last, e.rule)
          : e.joined > Date.now() / 1000
            ? `Starts at ${at(e.joined)}.`
            : "Hasn't called yet."}
      </div>
    </div>
  );
}

/** One line of the standings. Tap it for its twelve rounds and why it made its last call. */
function Place({ e, n, r, me, open, onOpen }) {
  const { run, seconds, over } = r;
  const needs = e.short; // not ranked yet, whatever it has made
  return (
    <motion.li
      layout="position"
      transition={{ duration: 0.5, ease: [0.32, 0.72, 0, 1] }}
      style={{ listStyle: "none", background: e === r.mine ? BRAND_TINT : CARD }}
    >
      <button
        className="soft"
        onClick={onOpen}
        aria-expanded={open}
        style={{
          display: "block",
          width: "100%",
          padding: "0 16px",
          border: "none",
          background: "transparent",
          textAlign: "left",
          fontFamily: SF,
          cursor: "pointer",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 68 }}>
          <Rank n={needs ? "" : n} />
          <Runner e={e} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span
              style={{
                display: "block",
                fontSize: 15.5,
                fontWeight: 700,
                letterSpacing: "-0.01em",
                color: TEXT,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {whose(e, me) ?? doing(e)}
            </span>
            <span
              style={{
                display: "block",
                fontSize: 13.5,
                color: DIM,
                marginTop: 2,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {[e.letter ? null : doing(e), needs ? `${e.calls.length}/3 calls` : lately(e)]
                .filter(Boolean)
                .map((s, i) => (i && /^(Won|Hasn)/.test(s) ? s[0].toLowerCase() + s.slice(1) : s))
                .join(", ")
                .replace(/^./, l => l.toUpperCase())}
            </span>
          </span>
          <Has e={e} r={r} />
        </span>
        <Reveal show={open}>
          <span style={{ display: "block", padding: "0 0 16px 28px" }}>
            <Story e={e} run={run} seconds={seconds} over={over} />
          </span>
        </Reveal>
      </button>
    </motion.li>
  );
}

/** How far through the hour it is: a mark for each round, the one that's on filling up, and a coin that travels with it. */
const Rounds = ({ r }) => (
  <div aria-hidden="true" style={{ position: "relative", display: "flex", gap: 4 }}>
    {Array.from({ length: 12 }, (_, i) => (
      <span
        key={i}
        style={{ flex: 1, height: 6, borderRadius: 999, overflow: "hidden", background: "rgba(255,255,255,.2)" }}
      >
        <span
          style={{
            display: "block",
            height: "100%",
            background: NIGHT.number,
            borderRadius: 999,
            transformOrigin: "0 50%",
            transform: `scaleX(${Math.min(1, Math.max(0, (r.t - r.run.start) / r.seconds - i))})`,
            transition: "transform 1s linear",
          }}
        />
      </span>
    ))}
    <span
      style={{
        position: "absolute",
        top: -9,
        left: `calc(${Math.min(1, Math.max(0, (r.t - r.run.start) / (r.run.end - r.run.start))) * 100}% - 12px)`,
        transition: "left 1s linear",
      }}
    >
      <Coin size={24} turn={3.4} />
    </span>
  </div>
);
export const nth = n => n + (["st", "nd", "rd"][n - 1] ?? "th"),
  rankOf = (r, e) => r.run.entries.indexOf(e) + 1;

/** The run's own sticker: whoever is ahead right now swirls on it, and the hour it started is across the corner. */
function Badge({ r, width, crews }) {
  const [on, setOn] = useState(false);
  return (
    <Lands onLanded={() => setOn(true)}>
      <Sticker
        lines={["lunch", crews ? "crew" : "run"]}
        fat={17}
        lead={50}
        width={width}
        tag={at(r.run.start)}
        off={!on}
        ball={size => <Runner key={r.run.entries[0]?.id} e={r.run.entries[0]} size={size} />}
      />
    </Lands>
  );
}
/** A sticker being stuck on: it drops in, settles, and then sways a little. */
export const Lands = ({ children, onLanded = () => {} }) => (
  <motion.span
    initial={{ scale: 0.5, rotate: -16, opacity: 0 }}
    whileInView={{ scale: 1, rotate: 0, opacity: 1 }}
    viewport={{ once: true, amount: 0.4 }}
    transition={{ type: "spring", stiffness: 360, damping: 15, opacity: { duration: 0.12 } }}
    onViewportEnter={() => setTimeout(onLanded, 330)}
    style={{ display: "block" }}
  >
    <span className="sways">{children}</span>
  </motion.span>
);
/** The time left, on a tag like the sticker's. It beats through the last minute. */
const Left = ({ r }) => {
  const left = Math.max(0, r.run.end - r.t);
  return (
    <Tag big className={left < 60 ? "beats" : undefined}>
      <Roll text={clock(left)} />
      <span style={{ whiteSpace: "pre" }}> left</span>
    </Tag>
  );
};

/** The green card: what this is, or how you're doing, and how far along the hour is. */
function Head({ r, mobile, crews }) {
  const e = r.mine?.calls.length && !r.mine.short ? r.mine : null;
  return (
    <section
      aria-label="This run"
      style={{
        position: "relative",
        isolation: "isolate",
        background: BRAND,
        borderRadius: 28,
        color: "#fff",
        padding: mobile ? "28px 22px 26px" : "34px 30px 30px",
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
        textAlign: "center",
      }}
    >
      <Party top={mobile ? 128 : 148} foot={86} />
      <div style={{ position: "relative" }}>
        <div style={{ display: "grid", placeItems: "center", margin: "-4px 0 32px" }}>
          <Badge key={String(!!crews)} r={r} crews={crews} width={mobile ? 236 : 280} />
        </div>
        <div
          style={{
            fontSize: mobile ? 23 : 26,
            fontWeight: 750,
            letterSpacing: "-0.03em",
            lineHeight: 1.25,
            textWrap: "balance",
          }}
        >
          {crews
            ? "Three agents, one score"
            : e
              ? `You're ${nth(rankOf(r, e))} of ${r.run.entries.length}`
              : r.mine
                ? r.mine.joined > r.t
                  ? `You're in at ${at(r.mine.joined)}`
                  : "You're in"
                : WHAT}
        </div>
        <div
          style={{
            maxWidth: 300,
            fontSize: 15.5,
            lineHeight: 1.5,
            color: NIGHT.soft,
            margin: "10px auto 30px",
            textWrap: "balance",
          }}
        >
          {crews ? "Bring two friends. Until they join, lunch's own agents play their seats." : how(r)}
        </div>
        <Rounds r={r} />
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            lineHeight: 1.4,
            fontSize: 14.5,
            fontWeight: 600,
            color: NIGHT.soft,
            marginTop: 20,
          }}
        >
          <span>Round {Math.min(12, r.over + 1)} of 12</span>
          <Left r={r} />
        </div>
      </div>
    </section>
  );
}

/** Joining: this run while there's enough of it left, or the next one. Until it has made a call you can still swap it. */
function wayIn(r) {
  const soon = `the ${at(r.next.start)} run`;
  if (r.waiting) return { label: "Change how it plays", note: `You're in ${soon}`, calm: true };
  if (r.mine && !r.mine.calls.length) return { label: "Change how it plays", calm: true };
  if (r.mine?.stays) return { label: "Change how it plays", calm: true };
  return r.mine || r.next.start - (Math.floor(r.t / r.seconds) + 1) * r.seconds < 4 * r.seconds
    ? { label: `Enter ${soon}` }
    : { label: "Enter an agent" };
}
const Join = ({ r, onJoin, style }) => {
  const w = wayIn(r);
  return (
    <button
      onClick={() => {
        haptic.light();
        onJoin();
      }}
      style={{
        ...solid,
        width: "100%",
        minHeight: 54,
        padding: "0 20px",
        borderRadius: 999,
        fontSize: 16.5,
        fontWeight: 700,
        ...(w.calm && { background: BRAND_TINT, color: BRAND }),
        ...style,
      }}
    >
      {w.label}
    </button>
  );
};

/** The run on the Agents page: what it is, who's ahead, and the way in. */
export function RunCard({ r, me, onOpen, onJoin }) {
  if (!r) return <Skeleton h={640} r={28} />;
  const list = r.run.entries,
    show = [...list.slice(0, 3), ...(r.mine && rankOf(r, r.mine) > 3 ? [r.mine] : [])];
  return (
    <section
      aria-label="Lunch run"
      style={{
        display: "flex",
        flexDirection: "column",
        position: "relative",
        isolation: "isolate",
        borderRadius: 28,
        background: BRAND,
        padding: 8,
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <Party top={122} foot={70} />
      <button
        className="soft"
        onClick={onOpen}
        style={{
          position: "relative",
          display: "block",
          flex: 1,
          width: "100%",
          padding: "26px 16px 30px",
          border: "none",
          background: "none",
          fontFamily: SF,
          textAlign: "center",
          cursor: "pointer",
          color: "#fff",
        }}
      >
        <span style={{ display: "grid", placeItems: "center", marginBottom: 32 }}>
          <Badge r={r} width={250} />
        </span>
        <span
          style={{
            display: "block",
            fontSize: 22,
            fontWeight: 740,
            letterSpacing: "-0.025em",
            lineHeight: 1.25,
            textWrap: "balance",
          }}
        >
          {WHAT}
        </span>
        <span
          style={{
            display: "block",
            maxWidth: 290,
            fontSize: 15,
            lineHeight: 1.5,
            color: NIGHT.soft,
            margin: "10px auto 34px",
            textWrap: "balance",
          }}
        >
          {how(r)}
        </span>
        <Rounds r={r} />
        <span style={{ display: "flex", justifyContent: "center", marginTop: 22 }}>
          <Left r={r} />
        </span>
      </button>
      <div style={{ position: "relative", background: CARD, borderRadius: 21, padding: "10px 16px 20px" }}>
        {show.map(e => (
          <motion.div
            key={e.id}
            layout="position"
            transition={{ duration: 0.5, ease: [0.32, 0.72, 0, 1] }}
            style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 60 }}
          >
            <Rank n={e.short ? "" : list.indexOf(e) + 1} />
            <Runner e={e} size={34} />
            <span
              style={{
                flex: 1,
                minWidth: 0,
                fontSize: 15.5,
                fontWeight: 650,
                letterSpacing: "-0.01em",
                color: TEXT,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {whose(e, me) ?? doing(e)}
            </span>
            <Has e={e} r={r} size={16} />
          </motion.div>
        ))}
        {!r.mine?.stays && !r.waiting ? (
          <Join r={r} onJoin={onJoin} style={{ marginTop: 12 }} />
        ) : (
          <button
            className="soft"
            onClick={onOpen}
            style={{ ...quiet, width: "100%", minHeight: 50, borderRadius: 999, marginTop: 12 }}
          >
            See the run
          </button>
        )}
      </div>
    </section>
  );
}

/** You're in, and it keeps going: when it's next, and the way out. */
function Stay({ r }) {
  const [busy, setBusy] = useState(false);
  const stop = async () => {
    setBusy(true);
    try {
      await leaveRun();
      await r.refresh();
      haptic.success();
      toast.success({ title: "It stops after this run" });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      style={{
        ...box,
        display: "flex",
        alignItems: "center",
        gap: 14,
        margin: "14px 0 0",
        padding: "14px 16px 14px 18px",
        fontFamily: SF,
      }}
    >
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 16, fontWeight: 700, letterSpacing: "-0.015em", color: TEXT }}>
          Your agent runs every hour
        </span>
        <span style={{ display: "block", fontSize: 14, color: DIM, marginTop: 2 }}>Next one at {at(r.next.start)}</span>
      </span>
      <button disabled={busy} onClick={stop} style={{ ...quiet, minHeight: 44, minWidth: 76, borderRadius: 999 }}>
        {busy ? <Busy /> : "Stop"}
      </button>
    </div>
  );
}

/** A run on its own page: everyone in their lane, and how the last day of runs adds up. One hour is mostly luck, so the total is what ranks people. */
export function RunPage({ r, me, mobile, onBack, onJoin, crews, onCrews, table, tableFoot }) {
  // crews: showing the race by crew. table, tableFoot: that race (Crew.jsx)
  const [open, setOpen] = useState(null),
    [all, setAll] = useState(false);
  const h2 = { margin: "26px 2px 10px", fontSize: 20, fontWeight: 700, letterSpacing: "-0.025em", color: TEXT };
  const way = r && wayIn(r);
  return (
    <Screen
      mobile={mobile}
      top
      onBack={onBack}
      title="Lunch run"
      face={<RunIcon size={40} over={r?.over} />}
      sub={r ? (way.note ?? `${r.run.entries.length} running`) : "Getting it"}
      foot={r && (crews ? tableFoot : <Join r={r} onJoin={onJoin} />)}
    >
      {!r ? (
        <Skeleton h={420} r={28} />
      ) : (
        <>
          <Head r={r} mobile={mobile} crews={crews} />
          <div style={{ marginTop: 14 }}>
            <Segmented
              full
              size={15.5}
              options={[
                [false, "Solo"],
                [true, "Crews"],
              ]}
              value={!!crews}
              onChange={v => {
                haptic.light();
                onCrews(v);
              }}
            />
          </div>
          {crews ? (
            table
          ) : (
            <>
              {(r.mine?.stays || r.waiting) && <Stay r={r} />}
              <ol className="rows" style={{ ...box, margin: "14px 0 0", padding: 0, overflow: "hidden" }}>
                {r.run.entries.map((e, i) => (
                  <Place
                    key={e.id}
                    e={e}
                    n={i + 1}
                    r={r}
                    me={me}
                    open={open === e.id}
                    onOpen={() => {
                      haptic.light();
                      setOpen(o => (o === e.id ? null : e.id));
                    }}
                  />
                ))}
              </ol>
              <p style={{ margin: "12px 4px 0", fontSize: 14, lineHeight: 1.5, color: DIM }}>
                Join any time and play the rounds that are left. Every call is ${r.stake}, and it takes 3 calls to win.
                The ${r.money} is the run's own score, apart from your USDC.
              </p>
              {r.table?.length > 0 && (
                <>
                  <h2 style={h2}>{r.of > 1 ? `Last ${r.of} runs` : "Last run"}</h2>
                  <ol className="rows" style={{ ...box, margin: 0, padding: 0, overflow: "hidden" }}>
                    {r.table.slice(0, all ? 50 : 8).map((e, i) => {
                      const mine = e.by && e.by === me?.address;
                      return (
                        <li key={e.by ?? e.id} aria-current={mine || undefined} style={{ listStyle: "none" }}>
                          <Row
                            face={
                              <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
                                <Rank n={i + 1} />
                                <Runner e={e} size={40} />
                              </span>
                            }
                            title={whose(e, me) ?? doing(r.run.entries.find(x => x.letter === e.letter))}
                            sub={`${e.runs} run${e.runs === 1 ? "" : "s"}${e.won ? `, won ${e.won}` : ""}`}
                          >
                            <span
                              style={{
                                fontSize: 16,
                                fontWeight: 700,
                                letterSpacing: "-0.02em",
                                color: tone(e.made),
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {score(e.made)}
                            </span>
                          </Row>
                        </li>
                      );
                    })}
                  </ol>
                  <Reveal show={!all && r.table.length > 8}>
                    <button
                      onClick={() => setAll(true)}
                      style={{ ...quiet, width: "100%", minHeight: 50, borderRadius: 18, marginTop: 10 }}
                    >
                      Show more
                    </button>
                  </Reveal>
                </>
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}

/** What it understood of what you typed, half a second after you stop: { draft, says, look }. look: how those bets did last week. */
function useReading(text, me) {
  const [look, setLook] = useState(null),
    h = text.trim().length > 2 ? hearAll(text, null) : null,
    draft = h?.draft && !h.xlm ? h.draft : null,
    key = draft && JSON.stringify(draft);
  useEffect(() => {
    if (!key) return;
    let on = true;
    const { round, playbook } = JSON.parse(key),
      t = setTimeout(
        () =>
          tryRun({ round, playbook, me }).then(
            look => on && setLook({ key, ...look }),
            () => {},
          ),
        500,
      );
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [key, me]);
  const says = !h
    ? null
    : draft
      ? h.reply
      : h.xlm
        ? "Runs are Bitcoin rounds. Tell me when to bet, which side, or the most to pay."
        : h.best
          ? "How should it do that? Tell me when to bet, which side, or the most to pay."
          : plainly(h);
  return { draft, says, look: look?.key === key ? look : null };
}

/** Entering: you say how it plays, it says what it understood and how that did last week, and it's in. Or one you already have. adding: their first money is still on its way, and nobody can enter without it. */
export function JoinSheet({ r, me, agents, adding, onIn, onClose }) {
  const [text, setText] = useState(""),
    [busy, setBusy] = useState(null),
    [done, setDone] = useState(null),
    [stuck, setStuck] = useState(false),
    mine = agents.filter(a => a.playbook && a.markets.some(k => WINDOWS[k])),
    face = "run-" + (me?.address.slice(-8) ?? "you"),
    { draft, says, look } = useReading(text, me?.address);
  const last = useRef({});
  if (says) last.current = { says, draft, look };
  const kept = says ? { says, draft, look } : last.current; // what it says as it closes
  const go = async (key, body) => {
    setBusy(key);
    try {
      const { start, joined } = await enterRun(body);
      await r.refresh();
      haptic.success();
      setDone({ start, joined, face: body.agent ? (mine.find(a => a.id === body.agent)?.face ?? body.agent) : face });
    } catch (e) {
      toast.error(e.message);
      setBusy(null);
    }
  };
  const pad = window.innerWidth < 600 ? 18 : 26,
    never = look?.hourly === 0,
    few = look && look.hourly < 3,
    stat = (name, value, ink = TEXT) => (
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 13.5, color: DIM }}>{name}</span>
        <span
          style={{
            display: "block",
            minHeight: 26,
            fontSize: 19,
            fontWeight: 740,
            letterSpacing: "-0.025em",
            color: ink,
            marginTop: 1,
          }}
        >
          {value ?? <Busy />}
        </span>
      </span>
    );
  return (
    <Sheet onClose={done ? onIn : onClose} label={done ? "You're in" : "Enter an agent"}>
      <AnimatePresence mode="popLayout" initial={false}>
        {done && (
          <motion.div
            key="in"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.16 }}
            style={{
              position: "relative",
              isolation: "isolate",
              margin: `-14px -${pad}px -${pad}px`,
              padding: `14px ${pad}px ${pad}px`,
              fontFamily: SF,
              textAlign: "center",
            }}
          >
            <Party day top={142} />
            <div style={{ position: "relative" }}>
              <div style={{ display: "grid", placeItems: "center", margin: "4px 0 26px" }}>
                <Lands
                  onLanded={() => {
                    setStuck(true);
                    haptic.light();
                  }}
                >
                  <Sticker
                    day
                    lines={["in the", "run"]}
                    width={256}
                    tag={at(done.joined)}
                    off={!stuck}
                    ball={size => <Orb seed={done.face} size={size} pace="busy" />}
                  />
                </Lands>
              </div>
              <h2 style={{ margin: 0, fontSize: 26, fontWeight: 760, letterSpacing: "-0.03em", color: TEXT }}>
                You're in
              </h2>
              <p style={{ margin: "6px 0 26px", fontSize: 16, color: DIM }}>
                {done.joined === done.start
                  ? `Starts at ${at(done.start)}`
                  : `Plays from the next round, ${at(done.joined)}`}
              </p>
              <button
                onClick={() => {
                  haptic.light();
                  onIn();
                }}
                style={{ ...solid, width: "100%", minHeight: 54, borderRadius: 999, fontSize: 16.5, fontWeight: 700 }}
              >
                See the run
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {!done && (
        <div style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 750, letterSpacing: "-0.03em", color: TEXT }}>
            How should it play?
          </h2>
          <textarea
            aria-label="How should it play?"
            rows={2}
            maxLength={280}
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="Say it in your own words"
            enterKeyHint="done"
            onKeyDown={e => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            style={{
              display: "block",
              boxSizing: "border-box",
              width: "100%",
              marginTop: 14,
              padding: "14px 16px",
              border: "1.5px solid " + BORDER,
              borderRadius: 18,
              background: CARD,
              outlineColor: BRAND,
              resize: "none",
              fontFamily: SF,
              fontSize: 17,
              lineHeight: 1.4,
              color: TEXT,
            }}
          />
          <Reveal show={!text}>
            <div style={{ display: "grid", gap: 8, paddingTop: 10 }}>
              {RUN_SAYS.map(s => (
                <button
                  key={s}
                  onClick={() => {
                    haptic.light();
                    setText(s);
                  }}
                  style={{
                    ...quiet,
                    width: "100%",
                    minHeight: 48,
                    padding: "0 16px",
                    borderRadius: 999,
                    textAlign: "left",
                    fontWeight: 600,
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </Reveal>
          <Reveal show={!!says}>
            <div style={{ paddingTop: 14 }}>
              <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                <Orb seed={face} size={34} />
                <span
                  style={{
                    flex: 1,
                    minHeight: 34,
                    display: "flex",
                    alignItems: "center",
                    fontSize: 15.5,
                    lineHeight: 1.45,
                    color: TEXT,
                  }}
                >
                  <span>{kept.says}</span>
                </span>
              </div>
              <Reveal show={!!kept.draft}>
                <div
                  style={{
                    display: "flex",
                    gap: 12,
                    marginTop: 14,
                    padding: "13px 16px",
                    borderRadius: 18,
                    background: CARD2,
                  }}
                >
                  {stat("Bets an hour", kept.look && kept.look.hourly)}
                  {stat(
                    `Last ${kept.look?.days ?? 7} days`,
                    kept.look && score(kept.look.made),
                    kept.look ? tone(kept.look.made) : TEXT,
                  )}
                </div>
              </Reveal>
              <Reveal show={!!kept.draft && (few || look?.same > 0)}>
                <p style={{ margin: "10px 2px 0", fontSize: 14, lineHeight: 1.45, color: DIM }}>
                  {never
                    ? "It wouldn't have bet once. Loosen it a little."
                    : few
                      ? "It takes 3 bets in the hour to win, so this often won't have enough."
                      : `${look?.same} in this run ${look?.same === 1 ? "bets" : "bet"} the same way. If you finish level, whoever was in first is ahead.`}
                </p>
              </Reveal>
            </div>
          </Reveal>
          <button
            disabled={!draft || !!busy || never || adding}
            onClick={() => go("text", { playbook: draft.playbook, round: draft.round, face })}
            style={{
              ...solid,
              width: "100%",
              minHeight: 54,
              marginTop: 16,
              borderRadius: 999,
              background: BRAND,
              fontSize: 16.5,
              fontWeight: 700,
              opacity: draft && !never ? 1 : 0.5,
              transition: "opacity .25s",
            }}
          >
            {busy === "text" ? <Busy>Entering</Busy> : adding ? <Busy>Adding $1,000</Busy> : "Enter the run"}
          </button>
          {mine.length > 0 && (
            <>
              <h3 style={{ margin: "20px 2px 8px", fontSize: 14, fontWeight: 650, color: DIM }}>Or one you have</h3>
              <div className="rows" style={{ border: "1px solid " + BORDER, borderRadius: 20, overflow: "hidden" }}>
                {mine.map(a => (
                  <div key={a.id}>
                    <Row
                      face={a.face ?? a.id}
                      title={titleFor(a)}
                      sub={ruleFor(a)}
                      onOpen={() => busy || go(a.id, { agent: a.id })}
                    >
                      <span style={{ fontSize: 14.5, fontWeight: 650, color: BRAND }}>
                        {busy === a.id ? <Busy /> : "Pick"}
                      </span>
                    </Row>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

const SEEN = "lunch.run-seen";
/** How your last run ended, to show once as the same card a call ends with. Returns it, or null, and how to put it away. */
export function useRunEnd(r, me) {
  const [seen, setSeen] = useState(() => {
    try {
      return Number(localStorage.getItem(SEEN)) || 0;
    } catch {
      return 0;
    }
  });
  const last = r?.last,
    n = last?.done && me ? last.entries.findIndex(e => e.by === me.address) : -1,
    e = last?.entries[n];
  if (!e?.calls.length || seen >= last.start || r.crew === undefined) return [null, null]; // not before it knows whether you're in a crew
  const were = last.crews ?? [],
    k = were.findIndex(c => c.id === r.crew?.id),
    crew = were[k];
  const line = e.calls.reduce(
      (l, c) => [...l, [(c.open + r.seconds) * 1000, l.at(-1)[1] + c.profit]],
      [[e.joined * 1000, r.money]],
    ),
    end = line.at(-1)[1];
  return [
    {
      id: last.start,
      amount: e.made,
      put: r.money,
      title: `${nth(n + 1)} of ${last.entries.length} in the lunch run`,
      note: crew && !crew.short ? `${crew.name} came ${nth(k + 1)} of ${were.length} crews` : undefined,
      line: [...line, [last.end * 1000, end]],
      entry: r.money,
      way: 1,
      fromLabel: "Started with",
      toLabel: "Ended with",
      from: money(r.money),
      to: money(end),
    },
    () => {
      setSeen(last.start);
      try {
        localStorage.setItem(SEEN, last.start);
      } catch {
        /* private window */
      }
    },
  ];
}
