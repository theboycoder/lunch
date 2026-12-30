import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { GREEN, NIGHT, RED, SF } from "../../constants/theme";
import { COINS } from "../../constants/config";
import { berserkOn, getMe, joinBerserk, leaveBerserk, myBerserk } from "../../contracts/api";
import { fmtUSD } from "../../utils";
import { haptic } from "../../utils/haptic";
import { sfxLoss, sfxPick, sfxWin } from "../../utils/sfx";
import LiveChart from "../charts/LiveChart";
import Busy from "../common/Busy";
import Sticker from "../common/Sticker";
import { toast } from "../common/Toast";
import { Flame } from "../looks/Streak";
import Blaze from "./Blaze";
import { cash as usd, ended, failed, gain, now as standing, row } from "./berserkSays";

const RUNS = 10_000,
  STAKE = 5,
  PAYS = 9.75,
  SUMS = [10, 25, 50, 100],
  logo = COINS.BTC.logo;
const EMBER = "#2b0d06",
  COAL = "#1c0804",
  SOFT = "#e0c6b5",
  TRACK = "#46251a",
  TAP = "#633829",
  LINE = "#ffc98a",
  { good: UP, bad: DOWN } = NIGHT;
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

/** Whether it can be played now. Looked at when the page opens and once a minute. */
export function useBerserk() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let gone = false;
    const look = () =>
      berserkOn().then(
        is => gone || setOn(!!is),
        () => gone || setOn(false),
      );
    look();
    const id = setInterval(() => document.hidden || look(), 60_000);
    return () => {
      gone = true;
      clearInterval(id);
    };
  }, []);
  return on;
}

/** The way in, on Markets. */
export function BerserkCard({ mobile, onOpen }) {
  return (
    <button
      onClick={onOpen}
      aria-label="Play berserk mode"
      style={{
        position: "relative",
        isolation: "isolate",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
        width: "100%",
        minHeight: mobile ? 132 : 148,
        marginBottom: 14,
        padding: mobile ? "0 20px 0 14px" : "0 32px 0 26px",
        border: "none",
        borderRadius: 24,
        background: EMBER,
        overflow: "hidden",
        fontFamily: SF,
        textAlign: "left",
        cursor: "pointer",
      }}
    >
      <Blaze high={1} />
      <Fires wide={!mobile} style={{ bottom: -22 }} />
      <Sticker skin="orange" lines={["berserk"]} width={mobile ? 178 : 230} fat={11} tag="10 sec" />
      {!mobile && (
        <span style={{ flex: 1, fontSize: 18, fontWeight: 700, letterSpacing: "-0.02em", color: "#fff" }}>
          Tap Up or Down. Ten seconds later you know
        </span>
      )}
      <span
        style={{
          minHeight: 48,
          lineHeight: "48px",
          padding: "0 26px",
          borderRadius: 999,
          background: "#fff",
          color: EMBER,
          fontSize: 16,
          fontWeight: 750,
          flexShrink: 0,
        }}
      >
        Play
      </span>
    </button>
  );
}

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

/** One of your bets: its price to beat, what it makes if it ended now, and its ten seconds running out. */
function Mine({ b, at, price }) {
  const is = b.over ?? standing(b, price, STAKE, PAYS),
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
        fontSize: 15,
        fontWeight: 780,
        letterSpacing: "-0.02em",
        fontVariantNumeric: "tabular-nums",
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ lineHeight: 1.15, textAlign: "center", paddingBottom: b.over ? 0 : 8 }}>
        {b.up ? "↑" : "↓"} {is ? is.text : usd(STAKE)}
        <span
          style={{ display: "block", fontSize: 11.5, fontWeight: 650, letterSpacing: 0, color: b.over ? COAL : SOFT }}
        >
          {b.from ? fmtUSD(b.from).slice(1) : "starting"}
        </span>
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

