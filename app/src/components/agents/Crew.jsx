import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { toast } from "../common/Toast";
import { BORDER, BRAND, BRAND_TINT, BSOFT, CARD, DIM, NIGHT, SF, TEXT } from "../../constants/theme";
import { getInvite, joinCrew, leaveCrew, makeCrew, enterRun, agentOf } from "../../contracts/api";
import { SEATS } from "../../../../engine/crew.js";
import useWide from "../../hooks/useWide";
import { haptic } from "../../utils";
import share from "../../utils/share";
import Busy from "../common/Busy";
import Face from "../common/Face";
import Orb, { runnerOf } from "../common/Orb";
import Roll from "../common/Roll";
import Skeleton from "../common/Skeleton";
import { stamp } from "../common/Stamp";
import Sheet from "../layout/Sheet";
import { Live } from "../perps/live";
import { money } from "../social/CallRow";
import { box, Cell, signed, solid, tone } from "./AgentCard";
import { IDEAS, ruleFor, titleFor, titleOf, WINDOWS } from "./plays";
import { clock, nth, Rank } from "./Run";
import Screen from "./Talk";

const pill = {
    ...solid,
    width: "100%",
    minHeight: 54,
    padding: "0 20px",
    borderRadius: 999,
    fontSize: 16.5,
    fontWeight: 700,
  },
  calm = { ...pill, background: BRAND_TINT, color: BRAND };
const start = r => r.money * SEATS,
  people = crew => crew.seats.filter(s => s.by),
  wins = n => (n ? `Won ${n} run${n === 1 ? "" : "s"}` : null);
