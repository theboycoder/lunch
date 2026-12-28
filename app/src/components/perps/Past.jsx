import { useId, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { BRAND, GREEN, RED } from "../../constants/theme";
import { smooth, useWidth } from "../agents/Play";
import { signed } from "../agents/AgentCard";

/** What they've made so far, one line across the page: it holds, then moves with each finished trade, so one loss is a step down and
 *  not a slope. Slide along it and onAt says which trade you're on, for the number above it to follow. It draws edge to edge: pad is
 *  how far it reaches past its own box. bare: just the picture, on a card that's one big button. coin: a logo. The line is drawn as a sticker then, with the coin at its end, for a paper card. least: dollars the picture spans at the very least, so a few cents never look like a cliff. */
export function Past({ list, net, height = 190, pad = 0, least = 0, one = "trade", bare, coin, onAt }) {
  const id = useId(),
    still = useReducedMotion(),
    [ref, w] = useWidth(),
    [on, setOn] = useState(null),
    n = list.length,
    sums = list.reduce((a, x) => [...a, a.at(-1) + x], [net - list.reduce((a, x) => a + x, 0)]);
  const room = Math.max(0, least - Math.max(...sums) + Math.min(...sums)) / 2,
    top = Math.max(...sums) + room,
    low = Math.min(...sums) - room,
    ink = net >= 0 ? (coin ? "#5fbf83" : GREEN) : coin ? "#d98a84" : RED,
    rim = net >= 0 ? BRAND : "#4a4a52",
    end = w - (coin ? 32 : 12),
    gap = end / (n + 1),
    X = i => (coin ? 14 : 0) + i * gap,
    Y = v => (coin ? 26 : 14) + ((top - v) / (top - low || 1)) * (height - (coin ? 52 : 54)),
    ease = Math.min(gap * 0.5, 46);
  // Each result has a place of its own; the total is level up to it and level after it.
  const pts = sums
      .flatMap((v, i) =>
        (i ? [[X(i) + ease, Y(v)]] : [[X(0), Y(v)]]).concat(i < n ? [[X(i + 1) - ease, Y(v)]] : [[end, Y(v)]]),
      )
      .filter(([x], i, all) => !i || x - all[i - 1][0] > 0.5),
    path = w ? smooth(pts).path : "";
  const pick = i => {
      setOn(i);
      onAt?.(i === null ? null : { n: i, of: n, sum: sums[i], made: list[i - 1] });
    },
    near = e =>
      pick(
        Math.min(n, Math.max(1, Math.round((e.clientX - e.currentTarget.getBoundingClientRect().left) / gap - 0.5))),
      );
  return (
    <div ref={ref} style={{ margin: `0 -${pad}px`, height }}>
      {w > 0 && (
        <svg
          width={w}
          height={height}
          role="img"
          aria-label={`The total after each of the last ${n} ${one}s, ending at ${signed(net)}`}
          {...(!bare && { onPointerMove: near, onPointerDown: near, onPointerLeave: () => pick(null) })}
          style={{ display: "block", touchAction: "pan-y", cursor: bare ? "inherit" : "crosshair" }}
        >
          <defs>
            <linearGradient id={id + "f"} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={ink} stopOpacity=".2" />
              <stop offset="1" stopColor={ink} stopOpacity="0" />
            </linearGradient>
            <clipPath id={id + "in"}>
              <motion.rect
                y="0"
                x="0"
                height={height}
                initial={{ width: still ? w : 0 }}
                animate={{ width: w }}
                transition={{ duration: 0.8, delay: 0.15, ease: [0.32, 0.72, 0, 1] }}
              />
            </clipPath>
          </defs>
          <g clipPath={`url(#${id}in)`}>
            {coin ? (
              [
                [rim, 15],
                ["#fff", 11],
                [ink, 5.5],
              ].map(([c, wide]) => (
                <path
                  key={c}
                  d={path}
                  fill="none"
                  stroke={c}
                  strokeWidth={wide}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))
            ) : (
              <>
                <path d={`${path}L${w} ${Y(sums[n])}L${w} ${height}L0 ${height}Z`} fill={`url(#${id}f)`} />
                <path
                  d={path}
                  fill="none"
                  stroke={ink}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={on ? 0.35 : 1}
                  style={{ transition: "opacity .15s" }}
                />
              </>
            )}
            {coin && (
              <>
                <circle cx={end} cy={Y(sums[n])} r="23" fill={rim} />
                <circle cx={end} cy={Y(sums[n])} r="21" fill="#fff" />
                <clipPath id={id + "c"}>
                  <circle cx={end} cy={Y(sums[n])} r="18" />
                </clipPath>
                <image href={coin} x={end - 18} y={Y(sums[n]) - 18} width="36" height="36" clipPath={`url(#${id}c)`} />
              </>
            )}
            {on === null && !coin && (
              <>
                <circle cx={end} cy={Y(sums[n])} r="10" fill={ink} opacity=".16" />
                <circle cx={end} cy={Y(sums[n])} r="4.5" fill={ink} />
              </>
            )}
          </g>
          {on !== null && coin && (
            <circle cx={X(on) + ease} cy={Y(sums[on])} r="8" fill={rim} stroke="#fff" strokeWidth="3.5" />
          )}
          {on !== null && !coin && (
            <>
              <clipPath id={id + "on"}>
                <rect x="0" y="0" height={height} width={X(on) + ease} />
              </clipPath>
              <path
                d={path}
                clipPath={`url(#${id}on)`}
                fill="none"
                stroke={ink}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx={X(on) + ease} cy={Y(sums[on])} r="6" fill={ink} stroke="#fff" strokeWidth="3" />
            </>
          )}
        </svg>
      )}
    </div>
  );
}