/** Will Bitcoin be higher in ten seconds? Bring some cash, and every tap is a $5 bet, a few at once. On a phone it has the whole screen. */
export default function Berserk({ mobile, me, onMe, login, signingIn, onBack }) {
  const [points, setPoints] = useState([]),
    [bets, setBets] = useState([]),
    [seat, setSeat] = useState(null),
    [cash, setCash] = useState(0),
    [hot, setHot] = useState(0),
    [note, setNote] = useState(""),
    [lost, setLost] = useState(0),
    [ready, setReady] = useState(false),
    [at, setAt] = useState(Date.now()),
    [sending, setSending] = useState(0),
    [pops, setPops] = useState([]),
    [last, setLast] = useState(null),
    [sum, setSum] = useState(25),
    [busy, setBusy] = useState(""),
    [off, setOff] = useState(false);
  const ten = useRef(null),
    asked = useRef(0),
    known = useRef(new Set()),
    stirred = useRef(0),
    seed = seat?.seed;
  const most = mobile ? 4 : 5 /* what fits in the row */,
    running = bets.filter(b => !b.over),
    price = points.at(-1)?.v,
    settled = cash + running.length * STAKE - (seat?.in ?? 0),
    made =
      settled +
      running.reduce(
        (s, b) => s + (standing(b, price, STAKE, PAYS)?.makes ?? 0),
        0,
      ) /* with every running bet as it stands now */,
    beat = running.findLast(b => b.from)?.from ?? null /* the newest bet's */,
    poor = !!seed && cash < STAKE && !running.length && !sending;
  const pop = p => {
    const id = Math.random();
    setPops(was => [...was.filter(x => !p.big || !x.big).slice(-7), { id, ...p }]);
    /* one result at a time */ setTimeout(() => setPops(was => was.filter(x => x.id !== id)), 1300);
  };

  // Where they are: their dollars in it, from the engine, which reads the same results as this page.
  const sync = () =>
    myBerserk().then(s => {
      setSeat(s.seed ? s : null);
      setCash(s.cash ?? 0);
      return s;
    });
  useEffect(() => {
    if (me) sync().catch(() => {});
    else setSeat(null);
  }, [me?.address]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!seed) return;
    const id = setInterval(() => {
      if (!document.hidden && Date.now() - stirred.current > 8000) {
        const then = stirred.current;
        myBerserk().then(
          s => {
            if (then !== stirred.current) return;
            if (!s.seed) setSeat(null);
            else if (!s.open) setCash(s.cash);
          },
          () => {},
        );
      }
    }, 15_000);
    return () => clearInterval(id);
  }, [seed]);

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
          seed,
          onPrices: setPoints,
          onOpen: list => {
            list.forEach(b => known.current.add(b.id));
            add(list);
          },
          onBet: b => {
            stirred.current = Date.now();
            if (!known.current.has(b.id)) {
              known.current.add(b.id);
              setCash(c => c - STAKE);
            }
            add([b]);
          },
          onOver: b => {
            const over = ended(b, STAKE);
            stirred.current = Date.now();
            setCash(c => c + b.paid);
            setBets(was => was.map(x => (x.id === b.id ? { ...x, over } : x)));
            setTimeout(() => gone || setBets(was => was.filter(x => x.id !== b.id)), 1500);
            setHot(n => row(n, over.way));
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
  }, [seed]); // eslint-disable-line react-hooks/exhaustive-deps
  // One should be over and its end wasn't heard: look again, and let it go if it's still not there.
  useEffect(() => {
    if (running.some(b => at - b.ends > 3500) && at - asked.current > 4000) {
      asked.current = at;
      ten.current?.again();
      setBets(was => was.filter(b => b.over || at - b.ends < 9000));
    }
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps

  const shut = !ready || !points.length || lost > 0 || !!busy,
    full = running.length + sending >= most || cash - sending * STAKE < STAKE;
  const tap = up => {
    if (shut || full) return;
    haptic.light();
    sfxPick(up ? "up" : "down");
    setNote("");
    setSending(n => n + 1);
    pop({ text: usd(STAKE), up, x: Math.random() * 44 - 22 });
    ten.current
      .bet(up)
      .then(
        took => setLast(was => ({ took, n: (was?.n ?? 0) + 1 })),
        e => {
          setNote(failed(e));
          ten.current?.again();
        },
      )
      .finally(() => setSending(n => n - 1));
  };
  const join = async () => {
    if (!me) return login();
    setBusy("Confirm it");
    haptic.light();
    try {
      const s = await joinBerserk(me, sum, () => setBusy(`Bringing ${usd(sum)}`));
      setSeat(s);
      setCash(s.cash);
      setHot(0);
      setNote("");
      haptic.success();
      getMe(true).then(onMe, () => {});
    } catch (e) {
      toast.error(e.message);
    }
    setBusy("");
  };
  const pay = async () => {
    try {
      const { soon, paid, in: put } = await leaveBerserk();
      getMe(true).then(onMe, () => {});
      if (soon) toast.success("Your money comes back after your last bet");
      else if (paid)
        toast.success({
          title: `${usd(paid)} is back in your cash`,
          sub:
            paid > put
              ? `You made ${usd(Math.round((paid - put) * 100) / 100)}`
              : paid < put
                ? `You lost ${usd(Math.round((put - paid) * 100) / 100)}`
                : undefined,
        });
      return true;
    } catch (e) {
      toast.error(e.message);
    }
  };
  const take = async () => {
    haptic.light();
    setBusy("Paying you");
    inside.current = false;
    await new Promise(done => setTimeout(done, 400));
    if (await pay()) {
      setSeat(null);
      setHot(0);
      setLast(null);
    } else inside.current = true;
    setBusy("");
  };
  // Leaving the page any way at all takes the money home.
  const inside = useRef(false);
  useEffect(() => {
    inside.current = !!seed;
  }, [seed]);
  useEffect(
    () => () => {
      if (inside.current) pay();
    },
    [],
  ); // eslint-disable-line react-hooks/exhaustive-deps

  const playing = !!seed && !poor,
    sums = SUMS.filter(n => !me || (me.cash ?? 0) >= n),
    pick = sums.includes(sum) ? sum : sums.at(-1);
  useEffect(() => {
    if (pick && pick !== sum) setSum(pick);
  }, [pick]); // eslint-disable-line react-hooks/exhaustive-deps
  const says =
    off || lost === 2
      ? "Flyby isn't answering right now"
      : lost
        ? "Waiting for the price"
        : playing && !ready
          ? "Getting ready"
          : note ||
            (running.length + sending >= most
              ? `${mobile ? "Four" : "Five"} at once is the most`
              : "Where's Bitcoin in 10 seconds?");
  const side = up => (
    <motion.button
      key={String(up)}
      whileTap={{ scale: 0.94 }}
      onClick={() => tap(up)}
      disabled={shut}
      aria-label={`${up ? "Up" : "Down"}, bet ${usd(STAKE)}`}
      style={{
        position: "relative",
        flex: 1,
        height: 70,
        borderRadius: 24,
        border: "none",
        background: shut || full ? (up ? "#1a3d23" : "#5c1614") : up ? GREEN : RED,
        color: shut || full ? "#b9a79d" : "#fff",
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
      <AnimatePresence>
        {pops
          .filter(p => p.up === up)
          .map(p => (
            <motion.span
              key={p.id}
              aria-hidden="true"
              initial={{ y: -205, x: p.x, opacity: 0, scale: 0.4 }}
              animate={{
                y: [-205, -215, -275],
                x: p.x * 2,
                opacity: [0, 1, 1, 0],
                scale: [0.4, 1.2, 1, 0.9],
                rotate: p.x / 3,
              }}
              transition={{ duration: 1.15, ease: "easeOut" }}
              style={{
                position: "absolute",
                left: "50%",
                top: 0,
                width: 74,
                marginLeft: -37,
                display: "grid",
                justifyItems: "center",
                pointerEvents: "none",
                fontSize: 27,
                fontWeight: 850,
                letterSpacing: "-0.04em",
                color: "#fff",
                WebkitTextStroke: `7px ${COAL}`,
                paintOrder: "stroke fill",
              }}
            >
              <Flame size={54} burns />
              {p.text}
            </motion.span>
          ))}
      </AnimatePresence>
    </motion.button>
  );
  const pill = {
    minHeight: 44,
    border: "none",
    borderRadius: 999,
    fontFamily: SF,
    fontSize: 15,
    fontWeight: 720,
    whiteSpace: "nowrap",
    cursor: "pointer",
    fontVariantNumeric: "tabular-nums",
  };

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
        fontFamily: SF,
        color: "#fff",
        background: `linear-gradient(${EMBER}, ${COAL})`,
        ...(mobile
          ? {
              position: "fixed",
              inset: 0,
              zIndex: 240,
              padding: "calc(8px + env(safe-area-inset-top)) 14px calc(58px + env(safe-area-inset-bottom))",
              overscrollBehavior: "contain",
              touchAction: "manipulation",
            }
          : { borderRadius: 30, padding: "16px 24px 70px", height: "clamp(690px, 100dvh - 130px, 800px)" }),
      }}
    >
      <Blaze high={0.62 + Math.min(hot, 5) * 0.1} />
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
        {playing && (
          <span style={{ fontSize: 17, fontWeight: 720, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>
            {usd(cash)} <span style={{ fontWeight: 600, color: SOFT }}>left</span>
          </span>
        )}
      </div>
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
              {hot > 1
                ? `${hot} in a row`
                : running.length
                  ? "Right now"
                  : made > 0
                    ? "You're up"
                    : made < 0
                      ? "You're down"
                      : "You're even"}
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
          <Sticker skin="orange" lines={["berserk"]} width={mobile ? 232 : 280} fat={11} tag="10 sec" />
        )}
      </div>
      <div style={{ position: "relative", flex: 1, minHeight: 70, margin: `6px -${mobile ? 14 : 24}px 0` }}>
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
            calls={running.map(b => ({ t: b.since, up: b.up, cash: STAKE }))}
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
        </AnimatePresence>
      </div>
      {playing ? (
        <>
          <div
            aria-label="Your bets"
            style={{
              position: "relative",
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
            {/* only between bets: one that's in stays in until it's over */}
            {!bets.length && !sending && (
              <motion.button
                key="take"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: busy ? 0 : 0.35, duration: 0.2 }}
                onClick={take}
                disabled={!!busy}
                style={{
                  ...pill,
                  position: "absolute",
                  left: "50%",
                  top: 7,
                  minWidth: 180,
                  marginLeft: -90,
                  padding: "0 18px",
                  background: TAP,
                  color: "#fff",
                }}
              >
                {busy ? <Busy>{busy}</Busy> : `Take ${usd(cash)} back`}
              </motion.button>
            )}
          </div>
          <div
            style={{
              display: "grid",
              alignContent: "center",
              justifyItems: "center",
              gap: 2,
              height: 62,
              flexShrink: 0,
            }}
          >
            <span role="status" style={{ fontSize: 18, fontWeight: 740, letterSpacing: "-0.025em" }}>
              {says}
            </span>
            <span style={{ fontSize: 14.5, fontWeight: 560, color: SOFT }}>
              A tap locks in {usd(STAKE)}. Win and get {usd(PAYS)}
            </span>
          </div>
          <div style={{ display: "flex", gap: 10, flexShrink: 0 }}>{[true, false].map(side)}</div>
        </>
      ) : (
        <div style={{ display: "grid", gap: 14, padding: "16px 0 0", flexShrink: 0 }}>
          <div role="status" style={{ textAlign: "center", fontSize: 19, fontWeight: 740, letterSpacing: "-0.025em" }}>
            {off || lost === 2 ? says : poor ? "Go again?" : "How much are you playing with?"}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
            {SUMS.map(n => (
              <button
                key={n}
                aria-pressed={sum === n}
                disabled={!!busy || !sums.includes(n)}
                onClick={() => {
                  haptic.select();
                  setSum(n);
                }}
                style={{
                  ...pill,
                  minHeight: 50,
                  fontSize: 17,
                  background: sum === n ? LINE : sums.includes(n) ? TAP : COAL,
                  color: sum === n ? COAL : sums.includes(n) ? "#fff" : "#8a6555",
                }}
              >
                {usd(n)}
              </button>
            ))}
          </div>
          <button
            onClick={join}
            disabled={!!busy || signingIn || (!!me && !sums.length) || off || lost === 2}
            style={{
              ...pill,
              minHeight: 58,
              fontSize: 18,
              ...((me && !sums.length) || off || lost === 2
                ? { background: TRACK, color: SOFT }
                : { background: "#fff", color: EMBER }),
            }}
          >
            {busy || signingIn ? (
              <Busy>{busy || "Logging in"}</Busy>
            ) : !me ? (
              "Log in to play"
            ) : !sums.length ? (
              "You need $10 in cash"
            ) : (
              `Play with ${usd(sum)}`
            )}
          </button>
          <div style={{ textAlign: "center", fontSize: 14, lineHeight: 1.4, color: SOFT }}>
            {usd(STAKE)} a tap. What's left goes back to your cash
          </div>
          {poor && cash > 0 && (
            <button onClick={take} disabled={!!busy} style={{ ...pill, background: "none", color: "#fff" }}>
              Take {usd(cash)} back
            </button>
          )}
        </div>
      )}
      <div style={{ marginTop: 14, flexShrink: 0 }}>
        <Race last={last} />
      </div>
    </section>
  );
  return mobile ? (
    createPortal(game, document.body)
  ) : (
    <div style={{ maxWidth: 720, margin: "0 auto", width: "100%", boxSizing: "border-box", padding: "22px 28px 60px" }}>
      {game}
    </div>
  );
}
