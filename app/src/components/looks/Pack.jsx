import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { BUNDLES, COST, EARN, EARNS, PACKS, PRICE, rung, STREAK, thing } from "../../../../engine/looks.js";
import { BORDER, BRAND, BRAND_TINT, CARD, CARD2, MUTED, SF, TEXT } from "../../constants/theme";
import { buyPoints, freeIn, getMe, getTestUsdc, myLooks, openPack, wearLook } from "../../contracts/api";
import { useMine } from "../../hooks/useLooks";
import { haptic } from "../../utils";
import { sfxOut, sfxRoll } from "../../utils/sfx";
import Busy from "../common/Busy";
import { plainOf } from "../common/Face";
import { useAsleep } from "../common/Party";
import { cashIn } from "../common/Stamp";
import Sticker from "../common/Sticker";
import { toast } from "../common/Toast";
import CloseBtn from "../layout/CloseBtn";
import Look from "./Look";
import Parade, { HILLS } from "./Parade";
import Room, { Figure, IN, OUT, ready, soon } from "./Room";
import Tear from "./Tear";
import Thing from "./Thing";

const STAGE = { top: "52px", bottom: "190px", max: 440 }; // where the figure ends up, above the things from the pack
const inkOf = tier => (tier === 3 ? [1, 0.8, 0.3] : tier === 2 ? [0.55, 0.85, 1] : [1, 1, 0.94]); // the light in the pack knows how good it gets

/** How far your points are towards a pack. */
const Meter = ({ points, style }) => (
  <span
    aria-hidden="true"
    style={{ display: "block", height: 8, borderRadius: 99, background: BRAND_TINT, overflow: "hidden", ...style }}
  >
    <motion.span
      initial={false}
      animate={{ width: `${Math.min(100, (points / COST) * 100)}%` }}
      transition={{ duration: 0.6, ease: IN }}
      style={{ display: "block", height: "100%", borderRadius: 99, background: BRAND }}
    />
  </span>
);

/** One that can be opened right now: the pack can't sit still, and who could be in it walks past behind it. */
function ReadyRow({ name, sub, onOpen, style }) {
  const ref = useAsleep();
  return (
    <button
      ref={ref}
      className="soft"
      onClick={() => {
        haptic.light();
        onOpen();
      }}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        width: "100%",
        height: 124,
        padding: "0 18px 0 16px",
        border: "none",
        borderRadius: 28,
        background: HILLS,
        overflow: "hidden",
        fontFamily: SF,
        textAlign: "left",
        color: "#fff",
        cursor: "pointer",
        ...style,
      }}
    >
      <span
        aria-hidden="true"
        className="eager"
        style={{ width: 74, height: 102, background: "url(/looks/pack.webp) center/contain no-repeat", flexShrink: 0 }}
      />
      <span
        style={{
          flexShrink: 0,
          whiteSpace: "nowrap",
          textShadow: "0 1px 2px rgba(6,50,110,.55), 0 0 14px rgba(6,60,130,.45)",
        }}
      >
        <span style={{ display: "block", fontSize: 20, fontWeight: 760, letterSpacing: "-0.03em" }}>{name}</span>
        {sub && (
          <span
            style={{
              display: "block",
              marginTop: 1,
              fontSize: 14,
              fontWeight: 600,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {sub}
          </span>
        )}
      </span>
      <span
        style={{
          flex: 1,
          minWidth: 0,
          height: "100%",
          overflow: "hidden",
          WebkitMaskImage: "linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent)",
          maskImage: "linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent)",
        }}
      >
        <Parade size={114} style={{ marginTop: 8 }} />
      </span>
      <span
        style={{
          flexShrink: 0,
          padding: "12px 22px",
          borderRadius: 999,
          background: "#fff",
          color: BRAND,
          fontSize: 15.5,
          fontWeight: 720,
        }}
      >
        Open
      </span>
    </button>
  );
}
/** The way in: today's pack while it waits, then how close the next one is. me: null when you're logged out. */
export function PackRow({ me, onOpen, style }) {
  const [mine] = useMine(me?.address);
  if (me && (!mine || (!mine.ready && !mine.left))) return null;
  const free = !me || mine.ready,
    points = mine?.points ?? 0,
    enough = points >= COST;
  if (free || enough)
    return (
      <ReadyRow
        name={free ? "Today's pack" : "Lunch pack"}
        sub={free ? null : `${points.toLocaleString()} points`}
        onOpen={onOpen}
        style={style}
      />
    );
  return (
    <button
      className="arow"
      onClick={() => {
        haptic.light();
        onOpen();
      }}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        width: "100%",
        minHeight: 76,
        padding: "0 16px",
        background: CARD,
        border: "1px solid " + BORDER,
        borderRadius: 24,
        boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
        fontFamily: SF,
        textAlign: "left",
        cursor: "pointer",
        ...style,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 44,
          height: 60,
          margin: "-6px 0",
          background: "url(/looks/pack.webp) center/contain no-repeat",
          flexShrink: 0,
        }}
      />
      <span style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap" }}>
        <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
          <span style={{ fontSize: 17, fontWeight: 650, letterSpacing: "-0.02em", color: TEXT }}>Lunch pack</span>
          <span style={{ fontSize: 14, color: MUTED, fontVariantNumeric: "tabular-nums" }}>
            {points} of {COST} points
          </span>
        </span>
        <Meter points={points} style={{ marginTop: 8 }} />
      </span>
    </button>
  );
}

