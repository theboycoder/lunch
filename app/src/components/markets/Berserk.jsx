import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { BRAND, BRAND_TINT, CARD2, DIM, GREEN, NIGHT, RED, SF, TEXT } from "../../constants/theme";
import { COINS } from "../../constants/config";
import { berserkNow, cache, getMe, joinBerserk, leaveBerserk, myBerserk } from "../../contracts/api";
import { LEAST, LIMITS, MOST } from "../../../../engine/stakes.js";
import { fmtUSD } from "../../utils";
import { haptic } from "../../utils/haptic";
import { sfxLoss, sfxPick, sfxWin } from "../../utils/sfx";
import LiveChart from "../charts/LiveChart";
import { box } from "../agents/AgentCard";
import { every } from "../perps/live";
import useWide, { useTall } from "../../hooks/useWide";
import { Amount, Bets, Ticket } from "./BerserkSide";
import Busy from "../common/Busy";
import Confetti from "../common/Confetti";
import Sticker from "../common/Sticker";
import { Dock, toast } from "../common/Toast";
import { Flame } from "../looks/Streak";
import Blaze from "./Blaze";
import { cash as usd, ended, failed, gain, now as standing, payOf, row } from "./berserkSays";

const NEW = { n: 0, won: 0, run: 0, best: 0 }; // how a game goes: bets over, bets won, how many in a row now, and the most
let left = { limit: 50, bet: LEAST }; // what they had when they closed it, to come back to at once. The engine keeps the real one

const RUNS = 10_000,
  STEPS = [5, 10, 15, 20, 25, 30, 40, 50, 75, 100],
  cents = n => Math.round(n * 100) / 100,
  logo = COINS.BTC.logo;
const EMBER = "#2b0d06",
  COAL = "#1c0804",
  SOFT = "#e0c6b5",
  TRACK = "#46251a",
  TAP = "#633829",
  LINE = "#ffc98a",
  { good: UP, bad: DOWN } = NIGHT;
const LOW = "calc(58px + env(safe-area-inset-bottom))"; // the fire along the bottom of a phone
const FIRES = [
  [-3, 84],
  [8, 58],
  [19, 74],
  [31, 52],
  [43, 66],
  [56, 54],
  [67, 78],
  [79, 56],
  [90, 82],
]; // where along the edge, in percent, and how big
/** A row of fire along the bottom of what it's in. hot: how many in a row. wide: twice as many. */
const Fires = ({ hot = 0, wide, style }) => (
  <span
    aria-hidden="true"
    style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 0, zIndex: -1, ...style }}
  >
    {(wide ? [...FIRES.map(([x, s]) => [x / 2, s]), ...FIRES.slice(1).map(([x, s]) => [x / 2 + 52, s])] : FIRES).map(
      ([x, s]) => (
        <span
          key={x}
          style={{
            position: "absolute",
            left: x + "%",
            bottom: -8,
            transform: `scale(${1 + Math.min(hot, 5) * 0.04})`,
            transformOrigin: "50% 100%",
            transition: "transform .5s cubic-bezier(.3,1.5,.5,1)",
          }}
        >
          <Flame size={s} burns />
        </span>
      ),
    )}
  </span>
);

const CROWD = {
  wide: [
    [-306, 176],
    [-414, 118],
    [-494, 80],
    [148, 118],
    [256, 80],
  ],
  small: [
    [-306, 168],
    [128, 96],
  ],
  phone: [
    [-16, 108],
    [62, 60],
  ],
}; // who stands in the fire on the card: where from, in px, and how big

