import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { TEXT, CARD3 } from "../../constants/theme";

// From the Stellar Wrapped liquid slider: an ink knob that glides on a spring and squashes with its speed.
const R = 11, Y = 17; // knob radius, track centre
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export default function LiquidSlider({ value, onChange, label }) {
  const reduce = useReducedMotion();
  const box = useRef(null), fill = useRef(null), knob = useRef(null), face = useRef(null);
  const st = useRef({ kx: null, kv: 0 });
  const val = useRef(value); val.current = value;
  const [ring, setRing] = useState(false);

  useEffect(() => {
    let raf, last = performance.now();
    const frame = now => {
      raf = requestAnimationFrame(frame);
      const S = st.current, el = box.current; if (!el) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const tx = R + (el.clientWidth - 2 * R) * clamp(val.current / 100);
      if (S.kx == null || reduce) { S.kx = tx; S.kv = 0; }
      else for (let s = 0; s < dt; s += 1 / 240) { const a = 700 * (tx - S.kx) - 34 * S.kv; S.kv += a / 240; S.kx += S.kv / 240; }
      const sq = clamp(Math.abs(S.kv) / 900, 0, 0.38);
      fill.current.style.width = S.kx + "px";
      knob.current.setAttribute("cx", S.kx); knob.current.setAttribute("rx", R * (1 + sq)); knob.current.setAttribute("ry", R / (1 + sq));
      face.current.setAttribute("cx", S.kx); face.current.setAttribute("rx", (R - 4) * (1 + sq)); face.current.setAttribute("ry", (R - 4) / (1 + sq));
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);

  return (
    <div ref={box} style={{ position: "relative", height: 34 }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: Y - 3, height: 6, borderRadius: 3, background: CARD3, overflow: "hidden" }}>
        <div ref={fill} style={{ height: "100%", width: 0, background: TEXT }} />
      </div>
      <svg aria-hidden width="100%" height="34" style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none" }}>
        <ellipse ref={knob} cy={Y} rx={R} ry={R} fill={TEXT} />
        <ellipse ref={face} cy={Y} rx={R - 4} ry={R - 4} fill="#fff" />
      </svg>
      {ring && <div style={{ position: "absolute", inset: -4, borderRadius: 12, boxShadow: "0 0 0 2px rgba(10,10,11,0.18)", pointerEvents: "none" }} />}
      <input type="range" min={0} max={100} step="any" aria-label={label} value={value} className="liquid-range"
        onChange={e => onChange(+e.target.value)}
        onFocus={e => setRing(e.target.matches(":focus-visible"))} onBlur={() => setRing(false)}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", margin: 0, opacity: 0, cursor: "grab" }} />
    </div>
  );
}
