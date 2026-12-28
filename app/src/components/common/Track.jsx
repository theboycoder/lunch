import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import { CARD3, GREEN, RED } from "../../constants/theme";

const MOST = 70; // points on the line: enough to follow it, few enough to stay smooth

/** A price against the price that decides it, on any canvas: `good` on the side that wins, `bad` on the other.
 *  line: [[ms, price], ...] from start to end. at: the deciding price. way: 1 when higher wins, -1 when lower does.
 *  k: how much of the line is drawn. Gives back where the line's tip is. */
export function drawTrack(
  ctx,
  { x, y, w, h },
  { line, start, end, at, way, k = 1, good = GREEN, bad = RED, rule = CARD3, width = 4, range: [low, high] },
) {
  const X = t => x + ((t - start) / (end - start)) * w,
    Y = v => y + width + ((high - v) / (high - low)) * (h - width * 2);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = rule;
  ctx.lineWidth = Math.max(1.5, width / 2);
  ctx.setLineDash([width / 2, width * 1.8]);
  ctx.beginPath();
  ctx.moveTo(x, Y(at));
  ctx.lineTo(x + w, Y(at));
  ctx.stroke();
  ctx.setLineDash([]);
  if (!line.length) {
    ctx.restore();
    return [x, Y(at)];
  }
  const every = Math.max(1, Math.ceil(line.length / MOST)),
    pts = line.filter((_, i) => i % every === 0 || i === line.length - 1).map(([t, v]) => [X(t), Y(v)]);
  const stop = pts[0][0] + (pts.at(-1)[0] - pts[0][0]) * k,
    shown = pts.filter(p => p[0] <= stop),
    next = pts[shown.length],
    last = shown.at(-1) ?? pts[0];
  if (next && next[0] > last[0]) {
    const f = (stop - last[0]) / (next[0] - last[0]);
    shown.push([stop, last[1] + (next[1] - last[1]) * f]);
  }
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(...shown[0]);
    for (let i = 1; i < shown.length - 1; i++)
      ctx.quadraticCurveTo(...shown[i], (shown[i][0] + shown[i + 1][0]) / 2, (shown[i][1] + shown[i + 1][1]) / 2);
    ctx.lineTo(...shown.at(-1));
  };
  for (const [top, ink] of [
    [true, way > 0 ? good : bad],
    [false, way > 0 ? bad : good],
  ]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - width * 2, top ? y - h : Y(at), w + width * 4, top ? Y(at) - y + h : h * 2);
    ctx.clip();
    trace();
    ctx.lineTo(shown.at(-1)[0], Y(at));
    ctx.lineTo(shown[0][0], Y(at));
    ctx.closePath();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.globalAlpha = 1;
    trace();
    ctx.strokeStyle = ink;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  return shown.at(-1);
}

/** Where a line is now. */
const dot = (ctx, x, y, ink) => {
  ctx.fillStyle = ink;
  for (const [r, a] of [
    [11, 0.2],
    [5.5, 1],
  ]) {
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
};

/** The lowest and highest price in the picture: what the line needs, some room on the other side of the deciding price, and
 *  never so little that a few cents look like a cliff. */
export function rangeOf(line, at, least = 0.0004) {
  const up = Math.max(0, ...line.map(p => p[1] - at)),
    down = Math.max(0, ...line.map(p => at - p[1])),
    all = Math.max(at * least, up + down);
  return [at - Math.max(down, all * (up > down ? 0.22 : 0.78)), at + Math.max(up, all * (up > down ? 0.78 : 0.22))];
}

/** The line as it happens. It glides between prices, with a dot on its tip. */
export default function Track({ line, start, end, at, way, height, label, inks }) {
  // inks: { good, bad, rule }, for a line that isn't on white
  const cvs = useRef(null),
    still = useReducedMotion(),
    now = useRef({});
  now.current = { line, start, end, at, way, still, ...inks };
  useEffect(() => {
    const el = cvs.current,
      ctx = el.getContext("2d"),
      s = { range: null, tip: null };
    let raf,
      last = 0;
    const frame = t => {
      raf = requestAnimationFrame(frame);
      const q = now.current,
        w = el.clientWidth,
        h = el.clientHeight,
        dpr = window.devicePixelRatio || 1,
        ease = q.still ? 1 : 1 - Math.exp(-Math.min(0.05, (t - last) / 1000 || 0.016) * 7);
      last = t;
      if (!w) return;
      if (el.width !== Math.round(w * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const range = rangeOf(q.line, q.at);
      s.range = s.range ? s.range.map((v, i) => v + (range[i] - v) * ease) : range;
      const goal = q.line.at(-1) ?? [q.start, q.at];
      s.tip = s.tip === null || goal[0] < s.tip[0] ? [...goal] : s.tip.map((v, i) => v + (goal[i] - v) * ease);
      const area = { x: 4, y: 12, w: w - 16, h: h - 24 },
        [tx, ty] = drawTrack(ctx, area, {
          ...q,
          line: q.line.length ? [...q.line.filter(p => p[0] < s.tip[0]), s.tip] : [],
          range: s.range,
        });
      const ink = (s.tip[1] - q.at) * q.way >= 0 ? (q.good ?? GREEN) : (q.bad ?? RED);
      dot(ctx, tx, ty, ink);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div role="img" aria-label={label} style={{ height }}>
      <canvas ref={cvs} style={{ width: "100%", height: "100%", display: "block" }} />
    </div>
  );
}