/** The way in, on Markets. It's there with the rest of the page: waiting for the server to say it's on made it come in late and push the rounds down. When it's off, its button says so. */
export function BerserkCard({ onOpen }) {
  const [on, setOn] = useState(cache.berserk),
    w = window.innerWidth,
    phone = w < 600,
    small = w < 380;
  useEffect(
    () =>
      every(60_000, () =>
        berserkNow().then(
          b => setOn((cache.berserk = !!b.on)),
          () => {},
        ),
      ),
    [],
  );
  return (
    <button
      onClick={onOpen}
      aria-label={on ? "Play berserk mode" : "Berserk mode, off now"}
      style={{
        position: "relative",
        isolation: "isolate",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        height: phone ? 132 : 148,
        marginBottom: 14,
        padding: phone ? "0 16px 0 0" : "0 30px",
        border: "none",
        borderRadius: 24,
        background: EMBER,
        overflow: "hidden",
        fontFamily: SF,
        cursor: "pointer",
      }}
    >
      <Blaze bright high={0.95} />
      {(phone ? CROWD.phone : w < 1040 ? CROWD.small : CROWD.wide).map(([x, size]) => (
        <Flame
          key={x}
          size={size}
          burns
          style={{ position: "absolute", left: phone ? x : `calc(50% + ${x}px)`, bottom: -size * 0.12, zIndex: -1 }}
        />
      ))}
      <Sticker
        skin="fire"
        lines={["berserk"]}
        width={phone ? (small ? 170 : 200) : 306}
        fat={11}
        tag="10 sec"
        style={
          phone
            ? { margin: `-8px 0 0 ${small ? 34 : 44}px` }
            : { position: "absolute", left: "50%", top: 6, marginLeft: -153 }
        }
      />
      <span
        style={{
          marginLeft: "auto",
          lineHeight: "48px",
          padding: phone ? "0 18px" : "0 26px",
          borderRadius: 999,
          background: on ? "#fff" : COAL,
          color: on ? EMBER : SOFT,
          fontSize: 16,
          fontWeight: 750,
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}
      >
        {on ? "Play" : "Off now"}
      </span>
    </button>
  );
}

/** What's left: it runs down like the power in a game, and a tap on it is the way to take it out. */
const Left = ({ left, limit, big, open, onClick }) => (
  <button
    disabled={!onClick}
    aria-expanded={!!open}
    onClick={onClick}
    style={{
      position: "relative",
      isolation: "isolate",
      overflow: "hidden",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 9,
      minWidth: big ? 168 : 132,
      height: big ? 48 : 44,
      padding: "0 18px",
      border: "none",
      borderRadius: 999,
      background: COAL,
      color: "#fff",
      fontFamily: SF,
      cursor: onClick ? "pointer" : "default",
      fontSize: big ? 23 : 19,
      fontWeight: 790,
      letterSpacing: "-0.03em",
      whiteSpace: "nowrap",
      fontVariantNumeric: "tabular-nums",
    }}
  >
    <i
      style={{
        position: "absolute",
        inset: 0,
        zIndex: -1,
        background: "#b5360b",
        transform: `scaleX(${Math.min(1, left / limit)})`,
        transformOrigin: "0 50%",
        transition: "transform .35s cubic-bezier(.32,.72,0,1)",
      }}
    />
    {usd(left)} left
    {onClick && (
      <svg
        width="12"
        height="8"
        viewBox="0 0 12 8"
        aria-hidden="true"
        style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .3s" }}
      >
        <path
          d="M1.500 1.500 6 6l4.500-4.500"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.400"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )}
  </button>
);

const Price = ({ name, v, ink = "#fff" }) => (
  <span style={{ lineHeight: 1.2 }}>
    <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: SOFT }}>{name}</span>
    <span
      style={{
        fontSize: 18,
        fontWeight: 740,
        letterSpacing: "-0.02em",
        fontVariantNumeric: "tabular-nums",
        color: ink,
      }}
    >
      {fmtUSD(v)}
    </span>
  </span>
);

/** One of your bets: what it makes if it ended now, and its ten seconds running out. */
function Mine({ b, at, price }) {
  const is = b.over ?? standing(b, price, b.bet, payOf(b.bet)),
    ink = !is || is.way === 0 ? "#fff" : is.way > 0 ? UP : DOWN,
    left = Math.max(0, b.ends - at) / RUNS;
  return (
    <motion.span
      layout
      initial={{ opacity: 0, scale: 0.7, y: 12 }}
      animate={{ opacity: 1, scale: b.over?.way > 0 ? [1, 1.12, 1] : 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.8 }}
      transition={{ duration: 0.22 }}
      style={{
        position: "relative",
        display: "grid",
        placeItems: "center",
        height: 58,
        borderRadius: 16,
        overflow: "hidden",
        background: b.over ? ink : COAL,
        color: b.over ? COAL : ink,
        fontSize: [17, 15, 12.5][Math.max(0, Math.min(2, (is?.text.length ?? 0) - 5))],
        fontWeight: 800,
        letterSpacing: "-0.02em",
        fontVariantNumeric: "tabular-nums",
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ paddingBottom: b.over ? 0 : 8 }}>
        {b.up ? "↑" : "↓"} {is ? is.text : usd(b.bet)}
      </span>
      {!b.over && (
        <i
          style={{
            position: "absolute",
            left: 10,
            right: 10,
            bottom: 6,
            height: 4,
            borderRadius: 9,
            background: TRACK,
            overflow: "hidden",
          }}
        >
          <i
            style={{
              display: "block",
              height: "100%",
              borderRadius: 9,
              width: left * 100 + "%",
              background: ink,
              transition: "width .12s linear",
            }}
          />
        </i>
      )}
    </motion.span>
  );
}

/** Your last bet against the clock: how long Project Thruput took, and how long Stellar takes for a block. Both start together. */
function Race({ last }) {
  const lane = (name, time, secs, ink) => (
    <span
      style={{
        display: "grid",
        gridTemplateColumns: "112px 1fr 62px",
        alignItems: "center",
        gap: 10,
        height: 22,
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ color: ink }}>{name}</span>
      <span style={{ height: 6, borderRadius: 9, background: TRACK, overflow: "hidden" }}>
        {last && (
          <motion.i
            key={last.n}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: secs, ease: "linear" }}
            style={{ display: "block", height: "100%", borderRadius: 9, background: ink, transformOrigin: "0 50%" }}
          />
        )}
      </span>
      <span style={{ textAlign: "right", color: ink, fontVariantNumeric: "tabular-nums" }}>{time}</span>
    </span>
  );
  return (
    <div
      aria-label="How fast your last bet was"
      style={{ padding: "9px 14px", borderRadius: 16, background: COAL, fontSize: 13.5, fontWeight: 650 }}
    >
      {last ? (
        <>
          {lane("Project Thruput", `${last.took} ms`, last.took / 1000, LINE)}
          {lane("A Stellar block", "about 5 s", 5, SOFT)}
        </>
      ) : (
        <span
          style={{
            display: "grid",
            placeItems: "center",
            minHeight: 44,
            textAlign: "center",
            textWrap: "balance",
            lineHeight: 1.4,
            color: SOFT,
          }}
        >
          <span>
            Runs on the engine of <b style={{ color: LINE }}>Project Thruput</b>, Stellar's preview of a much faster
            network
          </span>
        </span>
      )}
    </div>
  );
}

