import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { BRAND, CARD2, DIM, SF, TEXT } from "../../constants/theme";
import LineTag from "../charts/LineTag";
import { apart, nameLine, roomFor, scaleOf } from "../charts/levels";
import { at as usd } from "./Ticket";

const GUT = 72,
  TOP = 18,
  MIN = 60_000; // the price column, room above, the clock's row
export const SIZES = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1D": 1440 * MIN };
const MS = { ...SIZES, "10s": MIN / 6, "30s": MIN / 2, "6h": 360 * MIN };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Zenex's candles, with the one being made right now moving with the live price.
function barsOf(candles, ms, price) {
  const out = candles.map(([t, o, h, l, c]) => ({ t, o, h, l, c })),
    k = Math.floor(Date.now() / ms) * ms,
    b = out.at(-1);
  if (b?.t === k) {
    b.h = Math.max(b.h, price);
    b.l = Math.min(b.l, price);
    b.c = price;
    b.live = true;
  } else if (b) out.push({ t: k, o: b.c, h: Math.max(b.c, price), l: Math.min(b.c, price), c: price, live: true });
  return out;
}
const clock = (t, ms) =>
  new Date(t).toLocaleString(
    "en-US",
    ms < 60 * MIN
      ? { hour: "numeric", minute: "2-digit" }
      : ms < 240 * MIN
        ? { weekday: "short", hour: "numeric" }
        : { month: "short", day: "numeric" },
  );

/** XLM as candles, the last one moving with the live price. Drag to look back. candles: { every, bars }. levels: a trade's lines, each { key, at, label, value, tone,
 *  quiet?, far?, onMove? }; one with onMove can be dragged. onHover: the time and price under a finger, or null. short: no clock, for a small one.
 *  name, fmt: another coin, and how its price is written. fit: show exactly this many. line: a line through the closes. scale: prices down the side. */
