import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { BRAND, SF, TEXT } from "../../constants/theme";
import { ASSET_LOGO, XLM_LOGO } from "../../constants/config";
import Sticker from "../common/Sticker";
import Tag from "../common/Tag";
import Orb from "../common/Orb";

// How it works, one small world a page: Bitcoin rolls over the hills of its own chart, XLM climbs away from its red line, and the sun goes down on an agent that keeps playing.
// Each plays when its page is in front and then idles where it ended.
const EASE = "cubic-bezier(.32,.72,0,1)",
  POP = "cubic-bezier(.3,1.5,.5,1)",
  MINT = "#8df0ae",
  PINK = "#ffb3a9",
  PALE = "#b9cbc0";
const clamp = x => Math.min(1, Math.max(0, x)),
  soft = x => {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  };
const dice = n => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1; // the same scatter every time
/** How high a run of hills is at x. points: [x, height], in order. */
const over = (points, x) => {
  const k = Math.max(
      1,
      points.findIndex(p => p[0] >= x),
    ),
    [[a, u], [b, v]] = [points[k - 1], points[k]];
  return u + (v - u) * soft((x - a) / (b - a));
};

/** Draws a world on every frame while its page is in front. marks: the seconds each step comes at. end: how it looks to someone who wants no motion. frame({ ctx, w, h, t }). Gives back the step it's on. */
function useWorld(box, cvs, on, marks, end, frame) {
  const still = useReducedMotion(),
    [step, setStep] = useState(0),
    draw = useRef(frame),
    was = useRef(0);
  draw.current = frame;
  const show = t => {
    was.current = t;
    const w = box.current?.clientWidth,
      h = box.current?.clientHeight,
      el = cvs?.current;
    if (!w) return;
    let ctx = null;
    if (el) {
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      ctx = el.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
    }
    draw.current({ ctx, w, h, t });
    setStep(marks.filter(m => t >= m).length);
  };
  useEffect(() => {
    if (still) return show(end);
    if (!on) {
      const t = setTimeout(() => show(0), 420);
      return () => clearTimeout(t);
    } // back to the start once it's off the screen
    let t = -0.3,
      last = performance.now(),
      id = requestAnimationFrame(function tick(now) {
        t += Math.min(0.05, (now - last) / 1000);
        last = now;
        show(Math.max(0, t));
        id = requestAnimationFrame(tick);
      });
    return () => cancelAnimationFrame(id);
  }, [on, still]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const o = new ResizeObserver(() => show(was.current));
    o.observe(box.current);
    return () => o.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return step;
}
const put = (ref, x, y, more = "") => {
  if (ref.current) ref.current.style.transform = `translate(${x}px,${y}px) ${more}`;
};
const full = { position: "absolute", inset: 0, width: "100%", height: "100%" },
  corner = { position: "absolute", left: 0, top: 0 };
/** One page's world. side: the outer side of the first or last page, painted a little further so a drag never shows what's behind. */
const World = ({ box, sky, side, children }) => (
  <div ref={box} aria-hidden="true" style={{ position: "relative", height: "100%", fontFamily: SF }}>
    <div
      style={{ position: "absolute", inset: 0, [side]: side && -80, background: sky, transition: "background .7s" }}
    />
    {children}
  </div>
);
/** What it made, popping up over the coin. */
const Made = ({ at, on, children }) => (
  <span ref={at} style={corner}>
    <span
      style={{
        display: "block",
        width: "max-content",
        transform: `translate(-50%,-100%) scale(${on ? 1 : 0})`,
        transformOrigin: "50% 100%",
        transition: on ? `transform .4s ${POP}` : "none",
      }}
    >
      <Tag big>{children}</Tag>
    </span>
  </span>
);
/** The two sides to pick from. The one you tap stays green. */
const Pick = ({ lines, lead, step, tag, ball, day }) => (
  <span style={{ position: "absolute", left: 10, top: 8, animation: step === 1 ? `tapped .34s ${EASE}` : "none" }}>
    <Sticker
      day={day}
      lines={lines}
      fat={12}
      lead={lead}
      width={Math.round(Math.min(240, Math.max(188, innerHeight * 0.29)))}
      inks={[BRAND, step ? PALE : BRAND]}
      tag={tag}
      off={!step}
      ball={ball}
    />
  </span>
);
const face = src => size => (
  <img src={src} alt="" width={size} height={size} style={{ display: "block", borderRadius: "50%" }} />
);

/* ---------- Bitcoin: hills ---------- */
const HILLS = [
  [-0.7, 0.4],
  [-0.4, -0.1],
  [-0.17, 0.34],
  [0, 0.04],
  [0.15, 0.36],
  [0.29, 0],
  [0.4, 0.16],
  [0.58, -0.86],
  [0.77, 0.2],
  [0.93, 1],
  [1, 1.04],
  [1.16, 0.8],
  [1.4, 1.16],
  [1.9, 0.4],
]; // 0 is the price to beat
const ROLL = 4.4,
  TAPPED = 0.4,
  far = t => 1 - (1 - clamp(t / ROLL)) ** 1.5,
  when = k => ROLL * (1 - (1 - k) ** (1 / 1.5)),
  R = 21;
export function Hills({ on }) {
  const box = useRef(null),
    cvs = useRef(null),
    coin = useRef(null),
    made = useRef(null),
    arc = useRef({});
  const step = useWorld(
    box,
    cvs,
    on,
    [when(TAPPED), when(0.46), when(0.745), ROLL + 0.1],
    ROLL + 1,
    ({ ctx, w, h, t }) => {
      const L = w * 2.3,
        tall = h * 0.2,
        zero = h * 0.73,
        k = far(t),
        sx = w * (0.24 + 0.5 * soft(k)),
        cam = k * L - sx,
        y = x => zero - over(HILLS, (x + cam) / L) * tall;
      const fill = (f, ink) => {
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 6; x += 6) ctx.lineTo(x, f(x));
        ctx.lineTo(w, h);
        ctx.fill();
      };
      for (const [x0, y0, size, drift] of [
        [0.62, 0.17, 1, 5],
        [0.2, 0.44, 0.7, 3.4],
        [1.1, 0.36, 0.8, 4],
      ]) {
        // clouds
        const x = ((((x0 * w + t * drift - cam * 0.07) % (w + 140)) + w + 140) % (w + 140)) - 70,
          cy = y0 * h;
        ctx.fillStyle = "rgba(255,255,255,.8)";
        ctx.beginPath();
        ctx.roundRect(x - 34 * size, cy, 68 * size, 20 * size, 10 * size);
        ctx.arc(x - 8 * size, cy + 3 * size, 13 * size, 0, 7);
        ctx.arc(x + 12 * size, cy + 6 * size, 9 * size, 0, 7);
        ctx.fill();
      }
      fill(
        x => h * 0.6 + 16 * Math.sin((x + cam * 0.2) / 64) + 7 * Math.sin((x + cam * 0.2) / 27),
        "rgba(36,92,60,.13)",
      );
      const mid = x => h * 0.69 + 13 * Math.sin((x + cam * 0.45) / 52 + 1),
        first = Math.floor((cam * 0.45) / 54); // candles stand on the middle hills like trees
      for (let i = first - 1; i < first + w / 54 + 2; i++) {
        const seed = dice(i),
          x = i * 54 + seed * 22 - cam * 0.45,
          base = mid(x) + 4,
          tree = 16 + seed * 24;
        ctx.fillStyle = seed > 0.36 ? "#5fbf83" : "#f0978b";
        ctx.fillRect(x - 1, base - tree - 9, 2, tree + 9);
        ctx.beginPath();
        ctx.roundRect(x - 5.5, base - tree, 11, tree - 5, 3);
        ctx.fill();
      }
      fill(mid, "#8fcda6");
      fill(y, BRAND);
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round"; // the way it came: white before the tap, then green over the price to beat and pink under it
      const track = (from, to, ink, clip) => {
        if (to <= from) return;
        ctx.save();
        if (clip) {
          ctx.beginPath();
          ctx.rect(0, clip > 0 ? 0 : zero, w, clip > 0 ? zero : h);
          ctx.clip();
        }
        ctx.strokeStyle = ink;
        ctx.beginPath();
        for (let x = from; x < to; x += 4) ctx.lineTo(x, y(x));
        ctx.lineTo(to, y(to));
        ctx.stroke();
        ctx.restore();
      };
      const tap = TAPPED * L - cam;
      track(-8, Math.min(sx, tap), "#fff");
      track(Math.max(-8, tap), sx, MINT, 1);
      track(Math.max(-8, tap), sx, PINK, -1);
      ctx.lineWidth = 2;
      ctx.setLineDash([0.1, 7]);
      ctx.strokeStyle = "rgba(255,255,255,.75)";
      ctx.beginPath();
      ctx.moveTo(0, zero);
      ctx.lineTo(w, zero);
      ctx.stroke();
      ctx.globalCompositeOperation = "destination-over";
      ctx.strokeStyle = BRAND;
      ctx.stroke();
      ctx.globalCompositeOperation = "source-over";
      ctx.setLineDash([]);
      // The coin sits on the slope and turns by as much ground as it has covered. When it's over it hops.
      if (arc.current.w !== w) {
        let s = 0;
        const at = [0];
        for (let i = 1; i <= 300; i++) {
          s += Math.hypot(L / 300, (over(HILLS, i / 300) - over(HILLS, (i - 1) / 300)) * tall);
          at.push(s);
        }
        arc.current = { w, at };
      }
      const lean = (y(sx + 2) - y(sx - 2)) / 4,
        n = Math.hypot(1, lean),
        hop = t > ROLL ? Math.max(0, Math.sin(((t - ROLL) / 0.5) * Math.PI)) * 30 * (t < ROLL + 0.5) : 0,
        cx = sx + (lean / n) * R,
        cy = y(sx) - R / n - 2 - hop,
        f = k * 300,
        i = Math.min(299, Math.floor(f)),
        rolled = arc.current.at[i] + (arc.current.at[i + 1] - arc.current.at[i]) * (f - i);
      put(
        coin,
        cx - R,
        cy - R,
        `rotate(${rolled / R + (t > ROLL ? soft((t - ROLL) / 0.5) * Math.PI * 2 : 0) - arc.current.at[300] / R}rad)`,
      );
      put(made, cx, y(sx) - 2 * R - 12);
    },
  );
  return (
    <World box={box} side="left" sky={step === 2 ? "#ffdfd9" : step ? "#cff3dc" : "#dff0e6"}>
      <canvas ref={cvs} style={full} />
      <Pick day lines={["up", "down"]} lead={66} step={step} />
      <img ref={coin} src={ASSET_LOGO} alt="" width={2 * R} height={2 * R} style={{ ...corner, borderRadius: "50%" }} />
      <span
        style={{
          position: "absolute",
          right: 14,
          top: "73%",
          marginTop: 8,
          fontSize: 13,
          fontWeight: 650,
          color: "#fff",
        }}
      >
        Price to beat
      </span>
      <Made at={made} on={step > 3}>
        +$4.80
      </Made>
    </World>
  );
}