const Check = () => (
  <svg width="22" height="22" viewBox="0 0 22 22" aria-label="Done" style={{ flexShrink: 0 }}>
    <circle cx="11" cy="11" r="11" fill={BRAND} />
    <path
      d="M6.4 11.3l3.1 3.1 6-6.4"
      fill="none"
      stroke="#fff"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
/** Days in a row, and what each step of them gives: points, and a sticker that's in no pack. */
function Streak({ n, today, own }) {
  const at = rung(n),
    next = STREAK.find(s => s.days > at) ?? STREAK[0],
    away = next.days - (at === 30 ? 0 : at);
  return (
    <section aria-label="Days in a row" style={{ padding: "14px 14px 12px", borderRadius: 22, background: CARD2 }}>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 10,
          whiteSpace: "nowrap",
        }}
      >
        <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: "-0.02em", color: TEXT }}>
          {n ? `${n} day${n > 1 ? "s" : ""} in a row` : "Trade every day"}
        </span>
        {n > 0 && (
          <span style={{ fontSize: 14, fontWeight: 600, color: today ? MUTED : BRAND }}>
            {today ? `${away} more for +${next.points.toLocaleString()}` : "Trade today to keep it"}
          </span>
        )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginTop: 12 }}>
        {STREAK.map((s, i) => {
          const from = STREAK[i - 1]?.days ?? 0,
            done = at >= s.days,
            it = thing("sticker", s.sticker),
            has = own.includes(`sticker:${s.sticker}`);
          return (
            <div key={s.days} style={{ display: "grid", justifyItems: "center", minWidth: 0 }}>
              <span
                aria-hidden="true"
                style={{ width: "100%", height: 6, borderRadius: 99, background: BRAND_TINT, overflow: "hidden" }}
              >
                <motion.span
                  initial={false}
                  animate={{ width: `${Math.max(0, Math.min(1, (at - from) / (s.days - from))) * 100}%` }}
                  transition={{ duration: 0.6, ease: IN }}
                  style={{ display: "block", height: "100%", borderRadius: 99, background: BRAND }}
                />
              </span>
              <span
                style={{
                  display: "grid",
                  placeItems: "center",
                  height: 56,
                  marginTop: 8,
                  opacity: has || done ? 1 : 0.55,
                }}
              >
                <Sticker day skin={it.look} lines={it.lines} width={70} high={54} tilt={-3} />
              </span>
              <b style={{ marginTop: 4, fontSize: 15, fontWeight: 700, color: done ? BRAND : TEXT }}>
                +{s.points.toLocaleString()}
              </b>
              <span style={{ fontSize: 13, color: MUTED, whiteSpace: "nowrap" }}>{s.days} days</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
/** Your points, everything that gets you more, and more to buy. It opens over the pack. go: where each thing is done. onBuy(points, price). */
function Points({ mine, me, busy, onAdd, onBuy, onClose, go }) {
  const { points, today = {}, streak = { n: 0 }, gift = 0, own, sells } = mine,
    still = useReducedMotion(),
    [pick, setPick] = useState(0),
    packs = Math.floor(points / COST),
    wait = freeIn(me);
  const row = {
      display: "flex",
      alignItems: "center",
      gap: 10,
      width: "100%",
      minHeight: 50,
      padding: 0,
      border: "none",
      borderTop: "1px solid " + BORDER,
      background: "none",
      fontFamily: SF,
      fontSize: 16,
      fontWeight: 550,
      color: TEXT,
      textAlign: "left",
      whiteSpace: "nowrap",
      cursor: "pointer",
    },
    plus = { fontWeight: 700, color: BRAND };
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 20,
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
      }}
    >
      <motion.div
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.38, ease: OUT }}
        style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.38)" }}
      />
      <motion.div
        role="dialog"
        aria-label="Points"
        initial={still ? false : { y: "100%" }}
        animate={{ y: 0, transition: { duration: 0.42, ease: IN } }}
        exit={still ? {} : { y: "100%", transition: { duration: 0.38, ease: OUT } }}
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          maxHeight: "calc(100% - 28px)",
          borderRadius: "28px 28px 0 0",
          background: CARD,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <div
          className="hush"
          style={{
            flex: "0 1 auto",
            minHeight: 0,
            overflowY: "auto",
            overscrollBehavior: "contain",
            padding: "18px 20px 14px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 30, fontWeight: 780, letterSpacing: "-0.045em", color: TEXT }}>
              {points.toLocaleString()} points
            </span>
            <CloseBtn onClose={onClose} style={{ width: 44, height: 44 }} />
          </div>
          <Meter points={points} style={{ margin: "10px 0 8px" }} />
          <div style={{ fontSize: 14.5, color: MUTED }}>
            {packs ? `Opens ${packs} pack${packs > 1 ? "s" : ""}` : `${COST - points} more opens a pack`}
          </div>
          <div style={{ margin: "16px 0 6px" }}>
            <Streak {...streak} own={own} />
          </div>
          {EARNS.map(([id, name, most], i) => {
            const n = today[id] ?? 0,
              done = n >= most;
            return (
              <button
                key={id}
                disabled={done}
                onClick={() => go(id)}
                style={{ ...row, ...(!i && { borderTop: "none" }), cursor: done ? "default" : "pointer" }}
              >
                <span style={{ flex: 1, color: done ? MUTED : TEXT }}>{name}</span>
                {most > 1 && (
                  <span style={{ fontSize: 14, fontWeight: 500, color: MUTED }}>
                    {n} of {most} today
                  </span>
                )}
                {done ? <Check /> : <b style={plus}>+{EARN}</b>}
              </button>
            );
          })}
          <button
            onClick={onAdd}
            disabled={!!busy || gift > 0 || !!wait}
            style={{ ...row, cursor: gift || wait ? "default" : "pointer" }}
          >
            <span style={{ flex: 1, color: gift ? MUTED : TEXT }}>Add 1,000 USDC</span>
            {gift > 0 ? (
              <>
                <span style={{ fontSize: 14, fontWeight: 500, color: MUTED }}>
                  Again in {gift} day{gift > 1 ? "s" : ""}
                </span>
                <Check />
              </>
            ) : (
              <>
                {wait && <span style={{ fontSize: 14, fontWeight: 500, color: MUTED }}>{wait}</span>}
                <b style={plus}>+{COST}, a free pack</b>
              </>
            )}
          </button>
          {sells && (
            <div
              role="radiogroup"
              aria-label="Buy points"
              style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 12 }}
            >
              {BUNDLES.map(([n, price], i) => (
                <button
                  key={n}
                  role="radio"
                  aria-checked={pick === i}
                  onClick={() => {
                    haptic.select();
                    setPick(i);
                  }}
                  style={{
                    minHeight: 68,
                    padding: 0,
                    border: "none",
                    borderRadius: 20,
                    background: CARD2,
                    boxShadow: pick === i ? `inset 0 0 0 2.5px ${BRAND}` : "none",
                    fontFamily: SF,
                    color: TEXT,
                    cursor: "pointer",
                  }}
                >
                  <span style={{ display: "block", fontSize: 20, fontWeight: 760, letterSpacing: "-0.03em" }}>
                    {n.toLocaleString()}
                  </span>
                  <span style={{ fontSize: 14, color: MUTED }}>${price}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {(sells || busy) && (
          <div style={{ flexShrink: 0, padding: "2px 20px calc(env(safe-area-inset-bottom, 0px) + 16px)" }}>
            <button
              onClick={() => onBuy(...BUNDLES[pick])}
              disabled={!!busy}
              style={{
                width: "100%",
                minHeight: 56,
                border: "none",
                borderRadius: 999,
                background: BRAND,
                color: "#fff",
                fontFamily: SF,
                fontSize: 17,
                fontWeight: 700,
                letterSpacing: "-0.015em",
                whiteSpace: "nowrap",
                cursor: "pointer",
              }}
            >
              {busy ? <Busy>{busy}</Busy> : `Get ${BUNDLES[pick][0].toLocaleString()} points for $${BUNDLES[pick][1]}`}
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}

/** A pack on the hill. You tear it open, by hand or with the button, and what's inside comes out one at a time, the best last. Then it's all on you, to keep on or take off. The first daily one is anyone's; the ones after it wait for a trade or money put in. Big ones are COST points, or money. Under the pack: how many points you have, what's inside and how to open it. me: null when you're logged out. onGo: takes you to what earns points. */
export default function Pack({ me, onMe, login, onGo, onClose }) {
  const [mine, keep] = useMine(me?.address),
    [phase, setPhase] = useState("sealed"),
    [got, setGot] = useState(null),
    [n, setN] = useState(0),
    [dark, setDark] = useState(false),
    [on, setOn] = useState({}),
    [paid, setPaid] = useState(false),
    [began, setBegan] = useState(false),
    [turn, setTurn] = useState(0),
    [busy, setBusy] = useState(null),
    [all, setAll] = useState(false),
    [earn, setEarn] = useState(false);
  const still = useReducedMotion(),
    el = useRef(null),
    tear = useRef(null),
    at = useRef(0),
    alive = useRef(true),
    before = useRef({});
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const free = !!mine?.ready,
    open = began || paid || free,
    more = !free && mine?.left > 0,
    shop = !open && phase === "sealed" && me && more,
    now = phase === "items" && !dark ? got?.[n] : null,
    it = now && thing(now.kind, now.id),
    me0 = plainOf(me?.address);
  const world =
    phase === "all"
      ? (on.pic ?? me0)
      : phase === "items"
        ? (got.slice(0, dark ? n : n + 1).findLast(g => g.kind === "pic")?.id ?? "prop")
        : "prop";
  const low = useRef(0);
  low.current = shop ? 162 : 88; // how high what's under the pack reaches
  const box = () => {
    const { clientWidth: W = 390, clientHeight: H = 780 } = el.current ?? {},
      room = H - 96 - low.current,
      w = Math.min(W * 0.84, (room - 12) * 0.75, 400),
      h = w / 0.75;
    return [(W - w) / 2, 96 + (room - h) / 2, w, h];
  };

  /** What's in it is known. The best comes last. */
  async function hold(d) {
    const list = [...d.got].sort((a, b) => a.tier - b.tier || a.in - b.in);
    before.current = mine?.wear ?? {};
    await Promise.all([
      ready(me0),
      ...list.map(g =>
        g.kind === "pic" ? ready(g.id) : g.kind === "line" || g.kind === "sticker" ? null : soon(`/looks/${g.id}.webp`),
      ),
    ]);
    setGot(list);
    setOn({ ...d.wear, ...Object.fromEntries(list.map(g => [g.kind, g.id])) });
    keep(d);
  }
  async function start() {
    setBegan(true);
    if (paid) return;
    try {
      await hold(await openPack());
    } catch (e) {
      toast.error(e.message);
      setBegan(false);
      setTurn(t => t + 1);
    }
  }
  /** Back to a closed pack: the next one, or what it takes to get it. */
  const again = () => {
    haptic.light();
    setTurn(t => t + 1);
    setPhase("sealed");
    setGot(null);
    setBegan(false);
    setPaid(false);
    setN(0);
  };
  /** A big one, for points. */
  async function spend(paidFor) {
    if (busy && paidFor !== true) return;
    setBusy("Getting it ready");
    try {
      const d = await openPack(true);
      again();
      setPaid(true);
      await hold(d);
      haptic.success();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(null);
  }
  /** Points, for money. one: just the pack, so it opens right away. */
  async function buy(points, price, one) {
    if (busy) return;
    if (me.cash < price) return toast.error(`That's $${price}, and you have $${me.cash.toFixed(2)} in cash`);
    haptic.light();
    setBusy("Getting it ready");
    let ok = false;
    try {
      keep(await buyPoints(me, points, price, () => setBusy("Paying")));
      ok = true;
      haptic.success();
      getMe(true).then(onMe, () => {});
      if (!one) toast.success(`+${points.toLocaleString()} points`);
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(null);
    if (ok && one) spend(true);
  }
  /** Adding money opens the daily ones for good, and is worth a pack once a week. */
  async function add() {
    setBusy("Adding 1,000 testnet USDC");
    try {
      const { amount } = await getTestUsdc();
      keep(await myLooks());
      onMe(await getMe(true));
      cashIn(amount);
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(null);
  }
  /** On to the next one. Before the last it goes dark for a moment. */
  function show(i) {
    at.current = Date.now();
    const last = i === got.length - 1;
    if (i >= got.length) {
      setPhase("all");
      return haptic.light();
    }
    setN(i);
    if (!last || still) {
      sfxOut(i, last);
      return haptic.light();
    }
    const long = got[i].tier > 1 ? 1500 : 950;
    setDark(true);
    sfxRoll();
    at.current += long;
    setTimeout(() => {
      if (!alive.current) return;
      setDark(false);
      sfxOut(i, true);
      haptic.success();
    }, long);
  }
  const next = () => {
    if (phase === "items" && Date.now() - at.current > 420) show(n + 1);
  };
  async function wear() {
    setBusy("Putting it on");
    try {
      keep(await wearLook(Object.fromEntries(got.map(g => [g.kind, on[g.kind] ?? null]))));
      haptic.success();
      onClose();
    } catch (e) {
      toast.error(e.message);
      setBusy(null);
    }
  }
  const laid = got ? [...got].sort((a, b) => (a.kind === "line") - (b.kind === "line")) : [],
    across = laid.length === 3 ? 2 : laid.length === 1 ? 6 : 3; // of 6 columns: four sit two over two, the words last
  const flip = g => {
    haptic.select();
    setOn(o => {
      const { [g.kind]: was, ...rest } = o,
        back = before.current[g.kind];
      return was !== g.id ? { ...o, [g.kind]: g.id } : back && back !== g.id ? { ...rest, [g.kind]: back } : rest;
    });
  };
  const solid = {
    flex: 1,
    minHeight: 56,
    border: "none",
    borderRadius: 999,
    background: BRAND,
    color: "#fff",
    fontFamily: SF,
    fontSize: 17,
    fontWeight: 700,
    letterSpacing: "-0.015em",
    whiteSpace: "nowrap",
    cursor: "pointer",
  };
  const foot = {
      position: "absolute",
      zIndex: 5,
      left: 16,
      right: 16,
      bottom: "calc(env(safe-area-inset-bottom, 0px) + 16px)",
    },
    saidByItself = now && (now.kind === "line" || now.kind === "sticker");

  return (
    <>
      <Room
        id={world}
        stage={STAGE}
        label={got ? "What was in your pack" : "Today's pack"}
        onClose={() => (all ? setAll(false) : earn ? setEarn(false) : onClose())}
      >
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{ opacity: dark ? 0.66 : 0 }}
          transition={{ duration: 0.3 }}
          style={{ position: "absolute", inset: 0, background: "#04140c", pointerEvents: "none" }}
        />
        <div ref={el} onClick={next} style={{ position: "absolute", inset: 0 }}>
          <motion.div
            key={turn}
            initial={turn && !still ? { y: "-100%" } : false}
            animate={{ y: 0 }}
            transition={{ type: "spring", stiffness: 190, damping: 21 }}
            style={{ position: "absolute", inset: 0 }}
          >
            <Tear
              pull={tear}
              box={box}
              still={still}
              locked={!open}
              ready={!!got}
              phase={phase}
              dark={dark}
              ink={inkOf(got?.at(-1)?.tier ?? 0)}
              onStart={start}
              onOff={() => {
                setPhase("items");
                show(0);
              }}
            >
              <div style={{ position: "absolute", left: 0, right: 0, top: 96, height: "calc(80% - 96px)" }}>
                <AnimatePresence initial={false}>
                  {now && (
                    <motion.div
                      key={n}
                      initial={still ? false : { y: "95%", scale: 0.12, rotate: -24 }}
                      animate={{ y: 0, scale: 1, rotate: 0 }}
                      exit={
                        still
                          ? {}
                          : { y: "-190%", rotate: 20, transition: { duration: 0.36, ease: [0.5, 0, 0.9, 0.5] } }
                      }
                      transition={{ type: "spring", stiffness: 210, damping: 17 }}
                      style={{ position: "absolute", inset: 0 }}
                    >
                      <span
                        className={still ? undefined : "bob"}
                        style={{ display: "grid", placeItems: "center", width: "100%", height: "100%" }}
                      >
                        {now.kind === "pic" ? (
                          <Figure id={now.id} max={STAGE.max} />
                        ) : (
                          <Thing
                            kind={now.kind}
                            it={it}
                            w={{ hat: 270, shades: 290, mouth: 220, hand: 220, line: 290, sticker: 250 }[now.kind]}
                            most={64}
                          />
                        )}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </Tear>
          </motion.div>
        </div>
        <div
          style={{
            position: "absolute",
            zIndex: 5,
            left: 64,
            right: 64,
            top: "calc(env(safe-area-inset-top, 0px) + 20px)",
            textAlign: "center",
            whiteSpace: "nowrap",
            color: "#fff",
            textShadow: "0 1px 12px rgba(0,20,40,.55)",
            pointerEvents: "none",
          }}
        >
          <AnimatePresence mode="wait" initial={false}>
            {phase !== "all" && !dark && (
              <motion.div
                key={phase + n + turn}
                initial={still ? false : { y: 14, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.1 } }}
                transition={{ duration: 0.3, ease: IN, delay: now ? 0.12 : 0 }}
              >
                <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1.2 }}>
                  {!it
                    ? (open || !me || !mine) && !paid
                      ? "Today's pack"
                      : "Lunch pack"
                    : saidByItself
                      ? now.kind === "line"
                        ? "Status"
                        : "Sticker"
                      : it.name}
                </div>
                <div style={{ fontSize: 17, fontWeight: 650 }}>
                  {now
                    ? `1 in ${now.in}`
                    : !it &&
                      ((open || !me || !mine) && !paid
                        ? `${PACKS.free.length} things inside`
                        : `${PACKS.paid.length} inside, always an avatar`)}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {phase === "all" ? (
          <>
            <div style={{ position: "relative", flex: 1, minHeight: 0, padding: `${STAGE.top} 0 0` }}>
              <Figure id={world} wear={on} signs max={STAGE.max} />
            </div>
            <motion.div
              initial={still ? false : { y: 300 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.42, ease: IN }}
              style={{
                position: "relative",
                zIndex: 5,
                flexShrink: 0,
                padding: "8px 16px calc(env(safe-area-inset-bottom, 0px) + 16px)",
              }}
            >
              <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 8, marginBottom: 10 }}>
                {laid.map((g, i) => {
                  const yes = on[g.kind] === g.id;
                  return (
                    <button
                      key={g.kind + g.id}
                      aria-pressed={yes}
                      aria-label={thing(g.kind, g.id).name}
                      onClick={() => flip(g)}
                      style={{
                        gridColumn: `span ${across}`,
                        display: "grid",
                        placeItems: "center",
                        height: 62,
                        padding: 0,
                        border: "none",
                        borderRadius: 20,
                        background: yes ? "#fff" : "rgba(255,255,255,.55)",
                        boxShadow: yes ? `inset 0 0 0 2.5px ${BRAND}` : "none",
                        overflow: "hidden",
                        cursor: "pointer",
                      }}
                    >
                      <span style={{ opacity: yes ? 1 : 0.55 }}>
                        <Thing
                          kind={g.kind}
                          it={thing(g.kind, g.id)}
                          w={
                            {
                              pic: 48,
                              hat: 56,
                              shades: 76,
                              mouth: 40,
                              hand: 40,
                              line: across === 3 ? 144 : 96,
                              sticker: 72,
                            }[g.kind]
                          }
                          still
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                {more && (
                  <button onClick={again} disabled={!!busy} style={{ ...solid, background: "#fff", color: TEXT }}>
                    Get another
                  </button>
                )}
                <button onClick={wear} disabled={!!busy} style={solid}>
                  {busy ? <Busy>{busy}</Busy> : got.some(g => on[g.kind] === g.id) ? "Wear it" : "Done"}
                </button>
              </div>
            </motion.div>
          </>
        ) : (
          !dark && (
            <div style={foot}>
              {phase === "items" ? (
                <button onClick={next} style={{ ...solid, width: "100%", background: "#fff", color: TEXT }}>
                  Next
                </button>
              ) : (
                !began && (
                  <>
                    {shop && (
                      <button
                        onClick={() => {
                          haptic.light();
                          setEarn(true);
                        }}
                        disabled={!!busy}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 14,
                          width: "100%",
                          minHeight: 64,
                          marginBottom: 10,
                          padding: "0 10px 0 20px",
                          border: "none",
                          borderRadius: 24,
                          background: "#fff",
                          fontFamily: SF,
                          textAlign: "left",
                          whiteSpace: "nowrap",
                          cursor: "pointer",
                        }}
                      >
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span
                            style={{
                              fontSize: 16,
                              fontWeight: 650,
                              letterSpacing: "-0.02em",
                              color: TEXT,
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            {mine.points.toLocaleString()}
                            {mine.points < COST && ` of ${COST}`} points
                          </span>
                          <Meter points={mine.points} style={{ marginTop: 7 }} />
                        </span>
                        <span
                          style={{
                            flexShrink: 0,
                            padding: "11px 18px",
                            borderRadius: 999,
                            background: BRAND_TINT,
                            color: BRAND,
                            fontSize: 15,
                            fontWeight: 650,
                          }}
                        >
                          Get points
                        </span>
                      </button>
                    )}
                    <div style={{ display: "flex", gap: 10 }}>
                      <button
                        onClick={() => {
                          haptic.light();
                          setAll(true);
                        }}
                        disabled={!!busy}
                        style={{ ...solid, background: "#fff", color: TEXT }}
                      >
                        What's inside
                      </button>
                      {!me ? (
                        <button onClick={() => login?.()} style={solid}>
                          Log in to open
                        </button>
                      ) : busy ? (
                        <button disabled style={solid}>
                          <Busy>{busy}</Busy>
                        </button>
                      ) : open ? (
                        <button onClick={() => tear.current?.auto()} style={solid}>
                          Tear it open
                        </button>
                      ) : shop ? (
                        mine.points >= COST ? (
                          <button onClick={spend} style={solid}>{`Open, ${COST} points`}</button>
                        ) : (
                          <button onClick={() => (mine.sells ? buy(COST, PRICE, true) : setEarn(true))} style={solid}>
                            {mine.sells ? `Open for $${PRICE}` : "Get points"}
                          </button>
                        )
                      ) : (
                        <button disabled style={solid}>
                          {mine ? "You have it all" : <Busy>Getting it</Busy>}
                        </button>
                      )}
                    </div>
                  </>
                )
              )}
            </div>
          )
        )}
        <AnimatePresence>
          {earn && mine && (
            <Points
              key="points"
              mine={mine}
              me={me}
              busy={busy}
              onAdd={add}
              onBuy={buy}
              onClose={() => setEarn(false)}
              go={id => {
                onClose();
                onGo?.(id);
              }}
            />
          )}
        </AnimatePresence>
      </Room>
      <AnimatePresence>
        {all && <Look key="all" me={me} z={710} all onPack={() => setAll(false)} onClose={() => setAll(false)} />}
      </AnimatePresence>
    </>
  );
}
