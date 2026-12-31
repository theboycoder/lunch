import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { COST, EARN, rung, STREAK, thing } from "../../../../engine/looks.js";
import { BRAND, CARD2, CARD3, MUTED, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils";
import { Reel } from "../common/Face";
import { useAsleep } from "../common/Party";
import Sticker from "../common/Sticker";
import Sheet from "../layout/Sheet";
import { IN } from "./Room";

/** What points look like. turns: it goes round, for the one place that's all about them. */
export const Coin = ({ size, turns, style }) => (
  <span
    aria-hidden="true"
    style={{
      position: "relative",
      display: "inline-block",
      width: size,
      height: size,
      overflow: "hidden",
      flexShrink: 0,
      ...style,
    }}
  >
    <Reel src={`/looks/coin${turns ? "-loop" : ""}.webp`} frames={turns ? 40 : 1} secs={2.8} at={37} moves={turns} />
  </span>
);
export const coins = {
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  flexShrink: 0,
  whiteSpace: "nowrap",
  fontVariantNumeric: "tabular-nums",
};
/** A bar that fills with gold. part: how full, 0 to 1. sky: it's over a picture. */
export const Fill = ({ part, sky, h = 14, style }) => (
  <span
    aria-hidden="true"
    style={{
      display: "block",
      height: h,
      borderRadius: 99,
      background: sky ? "rgba(6,50,110,.34)" : CARD3,
      overflow: "hidden",
      ...style,
    }}
  >
    <motion.span
      initial={false}
      animate={{ width: `${Math.max(0, Math.min(1, part)) * 100}%` }}
      transition={{ duration: 0.6, ease: IN }}
      style={{
        display: "block",
        height: "100%",
        minWidth: part > 0 ? h : 0,
        borderRadius: 99,
        background: "linear-gradient(#ffdc4d,#f9b112)",
      }}
    />
  </span>
);
/** Points you just earned, as a message: the coin, and your bar filling up to the next pack. onOpen: they got you there. */
export const earned = (from, to, onOpen) => ({
  title: `+${to - from} points`,
  logo: <Coin size={44} turns style={{ margin: "0 -3px" }} />,
  under: <Toward from={from} to={to} />,
  ...(from < COST && to >= COST && { action: { label: "Open a pack", onClick: onOpen } }),
});
function Toward({ from, to }) {
  const [at, setAt] = useState(from);
  useEffect(() => {
    const id = setTimeout(() => setAt(to), 350);
    return () => clearTimeout(id);
  }, [to]); // it fills once it's there to be seen
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
      <Fill part={at / COST} h={10} style={{ flex: 1 }} />
      <span
        style={{
          fontSize: 13.5,
          fontWeight: 650,
          color: MUTED,
          whiteSpace: "nowrap",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {to < COST ? `${to} of ${COST}` : `${to.toLocaleString("en-US")} in all`}
      </span>
    </span>
  );
}

export const title = { fontSize: 17, fontWeight: 700, letterSpacing: "-0.02em", color: TEXT };
/** The streak's smiley in its fire, drawn like an old GIF: big pixels, sixteen frames, no smoothing. burns: it moves. */
export const Flame = ({ size, burns, style }) => (
  <span
    aria-hidden="true"
    style={{
      position: "relative",
      display: "inline-block",
      width: size,
      height: size,
      overflow: "hidden",
      flexShrink: 0,
      ...style,
    }}
  >
    <Reel
      src={burns ? "/looks/streak-loop.png" : "/looks/streak.png"}
      frames={burns ? 16 : 1}
      secs={1.25}
      moves={burns}
      crisp={burns}
    />
  </span>
);

/** Your streak on your page: how long it is and how far to the next thing it gives. */
export function StreakRow({ streak: { n }, onOpen, style }) {
  const ref = useAsleep(),
    at = rung(n),
    next = STREAK.find(s => s.days > at) ?? STREAK[0],
    from = STREAK.findLast(s => s.days <= at && at < 30)?.days ?? 0;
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
        gap: 8,
        height: 124,
        padding: "0 20px 0 10px",
        border: "none",
        borderRadius: 28,
        background: "linear-gradient(#fff4e2,#ffe4bf)",
        fontFamily: SF,
        textAlign: "left",
        color: TEXT,
        whiteSpace: "nowrap",
        cursor: "pointer",
        ...style,
      }}
    >
      <Flame size={92} burns />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}
        >
          <span style={{ fontSize: 20, fontWeight: 760, letterSpacing: "-0.03em" }}>{n} day streak</span>
          <span style={{ ...coins, fontSize: 15, fontWeight: 650 }}>
            <Coin size={22} />+{next.points}
          </span>
        </span>
        <Fill
          part={((at === 30 ? 0 : at) - from) / (next.days - from)}
          h={16}
          style={{ background: "rgba(150,80,10,.16)" }}
        />
      </span>
    </button>
  );
}