const when = s => new Date(s * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const needs = crew => {
  const n = SEATS - people(crew).length;
  return n ? `${crew.name} needs ${n === 1 ? "one more" : "two more"}` : crew.name;
};
/** Whose seat it is, in a word. */
const nameOf = (s, crew, me) =>
  s.by === me?.address ? "You" : agentOf(s.by, crew.names?.[s.by]).replace(/'s agent$/, "");

const Plus = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
    <path d="M10 3v14M3 10h14" stroke={BRAND} strokeWidth="3" strokeLinecap="round" />
  </svg>
);
/** A seat: the agent on it, and in its corner whose it is. An empty one is a place for someone. */
function Seat({ s, r, size, dark }) {
  const own = s.agent?.by === s.by ? s.agent : r?.run.entries.find(e => e.by === s.by),
    awake = own || r?.next.by.includes(s.by); // in, or in from the next run
  const ring = dark ? BRAND : CARD,
    mark = Math.round(size * 0.42);
  if (!s.by)
    return (
      <span
        style={{
          display: "grid",
          placeItems: "center",
          flexShrink: 0,
          width: size,
          height: size,
          boxSizing: "border-box",
          borderRadius: "50%",
          background: dark ? "#d9f7e3" : BRAND_TINT,
          border: `${size > 60 ? 2.5 : 2}px dashed ${dark ? "#5fbf83" : "#9dbfab"}`,
        }}
      >
        <Plus size={size * 0.34} />
      </span>
    );
  return (
    <span style={{ position: "relative", display: "block", flexShrink: 0, width: size, height: size }}>
      <Orb
        {...(own ? runnerOf(own) : { seed: s.by })}
        size={size}
        pace={!r || awake ? (s.calls?.some(c => c.won === undefined) ? "busy" : "on") : "off"}
      />
      <span
        style={{
          position: "absolute",
          right: -size * 0.1,
          bottom: -size * 0.08,
          display: "block",
          padding: size > 60 ? 3 : 2,
          borderRadius: size * 0.16,
          background: ring,
        }}
      >
        <Face seed={s.by} size={mark} />
      </span>
    </span>
  );
}
const Trio = ({ crew, size = 32 }) => (
  <span aria-hidden="true" style={{ display: "flex", flexShrink: 0 }}>
    {crew.seats.map((s, i) => (
      <span
        key={i}
        style={{
          height: size,
          marginLeft: i ? -size * 0.4 : 0,
          borderRadius: "50%",
          boxShadow: "0 0 0 2.5px " + CARD,
          zIndex: 3 - i,
        }}
      >
        {s.agent ? <Orb {...runnerOf(s.agent)} size={size} /> : <Orb seed={crew.id + i} size={size} pace="off" />}
      </span>
    ))}
  </span>
);

/** The run as crews: everyone's three together, best first. */
export function CrewTable({ r, onOpen }) {
  return (
    <ol className="rows" style={{ ...box, margin: "14px 0 0", padding: 0, overflow: "hidden" }}>
      {r.crews.map((c, i) => (
        <motion.li
          key={c.id}
          layout="position"
          transition={{ duration: 0.5, ease: [0.32, 0.72, 0, 1] }}
          style={{ listStyle: "none", background: c.id === r.crew?.id ? BRAND_TINT : CARD }}
        >
          <button
            className="soft"
            onClick={() => {
              haptic.light();
              onOpen(c.id);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              width: "100%",
              minHeight: 72,
              padding: "0 16px",
              border: "none",
              background: "transparent",
              textAlign: "left",
              fontFamily: SF,
              cursor: "pointer",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <Rank n={c.short ? "" : i + 1} />
            <Trio crew={c} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span
                style={{
                  display: "block",
                  fontSize: 16,
                  fontWeight: 700,
                  letterSpacing: "-0.015em",
                  color: TEXT,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {c.name}
              </span>
              {(c.letters || c.won > 0) && (
                <span style={{ display: "block", fontSize: 13.5, color: DIM, marginTop: 2 }}>
                  {c.letters ? "lunch's own agents" : wins(c.won)}
                </span>
              )}
            </span>
            <span style={{ fontSize: 16.5, fontWeight: 700, letterSpacing: "-0.02em", color: tone(c.made) }}>
              <Live value={start(r) + c.made} format={money} />
            </span>
          </button>
        </motion.li>
      ))}
    </ol>
  );
}

/** What to do about a crew from the run's page: start one, or go to yours. */
export const CrewFoot = ({ r, onOpen, onStart }) => (
  <button
    onClick={() => {
      haptic.light();
      r.crew ? onOpen(r.crew.id) : onStart();
    }}
    style={r.crew ? calm : pill}
  >
    {r.crew ? `See ${r.crew.name}` : "Start a crew"}
  </button>
);

/** Sends the invite: the phone's own share sheet, or copied. */
function invite(crew, mobile) {
  share(
    {
      title: needs(crew),
      text: `Join ${crew.name} on lunch. Bring an agent`,
      url: `${location.origin}/join/${crew.code}`,
    },
    mobile,
  );
}

/** A crew on its own page: three agents, one number, and who made what of it. id: which. r.crew: the one you're in. */
export function CrewPage({ r, id, me, mobile, onBack, onEnter, onLeft }) {
  const [leaving, setLeaving] = useState(false),
    [busy, setBusy] = useState(false),
    wide = useWide(1000);
  const crew = r && (r.crew?.id === id ? r.crew : r.crews.find(c => c.id === id)),
    own = !!crew && crew.id === r.crew?.id,
    place = crew ? r.crews.findIndex(c => c.id === crew.id) + 1 : 0,
    full = crew && people(crew).length === SEATS;
  const seat = crew?.seats.find(s => s.by && s.by === me?.address),
    playing = seat && (r.waiting || !!r.mine),
    left = r ? Math.max(0, r.run.end - r.t) : 0;
  const leave = async () => {
    setBusy(true);
    try {
      await leaveCrew();
      await r.refresh();
      haptic.success();
      setLeaving(false);
      onLeft();
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };
  // What to do next: along the bottom on a phone, up beside the name where there's room.
  const small = wide ? { width: "auto", minHeight: 44, padding: "0 20px", fontSize: 15 } : {},
    acts =
      own &&
      [
        ...(!playing ? [["Enter my agent", onEnter]] : []),
        ...(!full ? [["Invite a friend", () => invite(crew, mobile)]] : playing ? [["Change my agent", onEnter]] : []),
      ].map(([word, go], i, all) => (
        <button
          key={word}
          onClick={go}
          style={{ ...(i || (full && playing) ? calm : pill), ...small, order: wide ? all.length - i : i }}
        >
          {word}
        </button>
      ));
  const foot = !wide && acts && (
    <div style={{ display: "grid", gridAutoFlow: "column", gridAutoColumns: "1fr", gap: 8 }}>{acts}</div>
  );
  const big = (
    <div style={{ textAlign: wide ? "left" : "center" }}>
      <div style={{ fontSize: 15.5, fontWeight: 600, color: NIGHT.soft }}>
        {place
          ? crew.short
            ? `${crew.short} more bet${crew.short === 1 ? "" : "s"} to get a place`
            : `${nth(place)} of ${r.crews.length}`
          : `Starts at ${when(r?.next.start ?? 0)}`}
      </div>
      <div
        style={{
          marginTop: 4,
          fontSize: wide ? 72 : 56,
          fontWeight: 750,
          letterSpacing: "-0.05em",
          lineHeight: 1.05,
          color: "#fff",
        }}
      >
        {crew && <Live value={start(r) + crew.made} format={money} />}
      </div>
      <div
        style={{
          marginTop: 8,
          fontSize: 16,
          fontWeight: 650,
          color: !crew ? NIGHT.soft : crew.made > 0 ? NIGHT.good : crew.made < 0 ? NIGHT.bad : NIGHT.soft,
        }}
      >
        {crew &&
          (place ? (
            <>
              {crew.made ? signed(crew.made) : "Level"} this run, <Roll text={clock(left)} /> left
            </>
          ) : (
            <>
              First bet in <Roll text={clock(left)} />
            </>
          ))}
      </div>
    </div>
  );
  return (
    <Screen
      mobile={mobile}
      top
      half={wide ? 532 : 340}
      onBack={onBack}
      back="Lunch run"
      title={crew?.name ?? "Crew"}
      sub={
        crew
          ? crew.letters
            ? "lunch's own agents"
            : (wins(crew.won) ?? `${people(crew).length} of ${SEATS} here`)
          : ""
      }
      foot={foot || undefined}
      action={wide && acts}
    >
      {!r ? (
        <Skeleton h={420} r={28} />
      ) : !crew ? (
        <p style={{ margin: "40px 0", textAlign: "center", fontSize: 16, color: DIM }}>
          This crew isn't in the run right now.
        </p>
      ) : (
        <div style={{ fontVariantNumeric: "tabular-nums" }}>
          <section
            aria-label={crew.name}
            style={{
              display: "flex",
              flexDirection: wide ? "row-reverse" : "column",
              alignItems: "center",
              justifyContent: "space-between",
              gap: wide ? 40 : 28,
              padding: wide ? "38px 56px 38px 44px" : "30px 20px 26px",
              borderRadius: 28,
              background: BRAND,
              fontFamily: SF,
            }}
          >
            <div style={{ display: "flex", gap: wide ? 34 : 22 }}>
              {crew.seats.map((s, i) =>
                own && !s.by ? (
                  <button
                    key={i}
                    onClick={() => invite(crew, mobile)}
                    aria-label="Invite a friend"
                    style={{ padding: 0, border: "none", borderRadius: "50%", background: "none", cursor: "pointer" }}
                  >
                    <Seat s={s} r={r} size={wide ? 116 : 76} dark />
                  </button>
                ) : crew.letters ? (
                  <Orb key={i} {...runnerOf(s.agent)} size={wide ? 116 : 76} />
                ) : (
                  <Seat key={i} s={s} r={r} size={wide ? 116 : 76} dark />
                ),
              )}
            </div>
            {big}
          </section>
          <div className="rows" style={{ ...box, marginTop: 14, overflow: "hidden" }}>
            {crew.seats.map((s, i) => {
              const won = s.calls.filter(c => c.won).length,
                over = s.calls.filter(c => c.won !== undefined).length,
                sub = !s.by,
                theirs = s.by && s.agent?.by === s.by,
                tally = over ? `won ${won} of ${over}` : "no rounds over yet";
              const what =
                  sub && !crew.letters
                    ? "Open seat"
                    : theirs || crew.letters
                      ? titleOf({ round: "5m", playbook: s.agent.rule })
                      : nameOf(s, crew, me),
                who = crew.letters
                  ? tally.replace(/^./, l => l.toUpperCase())
                  : sub
                    ? "lunch's agent plays it for now"
                    : theirs
                      ? `${nameOf(s, crew, me) === "You" ? "Yours" : nameOf(s, crew, me) + "'s"}, ${tally}`
                      : r.run.entries.some(e => e.by === s.by)
                        ? "In from the next round"
                        : r.next.by.includes(s.by)
                          ? `In at ${when(r.next.start)}`
                          : "No agent in this run yet";
              return (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    minHeight: wide ? 86 : 76,
                    padding: wide ? "0 24px" : "0 16px",
                    fontFamily: SF,
                  }}
                >
                  {crew.letters ? (
                    <Orb {...runnerOf(s.agent)} size={wide ? 50 : 44} />
                  ) : (
                    <Seat s={s} r={r} size={wide ? 50 : 44} />
                  )}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span
                      style={{
                        display: "block",
                        fontSize: wide ? 17 : 16,
                        fontWeight: 700,
                        letterSpacing: "-0.015em",
                        color: TEXT,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {what}
                    </span>
                    <span
                      style={{
                        display: "block",
                        marginTop: 2,
                        fontSize: 14,
                        color: DIM,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {who}
                    </span>
                  </span>
                  {wide && <Cell label="Won">{over ? `${won} of ${over}` : "0"}</Cell>}
                  {wide ? (
                    <Cell label="Has" ink={tone(s.made)}>
                      {money(r.money + s.made)}
                    </Cell>
                  ) : (
                    <span
                      style={{
                        fontSize: 16.5,
                        fontWeight: 700,
                        letterSpacing: "-0.02em",
                        color: s.made ? tone(s.made) : TEXT,
                      }}
                    >
                      <Live value={r.money + s.made} format={money} />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {own && (
            <div style={{ textAlign: "center", marginTop: 18 }}>
              <button
                className="soft"
                onClick={() => setLeaving(true)}
                style={{
                  minHeight: 44,
                  padding: "0 16px",
                  border: "none",
                  borderRadius: 999,
                  background: "none",
                  color: DIM,
                  fontFamily: SF,
                  fontSize: 14.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Leave this crew
              </button>
            </div>
          )}
        </div>
      )}
      {leaving && (
        <Sheet onClose={() => setLeaving(false)} label="Leave this crew">
          <div style={{ fontFamily: SF }}>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 750, letterSpacing: "-0.03em", color: TEXT }}>
              Leave {crew?.name}?
            </h2>
            <p style={{ margin: "8px 0 22px", fontSize: 15.5, lineHeight: 1.5, color: DIM }}>
              {people(crew).length === 1
                ? "You're the only one in it, so it ends."
                : "Your agent keeps running on its own."}
            </p>
            <button disabled={busy} onClick={leave} style={pill}>
              {busy ? <Busy>Leaving</Busy> : "Leave"}
            </button>
          </div>
        </Sheet>
      )}
    </Screen>
  );
}

/** Naming one. It's yours the moment it has a name. */
export function NameCrew({ onMade, onClose }) {
  const [name, setName] = useState(""),
    [busy, setBusy] = useState(false),
    box = useRef(null),
    ok = name.trim().length >= 2;
  useEffect(() => {
    const t = setTimeout(() => box.current?.focus({ preventScroll: true }), 420);
    return () => clearTimeout(t);
  }, []);
  const go = async () => {
    if (!ok || busy) return;
    setBusy(true);
    try {
      const { crew } = await makeCrew(name.trim());
      haptic.success();
      onMade(crew);
    } catch (e) {
      haptic.error();
      toast.error(e.message.replace(/^./, l => l.toUpperCase()));
      setBusy(false);
    }
  };
  return (
    <Sheet onClose={onClose} label="Start a crew">
      <form
        onSubmit={e => {
          e.preventDefault();
          go();
        }}
        style={{ fontFamily: SF }}
      >
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 750, letterSpacing: "-0.03em", color: TEXT }}>
          Name your crew
        </h2>
        <input
          ref={box}
          aria-label="Crew name"
          value={name}
          maxLength={20}
          onChange={e => setName(e.target.value)}
          placeholder="Night shift"
          autoComplete="off"
          enterKeyHint="go"
          style={{
            display: "block",
            boxSizing: "border-box",
            width: "100%",
            height: 60,
            margin: "16px 0",
            padding: "0 18px",
            border: "1.5px solid " + BORDER,
            borderRadius: 18,
            background: CARD,
            outlineColor: BRAND,
            fontFamily: SF,
            fontSize: 20,
            fontWeight: 650,
            letterSpacing: "-0.02em",
            color: TEXT,
          }}
        />
        <button disabled={!ok || busy} style={{ ...pill, opacity: ok ? 1 : 0.5, transition: "opacity .25s" }}>
          {busy ? <Busy>Starting it</Busy> : "Start the crew"}
        </button>
      </form>
    </Sheet>
  );
}

const Tick = () => (
  <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
    <circle cx="13" cy="13" r="13" fill={BRAND} />
    <path
      d="m7.5 13.4 3.7 3.7 7.3-7.6"
      stroke="#fff"
      strokeWidth="2.8"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
/** Where an invite lands: who's in it, which agent you bring, one button. Nobody has to set anything up first. need(then): logs them in, and carries on. */
export function JoinCrew({ code, r, me, agents, adding, need, mobile, onBack, onIn, onStart }) {
  const [crew, setCrew] = useState(null),
    [gone, setGone] = useState(false),
    [pick, setPick] = useState(0),
    [busy, setBusy] = useState(false),
    [asked, setAsked] = useState(false);
  useEffect(() => {
    let on = true;
    getInvite(code).then(
      c => on && setCrew(c),
      e => on && (e.status === 400 ? setGone(true) : toast.error(e.message)),
    );
    return () => {
      on = false;
    };
  }, [code]);
  const inside = crew && me && crew.seats.some(s => s.at(-1).by === me.address);
  useEffect(() => {
    if (inside && !busy) onIn(crew);
  }, [inside]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = agents.filter(a => a.playbook && a.markets.some(k => WINDOWS[k])).slice(0, 3),
    face = "run-" + (me?.address.slice(-8) ?? "you"),
    entered = r?.mine ?? null;
  const ways = [
    ...mine.map(a => ({ key: a.id, face: a.face ?? a.id, title: titleFor(a), sub: ruleFor(a), body: { agent: a.id } })),
    ...IDEAS.map(i => ({
      key: i.tap,
      face: "way-" + i.tap,
      title: i.tap,
      body: { playbook: i.playbook, round: i.round, face },
    })),
  ].slice(0, 4);
  const other = r?.crew && r.crew.id !== crew?.id ? r.crew : null,
    seats = crew?.seats.map(s => s.at(-1)) ?? [],
    full = crew && seats.every(s => s.by);
  const join = async () => {
    setBusy(true);
    try {
      const { crew: got } = await joinCrew(code, !!other);
      if (!entered && !r?.waiting) await enterRun(ways[pick].body);
      await r?.refresh();
      haptic.success();
      stamp({
        lines: ["in the", "crew"],
        ball: size => <Orb seed={entered?.face ?? ways[pick]?.face} size={size} />,
        says: `You're in ${got.name}`,
      });
      onIn(got);
    } catch (e) {
      haptic.error();
      toast.error(e.message.replace(/^./, l => l.toUpperCase()));
      setBusy(false);
      setAsked(false);
    }
  };
  // Their first money is still on its way as they log in, and it takes some to play. So it waits for that, then goes in by itself.
  useEffect(() => {
    if (asked && me && !adding && !busy) join();
  }, [asked, me?.address, adding]); // eslint-disable-line react-hooks/exhaustive-deps
  const title = {
    margin: 0,
    fontSize: 32,
    fontWeight: 750,
    letterSpacing: "-0.04em",
    lineHeight: 1.12,
    color: TEXT,
    textWrap: "balance",
  };
  // Along the bottom on a phone. With more room it's right under what it's about.
  const own = (
      <button onClick={onStart} style={pill}>
        Start your own
      </button>
    ),
    act = gone
      ? own
      : crew &&
        (full ? (
          own
        ) : (
          <button disabled={busy || asked} onClick={() => need(() => setAsked(true))} style={pill}>
            {busy || (asked && !adding) ? (
              <Busy>Joining</Busy>
            ) : asked ? (
              <Busy>Adding $1,000</Busy>
            ) : other ? (
              `Leave ${other.name} and join`
            ) : (
              "Join the crew"
            )}
          </button>
        )),
    under = !mobile && act && (
      <div style={{ maxWidth: gone || full ? 320 : undefined, margin: "26px auto 40px" }}>{act}</div>
    );
  if (gone)
    return (
      <Screen mobile={mobile} top onBack={onBack} title="Crew" foot={mobile && act}>
        <div style={{ padding: "60px 0", textAlign: "center" }}>
          <h1 style={title}>This invite no longer works</h1>
          {under}
        </div>
      </Screen>
    );
  return (
    <Screen mobile={mobile} top onBack={onBack} title="Crew" foot={mobile && act}>
      {!crew ? (
        <Skeleton h={420} r={28} />
      ) : (
        <div style={{ paddingTop: 20, textAlign: "center", fontFamily: SF }}>
          <div style={{ display: "flex", justifyContent: "center", gap: 22, marginBottom: 34 }}>
            {seats.map((s, i) => (
              <Seat key={i} s={s} size={84} />
            ))}
          </div>
          <h1 style={title}>{full ? `${crew.name} is full` : needs({ ...crew, seats })}</h1>
          <p
            style={{
              margin: "10px auto 0",
              maxWidth: 320,
              fontSize: 16,
              lineHeight: 1.45,
              color: DIM,
              textWrap: "balance",
            }}
          >
            Three agents, one score. A new race every hour.
          </p>
          {!full && !entered && !r?.waiting && (
            <>
              <h2 style={{ margin: "30px 4px 10px", textAlign: "left", fontSize: 15, fontWeight: 650, color: DIM }}>
                Bring an agent
              </h2>
              <div
                role="radiogroup"
                aria-label="Bring an agent"
                className="rows"
                style={{ ...box, overflow: "hidden" }}
              >
                {ways.map((w, i) => (
                  <button
                    key={w.key}
                    role="radio"
                    aria-checked={pick === i}
                    onClick={() => {
                      haptic.select();
                      setPick(i);
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 14,
                      width: "100%",
                      minHeight: 68,
                      padding: "0 16px",
                      border: "none",
                      borderTop: i ? "1px solid " + BSOFT : "none",
                      background: pick === i ? BRAND_TINT : CARD,
                      fontFamily: SF,
                      textAlign: "left",
                      cursor: "pointer",
                      transition: "background .18s",
                    }}
                  >
                    <Orb seed={w.face} size={42} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span
                        style={{
                          display: "block",
                          fontSize: 16,
                          fontWeight: 700,
                          letterSpacing: "-0.015em",
                          color: TEXT,
                        }}
                      >
                        {w.title}
                      </span>
                      {w.sub && (
                        <span style={{ display: "block", marginTop: 2, fontSize: 14, color: DIM }}>{w.sub}</span>
                      )}
                    </span>
                    {pick === i ? (
                      <Tick />
                    ) : (
                      <span
                        aria-hidden="true"
                        style={{
                          width: 26,
                          height: 26,
                          boxSizing: "border-box",
                          borderRadius: "50%",
                          border: "2px solid " + BORDER,
                        }}
                      />
                    )}
                  </button>
                ))}
              </div>
            </>
          )}
          {under}
        </div>
      )}
    </Screen>
  );
}
