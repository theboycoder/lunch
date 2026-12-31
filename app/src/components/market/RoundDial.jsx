import { Digit } from "../common/Roll";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, useSpring, useTransform } from "motion/react";
import { BRAND, BRAND_TINT, TEXT, MUTED, GREEN, RED, SF } from "../../constants/theme";
import { pad } from "../../utils";

const REACH = 126; // degrees either side of the top

/**
 * True for 5 seconds after a mark's price lands. That one price settles the last round and sets this one's line.
 * open: undefined until the engine has answered, null while the price isn't posted, then the price.
 */
export function useLanding(start, open) {
  const [landed, setLanded] = useState(false);
  const was = useRef({ start, open });
  useEffect(() => {
    const first = was.current.start === start && was.current.open === null && !!open;
    was.current = { start, open };
    if (!first) return;
    setLanded(true);
    const id = setTimeout(() => setLanded(false), 5000);
    return () => {
      clearTimeout(id);
      setLanded(false);
    };
  }, [start, open]);
  return landed;
}

// Whole seconds left. It wakes just after each second turns, so every tick is the same length.
function useSecondsLeft(endsAt) {
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.floor((endsAt - Date.now()) / 1000)));
  useEffect(() => {
    let id;
    const tick = () => {
      const left = Math.max(0, endsAt - Date.now());
      setSeconds(Math.floor(left / 1000));
      if (left) id = setTimeout(tick, (left % 1000) + 5);
    };
    tick();
    return () => clearTimeout(id);
  }, [endsAt]);
  return seconds;
}

const Clock = ({ time }) => (
  <span style={{ display: "inline-flex", lineHeight: 1.4 }}>
    {[...time].map((ch, i) =>
      ch === ":" ? (
        <span key=":" style={{ width: "0.32em", textAlign: "center" }}>
          :
        </span>
      ) : (
        <Digit key={time.length - i} ch={ch} />
      ),
    )}
  </span>
);

const at = (c, r, deg) => [c + r * Math.sin((deg * Math.PI) / 180), c - r * Math.cos((deg * Math.PI) / 180)];
const arc = (c, r, from, to) => {
  const [x1, y1] = at(c, r, from),
    [x2, y2] = at(c, r, to);
  return `M${x1},${y1}A${r},${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${x2},${y2}`;
};

/** For a round that hasn't started. In words and without the ring: with the running round's own clock "0:32" read as 32 seconds left. */
export function StartsIn({ at, size = 52 }) {
  const left = useSecondsLeft(at),
    time = Math.floor(left / 60) + ":" + pad(left % 60),
    big = size > 56;
  return (
    <div
      role="img"
      aria-label={`Starts in ${time}`}
      style={{
        flexShrink: 0,
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
        textAlign: big ? "center" : "right",
        whiteSpace: "nowrap",
        color: BRAND,
        ...(big && { padding: "7px 14px 6px", borderRadius: 16, background: BRAND_TINT }),
      }}
    >
      <div aria-hidden="true" style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.3 }}>
        Starts in
      </div>
      <div
        aria-hidden="true"
        style={{ fontSize: big ? 21 : 18, fontWeight: 760, letterSpacing: "-0.02em", lineHeight: 1.1 }}
      >
        <Clock time={time} />
      </div>
    </div>
  );
}

/**
 * The round's timer: the time left, and one thin arc that runs down with it, green while Up is ahead and red while Down is.
 * up: the chance of Up in percent, or null while there are no odds. of: how long the whole wait is, in ms.
 */
export default function RoundDial({ endsAt, up, of, size = 52 }) {
  const still = useReducedMotion();
  const left = useSecondsLeft(endsAt);
  const time = Math.floor(left / 60) + ":" + pad(left % 60);
  const c = size / 2,
    stroke = Math.max(3.5, size * 0.055),
    r = c - stroke / 2;

  const end = REACH * (2 * Math.min(1, (left * 1000) / of) - 1),
    turn = useSpring(end, { stiffness: 40, damping: 16 }); // settles without a bounce
  useEffect(() => {
    still ? turn.jump(end) : turn.set(end);
  }, [end, still, turn]);
  const d = useTransform(turn, v => arc(c, r, -REACH, Math.max(0.5 - REACH, v)));
  const color = up == null ? MUTED : up >= 50 ? GREEN : RED;

  return (
    <div
      role="img"
      aria-label={`${time} left${up == null ? "" : up >= 50 ? `, Up ${up}%` : `, Down ${100 - up}%`}`}
      style={{
        position: "relative",
        width: size,
        height: size,
        flexShrink: 0,
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <svg width={size} height={size} aria-hidden="true" style={{ display: "block" }}>
        <path d={arc(c, r, -REACH, REACH)} fill="none" stroke="#eeeef1" strokeWidth={stroke} strokeLinecap="round" />
        <motion.path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          style={{ transition: "stroke .4s" }}
        />
      </svg>
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          display: "grid",
          placeItems: "center",
          fontSize: Math.round(size * (left >= 600 ? 0.21 : 0.24)),
          fontWeight: 700,
          lineHeight: 1,
          color: TEXT,
        }}
      >
        <Clock time={time} />
      </div>
    </div>
  );
}