/* ---------- XLM: the climb ---------- */
const BUY = 1.1,
  LOW = 2.1,
  UP = 4.5,
  START = 96,
  STARS = Array.from({ length: 34 }, (_, i) => [dice(i + 1), dice(i + 101), 0.25 + dice(i + 201) * 0.75]);
const high = t =>
    t < BUY
      ? START
      : t < LOW
        ? START - 70 * soft((t - BUY) / (LOW - BUY))
        : START - 70 + 1500 * soft((t - LOW) / (UP - LOW)) ** 1.25 + Math.max(0, t - UP + 0.6) * 26,
  slow = a => START + (a - START) / 5; // the same moves at 1x
export function Climb({ on }) {
  const box = useRef(null),
    cvs = useRef(null),
    big = useRef(null),
    small = useRef(null),
    made = useRef(null);
  const step = useWorld(box, cvs, on, [BUY, BUY + 0.35, LOW + 0.5, UP], UP + 0.4, ({ ctx, w, h, t }) => {
    const line = h * 0.87,
      top = h * 0.5,
      rise = t => Math.max(0, high(t) - (line - top)),
      now = rise(t),
      speed = (now - rise(t - 0.03)) / 0.03,
      a = high(t),
      b = slow(a),
      y = v => line - v + now;
    ctx.lineCap = "round"; // stars, drawn out into streaks by the speed
    for (const [x, y0, near] of STARS) {
      const sy = ((y0 * (h + 80) + now * near * 0.9) % (h + 80)) - 40,
        len = Math.min(90, speed * near * 0.06);
      ctx.strokeStyle = `rgba(200,245,215,${0.18 + near * 0.5})`;
      ctx.lineWidth = 1.2 + near * 1.8;
      ctx.beginPath();
      ctx.moveTo(x * w, sy);
      ctx.lineTo(x * w, sy - len - 0.1);
      ctx.stroke();
    }
    if (y(0) < h + 30) {
      ctx.fillStyle = "rgba(255,120,105,.2)";
      ctx.fillRect(-1, y(0), w + 2, h);
      ctx.strokeStyle = PINK;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([0.1, 7]);
      ctx.beginPath();
      ctx.moveTo(0, y(0));
      ctx.lineTo(w, y(0));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = PINK;
      ctx.font = "650 13px Intern, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Liquidation", 18, y(0) + 21);
    }
    const lane = (x0, v, wide, ink) => {
      const x = p => x0 + Math.sin((p - START) / 58) * 11,
        from = Math.max(START, v - h),
        good = v >= START;
      ctx.strokeStyle = good ? ink : PINK;
      ctx.lineWidth = wide;
      ctx.beginPath();
      if (good) for (let p = from; p < v; p += 6) ctx.lineTo(x(p), y(p));
      else {
        ctx.moveTo(x(START), y(START));
        ctx.lineTo(x(v), y(v));
      }
      if (t > BUY) ctx.stroke();
      return [x(v), y(v)];
    };
    const [sx, sy] = lane(w * 0.6, b, 4, "rgba(141,240,174,.45)"),
      [bx, by] = lane(w * 0.81, a, 7, MINT),
      bob = t < BUY || t > UP ? Math.sin(t * 2.4) * 3 : 0;
    put(small, sx - 14, sy - 14 + bob);
    put(big, bx - 23, by - 23 + bob, `rotate(${Math.cos((a - START) / 58) * 7}deg)`);
    put(made, bx, by - 36);
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,.6)";
    ctx.font = "700 13px Intern, sans-serif";
    ctx.fillText("1x", sx - 27, sy + 5 + bob);
    ctx.fillStyle = "#fff";
    ctx.font = "800 17px Intern, sans-serif";
    ctx.fillText("5x", bx - 39, by + 6 + bob);
  });
  return (
    <World box={box} sky={step === 2 ? "#40252a" : "#16402a"}>
      <canvas ref={cvs} style={full} />
      <Pick lines={["long", "short"]} lead={62} step={step} />
      <span ref={small} style={{ ...corner, opacity: 0.6 }}>
        {face(XLM_LOGO)(28)}
      </span>
      <span ref={big} style={{ ...corner, borderRadius: "50%", boxShadow: "0 0 0 3px #fff" }}>
        {face(XLM_LOGO)(46)}
      </span>
      <Made at={made} on={step > 3}>
        +$6.00
      </Made>
    </World>
  );
}

