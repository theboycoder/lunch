import { useId } from "react";
import { ASSET_LOGO, XLM_LOGO } from "../../constants/config";
import { BRAND, SF } from "../../constants/theme";
import { apart } from "../charts/levels";
import { smooth, useWidth } from "./Play";

/** lunch's paper: a pale green card with a fine dot in it, for anything with a picture on it. */
export const PAPER = {
  backgroundColor: "#bff3d1",
  backgroundImage: "radial-gradient(rgba(36,92,60,.1) 1.4px, transparent 1.7px)",
  backgroundSize: "13px 13px",
  color: BRAND,
};
export const GREY = {
  ...PAPER,
  backgroundColor: "#eeeef1",
  backgroundImage: "radial-gradient(rgba(60,60,70,.09) 1.4px, transparent 1.7px)",
  color: "#26262b",
};
export const NIGHTY = {
  ...PAPER,
  backgroundColor: BRAND,
  backgroundImage: "radial-gradient(rgba(255,255,255,.09) 1.4px, transparent 1.7px)",
  color: "#fff",
};

// A way of playing as a picture, in the same cut-out style as the winning card: how the price goes, and the coin where the agent comes in.
const WAYS = {
  ahead: { d: "M20 78C40 82 52 66 70 68S104 40 146 34", at: [150, 33], rule: 78 },
  behind: { d: "M20 44C44 40 54 66 78 70S116 92 146 88", at: [150, 88], rule: 44 },
  jump: { d: "M20 88C44 84 58 92 82 86C104 82 116 52 146 32", at: [150, 30] },
  streak: { d: "M18 92L42 70L54 76L78 50L90 56L112 28L146 76", at: [150, 78] },
  calm: { d: "M18 62C34 52 44 70 60 62S86 54 102 61S128 66 146 58", at: [150, 58] },
  back: { d: "M20 32C44 38 52 90 82 92S112 46 146 34", at: [150, 33] },
  move: { d: "M20 90C52 92 66 74 86 62S120 36 146 28", at: [150, 28] },
  highs: { d: "M18 94L46 66L64 78L96 46L112 56L146 28", at: [150, 27] },
  drop: { d: "M20 34C52 32 66 50 86 62S120 88 146 94", at: [150, 94] },
  paid: { d: "M20 62H146", at: [150, 62] },
};
/** Which picture a rule gets. */
export const artFor = ({ round, playbook: p }) => {
  if (round === "xlm") return { dip: "back", break: "highs", paid: "paid" }[p.side] ?? "move";
  const has = k => p.when?.some(w => w.k === k);
  return has("streak")
    ? "streak"
    : has("trend")
      ? "jump"
      : p.play === "flip"
        ? "behind"
        : has("swing") || p.to < 150
          ? "calm"
          : "ahead";
};
/** A real price line as eight points in the picture's own box: the shape without the noise. */
function shape(line) {
  const t0 = line[0][0],
    t1 = line.at(-1)[0],
    N = 8,
    pts = [line[0]];
  for (let i = 1; i < N - 1; i++) {
    const l = line.filter(([t]) => Math.abs(((t - t0) / (t1 - t0)) * (N - 1) - i) <= 0.5);
    if (l.length) pts.push([t0 + ((t1 - t0) * i) / (N - 1), l.reduce((s, p) => s + p[1], 0) / l.length]);
  }
  pts.push(line.at(-1));
  const vs = pts.map(p => p[1]),
    lo = Math.min(...vs),
    hi = Math.max(...vs);
  return pts.map(([t, v]) => [20 + ((t - t0) / (t1 - t0)) * 128, hi > lo ? 92 - ((v - lo) / (hi - lo)) * 62 : 60]);
}
const Cut = ({ d, at: [x, y], coin, line, rim, R = 23, fat = 1, draws }) => {
  const id = useId(),
    path = (ink, wide) => (
      <path
        className={draws ? "draws" : undefined}
        pathLength="1"
        d={d}
        fill="none"
        stroke={ink}
        strokeWidth={wide * fat}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  return (
    <>
      <defs>
        <clipPath id={id}>
          <circle cx={x} cy={y} r={R} />
        </clipPath>
      </defs>
      <g transform="translate(0 3.5)" opacity=".16">
        {path(rim, 27)}
        <circle cx={x} cy={y} r={R + 8 * fat} fill={rim} />
      </g>
      {path(rim, 27)}
      <circle cx={x} cy={y} r={R + 8 * fat} fill={rim} />
      {path("#fff", 21)}
      <circle cx={x} cy={y} r={R + 5 * fat} fill="#fff" />
      {path(line, 11)}
      <circle cx={x} cy={y} r={R + 4 * fat} fill="#fff" />
      <image href={coin} x={x - R} y={y - R} width={2 * R} height={2 * R} clipPath={`url(#${id})`} />
    </>
  );
};
/** kind: which picture, or real: a price line of your own, [[t, price], ...]. xlm: with XLM's coin. rim: the line round the sticker. draws: it draws itself. */
export default function Art({ kind, real, xlm, line = "#5fbf83", rim = BRAND, width = "100%", draws }) {
  const pts = real?.length > 2 && shape(real),
    w = pts ? { d: smooth(pts).path, at: pts.at(-1) } : WAYS[kind];
  return (
    <svg viewBox="0 0 190 120" width={width} aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
      {w.rule && (
        <path
          d={`M6 ${w.rule}H184`}
          stroke={rim}
          strokeWidth="2.4"
          strokeDasharray=".1 7"
          strokeLinecap="round"
          opacity=".5"
        />
      )}
      <Cut {...w} coin={xlm ? XLM_LOGO : ASSET_LOGO} line={line} rim={rim} draws={draws} />
    </svg>
  );
}
/** The real last hours as the sticker, with the prices a trade gets out at, or goes in at, across it. marks: { label, at, tone }. coin and say: another market's, for a rule that watches it. */
export function XlmArt({ hours, price, marks, height, draws, coin = XLM_LOGO, say = n => "$" + n.toFixed(5) }) {
  const [ref, w] = useWidth(),
    R = 21,
    line = [...hours.map((h, i) => [i, h[3]]), [hours.length, price]],
    all = [...line.map(l => l[1]), ...marks.map(m => m.at)],
    lo = Math.min(...all),
    hi = Math.max(...all),
    Y = v => (hi === lo ? height / 2 : 30 + ((hi - v) / (hi - lo)) * (height - 62));
  const pts = shape(line).map(([x], i, l) => {
      const near = line.filter(([t]) => Math.abs((t / hours.length) * (l.length - 1) - i) <= 0.5),
        v = i === 0 ? line[0][1] : i === l.length - 1 ? price : near.reduce((s, p) => s + p[1], 0) / (near.length || 1);
      return [14 + ((x - 20) / 128) * (w - 62), Y(v)];
    }),
    names = marks.map(m => ({ ...m, y: Y(m.at) - 8 }));
  apart(names, 26, 14, height - 6);
  // A name goes over its line on the left, or on the right, or under it: the first of those the picture and the other names leave free. One on its own can also go to the bottom or the top.
  const LONG = 164,
    over = (x, y) =>
      pts.slice(1).some(([bx, by], i) => {
        const [ax, ay] = pts[i];
        for (let j = 0; j <= 10; j++) {
          const k = j / 10,
            px = ax + (bx - ax) * k;
          if (
            px > x - 8 &&
            px < x + LONG + 8 &&
            Math.abs(ay + (by - ay) * k - (y - 5)) < (i === pts.length - 2 && k === 1 ? R + 10 : 19)
          )
            return true;
        }
        return false;
      });
  names.forEach((m, i) => {
    const free = [
      [0, m.y],
      [w - LONG, m.y],
      [0, Y(m.at) + 20],
      [w - LONG, Y(m.at) + 20],
      ...(names.length === 1
        ? [
            [0, height - 6],
            [w - LONG, height - 6],
            [0, 12],
            [w - LONG, 12],
          ]
        : []),
    ].find(
      ([x, y]) =>
        y < height - 2 &&
        !over(x, y) &&
        names.every((o, k) => k === i || Math.abs(o.y - y) > 17 || (k < i && !!o.right !== !!x)),
    );
    if (free) {
      m.right = free[0] > 0;
      m.y = free[1];
    }
  });
  return (
    <div
      ref={ref}
      role="img"
      aria-label={marks.map(m => `${m.label} ${say(m.at)}`).join(", ")}
      style={{ height, position: "relative" }}
    >
      {w > 0 && (
        <svg
          width={w}
          height={height}
          aria-hidden="true"
          style={{ display: "block", overflow: "visible", fontFamily: SF, fontVariantNumeric: "tabular-nums" }}
        >
          <g className={draws ? "after" : undefined}>
            {marks.map(m => (
              <path
                key={m.label}
                d={`M2 ${Y(m.at)}H${w - 2}`}
                stroke={m.tone}
                strokeWidth="2.4"
                strokeDasharray=".1 7"
                strokeLinecap="round"
              />
            ))}
          </g>
          <Cut
            d={smooth(pts).path}
            at={pts.at(-1)}
            coin={coin}
            line="#5fbf83"
            rim={BRAND}
            R={R}
            fat={0.86}
            draws={draws}
          />
          <g className={draws ? "after" : undefined}>
            {names.map(m => (
              <text
                key={m.label}
                x={m.right ? w - 2 : 2}
                textAnchor={m.right ? "end" : "start"}
                y={m.y}
                fontSize="13.5"
                fontWeight="700"
                fill={m.tone}
                stroke="#bff3d1"
                strokeWidth="6"
                strokeLinejoin="round"
                paintOrder="stroke"
              >
                {m.label} {say(m.at)}
              </text>
            ))}
          </g>
        </svg>
      )}
    </div>
  );
}