/** What you bet each time: less, any amount, more. */
function Stepper({ value, most, onChange }) {
  const next = way => (way > 0 ? (STEPS.find(s => s > value) ?? MOST) : (STEPS.findLast(s => s < value) ?? LEAST)),
    step = (way, off) => (
      <button
        aria-label={way > 0 ? "Bet more" : "Bet less"}
        disabled={off}
        onClick={() => {
          haptic.select();
          onChange(next(way));
        }}
        style={{
          width: 50,
          height: 50,
          flexShrink: 0,
          padding: 0,
          border: "none",
          borderRadius: "50%",
          background: TAP,
          color: off ? "#8a6555" : "#fff",
          display: "grid",
          placeItems: "center",
          cursor: "pointer",
        }}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path
            d={way > 0 ? "M10 3v14M3 10h14" : "M3 10h14"}
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      </button>
    );
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, height: 50, flexShrink: 0 }}>
      {step(-1, value <= LEAST)}
      <label
        style={{
          flex: 1,
          minWidth: 0,
          height: 50,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 18,
          background: COAL,
          cursor: "text",
        }}
      >
        <Amount value={value} onChange={onChange} size={30} ink="#fff" />
      </label>
      {step(1, value >= Math.min(MOST, most))}
    </div>
  );
}

/** Before a game: the most they can lose, once. down: why it can't be played now. dark: over the fire.
 *  more: what the other button says, when it's for putting more in during a game. That one also does nothing at first: it comes up where they were just tapping. */
