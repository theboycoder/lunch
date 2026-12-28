import { useId } from "react";
import { thing } from "../../../../engine/looks.js";
import { SF, TEXT } from "../../constants/theme";
import { useLook } from "../../hooks/useLooks";
import { Reel } from "./Face";
import Sticker from "./Sticker";

export const FLAME =
  "M0 40V22C5 24 7 18 6 11C12 15 14 21 13 26C17 23 19 16 17 6C25 12 28 20 26 27C30 25 32 20 31 14C38 19 39 25 38 29C42 27 45 21 44 12C51 18 54 24 52 29C56 27 59 20 57 9C65 15 68 22 66 28C70 26 72 21 71 15C77 19 79 24 78 28C82 26 85 19 84 10C91 16 94 22 92 28C96 26 98 23 100 22V40Z";
const CANDLES = [
  [4, 14, 8, 1],
  [14, 11, 9, 1],
  [24, 15, 6, 0],
  [34, 9, 10, 1],
  [44, 7, 8, 1],
  [54, 12, 9, 0],
  [64, 14, 7, 0],
  [74, 8, 11, 1],
  [84, 6, 8, 1],
  [94, 10, 7, 0],
  [104, 5, 10, 1],
  [114, 4, 8, 1],
];
// The plain ones are words on a pill. The rarer a line is, the more its pill does.
export const LOOKS = {
  plain: { ink: TEXT, bg: "#eef0ef" },
  mint: { ink: "#14532d", bg: "#c9f7da" },
  pink: { ink: "#9d1c55", bg: "linear-gradient(180deg,#ffe3ee,#ffbfd7)" },
  sky: { ink: "#0b4a86", bg: "linear-gradient(180deg,#dcefff,#a9d4ff)" },
  ice: {
    ink: "#0d4a74",
    bg: "linear-gradient(180deg,#f2fbff 0%,#c9ecff 48%,#8fd0f5 50%,#d9f4ff 100%)",
    rim: "#74bfe8",
    gloss: true,
  },
  gold: {
    ink: "#6b3f00",
    bg: "linear-gradient(180deg,#fff3b8 0%,#ffd95e 46%,#f2b01e 50%,#ffe58a 100%)",
    rim: "#c98a0c",
    gloss: true,
  },
  holo: {
    ink: "#2b2350",
    bg: "linear-gradient(100deg,#ffd6f3,#d3e1ff 22%,#c6fff1 42%,#fff6c2 60%,#ffd1dc 78%,#d9ccff)",
    rim: "#b7a8e6",
    gloss: true,
  },
  tape: { ink: "#fff", bg: "#17251e" },
  fire: { ink: "#fff", bg: "linear-gradient(180deg,#ff8a1c,#e2440d 48%,#a81c06)" },
  chrome: {
    ink: "#1f2937",
    bg: "linear-gradient(180deg,#fbfdff 0%,#c3ccd8 44%,#8b97a8 50%,#dfe5ec 82%,#f7f9fb 100%)",
    rim: "#8793a3",
    gloss: true,
  },
  money: {
    ink: "#0f3d24",
    bg: "repeating-radial-gradient(circle at 50% 130%,#d3ecc9 0 2px,#bfe0b3 2px 4px)",
    rim: "#4f8a55",
  },
  lucky: { ink: "#ffd76a", bg: "linear-gradient(180deg,#d4201c,#a30f14)", rim: "#f0b93a" },
  storm: { sky: 16, secs: 1.9 },
  aurora: { sky: 16, secs: 3.6 },
  lantern: { sky: 16, secs: 3.6 },
  space: { sky: 1 },
  beach: { sky: 1 },
  cooked: { sky: 1 },
  sea: { sky: 1 },
  pond: { sky: 1 },
  lime: { sky: 1, ink: "#17430f", glow: "0 0 3px #f4ffd9, 0 0 6px #f4ffd9, 0 0 8px #f4ffd9" },
};
/** A line on its pill. id: one of LINES. h: how tall the pill is; flames rise about as much again above it. */
export function Line({ id, h = 26 }) {
  const key = "s" + useId().replace(/\W/g, ""),
    it = thing("line", id);
  if (!it) return null;
  const { ink = "#fff", bg = "#17251e", rim, gloss, sky, secs, glow } = LOOKS[it.look],
    fire = it.look === "fire",
    tape = it.look === "tape",
    under = { position: "absolute", inset: 0, borderRadius: "inherit" };
  return (
    <span
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        height: h,
        marginTop: fire ? h * 0.5 : 0,
        padding: `0 ${Math.round(h * 0.42)}px`,
        borderRadius: Math.round(h * 0.36),
        background: bg,
        boxShadow: rim ? `inset 0 0 0 1.5px ${rim}` : "none",
        fontFamily: SF,
        fontSize: Math.max(12, h * 0.5),
        fontWeight: 720,
        lineHeight: 1,
        letterSpacing: "-0.015em",
        color: ink,
        whiteSpace: "nowrap",
        isolation: "isolate",
        textShadow:
          glow ??
          (sky
            ? "0 1px 3px rgba(0,0,20,.75), 0 0 6px rgba(0,0,20,.4)"
            : fire
              ? "0 1px 2px rgba(90,10,0,.55)"
              : tape
                ? "0 0 4px #17251e, 0 0 4px #17251e"
                : "none"),
      }}
    >
      {fire &&
        [
          [0.95, 0, 1, ["#ffb52e", "#ff5a12", "#c92a08"], 0.9],
          [0.62, 6, -1, ["#fff0a0", "#ffc53a", "#ff7a16"], 0.62],
        ].map(([tall, x, flip, c, s], n) => (
          <svg
            key={n}
            className="lick"
            aria-hidden="true"
            viewBox="0 0 100 40"
            preserveAspectRatio="none"
            style={{
              position: "absolute",
              left: `${2 + x}%`,
              width: `${96 - x * 2}%`,
              bottom: "64%",
              height: h * tall,
              zIndex: -3 + n,
              scale: `${flip} 1`,
              transformOrigin: "50% 100%",
              animationDuration: s + "s",
              overflow: "visible",
            }}
          >
            <defs>
              <linearGradient id={key + n} x1="0" x2="0" y1="0" y2="1">
                {c.map((k, q) => (
                  <stop key={q} offset={q / 2} stopColor={k} />
                ))}
              </linearGradient>
            </defs>
            <path d={FLAME} fill={`url(#${key + n})`} />
          </svg>
        ))}
      {fire && (
        <span style={{ ...under, zIndex: -1, background: bg, boxShadow: "inset 0 1px 0 rgba(255,220,120,.7)" }} />
      )}
      {sky && (
        <span aria-hidden="true" style={{ ...under, zIndex: -1, overflow: "hidden" }}>
          <Reel src={`/looks/sky-${it.look}.webp`} frames={sky} secs={secs} moves />
        </span>
      )}
      {tape && (
        <svg
          aria-hidden="true"
          viewBox="0 0 120 30"
          preserveAspectRatio="none"
          style={{ ...under, width: "100%", height: "100%", zIndex: -1, opacity: 0.5 }}
        >
          {CANDLES.map(([x, y, l, up]) => (
            <g key={x} fill={up ? "#34d17a" : "#f2555a"}>
              <rect x={x - 0.5} y={y - 3} width="1" height={l + 7} />
              <rect x={x - 2.8} y={y} width="5.6" height={l} rx="1" />
            </g>
          ))}
        </svg>
      )}
      {gloss && (
        <span
          style={{
            position: "absolute",
            left: h * 0.3,
            right: h * 0.3,
            top: 3,
            height: h * 0.3,
            borderRadius: 99,
            background: "linear-gradient(180deg,rgba(255,255,255,.75),rgba(255,255,255,.05))",
            zIndex: -1,
          }}
        />
      )}
      {it.text}
    </span>
  );
}
/** The one someone picked, if they did. */
export default function Status({ who, h }) {
  const { line } = useLook(who);
  return line ? <Line id={line} h={h} /> : null;
}
/** The sticker someone picked, slapped on the corner of their picture, away from what they hold. size: the picture's. */
export function Worn({ who, size }) {
  const it = thing("sticker", useLook(who).sticker);
  return it ? (
    <span style={{ position: "absolute", left: -size * 0.13, bottom: -size * 0.09, pointerEvents: "none" }}>
      <Sticker day skin={it.look} lines={it.lines} width={size * 0.62} high={size * 0.46} tilt={-8} />
    </span>
  ) : null;
}