/* ---------- An agent: a day goes by ---------- */
const ROUNDS = [1, 0, 1, 1, 0],
  TOLD = 0.5,
  ROUND = [1.5, 2.1, 2.7, 3.3, 3.9]; // wins and losses both: nobody's agent only wins
export function Day({ on }) {
  const box = useRef(null),
    sun = useRef(null),
    moon = useRef(null);
  const step = useWorld(box, null, on, [TOLD, ...ROUND], 5, ({ w, h, t }) => {
    const sky = (ref, k, size, wide, tall) => {
      const a = Math.PI * (1.04 - k * 1.08);
      put(ref, w / 2 + Math.cos(a) * w * wide - size / 2, h * 0.94 - Math.sin(a) * h * tall - size / 2);
    };
    sky(sun, 0.2 + 0.86 * soft((t - 0.3) / 2.7), 58, 0.44, 0.8);
    sky(moon, -0.06 + 0.34 * soft((t - 2.6) / 2) + Math.min(0.05, Math.max(0, t - 4.6) * 0.004), 44, 0.51, 1.08);
  });
  const night = step > 4,
    dusk = step > 2 && !night,
    played = Math.max(0, step - 1);
  return (
    <World box={box} side="right" sky={night ? "#1c2f52" : dusk ? "#ffd3b8" : "#cfe8fb"}>
      <div style={{ ...full, overflow: "hidden" }}>
        {[
          [14, 16, 4],
          [31, 9, 3],
          [47, 20, 3],
          [66, 12, 4],
          [80, 30, 3],
          [91, 52, 4],
          [8, 44, 3],
          [24, 34, 3],
        ].map(([x, y, s], i) => (
          <i
            key={i}
            style={{
              position: "absolute",
              left: x + "%",
              top: y + "%",
              width: s,
              height: s,
              borderRadius: "50%",
              background: "#fff",
              transform: `scale(${night ? 1 : 0})`,
              transition: `transform .5s ${POP} ${night ? i * 0.06 : 0}s`,
            }}
          />
        ))}
        <i
          ref={sun}
          style={{
            ...corner,
            width: 58,
            height: 58,
            borderRadius: "50%",
            background: dusk || night ? "#ff9a6b" : "#ffd45e",
            transition: "background .7s",
          }}
        />
        <i
          ref={moon}
          style={{
            ...corner,
            width: 44,
            height: 44,
            borderRadius: "50%",
            background: "#f4efdc",
            boxShadow: "inset -9px -5px 0 #dcd5bb",
          }}
        />
        <svg
          viewBox="0 0 400 90"
          preserveAspectRatio="none"
          style={{ position: "absolute", left: 0, bottom: 0, width: "100%", height: "30%" }}
        >
          <path
            d="M0 40Q70 4 160 30T330 26T400 34V90H0z"
            fill={night ? "#263d66" : dusk ? "#f1b596" : "#a9d3ee"}
            style={{ transition: "fill .7s" }}
          />
        </svg>
      </div>
      <div style={{ position: "absolute", left: "50%", top: "53%", width: 0, height: 0 }}>
        {played > 0 && (
          <i key={played} className="ripple" style={{ borderColor: ROUNDS[played - 1] ? "#5fbf83" : "#f0978b" }} />
        )}
        {ROUNDS.map((won, i) => {
          const a = Math.PI * (0.9 - i * 0.2),
            here = played > i;
          return (
            <span
              key={i}
              style={{
                position: "absolute",
                left: -17,
                top: -17,
                width: 34,
                height: 34,
                borderRadius: "50%",
                display: "grid",
                placeItems: "center",
                background: won ? MINT : PINK,
                transform: here
                  ? `translate(${Math.round(Math.cos(a) * 124)}px,${Math.round(-Math.sin(a) * 104)}px)`
                  : "scale(.2)",
                transition: here ? `transform .55s ${POP}` : "none",
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke={won ? BRAND : "#8a1c12"}
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={won ? "M3 8.5l3.3 3.3L13 4.8" : "M4 4l8 8M12 4l-8 8"} />
              </svg>
            </span>
          );
        })}
        <span style={{ position: "absolute", left: -52, top: -52 }}>
          <Orb hue={255} size={104} pace={step > 0 ? "busy" : "on"} />
        </span>
      </div>
      <span
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 16,
          display: "grid",
          placeItems: "center",
          overflow: "hidden",
          height: 48,
        }}
      >
        <span
          style={{
            padding: "0 20px",
            height: 44,
            borderRadius: 999,
            background: "#fff",
            color: TEXT,
            display: "grid",
            placeItems: "center",
            fontSize: 16,
            fontWeight: 600,
            whiteSpace: "nowrap",
            transform: step ? "none" : "translateY(60px)",
            transition: `transform .5s ${EASE}`,
          }}
        >
          Back whoever's ahead
        </span>
      </span>
    </World>
  );
}