function Limit({ limit, onLimit, cash, busy, onGo, down, dark, more, onMore }) {
  const [set, setSet] = useState(!more);
  useEffect(() => {
    const id = setTimeout(() => setSet(true), 700);
    return () => clearTimeout(id);
  }, []);
  const short = cash !== null && cash < LIMITS[0],
    off = short || !!down,
    pick = cash !== null && limit > cash ? (LIMITS.findLast(n => n <= cash) ?? LIMITS[0]) : limit,
    chip = n =>
      n === pick
        ? dark
          ? [LINE, COAL]
          : [BRAND_TINT, BRAND]
        : cash !== null && n > cash
          ? dark
            ? [COAL, "#8a6555"]
            : [CARD2, "#b9b9bf"]
          : dark
            ? [TAP, "#fff"]
            : [CARD2, TEXT];
  useEffect(() => {
    if (pick !== limit) onLimit(pick);
  }, [pick]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div
      style={{ flexShrink: 0, fontFamily: SF, ...(dark ? { paddingTop: 12 } : { ...box, padding: 20, color: TEXT }) }}
    >
      <div
        style={{
          marginBottom: dark ? 10 : 14,
          textAlign: "center",
          ...(dark && {
            padding: "9px 12px 11px",
            borderRadius: 20,
            background: COAL,
          }) /* no words straight on the fire */,
        }}
      >
        <div role="status" style={{ fontSize: 20, fontWeight: 760, letterSpacing: "-0.03em" }}>
          {down || (more ? "Reload to keep playing" : "Set your limit")}
        </div>
        {!more && (
          <div style={{ marginTop: 3, textWrap: "balance", fontSize: 15, lineHeight: 1.4, color: dark ? SOFT : DIM }}>
            The most you can lose
          </div>
        )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${LIMITS.length}, 1fr)`, gap: 6 }}>
        {LIMITS.map(n => {
          const [background, color] = chip(n);
          return (
            <button
              key={n}
              aria-pressed={n === pick}
              disabled={!!busy || (cash !== null && n > cash)}
              onClick={() => {
                haptic.select();
                onLimit(n);
              }}
              style={{
                minHeight: 48,
                padding: 0,
                border: "none",
                borderRadius: 999,
                background,
                color,
                fontFamily: SF,
                fontSize: 16,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              ${n}
            </button>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
        {more && (
          <button
            onClick={() => set && onMore()}
            disabled={!!busy}
            style={{
              minWidth: 104,
              minHeight: 58,
              border: "none",
              borderRadius: 999,
              background: dark ? TAP : CARD2,
              color: dark ? "#fff" : TEXT,
              fontFamily: SF,
              fontSize: 18,
              fontWeight: 720,
              cursor: "pointer",
            }}
          >
            {more}
          </button>
        )}
        <button
          onClick={() => set && onGo()}
          disabled={!!busy || off}
          style={{
            flex: 1,
            minHeight: 58,
            border: "none",
            borderRadius: 999,
            fontFamily: SF,
            fontSize: 18,
            fontWeight: 720,
            cursor: "pointer",
            ...(off
              ? dark
                ? { background: TRACK, color: SOFT }
                : { background: CARD2, color: DIM }
              : dark
                ? { background: "#fff", color: EMBER }
                : { background: BRAND, color: "#fff" }),
          }}
        >
          {busy ? (
            <Busy>{busy}</Busy>
          ) : cash === null ? (
            "Log in to play"
          ) : short ? (
            `You need $${LIMITS[0]} in cash`
          ) : more ? (
            `Reload $${pick}`
          ) : (
            "Play"
          )}
        </button>
      </div>
    </div>
  );
}

/** What's in it, back to their cash. As high as what it comes in place of, so nothing moves. */
function CashOut({ cash, onGo, onBack, dark }) {
  const wide = {
    minHeight: 64,
    border: "none",
    borderRadius: 999,
    fontFamily: SF,
    fontSize: 20,
    fontWeight: 760,
    letterSpacing: "-0.025em",
    cursor: "pointer",
  };
  return (
    <div
      style={{
        display: "grid",
        gap: 10,
        flexShrink: 0,
        ...(dark ? { height: 178, alignContent: "end" } : { ...box, padding: 20 }),
      }}
    >
      <button onClick={onGo} style={{ ...wide, background: dark ? "#fff" : BRAND, color: dark ? EMBER : "#fff" }}>
        Cash out {usd(cash)}
      </button>
      <button onClick={onBack} style={{ ...wide, background: dark ? TAP : CARD2, color: dark ? "#fff" : TEXT }}>
        Keep playing
      </button>
    </div>
  );
}

/** How it went, once they cash out. */
function End({ end: { made, n, won, best }, cash, onAgain, onDone }) {
  const line = (name, value) => (
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          minHeight: 50,
          borderTop: `1px solid ${TRACK}`,
          fontSize: 16,
          fontWeight: 600,
          color: SOFT,
        }}
      >
        {name}
        <b style={{ fontWeight: 740, color: "#fff", fontVariantNumeric: "tabular-nums" }}>{value}</b>
      </div>
    ),
    wide = {
      minHeight: 58,
      width: "100%",
      border: "none",
      borderRadius: 999,
      fontFamily: SF,
      fontSize: 18,
      fontWeight: 720,
      cursor: "pointer",
    };
  return (
    <div
      role="status"
      style={{ flex: 1, display: "grid", alignContent: "center", width: "100%", maxWidth: 420, margin: "0 auto" }}
    >
      {made > 0 && <Confetti />}
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 19, fontWeight: 680, color: SOFT }}>
          {made > 0 ? "You made" : made < 0 ? "You lost" : "You broke even"}
        </div>
        <motion.div
          initial={{ scale: 0.7 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 320, damping: 17 }}
          style={{
            fontSize: "clamp(64px, 21vw, 92px)",
            fontWeight: 850,
            letterSpacing: "-0.06em",
            lineHeight: 1.1,
            whiteSpace: "nowrap",
            fontVariantNumeric: "tabular-nums",
            color: made > 0 ? UP : made < 0 ? DOWN : "#fff",
          }}
        >
          {usd(Math.abs(made))}
        </motion.div>
      </div>
      <div style={{ margin: "20px 0 22px", padding: "0 18px", borderRadius: 20, overflow: "hidden", background: COAL }}>
        <div style={{ marginTop: -1 }}>
          {n > 0 && line("Bets won", `${won} of ${n}`)}
          {best > 1 && line("Best run", `${best} in a row`)}
          {line("Your cash now", fmtUSD(cash))}
        </div>
      </div>
      {onAgain && (
        <button onClick={onAgain} style={{ ...wide, marginBottom: 10, background: "#fff", color: EMBER }}>
          Play again
        </button>
      )}
      <button onClick={onDone} style={{ ...wide, background: TAP, color: "#fff" }}>
        Done
      </button>
    </div>
  );
}

/** Will Bitcoin be higher in ten seconds? Set a limit, then every tap is a bet out of your cash, a few at once. On a phone it has the whole screen; on a computer the bet card and everybody's bets are beside it. */
export default function Berserk({ mobile, me, onMe, login, signingIn, onBack }) {
  const [was] = useState(() => (me && left.of === me.address ? left : { limit: left.limit, bet: left.bet }));
  const [points, setPoints] = useState([]),
    [bets, setBets] = useState([]),
    [seat, setSeat] = useState(was.seat ?? null),
    [cash, setCash] = useState(was.seat ? was.cash : (me?.berserk ?? 0)),
    [told, setTold] = useState(false) /* the engine has said where they are */,
    [behind, setBehind] = useState(false) /* bets from before they came back are still being read */,
    [note, setNote] = useState(""),
    [lost, setLost] = useState(0),
    [ready, setReady] = useState(false),
    [at, setAt] = useState(Date.now()),
    [sent, setSent] = useState([]),
    [pops, setPops] = useState([]),
    [last, setLast] = useState(null),
    [busy, setBusy] = useState(""),
    [off, setOff] = useState(false);
  const [limit, setLimit] = useState(was.limit),
    [bet, setBet] = useState(was.bet),
    [tally, setTally] = useState(was.seat ? was.tally : NEW) /* since they set this limit */,
    hot = tally.run,
    [stopping, setStopping] = useState(false),
    [asks, setAsks] = useState(null) /* "more": reload, while bets still run. "out": cash out */,
    [end, setEnd] = useState(null),
    [live, setLive] = useState([]),
    [who, setWho] = useState({ list: [], asked: [] });
  const ten = useRef(null),
    asked = useRef(0),
    known = useRef(new Set()),
    stirred = useRef(0),
    key = seat?.key,
    tall = useTall(),
    side = useWide(860) && !mobile;
  const most = mobile ? 4 : 5 /* what fits in the row */,
    running = bets.filter(b => !b.over),
    price = points.at(-1)?.v,
    has = cents(cash - sent.reduce((s, x) => s + x.bet, 0)),
    room = Math.floor(has),
    amount = Math.min(bet, Math.max(LEAST, Math.min(MOST, room)));
  const settled = seat ? cents(cash + running.reduce((s, b) => s + b.bet, 0) - seat.in) : 0,
    made = cents(
      settled + running.reduce((s, b) => s + (standing(b, price, b.bet, payOf(b.bet))?.makes ?? 0), 0),
    ) /* with every running bet as it stands now */,
    beat = running.findLast(b => b.from)?.from ?? null /* the newest bet's */,
    spent = !!key && ready && !behind /* or what they had running isn't counted yet */ && !stopping && room < LEAST,
    out = spent && !running.length && !sent.length;
  const pop = p => {
    const id = Math.random();
    setPops(was => [...was.filter(x => !p.big || !x.big).slice(-7), { id, ...p }]);
    /* one result at a time */ setTimeout(() => setPops(was => was.filter(x => x.id !== id)), 1300);
  };

  // Where they are, from the engine, which reads the same results as this page.
  const here = s => {
    const on = !!s.key && !s.leaving;
    setSeat(was => (on ? { ...s, full: was?.full } : null));
    if (on) {
      setCash(s.cash);
      setTally(s.tally);
      setBehind(s.open > 0);
    }
  };
  useEffect(() => {
    if (me)
      myBerserk()
        .then(here, () => {})
        .finally(() => setTold(true));
    else setSeat(null);
  }, [me?.address]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    left = { of: me?.address, seat, cash, tally, limit, bet };
  }, [me?.address, seat, cash, tally, limit, bet]);
  useEffect(() => {
    if (!key) return;
    const id = setInterval(
      () => {
        if (!document.hidden) {
          const then = stirred.current;
          myBerserk().then(
            s => {
              if (!s.key) return setSeat(null);
              /* their money went home */ if (s.closed) setStopping(true);
              if (then === stirred.current && Date.now() - then > 8000 && !s.open) {
                setCash(s.cash);
                setTally(s.tally);
                setBehind(false);
              }
            },
            () => {},
          );
        }
      },
      behind ? 3000 : 15_000,
    );
    return () => clearInterval(id);
  }, [key, behind]);
  // It's all one cash: the number in the top bar moves with every bet.
  useEffect(() => {
    if (key && me && me.berserk !== cash)
      onMe(was => was && { ...was, cash: cents(was.cash - (was.berserk ?? 0) + cash), berserk: cash });
  }, [key, cash, me]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let gone = false;
    const t0 = Date.now(),
      clock = () => Date.now() + (ten.current?.ahead() ?? 0);
    setReady(false);
    setBets([]);
    known.current = new Set();
    const id = setInterval(() => {
      const q = ten.current?.quiet() ?? Date.now() - t0;
      setAt(clock());
      setLost(q < 1500 ? 0 : q < 12_000 ? 1 : 2);
    }, 100); // a price comes ten times a second
    const add = list =>
      setBets(was => [
        ...was.map(x => {
          const b = list.find(b => b.id === x.id);
          return b?.from && !x.over ? { ...x, ...b } : x;
        }),
        ...list.filter(b => !was.some(x => x.id === b.id)),
      ]);
    import("../../contracts/ten")
      .then(t =>
        t.openTen({
          seed: key,
          onPrices: setPoints,
          onLive: setLive,
          onOpen: list => {
            list.forEach(b => known.current.add(b.id));
            add(list);
          },
          onBet: b => {
            stirred.current = Date.now();
            if (!known.current.has(b.id)) {
              known.current.add(b.id);
              setCash(c => cents(c - b.bet));
            }
            add([b]);
          },
          onOver: b => {
            const over = ended(b, b.bet);
            stirred.current = Date.now();
            setCash(c => cents(c + b.paid));
            setBets(was => was.map(x => (x.id === b.id ? { ...x, over } : x)));
            setTimeout(() => gone || setBets(was => was.filter(x => x.id !== b.id)), 1500);
            setTally(t => {
              const run = row(t.run, over.way);
              return { n: t.n + 1, won: t.won + (over.way > 0), run, best: Math.max(t.best, run) };
            });
            pop({ text: over.text, way: over.way, big: true });
            if (over.way > 0) {
              sfxWin();
              haptic.success();
            } else if (over.way < 0) {
              sfxLoss();
              haptic.light();
            }
          },
        }),
      )
      .then(
        it => {
          if (gone) return it.stop();
          ten.current = it;
          it.ready.then(
            () => gone || setReady(true),
            e => gone || setNote(failed(e)),
          );
        },
        () => gone || setOff(true),
      );
    return () => {
      gone = true;
      clearInterval(id);
      ten.current?.stop();
      ten.current = null;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  // One should be over and its end wasn't heard: look again, and let it go if it's still not there.
  useEffect(() => {
    if (running.some(b => at - b.ends > 3500) && at - asked.current > 4000) {
      asked.current = at;
      ten.current?.again();
      setBets(was => was.filter(b => b.over || at - b.ends < 9000));
    }
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  // Who's who in the list beside it: asked once for everybody new, and they show after that.
  const asking = useRef(false);
  useEffect(() => {
    const fresh = side && !asking.current ? [...new Set(live.map(b => b.who))].filter(w => !who.asked.includes(w)) : [];
    if (!fresh.length) return;
    asking.current = true;
    berserkNow()
      .then(
        b => b.who,
        () => null,
      )
      .then(list => {
        asking.current = false;
        setWho(was => ({ list: list ?? was.list, asked: [...was.asked, ...fresh] }));
      });
  }, [side, live, who]);
  const shown = useMemo(() => live.filter(b => who.asked.includes(b.who)), [live, who]);

  const shut = !key || !ready || !points.length || lost > 0 || !!busy || stopping,
    full = running.length + sent.length >= most || room < LEAST;
  const tap = up => {
    if (shut || full) return;
    const id = Math.random();
    haptic.light();
    sfxPick(up ? "up" : "down");
    setNote("");
    setSent(was => [...was, { id, bet: amount }]);
    pop({ text: usd(amount), up, x: Math.random() * 44 - 22 });
    ten.current
      .bet(up, amount)
      .then(
        took => setLast(was => ({ took, n: (was?.n ?? 0) + 1 })),
        e => {
          setNote(failed(e));
          ten.current?.again();
        },
      )
      .finally(() => setSent(was => was.filter(x => x.id !== id)));
  };
  const join = async () => {
    if (!me) return login();
    setBusy("Confirm it");
    haptic.light();
    try {
      const s = await joinBerserk(me, limit, () => setBusy("Getting ready"));
      setEnd(null);
      setAsks(null);
      setSeat({ ...s, full: s.cash });
      setCash(s.cash);
      setTally(s.tally);
      setNote("");
      haptic.success();
      getMe(true).then(onMe, () => {});
    } catch (e) {
      toast.error(e.message);
    }
    setBusy("");
  };
  // What's left goes back to their wallet when they cash out. Closing the game isn't that: it's still there when they come back, for as long as the engine keeps it.
  const quits = useRef(false),
    home = () => leaveBerserk().finally(() => getMe(true).then(onMe, () => {}));
  useEffect(() => {
    quits.current = stopping;
  }, [stopping]);
  useEffect(
    () => () => {
      if (quits.current) home().catch(() => {});
    },
    [],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const cashOut = () => {
      haptic.light();
      setAsks(null);
      setStopping(true);
    },
    ask = what => {
      haptic.light();
      setAsks(was => (was === what ? null : what));
    };
  // Bets that are in stay in: it ends when they do.
  useEffect(() => {
    if (!stopping || running.length || sent.length || busy) return;
    setEnd({ made: settled, ...tally });
    quits.current = false;
    setBusy("Finishing");
    setSeat(null);
    /* before it's home: with both, their cash counted it twice */ home()
      .catch(e => {
        toast.error(e.message);
        return myBerserk().then(here, () => {});
      })
      .then(() => {
        setTally(NEW);
        setLast(null);
        setBusy("");
        setStopping(false);
      });
  }, [stopping, running.length, sent.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const playing = !!key || (!told && me?.berserk > 0) /* it's there, and on its way to this page */,
    says = (off || lost === 2
      ? "Flyby isn't answering right now"
      : lost
        ? "Waiting for the price"
        : stopping
          ? "Your last bets are finishing"
          : playing && !ready
            ? "Getting ready"
            : note ||
              (running.length + sent.length >= most
                ? `${mobile ? "Four" : "Five"} at once is the most`
                : spent
                  ? null
                  : "Higher or lower in 10 seconds?")) ?? (
      <button
        onClick={() => ask("more")}
        style={{
          height: 44,
          margin: "-11px 0",
          padding: "0 20px",
          border: "4px solid transparent" /* so it's easy to hit and still has air around it */,
          backgroundClip: "padding-box",
          borderRadius: 999,
          backgroundColor: side ? BRAND_TINT : "#fff",
          color: side ? BRAND : EMBER,
          fontFamily: SF,
          fontSize: 17,
          fontWeight: 740,
          letterSpacing: "-0.02em",
          cursor: "pointer",
        }}
      >
        Reload
      </button>
    );
  const fly = (p, style) => (
    <motion.span
      key={p.id}
      aria-hidden="true"
      initial={{ y: 0, x: p.x, opacity: 0, scale: 0.4 }}
      animate={{ y: [0, -10, -70], x: p.x * 2, opacity: [0, 1, 1, 0], scale: [0.4, 1.2, 1, 0.9], rotate: p.x / 3 }}
      transition={{ duration: 1.15, ease: "easeOut" }}
      style={{
        position: "absolute",
        width: 90,
        marginLeft: -45,
        display: "grid",
        justifyItems: "center",
        pointerEvents: "none",
        fontSize: 27,
        fontWeight: 850,
        letterSpacing: "-0.04em",
        color: "#fff",
        WebkitTextStroke: `7px ${COAL}`,
        paintOrder: "stroke fill",
        ...style,
      }}
    >
      <Flame size={54} burns />
      {p.text}
    </motion.span>
  );
  const button = up => (
    <motion.button
      key={String(up)}
      whileTap={{ scale: 0.94 }}
      onClick={() => tap(up)}
      disabled={shut}
      aria-label={`${up ? "Up" : "Down"}, bet ${usd(amount)}`}
      style={{
        flex: 1,
        minWidth: 0,
        height: 70,
        borderRadius: 24,
        border: "none",
        background:
          shut || full ? (side ? (up ? "#cfe3d5" : "#f0cfcf") : up ? "#1a3d23" : "#5c1614") : up ? GREEN : RED,
        color: shut || full ? (side ? "#fff" : "#b9a79d") : "#fff",
        fontFamily: SF,
        cursor: "pointer",
        transition: "background .2s, color .2s",
      }}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 10,
          fontSize: 28,
          fontWeight: 820,
          letterSpacing: "-0.035em",
          lineHeight: 1,
        }}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 22 22"
          aria-hidden="true"
          style={{ transform: up ? "none" : "rotate(180deg)" }}
        >
          <path
            d="M11 19V4M4 10.5L11 3.5l7 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {up ? "Up" : "Down"}
      </span>
    </motion.button>
  );
  const pair = <div style={{ display: "flex", gap: 10, flexShrink: 0 }}>{[true, false].map(button)}</div>,
    down = off || lost === 2,
    Foot = mobile ? Dock : "div",
    set = {
      limit,
      onLimit: setLimit,
      cash: me ? (me.cash ?? 0) : null,
      busy: busy || (signingIn && "Logging in"),
      onGo: join,
      down: down && says,
    },
    more = (out || asks === "more") &&
      !end && {
        ...set,
        cash: me ? cents((me.cash ?? 0) - cash) : null,
        more: out ? "Stop" : "Back",
        onMore: out ? cashOut : () => ask("more"),
      },
    going = asks === "out" && !out && !end && !stopping && { cash: has, onGo: cashOut, onBack: () => ask("out") };

  const game = (
    <section
      aria-label="Berserk mode"
      style={{
        position: "relative",
        isolation: "isolate",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        boxSizing: "border-box",
        minWidth: 0,
        fontFamily: SF,
        color: "#fff",
        background: `linear-gradient(${EMBER}, ${COAL})`,
        ...(mobile
          ? {
              position: "fixed",
              inset: 0,
              zIndex: 240,
              padding: `calc(8px + env(safe-area-inset-top)) 14px ${end ? LOW : 0}`,
              overscrollBehavior: "contain",
              touchAction: "manipulation",
            }
          : {
              borderRadius: 30,
              padding: "16px 24px 70px",
              height: side ? "100%" : "clamp(690px, 100dvh - 130px, 800px)",
            }),
      }}
    >
      <Blaze high={end ? (end.made > 0 ? 1.05 : 0.5) : out ? 0.34 : 0.62 + Math.min(hot, 5) * 0.1} />
      <Fires hot={hot} wide={!mobile} />
      <div
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 48, flexShrink: 0 }}
      >
        <button
          onClick={onBack}
          aria-label="Leave Berserk mode"
          style={{
            width: 44,
            height: 44,
            marginLeft: -8,
            padding: 0,
            border: "none",
            background: "none",
            display: "grid",
            placeItems: "center",
            cursor: "pointer",
          }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M2 2l14 14M16 2L2 16" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        </button>
        {me &&
          !end &&
          (playing ? (
            <Left
              left={Math.max(0, room)}
              limit={seat?.full ?? seat?.in ?? limit}
              big={!mobile}
              open={!!going}
              onClick={!!key && !out && !stopping && has > 0 ? () => ask("out") : null}
            />
          ) : (
            mobile && (
              <span
                style={{ fontSize: 18, fontWeight: 760, letterSpacing: "-0.025em", fontVariantNumeric: "tabular-nums" }}
              >
                {fmtUSD(me.cash ?? 0)} cash
              </span>
            )
          ))}
      </div>
      {end ? (
        <End
          end={end}
          cash={me?.cash ?? 0}
          onAgain={
            side
              ? null /* the card beside it does that */
              : () => {
                  haptic.light();
                  setEnd(null);
                }
          }
          onDone={onBack}
        />
      ) : (
        <>
          <div
            style={{
              display: "grid",
              justifyItems: "center",
              alignContent: "center",
              height: playing ? 96 : mobile ? "clamp(84px, 16dvh, 132px)" : 150,
              flexShrink: 0,
              textAlign: "center",
            }}
          >
            {playing ? (
              <>
                <span role="status" style={{ fontSize: 15, fontWeight: 650, color: hot > 1 ? LINE : SOFT }}>
                  {hot > 1 ? `${hot} in a row` : "Right now"}
                </span>
                <motion.span
                  key={settled}
                  initial={{ scale: 1.14 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 0.3 }}
                  style={{
                    fontSize: 54,
                    fontWeight: 830,
                    letterSpacing: "-0.055em",
                    lineHeight: 1.08,
                    fontVariantNumeric: "tabular-nums",
                    color: made > 0 ? UP : made < 0 ? DOWN : "#fff",
                  }}
                >
                  {made ? gain(made) : "$0"}
                </motion.span>
              </>
            ) : (
              <Sticker skin="fire" lines={["berserk"]} width={mobile ? 250 : 300} fat={11} tag="10 sec" />
            )}
          </div>
          <div style={{ position: "relative", flex: 1, minHeight: 60, margin: `6px -${mobile ? 14 : 24}px 0` }}>
            <div
              style={{
                position: "absolute",
                left: mobile ? 14 : 24,
                right: mobile ? 14 : 24,
                top: 0,
                zIndex: 1,
                display: "flex",
                alignItems: "flex-end",
                justifyContent: "space-between",
              }}
            >
              {price && (
                <span style={{ display: "flex", alignItems: "center", gap: 9 }}>
                  <img src={logo} alt="Bitcoin" width="34" height="34" style={{ borderRadius: "50%" }} />
                  <Price name="Bitcoin now" v={price} />
                </span>
              )}
              {beat && (
                <span style={{ textAlign: "right" }}>
                  <Price name="Price to beat" v={beat} ink={LINE} />
                </span>
              )}
            </div>
            <div style={{ position: "absolute", inset: "42px 0 0" }}>
              <LiveChart
                data={points}
                calls={running.map(b => ({ t: b.since, up: b.up, cash: b.bet }))}
                openPrice={beat}
                now={price}
                logoB64={logo}
                bare={{ ink: LINE, up: UP, down: DOWN, paper: COAL, beat: "rgba(255,255,255,.75)" }}
              />
            </div>
            <AnimatePresence>
              {pops
                .filter(p => p.big)
                .map(p => (
                  <motion.span
                    key={p.id}
                    aria-hidden="true"
                    initial={{ opacity: 0, scale: 0.4, y: 14 }}
                    animate={{
                      opacity: [0, 1, 1, 0],
                      scale: p.way > 0 ? [0.4, 1.25, 1.1, 1.1] : [0.4, 0.9, 0.85, 0.85],
                      y: [14, 0, -10, -42],
                    }}
                    transition={{ duration: 1.25, times: [0, 0.18, 0.7, 1] }}
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: "34%",
                      textAlign: "center",
                      fontSize: 58,
                      fontWeight: 860,
                      letterSpacing: "-0.055em",
                      lineHeight: 1,
                      color: p.way > 0 ? UP : p.way < 0 ? DOWN : "#fff",
                      WebkitTextStroke: `10px ${COAL}`,
                      paintOrder: "stroke fill",
                      pointerEvents: "none",
                    }}
                  >
                    {p.text}
                  </motion.span>
                ))}
              {pops.filter(p => !p.big).map(p => fly(p, { left: p.up ? "28%" : "72%", bottom: 6 }))}
            </AnimatePresence>
          </div>
          {playing && (
            <div
              aria-label="Your bets"
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${most}, minmax(0,1fr))`,
                gap: 8,
                height: 58,
                margin: "10px 0 0",
                flexShrink: 0,
              }}
            >
              <AnimatePresence mode="popLayout">
                {bets.slice(-most).map(b => (
                  <Mine key={b.id} b={b} at={at} price={price} />
                ))}
              </AnimatePresence>
            </div>
          )}
          <Foot style={{ flexShrink: 0, paddingBottom: mobile ? LOW : 0 }}>
            {!side &&
              (more ? (
                <Limit {...more} dark />
              ) : going ? (
                <CashOut {...going} dark />
              ) : playing ? (
                <>
                  <div
                    role="status"
                    style={{
                      display: "grid",
                      placeItems: "center",
                      height: 48,
                      flexShrink: 0,
                      fontSize: 17,
                      fontWeight: 740,
                      letterSpacing: "-0.025em",
                    }}
                  >
                    {typeof says === "string" ? (
                      <span
                        style={{
                          padding: "0 16px",
                          lineHeight: "34px",
                          borderRadius: 999,
                          background: COAL,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {says}
                      </span>
                    ) : (
                      says
                    )}
                  </div>
                  <Stepper value={amount} most={room} onChange={setBet} />
                  <div style={{ height: 10, flexShrink: 0 }} />
                  {pair}
                </>
              ) : (
                <Limit {...set} dark />
              ))}
            {(tall || !mobile || !playing) && (
              <div style={{ marginTop: 14, flexShrink: 0 }}>
                <Race last={last} />
              </div>
            )}
          </Foot>
        </>
      )}
    </section>
  );
  if (mobile) return createPortal(game, document.body);
  if (!side)
    return (
      <div
        style={{ maxWidth: 720, margin: "0 auto", width: "100%", boxSizing: "border-box", padding: "22px 28px 60px" }}
      >
        {game}
      </div>
    );
  return (
    <div
      style={{ maxWidth: 1240, margin: "0 auto", width: "100%", boxSizing: "border-box", padding: "22px 28px 60px" }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,1fr) clamp(332px,34%,388px)",
          gridTemplateRows: "clamp(700px, 100dvh - 124px, 860px)",
          gap: "clamp(16px,2vw,24px)",
        }}
      >
        {game}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0, minHeight: 0 }}>
          {more ? (
            <Limit {...more} />
          ) : going ? (
            <CashOut {...going} />
          ) : playing && !end ? (
            <Ticket says={says} value={amount} most={room} onChange={setBet}>
              {pair}
            </Ticket>
          ) : (
            <Limit {...set} busy={end ? busy : set.busy} />
          )}
          <Bets live={shown} who={who.list} me={me?.address} />
        </div>
      </div>
    </div>
  );
}