export default function PriceChart({
  candles,
  price,
  levels,
  onHover,
  short,
  name = "XLM",
  fmt = usd,
  fit,
  line,
  scale,
}) {
  const cvs = useRef(null),
    tags = useRef({}),
    chart = useRef({ ys: {} }),
    still = useReducedMotion(),
    aim = useRef({}),
    [grab, setGrab] = useState(null);
  aim.current = { candles, price, levels, still, onHover, grab, short, fmt, fit, line, scale };

  useEffect(() => {
    const el = cvs.current,
      ctx = el.getContext("2d"),
      s = {
        lo: null,
        hi: null,
        p: null,
        show: 0,
        span: null,
        hx: null,
        back: 0,
        pitch: 1,
        room: 0,
        low: null,
        high: 0,
        ys: {},
      };
    let raf,
      last = 0;
    const frame = now => {
      raf = requestAnimationFrame(frame);
      const q = aim.current,
        W = el.clientWidth,
        H = el.clientHeight,
        FOOT = q.short ? 8 : 26,
        dpr = window.devicePixelRatio || 1,
        dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      if (!W || !H) return;
      if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) {
        el.width = Math.round(W * dpr);
        el.height = Math.round(H * dpr);
      }
      const pale = "#9a9aa4",
        up = "#35a866",
        down = "#e5574d";
      const ease = rate => (q.still ? 1 : 1 - Math.exp(-dt * rate)),
        right = W - GUT,
        nowX = right - 10;
      const ms = MS[q.candles.every],
        kind = ms + "" + q.fit + q.line;
      if (s.span !== kind) {
        s.span = kind;
        s.show = 0;
        s.lo = null;
        s.back = 0;
      }
      s.show += (1 - s.show) * ease(9);
      s.p = s.p === null ? q.price : s.p + (q.price - s.p) * ease(4.35);

      // What's drawn, and how much of the price it needs to show.
      const all = barsOf(q.candles.bars, ms, q.price),
        fit = q.fit ?? Math.floor(nowX / (W < 480 ? 11.5 : 14));
      s.room = Math.max(0, all.length - fit);
      s.back = Math.min(s.back, s.room);
      const upto = all.length - Math.round(s.back),
        bars = all.slice(Math.max(0, upto - fit), upto);
      if (!bars.length) return;
      let lo = Math.min(...bars.map(b => b.l)),
        hi = Math.max(...bars.map(b => b.h));
      const least = q.price * 0.0015;
      if (hi - lo < least) {
        const m = (hi + lo) / 2;
        lo = m - least / 2;
        hi = m + least / 2;
      }
      const reach = (hi - lo) * 1.1,
        [a, b] = [lo, hi];
      const out = q.levels.find(l => l.key === "out"); // where it's liquidated always has its line: too far off for this scale, it gets a strip of its own
      for (const l of q.levels)
        if (l.key !== "win" && l.key !== "stop" && l.at > a - reach && l.at < b + reach) {
          lo = Math.min(lo, l.at);
          hi = Math.max(hi, l.at);
        }
      const pad = (hi - lo) * 0.11;
      lo -= pad;
      hi += pad;
      if (s.lo === null) {
        s.lo = lo;
        s.hi = hi;
      }
      s.lo += (lo - s.lo) * ease(9);
      s.hi += (hi - s.hi) * ease(9);
      const [above, below] = roomFor(
          q.levels,
          q.price,
          !out || (out.at >= lo && out.at <= hi) ? 0 : out.at < lo ? -1 : 1,
          H,
        ),
        first = s.low === null;
      if (first) s.low = 0;
      s.low += (below - s.low) * (first ? 1 : ease(8));
      s.high += (above - s.high) * (first ? 1 : ease(8));
      const top = TOP + s.high,
        end = H - FOOT - s.low,
        { Y, V } = scaleOf({
          lo: s.lo,
          hi: s.hi,
          top,
          end,
          up: s.high,
          down: s.low,
          price: q.price,
          out: out?.at,
          wide: q.levels.some(l => l.key === "stop"),
          far: q.levels.find(l => l.key === "win")?.far,
        });
      for (const k in s.ys) if (!q.levels.some(l => l.key === k)) delete s.ys[k];
      for (const l of q.levels) {
        const want = Y(l.at),
          was = s.ys[l.key];
        s.ys[l.key] = was === undefined || l.key === "in" || q.grab === l.key ? want : was + (want - was) * ease(14);
      }
      const place = l => s.ys[l.key];
      chart.current = { V, ys: s.ys };

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.textBaseline = "middle";
      ctx.lineJoin = ctx.lineCap = "round";
      const inside = y => clamp(y, TOP + 2, H - FOOT - 2);

      // One thin line each: dotted where it's gone or got in, solid for the ones you set.
      for (const l of q.levels) {
        if (l.quiet) continue;
        const y = place(l);
        ctx.strokeStyle = l.tone + (l.key === q.grab ? "" : "99");
        ctx.lineWidth = l.key === q.grab ? 2 : 1.2;
        ctx.setLineDash(l.key === "in" || l.key === "out" ? [1.5, 5] : []);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(right, y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.globalAlpha = s.show;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, right, H - FOOT + 2);
      ctx.clip();
      const pitch = (s.pitch = nowX / bars.length),
        body = Math.max(1.5, Math.min(14, pitch * 0.72)),
        X = i => (i + 0.5) * pitch,
        y = Y(s.p);
      if (q.line) {
        const ink = s.p >= bars[0].o ? up : down,
          wash = ctx.createLinearGradient(0, top, 0, end);
        wash.addColorStop(0, ink + "2e");
        wash.addColorStop(1, ink + "00");
        ctx.beginPath();
        bars.forEach((k, i) => ctx[i ? "lineTo" : "moveTo"](X(i), Y(k.live ? s.p : k.c)));
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.lineTo(X(bars.length - 1), H - FOOT);
        ctx.lineTo(X(0), H - FOOT);
        ctx.closePath();
        ctx.fillStyle = wash;
        ctx.fill();
      } else
        bars.forEach((k, i) => {
          const end = k.live ? s.p : k.c,
            x = X(i),
            y0 = Y(k.o),
            y1 = Y(end);
          ctx.strokeStyle = ctx.fillStyle = end >= k.o ? up : down;
          ctx.lineWidth = Math.min(2, body * 0.22 + 0.6);
          const tall = Math.max(4, Math.abs(y1 - y0));
          ctx.globalAlpha = s.show * 0.55;
          ctx.beginPath();
          ctx.moveTo(x, Y(k.h));
          ctx.lineTo(x, Y(k.l));
          ctx.stroke();
          ctx.globalAlpha = s.show;
          ctx.beginPath();
          ctx.roundRect(x - body / 2, (y0 + y1 - tall) / 2, body, tall, Math.min(3, tall / 2));
          ctx.fill();
        });
      let at = null; // the bar under the finger
      if (s.hx !== null) {
        const i = clamp(Math.floor(s.hx / pitch), 0, bars.length - 1);
        at = { x: X(i), y: Y(bars[i].c), t: bars[i].t, v: bars[i].c, h: bars[i].h, l: bars[i].l };
      }
      if (at) {
        ctx.strokeStyle = "rgba(0,0,0,.28)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(at.x, TOP - 6);
        ctx.lineTo(at.x, H - FOOT);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(at.x, at.y, 4, 0, 7);
        ctx.fillStyle = TEXT;
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      if ((at?.t ?? null) !== s.told) {
        s.told = at?.t ?? null;
        q.onHover?.(
          at && {
            t: at.t,
            v: at.v,
            h: at.h,
            l: at.l,
            when: ms < MIN ? new Date(at.t).toLocaleTimeString("en-US") : clock(at.t, ms),
          },
        );
      }

      if (!q.levels.length) {
        ctx.strokeStyle = "rgba(0,0,0,.22)";
        ctx.setLineDash([1.5, 5]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(right, y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = pale;
      ctx.font = `500 11.5px ${SF}`;
      const n = q.short ? 0 : W < 480 ? 3 : 5;
      for (let i = 0; i < n; i++) {
        const x = (nowX * (i + 0.5)) / n,
          k = bars[Math.floor(x / pitch)].t;
        ctx.textAlign = "center";
        ctx.fillText(clock(k, ms), x, H - 9);
      }
      if (q.scale) {
        // round prices down the side, clear of the tag
        const step = (raw => {
            const m = 10 ** Math.floor(Math.log10(raw));
            return [1, 2, 2.5, 5, 10].map(k => k * m).find(k => k >= raw);
          })((s.hi - s.lo) / 4),
          clear = inside(Y(s.p));
        ctx.textAlign = "center";
        for (let v = Math.ceil(s.lo / step) * step; v < s.hi; v += step) {
          const y = Y(v);
          if (y < TOP || y > H - FOOT - 4) continue;
          ctx.strokeStyle = "rgba(0,0,0,.045)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(right, y);
          ctx.stroke();
          if (Math.abs(y - clear) > 20) ctx.fillText(q.fmt(v).replace(/\.00$/, ""), right + 1 + GUT / 2, y);
        }
      }
      // The price now is the only tag. The lines say their own names; off the edge, they wait there with an arrow.
      const tag = inside(Y(s.p));
      ctx.beginPath();
      ctx.roundRect(right + 2, tag - 12, GUT - 2, 24, 12);
      ctx.fillStyle = BRAND;
      ctx.fill();
      ctx.fillStyle = "#fff";
      const says = q.fmt(q.price);
      ctx.font = `700 ${says.length > 9 ? 11 : 12}px ${SF}`;
      ctx.textAlign = "center";
      ctx.fillText(says, right + 1 + GUT / 2, tag + 0.5);
      const names = q.levels.filter(l => !l.quiet).map(l => ({ l, y: inside(place(l)), raw: place(l) }));
      apart(names, 24, TOP + 4, H - FOOT - 2);
      for (const m of names) {
        const d = tags.current[m.l.key];
        if (d) {
          d.style.transform = `translateY(${(m.y - 22).toFixed(1)}px)`;
          d.style.opacity = 1;
          continue;
        }
        const off = m.l.key !== "in" ? "" : m.l.at > s.hi && s.high < 1 ? "↑ " : m.l.at < s.lo && s.low < 1 ? "↓ " : "";
        nameLine(ctx, {
          x: 1,
          y: m.y - 7,
          label: m.l.label && off + m.l.label,
          price: usd(m.l.at),
          tone: m.l.tone,
          halo: "#fff",
          font: SF,
        });
      }
    };
    raf = requestAnimationFrame(frame);
    let held = null; // where a drag began
    const spot = e => clamp(e.clientX - el.getBoundingClientRect().left, 0, el.clientWidth - GUT),
      leave = () => {
        s.hx = null;
        held = null;
      };
    const press = e => {
      held = { x: e.clientX, back: s.back, moved: false };
      s.hx = spot(e);
      el.setPointerCapture(e.pointerId);
    };
    const move = e => {
      if (held && Math.abs(e.clientX - held.x) > 6) held.moved = true;
      if (held?.moved) {
        s.hx = null;
        s.back = clamp(held.back + (e.clientX - held.x) / s.pitch, 0, s.room);
      } else s.hx = spot(e);
    };
    for (const [n, f] of [
      ["pointermove", move],
      ["pointerdown", press],
      ["pointerleave", leave],
      [
        "pointerup",
        e => {
          held = null;
          if (e.pointerType !== "mouse") leave();
        },
      ],
      ["pointercancel", leave],
    ])
      el.addEventListener(n, f);
    return () => {
      cancelAnimationFrame(raf);
      aim.current.onHover?.(null);
    };
  }, []);

  return (
    <div style={{ position: "relative", height: "100%", userSelect: "none", WebkitUserSelect: "none" }}>
      <canvas
        ref={cvs}
        role="img"
        aria-label={`${name} ${line ? "line" : "candles"}, now ${fmt(price)}`}
        style={{ width: "100%", height: "100%", display: "block", touchAction: "pan-y", cursor: "crosshair" }}
      />
      {levels
        .filter(l => l.key === "win" || l.key === "stop")
        .map(l => (
          <LineTag
            key={l.key}
            line={l}
            chart={chart}
            grab={grab}
            onGrab={setGrab}
            fmt={usd}
            gut={GUT}
            put={d => {
              tags.current[l.key] = d;
            }}
          />
        ))}
    </div>
  );
}

/** How long each candle is. */
export const Sizes = ({ value, onChange }) => (
  <div role="group" aria-label="Candle size" style={{ display: "flex", flex: 1, maxWidth: 380 }}>
    {Object.keys(SIZES).map(k => (
      <button
        key={k}
        aria-pressed={k === value}
        onClick={() => onChange(k)}
        style={{
          flex: 1,
          minHeight: 44,
          padding: 0,
          border: "none",
          background: "none",
          color: k === value ? TEXT : DIM,
          fontFamily: SF,
          fontSize: 14,
          fontWeight: 650,
          cursor: "pointer",
        }}
      >
        <span
          style={{
            display: "inline-block",
            padding: "6px 9px",
            borderRadius: 9,
            background: k === value ? CARD2 : "none",
          }}
        >
          {k}
        </span>
      </button>
    ))}
  </div>
);
