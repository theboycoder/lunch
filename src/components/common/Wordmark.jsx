import { motion, useReducedMotion } from "motion/react";
import { BRAND } from "../../constants/theme";

// The name drawn as thick round strokes, each letter tipped and nudged a little so it bounces.
// Baseline y=56, x-height y=28, stroke 15. Each glyph: [advance, path, tilt deg, lift px].
const GLYPHS = {
  o: [40, "M14 30a12 12 0 1 0 0.01 0Z", -3, 0],
  i: [22, "M7 34V56M7 14.5v0", 4, -1],
  l: [26, "M7 8V46q0 10 9 10", -2, 1],
  " ": [14, "", 0, 0],
  r: [32, "M7 56V31M7 42q3-12 17-11", 3, 0],
  u: [46, "M7 28V44a12 12 0 0 0 24 0V28V56", -2, 1],
  n: [46, "M7 56V28M7 42a12 12 0 0 1 24 0V56", 3, -1],
  d: [46, "M15 30a12 12 0 1 0 0.01 0ZM30 8V56", -3, 0],
  s: [36, "M26 33c-3-6-19-6-19 3s21 5 21 14-17 9-22 2", 4, 1],
  h: [46, "M7 8V56M7 42a12 12 0 0 1 24 0V56", -3, 0],
  c: [38, "M25 34a12 12 0 1 0 0 16", 4, -1],
};

// bounce: letters drop in one by one, then keep a slow wave.
export default function Wordmark({ text = "lunch", color = "currentColor", height = 28, title = "lunch", bounce = false, delay = 0.12 }) {
  const reduce = useReducedMotion();
  const play = bounce && !reduce;
  let x = 4;
  const parts = [...text].map((ch, i) => {
    const [adv, d, tilt, lift] = GLYPHS[ch];
    const g = d && (
      <g key={i} transform={`translate(${x} ${lift}) rotate(${tilt} ${adv / 2} 42)`}>
        {play ? (
          <motion.path d={d} style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }}
            initial={{ y: -46, opacity: 0, rotate: tilt * 4, scaleY: 1 }}
            animate={{ y: [-46, 0, -3, 0], opacity: 1, rotate: 0, scaleY: [1, 0.82, 1.06, 1] }}
            transition={{ delay: delay + i * 0.08, duration: 0.7, times: [0, 0.45, 0.75, 1], ease: "easeOut" }} />
        ) : <path d={d} />}
      </g>
    );
    x += adv;
    return g;
  });
  return (
    <svg role="img" aria-label={title} height={height} viewBox={`0 0 ${x + 8} 72`} style={{ display: "block", overflow: "visible" }}>
      <g fill="none" stroke={color} strokeWidth="15" strokeLinecap="round" strokeLinejoin="round">{parts}</g>
    </svg>
  );
}

// The app logo: the white wordmark on a green rounded rectangle.
export function Logo({ height = 20 }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", background: BRAND, borderRadius: height * 0.55, padding: `${height * 0.32}px ${height * 0.6}px` }}>
      <Wordmark color="#fff" height={height} />
    </span>
  );
}
