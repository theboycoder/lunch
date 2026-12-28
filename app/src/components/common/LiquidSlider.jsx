import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { TEXT, CARD3 } from "../../constants/theme";

// An ink knob that stays under your finger while you drag, then glides to the nearest stop when you let go. No bounce.
const R = 11,
  Y = 17; // knob radius, track centre
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** value and step are percent. The caller rounds to its own stops; step is the gap between them, for the arrow keys. */
export default function LiquidSlider({ value, onChange, label, step = 1, tone = TEXT }) {
  const reduce = useReducedMotion();
  const box = useRef(null),
    fill = useRef(null),
    knob = useRef(null),
    face = useRef(null);
  const st = useRef({ kx: null, kv: 0, grow: 0, drawn: "" });
  const held = useRef(null); // while a finger is down: where it is, in percent
  const val = useRef(value);
  val.current = value;
  const [ring, setRing] = useState(false);

  useEffect(() => {
    let raf,
      last = performance.now();
    const frame = now => {
      raf = requestAnimationFrame(frame);
      const S = st.current,
        el = box.current;
      if (!el) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = el.clientWidth,
        down = held.current != null;
      const tx = R + (w - 2 * R) * clamp((held.current ?? val.current) / 100);
      // Tight on the finger, slower when gliding to a stop; the damping is what keeps either from overshooting.
      const k = down ? 2400 : 220,
        c = 2 * Math.sqrt(k);
      if (S.kx == null || reduce) {
        S.kx = tx;
        S.kv = 0;
      } else
        for (let s = 0; s < dt; s += 1 / 240) {
          S.kv += (k * (tx - S.kx) - c * S.kv) / 240;
          S.kx += S.kv / 240;
        }
      S.grow += ((down ? 1 : 0) - S.grow) * (reduce ? 1 : 1 - Math.exp(-dt * 16));
      const sq = 1 + clamp(Math.abs(S.kv) / 3000, 0, 0.14),
        rad = R + S.grow * 1.5,
        shape = [S.kx.toFixed(1), sq.toFixed(3), rad.toFixed(2), w].join();
      if (shape === S.drawn) return; // at rest: nothing to draw
      S.drawn = shape;
      fill.current.style.transform = `translateX(${S.kx - w}px)`;
      for (const [node, size] of [
        [knob.current, rad],
        [face.current, rad - 4],
      ]) {
        node.setAttribute("cx", S.kx);
        node.setAttribute("rx", size * sq);
        node.setAttribute("ry", size / sq);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);

  return (
    <div ref={box} style={{ position: "relative", height: 34 }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: Y - 3,
          height: 6,
          borderRadius: 3,
          background: CARD3,
          overflow: "hidden",
        }}
      >
        <div ref={fill} style={{ height: "100%", width: "100%", transform: "translateX(-100%)", background: tone }} />
      </div>
      <svg
        aria-hidden
        width="100%"
        height="34"
        style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none" }}
      >
        <ellipse ref={knob} cy={Y} rx={R} ry={R} fill={tone} />
        <ellipse ref={face} cy={Y} rx={R - 4} ry={R - 4} fill="#fff" />
      </svg>
      {ring && (
        <div
          style={{
            position: "absolute",
            inset: -4,
            borderRadius: 12,
            boxShadow: "0 0 0 2px rgba(10,10,11,0.18)",
            pointerEvents: "none",
          }}
        />
      )}
      <input
        type="range"
        min={0}
        max={100}
        step="any"
        aria-label={label}
        value={value}
        className="liquid-range"
        onChange={e => {
          if (held.current != null) held.current = +e.target.value;
          onChange(+e.target.value);
        }}
        onPointerDown={() => {
          held.current = val.current;
          const up = () => {
            held.current = null;
            removeEventListener("pointerup", up);
            removeEventListener("pointercancel", up);
          };
          addEventListener("pointerup", up);
          addEventListener("pointercancel", up);
        }}
        onKeyDown={e => {
          const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
          if (d) {
            e.preventDefault();
            onChange(clamp(value + d * step, 0, 100));
          }
        }}
        onFocus={e => setRing(e.target.matches(":focus-visible"))}
        onBlur={() => setRing(false)}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          margin: 0,
          opacity: 0,
          cursor: "grab",
          touchAction: "pan-y",
        }}
      />
    </div>
  );
}
