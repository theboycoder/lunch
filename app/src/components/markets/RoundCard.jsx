import { motion } from "motion/react";
import { CARD, CARD2, BORDER, TEXT, MUTED, GREEN, RED, SF } from "../../constants/theme";
import { coinOf } from "../../constants/config";
import { pad, fmtT } from "../../utils";
import { oddsOf } from "../../hooks/useLive";
import RoundDial, { StartsIn } from "../market/RoundDial";

const clock = ms => Math.floor(Math.max(0, ms) / 60000) + ":" + pad(Math.floor(Math.max(0, ms) / 1000) % 60);
export const fmtLeft = r => (r.early ? "Starts in " + clock(r.left - r.ms) : clock(r.left) + " left");
export const fmtNext = ms => "Next round in " + clock(ms);

/** A round's times, e.g. "7:35 to 7:40 PM", or "11:55 AM to 12:00 PM" across noon. */
export const times = r => {
  const from = fmtT(new Date(r.start)),
    to = fmtT(new Date(r.start + r.ms));
  return (from.slice(-3) === to.slice(-3) ? from.replace(/\s?[AP]M$/i, "") : from) + " to " + to;
};

/**
 * A live round right now. Calls open 5 minutes before it starts, and until then it is `early`: its price to beat isn't
 * set, so it's near even. One price does two jobs at each mark: it ends the round that's over and
 * is the price to beat for the one that starts. It's in about a second after the mark, and until then a round is `pending`.
 */
export function roundNow(r, price, now, engine) {
  const running = Math.floor(now / r.ms) * r.ms;
  const early = !!engine && engine.open * 1000 === running + r.ms;
  const start = early ? running + r.ms : running;
  const same = !!engine && engine.open * 1000 === start; // the engine's round is this window's
  const open = same ? engine.openPrice : null;
  const pending = !early && !!engine && engine.open * 1000 <= start && !open; // also the second or two before the engine rolls over
  const [up] = oddsOf(same ? engine : null, price, now);
  // known: real odds are in. shut: this round takes no calls now (no line yet, ending, or all but decided).
  const known = !!(price && (open || (early && engine.sigma))),
    left = start + r.ms - now;
  const decided = known && left > r.stop * 1000 && Math.max(up, 100 - up) >= 95;
  const shut = !!engine && !!price && (!same || pending || !engine.question || left <= r.stop * 1000 || decided);
  return {
    ...r,
    start,
    early,
    open,
    left,
    known,
    pending,
    decided,
    shut,
    up,
    down: 100 - up,
    landing: same ? (open ?? null) : undefined,
  };
}

/** What a round's chart draws: its coin's own price, the one the page says is Now. from: how far back to show. */
export const lineOf = (data, from) => {
  // The chart draws 300 points, so a long round is thinned to fit the whole of it. By the clock, so the ones kept don't change every second.
  const all = data.filter(p => p.t >= from),
    step = Math.ceil(all.length / 299) * 1000;
  return step > 1000
    ? all.filter((p, i) => !i || i === all.length - 1 || Math.floor(p.t / step) !== Math.floor(all[i - 1].t / step))
    : all;
};
/** Your calls on a round, for its chart: when each went in, its side and its size. */
export const callsOn = (calls, r) =>
  calls
    .filter(c => c.time && c.start === r.start && c.roundKey === r.key)
    .map(c => ({ t: c.time, up: c.side === "up" }));
/** How far back its chart goes: at least to your first call on it, so where you got in stays on it. */
export const sinceOf = (from, calls, r) => Math.min(from, ...callsOn(calls, r).map(c => c.t - 15_000));

// Round length -> the last round that stopped taking calls, so a card that has moved on doesn't flip back when the odds do.
const passed = {};

/** The round a card offers: the running one, or the next once the running one stops taking calls. Adds its small chart.
 *  mine: when the rounds you have money in started. Those stay until they're over. */
