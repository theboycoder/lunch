import { useEffect, useId, useMemo, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { BRAND, CARD3, DIM, GREEN, RED, SF, TEXT } from "../../constants/theme";
import { money } from "../social/CallRow";
import { smooth, useWidth } from "./Play";

const TOP = 12,
  POINTS = 24,
  BARS = 60,
  CURVE = [0.32, 0.72, 0, 1]; // the bet drawer's
export const plus = n => (n > 0 ? "+" : "") + money(n);
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

const FLAT = [0, 0]; // no rounds yet: a flat line, since a line needs two points
/** Money over time as one line: green while it's up, red while it's down, with a dot where it is now.
 *  totals: the running total, starting at 0. room: the smallest range to show, so a few cents never look like a mountain. */
export function Ride({ totals: made, room, height, wait = 0, onEnd }) {
  const totals = made.length > 1 ? made : FLAT,
    [ref, w] = useWidth(),
    still = useReducedMotion(),
    id = useId(),
    right = Math.max(1, w - 14),
    final = totals.at(-1),
    points = Math.min(POINTS, totals.length - 1);
  // A few even points make it smooth. The last number is where the zero sits.
  const shape = useMemo(() => {
    const v = Array.from({ length: points + 1 }, (_, i) => totals[Math.round((i / points) * (totals.length - 1))]);
    let low = Math.min(0, ...v),
      high = Math.max(0, ...v);
    const short = room - (high - low);
    if (short > 0) {
      if (final < 0) low -= short;
      else high += short;
    }
    const y = n => TOP + ((high - n) / (high - low || 1)) * (height - TOP - 6);
    return [...v.map(y), y(0)];
  }, [totals, height, room, points, final]);
  const from = useRef(shape),
    to = useRef(shape),
    k = useMotionValue(1),
    p = useMotionValue(still ? 1 : 0),
    [phase, setPhase] = useState(still ? "end" : "wait"); // wait, ride, end
  useEffect(() => {
    if (still || !w) return;
    const a = animate(p, 1, {
      delay: wait,
      duration: 1.5,
      ease: [0.5, 0, 0.2, 1],
      onUpdate: v => v > 0 && v < 1 && setPhase("ride"),
      onComplete: () => {
        setPhase("end");
        onEnd?.();
      },
    });
    return () => a.stop();
  }, [still, w > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (to.current === shape) return;
    // The same number of points glides across. A longer line, after a new result, is just drawn.
    const same = to.current.length === shape.length;
    from.current = same ? mix(from.current, to.current, k.get()) : shape;
    to.current = shape;
    k.set(0);
    const a = animate(k, 1, { duration: still || !same ? 0 : 0.42, ease: CURVE });
    return () => a.stop();
  }, [shape]); // eslint-disable-line react-hooks/exhaustive-deps

  const now = useTransform(k, v => {
    const ys = mix(from.current, to.current, v),
      n = ys.length - 2,
      zero = ys.at(-1),
      s = smooth(ys.slice(0, -1).map((y, i) => [2 + (i / n) * (right - 2), y]));
    return { ...s, zero, area: `${s.path}L${right} ${zero}L2 ${zero}Z` };
  });
  const path = useTransform(now, s => s.path),
    area = useTransform(now, s => s.area),
    zero = useTransform(now, s => s.zero),
    head = useTransform(p, v => v * right + 6);
  // Fills meet at zero. The line's own thickness belongs to the green side.
  const upFill = useTransform(now, s => s.zero + 60),
    upLine = useTransform(now, s => s.zero + 62.5),
    downLine = useTransform(now, s => s.zero + 2.5);
  const x = useTransform(p, v => 2 + v * (right - 2)),
    y = useTransform([p, now], ([v, s]) => s.at(2 + v * (right - 2))),
    tip = useTransform([y, zero], ([v, z]) => (v <= z + 2.5 ? GREEN : RED));
  const clips = [
    ["ua", -60, upFill],
    ["u", -60, upLine],
    ["da", zero, height + 60],
    ["d", downLine, height + 60],
  ];
  return (
    <div ref={ref} style={{ height, position: "relative" }}>
      {w > 0 && (
        <svg width={w} height={height} aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
          <defs>
            <clipPath id={id + "p"}>
              <motion.rect x="-4" y="-20" height={height + 40} style={{ width: head }} />
            </clipPath>
            {clips.map(([c, top, h]) => (
              <clipPath key={c} id={id + c}>
                <motion.rect x="-4" y={top} width={w + 8} height={h} />
              </clipPath>
            ))}
            {[
              ["g", GREEN, 0.34, 0.03],
              ["r", RED, 0.02, 0.2],
            ].map(([c, fill, a, b]) => (
              <linearGradient key={c} id={id + c} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={TOP} y2={height}>
                <stop offset="0" stopColor={fill} stopOpacity={a} />
                <stop offset="1" stopColor={fill} stopOpacity={b} />
              </linearGradient>
            ))}
          </defs>
          <motion.line x1="0" x2={w} y1={zero} y2={zero} stroke={CARD3} strokeWidth="2" strokeLinecap="round" />
          <g clipPath={`url(#${id}p)`}>
            {[
              ["u", "g", GREEN],
              ["d", "r", RED],
            ].map(([c, fill, ink]) => (
              <g key={c}>
                <motion.path d={area} clipPath={`url(#${id}${c}a)`} fill={`url(#${id}${fill})`} />
                <motion.path
                  d={path}
                  clipPath={`url(#${id}${c})`}
                  fill="none"
                  stroke={ink}
                  strokeWidth="4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </g>
            ))}
          </g>
          {phase !== "wait" &&
            [
              [11, 0.2],
              [5.5, 1],
            ].map(([size, a]) => <motion.circle key={size} cx={x} cy={y} r={size} opacity={a} style={{ fill: tip }} />)}
        </svg>
      )}
    </div>
  );
}

/** What a rule made on real rounds: the total, and the line it took to get there. sub: what that's over. */
export default function Sims({ data, at, height, sub }) {
  const { lines } = data,
    still = useReducedMotion(),
    line = lines[at],
    n = useMotionValue(still ? line.profit : 0),
    first = useRef(at),
    [end, setEnd] = useState(still),
    most = Math.max(1, ...lines.map(l => Math.abs(l.profit)));
  useEffect(() => {
    const a = animate(
      n,
      line.profit,
      still
        ? { duration: 0 }
        : !end && at === first.current
          ? { delay: 0.2, duration: 1.5, ease: [0.5, 0, 0.2, 1] }
          : { duration: 0.42, ease: CURVE },
    );
    return () => a.stop();
  }, [line.profit]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = useTransform(n, v => plus(v));
  return (
    <div style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
      <motion.div
        style={{
          fontSize: 38,
          fontWeight: 750,
          letterSpacing: "-0.04em",
          lineHeight: 1.05,
          color: !end ? TEXT : line.profit > 0 ? "#15803d" : line.profit < 0 ? RED : TEXT,
          transition: "color 0.35s",
        }}
      >
        {total}
      </motion.div>
      <div style={{ fontSize: 14, color: DIM, marginTop: 4, marginBottom: 6 }}>{sub}</div>
      <Ride totals={line.path} room={most * 0.7} height={height} wait={0.2} onEnd={() => setEnd(true)} />
    </div>
  );
}

/** Every version of a rule as a bar, worst to best. Drag across them to look at others. */
export function Versions({ data, at, onPick }) {
  const { lines } = data,
    line = lines[at],
    still = useReducedMotion(),
    [ref, w] = useWidth();
  const order = useMemo(() => lines.map((_, i) => i).sort((a, b) => lines[a].profit - lines[b].profit), [lines]),
    pitch = w / lines.length,
    bar = Math.min(14, Math.max(3, pitch * 0.62));
  const high = Math.max(0, ...lines.map(l => l.profit)),
    low = Math.max(0, ...lines.map(l => -l.profit)),
    unit = (BARS - 10) / (high + low || 1),
    axis = Math.max(4, high * unit); // one scale, up and down
  const drag = e => {
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const i =
      order[
        Math.min(
          lines.length - 1,
          Math.max(0, Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / pitch)),
        )
      ];
    if (i !== at) onPick(i);
  };
  return (
    <div style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
      <div
        ref={ref}
        onPointerDown={drag}
        onPointerMove={drag}
        style={{ position: "relative", height: BARS, touchAction: "pan-y", cursor: "pointer" }}
      >
        {w > 0 &&
          order.map((i, spot) => {
            const v = lines[i].profit,
              h = Math.max(4, Math.abs(v) * unit);
            return (
              <motion.span
                key={i}
                aria-hidden="true"
                initial={still ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ delay: spot * (0.6 / lines.length), duration: 0.42, ease: CURVE }}
                style={{
                  position: "absolute",
                  left: spot * pitch + (pitch - bar) / 2,
                  width: bar,
                  height: h,
                  top: v > 0 ? axis - h : axis,
                  borderRadius: bar / 2,
                  transformOrigin: v > 0 ? "50% 100%" : "50% 0%",
                  background: v > 0 ? GREEN : v < 0 ? RED : "#b9b9c1",
                  opacity: i === at ? 1 : 0.24,
                  transition: "opacity 0.25s",
                }}
              />
            );
          })}
        <input
          type="range"
          className="sims"
          min="0"
          max={lines.length - 1}
          value={order.indexOf(at)}
          onChange={e => onPick(order[Number(e.target.value)])}
          aria-label="Look at another version, worst to best"
          aria-valuetext={`${line.says.map(s => s.text).join(", ")}. ${plus(line.profit)} in all.`}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            margin: 0,
            opacity: 0,
            pointerEvents: "none",
          }}
        />
        <style>{`.sims:focus-visible{opacity:1!important;appearance:none;background:none;border-radius:12px;outline:2px solid ${BRAND};outline-offset:6px}.sims:focus-visible::-webkit-slider-thumb{opacity:0}`}</style>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, color: DIM, marginTop: 4 }}>
        <span>Worst</span>
        <span>Best</span>
      </div>
    </div>
  );
}
