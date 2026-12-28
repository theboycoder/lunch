import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { CARD, CARD3, DIM, GREEN, RED, SF, TEXT } from "../../constants/theme";

const TIP = 5.5; // the dot on the line's end

export function useWidth() {
  const ref = useRef(null),
    [w, setW] = useState(0);
  useLayoutEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return [ref, w];
}

/** A smooth line through points that never swings past them. Returns its path and its height at any x. */
export function smooth(pts) {
  const n = pts.length,
    d = [],
    m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0] || 1));
  for (let i = 0; i < n; i++)
    m.push(
      i === 0
        ? (d[0] ?? 0)
        : i === n - 1
          ? d[n - 2]
          : d[i - 1] * d[i] <= 0
            ? 0
            : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]),
    );
  const path = pts
    .map(([x, y], i) => {
      if (!i) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
      const [a, b] = pts[i - 1],
        k = (x - a) / 3;
      return `C${(a + k).toFixed(1)} ${(b + m[i - 1] * k).toFixed(1)} ${(x - k).toFixed(1)} ${(y - m[i] * k).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join("");
  const at = x => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 1;
    while (pts[i][0] < x) i++;
    const [a, b] = pts[i - 1],
      [c, e] = pts[i],
      k = c - a,
      t = (x - a) / k;
    return (
      (1 + 2 * t) * (1 - t) ** 2 * b +
      t * (1 - t) ** 2 * k * m[i - 1] +
      t * t * (3 - 2 * t) * e +
      t * t * (t - 1) * k * m[i]
    );
  };
  return { path, at };
}

// The spot for a label that covers the least of the line and of anything else.
const place = (spots, curve, boxes = []) =>
  spots
    .map(s => ({
      ...s,
      hits:
        curve.filter(([x, y]) => x > s.x - 5 && x < s.x + s.w + 5 && y > s.y - 5 && y < s.y + s.h + 5).length +
        boxes.filter(b => b.x < s.x + s.w && b.x + b.w > s.x && b.y < s.y + s.h && b.y + b.h > s.y).length * 40 +
        (s.off ?? 0),
    }))
    .reduce((a, b) => (b.hits < a.hits ? b : a));

/** One real round, played back: BTC draws in, the agent calls, and it wins or loses.
 *  From its call on, green is where its side was ahead and red where it was behind. play: false shows the end at once. */
export default function Play({ r, seconds, rule, height, play = true, again = 0, onDone, label }) {
  const [ref, w] = useWidth(),
    still = useReducedMotion(),
    id = useId();
  const c = r.call,
    moving = play && !still;
  const top = 12,
    base = height - 14,
    h = base - top,
    mid = top + h / 2,
    right = w - 14;
  const x = s => 2 + (s / seconds) * (right - 2);
  const { path, area, at, curve } = useMemo(() => {
    const reach =
        Math.max(r.start * 0.0003, ...[...r.path.map(([, v]) => v), r.end].map(v => Math.abs(v - r.start))) * 1.08,
      y = v => mid - ((v - r.start) / reach) * (h / 2);
    const s = smooth(r.path.map(([t, v]) => [x(t), y(v)])),
      a = x(r.path[0][0]),
      b = x(r.path.at(-1)[0]);
    return {
      ...s,
      y,
      area: `${s.path}L${b.toFixed(1)} ${mid}L${a.toFixed(1)} ${mid}Z`,
      curve: Array.from({ length: 80 }, (_, i) => {
        const p = a + ((b - a) * i) / 79;
        return [p, s.at(p)];
      }),
    };
  }, [r, w, height]); // eslint-disable-line react-hooks/exhaustive-deps

  const from = seconds - rule.to,
    called = c ? c.s / seconds : null;
  const p = useMotionValue(moving ? 0 : 1),
    [phase, setPhase] = useState(moving ? "wait" : "end"); // wait, watch, called, end
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!moving) {
      p.set(1);
      setPhase("end");
      done.current?.(true);
      return;
    }
    p.set(0);
    setPhase("wait");
    done.current?.(false);
    // It runs to the call, stops there long enough to see it, then runs on.
    const run = 3.2,
      pause = 0.65,
      all = c ? run + pause : run;
    const go = animate(p, c ? [0, called, called, 1] : [0, 1], {
      duration: all,
      delay: 0.5,
      ease: "linear",
      times: c ? [0, (called * run) / all, (called * run + pause) / all, 1] : [0, 1],
      onUpdate: v => setPhase(c && v >= called ? "called" : v * seconds >= from ? "watch" : "wait"),
      onComplete: () => {
        setPhase("end");
        done.current?.(true);
      },
    });
    return () => go.stop();
  }, [r.open, c?.s, c?.side, moving, again]); // eslint-disable-line react-hooks/exhaustive-deps

  const end = phase === "end",
    head = useTransform(p, v => Math.max(0, x(v * seconds)) + 6);
  const spot = v => Math.min(x(v * seconds), right),
    tipX = useTransform(p, spot),
    tipY = useTransform(p, v => at(spot(v)));
  const good = c?.side === 0 ? [GREEN, RED] : [RED, GREEN],
    tint = c && phase !== "wait" && phase !== "watch",
    called_ = c ? x(c.s) : w; // before the call the line is grey: nothing is at stake yet
  // Labels go where the line isn't.
  const text = c && `${c.side ? "Down" : "Up"} at ${Math.round(c.chance / 100)}%`,
    sits = { x: right - 12, y: at(right) - 12, w: 24, h: 24 };
  const caller = c && { x: x(c.s) - 8, y: at(x(c.s)) - 8, w: 16, h: 16 };
  const pill =
    c &&
    w > 0 &&
    place(
      [
        [-46, 14],
        [-46, -40],
        [-84, 14],
        [-84, -40],
        [-8, 14],
        [-8, -40],
      ].map(([dx, dy], i) => ({
        x: Math.min(Math.max(x(c.s) + dx, 0), w - 92),
        y: Math.min(Math.max(at(x(c.s)) + dy, 2), base - 26),
        w: 92,
        h: 26,
        off: i,
      })),
      curve,
      [sits, caller],
    );
  const beat =
    w > 0 &&
    place(
      Array.from({ length: Math.floor((w - 84) / 8) + 1 }, (_, i) =>
        [6, -20].map(dy => ({ x: i * 8, y: mid + dy, w: 84, h: 15, off: i / 100 })),
      ).flat(),
      curve,
      [sits, ...(pill ? [pill, caller] : [])],
    );
  const tip = useTransform(p, v => (c && v >= called ? good[at(spot(v)) <= mid ? 0 : 1] : "#9a9aa4")); // grey until it's called, like the line
  const spring = { type: "spring", stiffness: 420, damping: 22 };
  return (
    <div ref={ref} style={{ height, position: "relative" }}>
      {w > 0 && (
        <svg
          width={w}
          height={height}
          role="img"
          aria-label={label}
          style={{ display: "block", overflow: "visible", fontFamily: SF }}
        >
          <defs>
            <clipPath id={id + "h"}>
              <motion.rect x="-4" y="-40" height={height + 80} style={{ width: head }} />
            </clipPath>
            <clipPath id={id + "b"}>
              <rect x="-4" y="-40" width={called_ + 4} height={height + 80} />
            </clipPath>
            {[
              ["u", -40, mid + 40],
              ["d", mid, height],
            ].map(([k, y0, h0]) => (
              <clipPath key={k} id={id + k}>
                <rect x={called_} y={y0} width={w} height={h0} />
              </clipPath>
            ))}
            {[
              ["u", 0, 0.32, 0.04],
              ["d", 1, 0.04, 0.32],
            ].map(([k, i, a, b]) => (
              <linearGradient
                key={k}
                id={id + "f" + k}
                gradientUnits="userSpaceOnUse"
                x1="0"
                x2="0"
                y1={i ? mid : top}
                y2={i ? base : mid}
              >
                <stop offset="0" stopColor={good[i]} stopOpacity={a} />
                <stop offset="1" stopColor={good[i]} stopOpacity={b} />
              </linearGradient>
            ))}
          </defs>
          <line x1="0" x2={w} y1={mid} y2={mid} stroke={CARD3} strokeWidth="2" strokeLinecap="round" />
          <g clipPath={`url(#${id}h)`} fill="none" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
            <path d={path} stroke="#c4c4cc" clipPath={`url(#${id}b)`} />
            {tint &&
              ["u", "d"].map((k, i) => (
                <g key={k} clipPath={`url(#${id}${k})`}>
                  <path d={area} fill={`url(#${id}f${k})`} />
                  <path d={path} stroke={good[i]} />
                </g>
              ))}
          </g>
          <text
            x={beat.x}
            y={beat.y + 12}
            fontSize="13"
            fontWeight="600"
            fill={DIM}
            stroke={CARD}
            strokeWidth="5"
            strokeLinejoin="round"
            paintOrder="stroke"
          >
            Price to beat
          </text>

          {pill && (phase === "called" || end) && (
            <motion.g
              key={r.open + ":" + c.s + again}
              initial={moving ? { opacity: 0, scale: 0.4 } : false}
              animate={{ opacity: 1, scale: 1 }}
              transition={spring}
              style={{ transformBox: "fill-box", transformOrigin: "50% 50%" }}
            >
              <rect x={pill.x} y={pill.y} width={pill.w} height={pill.h} rx="13" fill={TEXT} />
              <text
                x={pill.x + pill.w / 2}
                y={pill.y + 17.6}
                textAnchor="middle"
                fontSize="13"
                fontWeight="700"
                fill="#fff"
              >
                {text}
              </text>
            </motion.g>
          )}
          {c && (phase === "called" || end) && (
            <circle cx={x(c.s)} cy={at(x(c.s))} r="5.5" fill={TEXT} stroke={CARD} strokeWidth="2.5" />
          )}
          {[
            [11, 0.2],
            [TIP, 1],
          ].map(([size, a]) => (
            <motion.circle key={size} cx={tipX} cy={tipY} r={size} opacity={a} style={{ fill: tip }} />
          ))}
        </svg>
      )}
    </div>
  );
}
