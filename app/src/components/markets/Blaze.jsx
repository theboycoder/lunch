import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import { useAsleep } from "../common/Party";

// Big flames like an old game's: four rows of tongues in flat colors, in squares, eleven pictures a second.
// [how tall next to the tallest, px between tongues, half a tongue's width in px, how fast it licks]
const ROWS = [
    [1, 92, 62, 2.6],
    [0.74, 74, 50, 3.3],
    [0.5, 60, 42, 4.1],
    [0.29, 48, 34, 5],
  ],
  CELL = 4;
const DIM = ["#46150a", "#641c09", "#852709", "#ab3b0e"] /* a game can be read on these */,
  BRIGHT = ["#7d1f0a", "#cf430c", "#ff8a1f", "#ffd84a"];

/** Goes behind what's in something with position: relative and isolation: isolate. high: how far up it burns, 0 to 1; it climbs and drops there by itself. bright: where nothing has to be read on it. */
export default function Blaze({ high = 0.6, bright }) {
  const ref = useAsleep(),
    calm = useReducedMotion(),
    to = useRef(high);
  to.current = high;
  useEffect(() => {
    const el = ref.current,
      ctx = el.getContext("2d");
    let at = to.current,
      raf = 0,
      last = 0,
      now = 3;
    const draw = () => {
      const w = el.width,
        h = el.height,
        fit = CELL / Math.min(1, Math.max(0.36, (h * CELL) / 520));
      /* squares to a px of the sizes above: smaller flames in a small place */ ctx.clearRect(0, 0, w, h);
      ROWS.forEach(([tall, gap, half, fast], r) => {
        ctx.fillStyle = (bright ? BRIGHT : DIM)[r];
        for (let i = 0; i <= (w * fit) / gap + 1; i++) {
          const odd = Math.sin(i * 12.9 + r * 7.3),
            top = h * at * tall * (0.74 + 0.16 * odd + 0.1 * Math.sin(now * fast * 0.55 + i * 2.1 + r)),
            x = ((i - 0.3 + odd * 0.22) * gap) / fit;
          for (let y = 0; y < top; y++) {
            const t = y / top,
              wide = (half / fit) * (t < 0.3 ? 1 : ((1 - t) / 0.7) ** 0.8),
              lean = Math.sin(now * fast - t * 4.4 + i * 1.7) * t * t * (half / fit) * 0.75;
            ctx.fillRect(Math.round(x + lean - wide), h - 1 - y, Math.max(1, Math.round(wide * 2)), 1);
          }
        }
      });
    };
    const o = new ResizeObserver(() => {
      el.width = Math.max(2, Math.ceil(el.clientWidth / CELL));
      el.height = Math.max(2, Math.ceil(el.clientHeight / CELL));
      draw();
    });
    o.observe(el);
    const run = t => {
      raf = requestAnimationFrame(run);
      if (t - last < 90 || el.hasAttribute("data-asleep")) return;
      last = t;
      now += 0.09;
      at += (to.current - at) * 0.12;
      draw();
    };
    if (!calm) raf = requestAnimationFrame(run);
    return () => {
      o.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [calm]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: -1, imageRendering: "pixelated" }}
    />
  );
}