/** What each step of a streak gives: points, and a sticker that's in no pack. */
export function Steps({ n }) {
  const at = rung(n);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
      {STREAK.map((s, i) => {
        const from = STREAK[i - 1]?.days ?? 0,
          it = thing("sticker", s.sticker);
        return (
          <div key={s.days} style={{ display: "grid", justifyItems: "center", minWidth: 0 }}>
            <Fill part={(at - from) / (s.days - from)} h={8} style={{ width: "100%" }} />
            <span style={{ display: "grid", placeItems: "center", height: 60, marginTop: 10 }}>
              <Sticker day skin={it.look} lines={it.lines} width={74} high={58} tilt={-3} />
            </span>
            <span style={{ marginTop: 6, fontSize: 14, fontWeight: 600, color: TEXT, whiteSpace: "nowrap" }}>
              {s.days} days
            </span>
            <span style={{ ...coins, gap: 3, marginTop: 2, fontSize: 14, fontWeight: 600, color: MUTED }}>
              <Coin size={16} />
              {s.points.toLocaleString()}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Your streak: the days you're on, and what's coming. onTrade: where a trade is made. */
export default function Streak({ mine, onTrade, onClose }) {
  const {
      streak: { n, traded },
      today = {},
    } = mine,
    ref = useAsleep(),
    from = n - ((n - 1) % 7),
    step = d => STREAK.find(s => s.days === rung(d)),
    now = !traded && step(n)?.points;
  const more = now || ((today.trade ?? 0) < 4 && EARN);
  return (
    <Sheet
      label="Your streak"
      onClose={onClose}
      footer={
        more ? (
          <button
            onClick={() => {
              haptic.light();
              onTrade();
            }}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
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
            {now ? "Trade today" : "Make a trade"}
            <span style={coins}>
              <Coin size={22} />+{more}
            </span>
          </button>
        ) : undefined
      }
    >
      <div
        ref={ref}
        style={{ display: "flex", alignItems: "center", gap: 10, margin: "-6px 0 20px -8px", fontFamily: SF }}
      >
        <Flame size={112} burns />
        <span style={{ color: TEXT, letterSpacing: "-0.045em", whiteSpace: "nowrap" }}>
          <span
            style={{
              display: "block",
              fontSize: 64,
              fontWeight: 800,
              lineHeight: 0.95,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {n}
          </span>
          <span style={{ fontSize: 22, fontWeight: 740, letterSpacing: "-0.03em" }}>day streak</span>
        </span>
      </div>
      <div
        role="img"
        aria-label={`Day ${n}`}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7, 1fr)",
          padding: "14px 8px 12px",
          borderRadius: 22,
          background: CARD2,
          fontFamily: SF,
        }}
      >
        {Array.from({ length: 7 }, (_, i) => {
          const d = from + i,
            on = d <= n;
          return (
            <span key={d} style={{ display: "grid", justifyItems: "center", gap: 6 }}>
              <span style={{ display: "grid", placeItems: "center", width: 38, height: 38 }}>
                {on ? (
                  <Flame size={38} />
                ) : step(d) ? (
                  <Coin size={32} />
                ) : (
                  <span style={{ width: 28, height: 28, borderRadius: "50%", background: CARD3 }} />
                )}
              </span>
              <span
                style={{
                  fontSize: 14,
                  fontWeight: d === n ? 760 : 600,
                  color: d === n ? TEXT : MUTED,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {d}
              </span>
            </span>
          );
        })}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 10,
          margin: "24px 0 14px",
          fontFamily: SF,
          whiteSpace: "nowrap",
        }}
      >
        <span style={title}>Rewards</span>
        <span style={{ fontSize: 14, color: MUTED }}>Double if you trade that day</span>
      </div>
      <Steps n={n} />
    </Sheet>
  );
}