export function liveRound(r, coins, now, engine, mine) {
  const { data, price } = coins[coinOf(r.key).id];
  let round = roundNow(r, price, now, engine);
  if (round.shut && !round.pending && !round.early) passed[r.key] = round.start;
  if (engine?.next && passed[r.key] === round.start && !mine?.includes(round.start))
    round = roundNow(r, price, now, engine.next);
  const inside = lineOf(data, round.start - (round.early ? r.ms : 0));
  const step = Math.max(1, Math.floor(inside.length / 48));
  return { ...round, pts: [...inside.filter((_, i) => i % step === 0).map(p => p.v), price] };
}

/** Why a round takes no calls, in a few words. */
export const shutWords = r =>
  r.pending
    ? "Opens in a moment"
    : r.decided
      ? `${r.up > 50 ? "Up" : "Down"} has all but won. ${fmtNext(r.left)}`
      : fmtNext(r.left);

/** A round's timer: the time to its end, or to its start if it hasn't started. */
export const Dial = ({ r, size }) =>
  r.early ? (
    <StartsIn at={r.start} size={size} />
  ) : (
    <RoundDial endsAt={r.start + r.ms} of={r.ms} up={r.known ? r.up : null} size={size} />
  );

function Side({ label, pct, color, known }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 500, color: TEXT, marginBottom: 8 }}>{label}</div>
        <div style={{ height: 5, borderRadius: 3, background: CARD2 }}>
          <motion.div
            animate={{ width: pct + "%" }}
            transition={{ type: "spring", stiffness: 200, damping: 30 }}
            style={{ height: "100%", borderRadius: 3, background: color }}
          />
        </div>
      </div>
      <div
        style={{
          minWidth: 76,
          padding: "10px 0",
          borderRadius: 999,
          textAlign: "center",
          fontSize: 15,
          fontWeight: 600,
          fontVariantNumeric: "tabular-nums",
          background: color,
          color: "#fff",
        }}
      >
        {known ? pct + "%" : "…"}
      </div>
    </div>
  );
}

export function Spark({ pts, up, quiet, w = 96, h = 30, fill }) {
  // fill: as big as what it's in
  if (pts.length < 2) return null;
  const lo = Math.min(...pts),
    hi = Math.max(...pts);
  const d = pts
    .map(
      (v, i) =>
        (i ? "L" : "M") +
        ((i / (pts.length - 1)) * w).toFixed(1) +
        "," +
        (h - 2 - ((v - lo) / (hi - lo || 1)) * (h - 4)).toFixed(1),
    )
    .join("");
  return (
    <svg
      width={w}
      height={h}
      viewBox={fill ? `0 0 ${w} ${h}` : undefined}
      preserveAspectRatio="none"
      style={{ display: "block", ...(fill && { width: "100%", height: "100%" }) }}
      aria-hidden
    >
      <path
        d={d}
        vectorEffect="non-scaling-stroke"
        fill="none"
        stroke={quiet ? "#b4b4bd" : up ? GREEN : RED}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The live round card used on Markets and under a market as a related market. */
export default function RoundCard({ r, onClick }) {
  return (
    <motion.button
      onClick={onClick}
      initial={false}
      style={{
        textAlign: "left",
        padding: 22,
        borderRadius: 26,
        border: "1px solid " + BORDER,
        background: CARD,
        boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
        cursor: "pointer",
        fontFamily: SF,
        display: "flex",
        flexDirection: "column",
        gap: 18,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <img src={coinOf(r.key).logo} alt="" style={{ width: 36, height: 36, borderRadius: "50%" }} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 17, fontWeight: 600, color: TEXT }}>
            {coinOf(r.key).id} {r.label}
          </span>
          <span
            style={{
              display: "block",
              fontSize: 13,
              color: MUTED,
              marginTop: 2,
              fontVariantNumeric: "tabular-nums",
              whiteSpace: "nowrap",
            }}
          >
            {times(r)}
          </span>
        </span>
        <Dial r={r} size={52} />
      </div>
      <Side label="Up" pct={r.up} color={GREEN} known={r.known} />
      <Side label="Down" pct={r.down} color={RED} known={r.known} />
    </motion.button>
  );
}
