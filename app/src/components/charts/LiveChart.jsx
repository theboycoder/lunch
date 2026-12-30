import { useRef, useEffect } from "react";
import { TEXT, MUTED, GREEN, LINE_C, RED, SF } from "../../constants/theme";
import { fmtUSD } from "../../utils";
import { entries } from "./levels";

/** A line that runs as the price does, from edge to edge. On a round: green over the price to beat, red under it, BTC's price at its end unless the page has
 *  just said it (quiet), and a dot for each of your bets, with what's on it if it says (calls' cash). bare: { ink }, XLM's, in one colour; up, down, paper and beat (the price to beat's line): other colours for a dark page. fmt: how a price reads, for a coin that needs more decimals.
 *  onHover: the price and time under a finger, or null. */
export default function LiveChart({ data, openPrice, logoB64, fmt = fmtUSD, now, calls, quiet, bare, onHover }) {
  const bRef = useRef();
  bRef.current = bare && { ...bare, onHover };
  const cRef = useRef(calls);
  cRef.current = calls; // calls: yours on this round, { t: when it went in, up }
  const qRef = useRef(quiet);
  qRef.current = quiet;
  const nRef = useRef(now);
  nRef.current = now; // now: the price the page is showing, so the label at the end of the line says the same

  const cvs = useRef(null);
  const hov = useRef({ x: null });
  const raf = useRef(null);
  const st = useRef({ yMin: null, yMax: null, lerpY: null, end: null, span: null, buf: null, from: null, tick: 0 });
  const dRef = useRef(data);
  const oRef = useRef(openPrice);
  useEffect(() => {
    dRef.current = data;
  }, [data]);
  useEffect(() => {
    oRef.current = openPrice;
  }, [openPrice]);

  useEffect(() => {
    const el = cvs.current;
    if (!el) return;
    /* preload logo for tooltip */
    const logoImg = new Image();
    if (logoB64) logoImg.src = logoB64;
    const mv = e => {
      const r = el.getBoundingClientRect();
      hov.current.x = e.clientX - r.left;
    };
    const lv = () => {
      hov.current.x = null;
    };
    const off = bRef.current
      ? ["pointermove", "pointerdown"]
          .map(k => [k, mv])
          .concat(["pointerleave", "pointerup", "pointercancel"].map(k => [k, lv]))
      : [
          ["mousemove", mv],
          ["mouseleave", lv],
        ];
    for (const [k, f] of off) el.addEventListener(k, f);
    const s = st.current;

    const draw = () => {
      raf.current = requestAnimationFrame(draw);
      const dpr = window.devicePixelRatio || 1;
      const W = el.offsetWidth,
        H = el.offsetHeight;
      if (!W || !H) return;
      if (el.width !== W * dpr || el.height !== H * dpr) {
        el.width = W * dpr;
        el.height = H * dpr;
      }
      const ctx = el.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const pts = dRef.current,
        op = oRef.current;
      const B = bRef.current,
        UP = B?.up ?? GREEN,
        DOWN = B?.down ?? RED,
        PAPER = B?.paper ?? "#fff",
        PAD = B ? { t: 16, r: 26, b: 14, l: 0 } : { t: 30, r: 24, b: 26, l: 0 };
      const cW = W - PAD.l - PAD.r,
        cH = H - PAD.t - PAD.b;

      if (!pts || pts.length < 2) {
        const tt = Date.now() / 700;
        ctx.strokeStyle = "rgba(36,92,60,0.25)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let x = 0; x <= cW; x += 2) {
          const y = PAD.t + cH / 2 + Math.sin(x * 0.04 + tt) * 7 * Math.sin(tt * 0.3);
          x === 0 ? ctx.moveTo(PAD.l + x, y) : ctx.lineTo(PAD.l + x, y);
        }
        ctx.stroke();
        return;
      }

      /* The line glides left on its own clock instead of stepping when a price arrives. A little of what just left the window is kept, so its left end never jumps. */
      if (s.from !== pts) {
        const cur = pts.length > 300 ? pts.slice(-300) : pts,
          gap = (cur[cur.length - 1].t - cur[0].t) / (cur.length - 1) || 1000;
        s.buf = [...(s.buf || []).filter(p => p.t < cur[0].t && p.t > cur[0].t - gap * 4), ...cur];
        s.from = pts;
        s.gap = gap;
        s.want = cur[cur.length - 1].t - cur[0].t || 1000;
      }
      const viewPts = s.buf,
        endT = viewPts[viewPts.length - 1].t,
        nowT = performance.now(),
        dt = Math.min(100, nowT - s.tick);
      s.tick = nowT;
      if (s.end === null || Math.abs(endT - s.end) > s.gap * 5) s.end = endT - s.gap * 0.7;
      else s.end = Math.min(endT, s.end + dt * Math.max(0, 1 + 0.6 * ((endT - s.end) / s.gap - 0.7)));
      s.span =
        s.span === null
          ? s.want
          : s.span + (s.want - s.span) * (Math.abs(s.want / s.span - 1) > (B ? 0.002 : 0.15) ? 0.12 : 0.004); // a new range zooms; a point more or less barely shows
      const startT = s.end - s.span;
      /* the range always includes the price to beat, so its dashed line is always on the chart */
      const vals = viewPts.map(d => d.v);
      if (oRef.current != null) vals.push(oRef.current);
      const mn = Math.min(...vals),
        mx = Math.max(...vals);
      const sp = mx - mn || mn * 0.0003;
      const tMin = mn - sp * 0.28,
        tMax = mx + sp * 0.28;
      if (s.yMin === null) {
        s.yMin = tMin;
        s.yMax = tMax;
      }
      s.yMin += (tMin - s.yMin) * 0.07;
      s.yMax += (tMax - s.yMax) * 0.07;

      const toX = i =>
        i >= viewPts.length - 1 ? PAD.l + cW : Math.min(PAD.l + cW, PAD.l + ((viewPts[i].t - startT) / s.span) * cW);
      const toY = v => PAD.t + cH - ((v - s.yMin) / (s.yMax - s.yMin || 0.001)) * cH;
      const lastV = viewPts[viewPts.length - 1].v;
      if (s.lerpY === null) s.lerpY = lastV;
      s.lerpY += (lastV - s.lerpY) * 0.15;
      s.yMin = Math.min(s.yMin, s.lerpY - sp * 0.06);
      s.yMax = Math.max(s.yMax, s.lerpY + sp * 0.06); // the end of the line never leaves the chart
      const valAt = i => (i === viewPts.length - 1 ? s.lerpY : viewPts[i].v); // the line ends where its dot is

      if (op) {
        // the price to beat, all the way across
        const y = toY(op);
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = B?.beat ?? "rgba(80,80,90,0.38)";
        ctx.lineWidth = B?.beat ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(PAD.l, y);
        ctx.lineTo(W, y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      /* BTC's price now, plain, by the dot: over it when the price is rising and under it when it's falling, so the line never runs through it */
      if (!B && !qRef.current) {
        const tip = toY(s.lerpY),
          ink = !op ? "#1b5e3a" : lastV >= op ? "#15803d" : "#b91c1c";
        ctx.save();
        ctx.font = "750 14px " + SF;
        const says = fmt(nRef.current ?? s.lerpY),
          from = W - 14 - ctx.measureText(says).width - 8;
        // where the line really is above and below the words, the dot's glow with it
        let hi = tip - 12,
          lo = tip + 12;
        for (let i = viewPts.length - 1; i >= 0; i--) {
          const y = toY(valAt(i));
          hi = Math.min(hi, y);
          lo = Math.max(lo, y);
          if (toX(i) < from) break;
        }
        const bt = op ? toY(op) : null,
          off = (y, way) => (bt !== null && bt > y - 17 && bt < y + 7 ? bt + (way < 0 ? -8 : 19) : y); // nor on the price to beat
        const over = Math.max(13, off(hi - 7, -1)),
          under = Math.min(H - 3, off(lo + 18, 1)),
          far = y => Math.abs(y - 5 - tip),
          up = far(over) <= far(under) + (s.up === undefined ? 0 : s.up ? 10 : -10); // it changes sides only when that's clearly nearer
        const at = up ? over : under;
        s.say = s.say === undefined || s.up !== up ? at : s.say + (at - s.say) * 0.25;
        s.up = up;
        ctx.textAlign = "right";
        ctx.fillStyle = ink;
        ctx.fillText(says, W - 14, up ? Math.min(s.say, over) : Math.max(s.say, under));
        ctx.restore();
      }

      /* smooth curve helper — quadratic bezier through midpoints */
      const smoothPath = () => {
        const last = viewPts.length - 1;
        let i = viewPts.findIndex(p => p.t > startT);
        if (i < 0 || i > last) i = last;
        const a = i > 0 ? i - 1 : i,
          f = i > 0 ? (startT - viewPts[a].t) / (viewPts[i].t - viewPts[a].t || 1) : 0;
        ctx.moveTo(i > 0 || !B ? PAD.l : toX(0), toY(valAt(a) + (valAt(i) - valAt(a)) * f)); // it starts exactly at the left edge
        if (!B && i === 0) ctx.lineTo(toX(0), toY(valAt(0)));
        for (; i < last; i++)
          ctx.quadraticCurveTo(
            toX(i),
            toY(valAt(i)),
            i + 1 === last ? (toX(i) + toX(last)) / 2 : (toX(i) + toX(i + 1)) / 2,
            (toY(valAt(i)) + toY(valAt(i + 1))) / 2,
          );
        ctx.lineTo(toX(last), toY(valAt(last)));
      };

      let live = B ? B.ink : LINE_C;
      /* two sides to it: green over the price to beat, red under it */
      if (op) {
        const beat = toY(op);
        live = lastV >= op ? UP : DOWN;
        for (const [ink, up] of [
          [UP, true],
          [DOWN, false],
        ]) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, up ? 0 : beat, W, up ? Math.max(0, beat) : H);
          ctx.clip();
          ctx.beginPath();
          smoothPath();
          ctx.lineTo(W, toY(s.lerpY));
          ctx.lineTo(W, beat);
          ctx.lineTo(PAD.l, beat);
          ctx.closePath();
          const g = ctx.createLinearGradient(0, up ? PAD.t : PAD.t + cH, 0, beat);
          g.addColorStop(0, ink + "33");
          g.addColorStop(1, ink + "08");
          ctx.fillStyle = g;
          ctx.fill();
          ctx.beginPath();
          smoothPath();
          ctx.strokeStyle = ink;
          ctx.lineWidth = 3;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.stroke();
          ctx.restore();
        }
      } else {
        const grad = ctx.createLinearGradient(0, PAD.t, 0, PAD.t + cH);
        grad.addColorStop(0, live + "28");
        grad.addColorStop(0.7, live + "08");
        grad.addColorStop(1, live + "00");
        ctx.beginPath();
        smoothPath();
        if (!B) ctx.lineTo(W, toY(s.lerpY));
        ctx.lineTo(B ? toX(viewPts.length - 1) : W, PAD.t + cH);
        ctx.lineTo(B ? Math.max(PAD.l, toX(0)) : PAD.l, PAD.t + cH);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.beginPath();
        smoothPath();
        ctx.strokeStyle = live;
        ctx.lineWidth = 2.2;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.stroke();
      }

      const lx2 = toX(viewPts.length - 1),
        ly2 = toY(s.lerpY);
      const pulse = (Math.sin(Date.now() * 0.005) + 1) / 2;
      ctx.beginPath();
      ctx.arc(lx2, ly2, 9 + pulse * 4, 0, Math.PI * 2);
      ctx.fillStyle =
        live +
        Math.floor(10 + pulse * 20)
          .toString(16)
          .padStart(2, "0");
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lx2, ly2, B ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = live;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lx2, ly2, B ? 3.3 : 1.8, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();

      /* where you called: a dot on the line at that moment for every bet, each with its name (`entries` keeps them apart) */
      const mine = (cRef.current || [])
        .filter(c => c.t >= startT - 1000)
        .sort((a, b) => a.t - b.t)
        .map(c => {
          const f = viewPts.findIndex(p => p.t >= c.t),
            i = f < 0 ? viewPts.length - 1 : f;
          return { x: Math.max(PAD.l + 7, toX(i)), y: toY(valAt(i)), up: c.up, cash: c.cash };
        });
      for (const { x, y, up } of mine) {
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fillStyle = PAPER;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fillStyle = up ? UP : DOWN;
        ctx.fill();
      }
      if (mine.length) {
        ctx.font = "700 11.5px " + SF;
        ctx.textAlign = "left";
        for (const e of entries(mine, {
          left: PAD.l,
          right: PAD.l + cW,
          top: 2,
          bottom: PAD.t + cH,
          beat: op ? toY(op) : null,
          width: s => ctx.measureText(s).width,
        })) {
          ctx.strokeStyle = PAPER;
          ctx.lineWidth = 5;
          ctx.lineJoin = "round";
          ctx.fillStyle = e.up ? UP : DOWN;
          ctx.strokeText(e.says, e.x + 9, e.y + 16);
          ctx.fillText(e.says, e.x + 9, e.y + 16);
        }
      }

      const hx = hov.current.x;
      if (B && hx === null && s.over) {
        s.over = 0;
        B.onHover?.(null);
      }
      if (hx !== null && hx >= PAD.l && hx <= PAD.l + cW) {
        const at = startT + ((hx - PAD.l) / cW) * s.span;
        let idx = 0;
        viewPts.forEach((p, i) => {
          if (Math.abs(p.t - at) < Math.abs(viewPts[idx].t - at)) idx = i;
        });
        const pt = viewPts[Math.max(0, Math.min(viewPts.length - 1, idx))];
        const px = toX(idx),
          py = toY(pt.v);
        ctx.strokeStyle = "rgba(0,0,0,0.08)";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(px, PAD.t);
        ctx.lineTo(px, PAD.t + cH);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(PAD.l, py);
        ctx.lineTo(PAD.l + cW, py);
        ctx.stroke();
        ctx.setLineDash([]);
        if (B) {
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, Math.PI * 2);
          ctx.fillStyle = live;
          ctx.fill();
          if (s.over !== pt.t) {
            s.over = pt.t;
            const long = s.span > 40 * 3600e3;
            B.onHover?.({
              v: pt.v,
              when: new Date(pt.t).toLocaleString(
                "en-US",
                long
                  ? { month: "short", day: "numeric", hour: "numeric" }
                  : { hour: "numeric", minute: "2-digit", ...(s.span < 600e3 && { second: "2-digit" }) },
              ),
            });
          }
          return;
        }
        const pStr = fmt(pt.v);
        const tStr = new Date(pt.t).toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          second: "2-digit",
        });
        ctx.font = "600 12px " + SF;
        const textW = Math.max(ctx.measureText(pStr).width, ctx.measureText(tStr).width);
        const LOGO_SZ = 20,
          LOGO_PAD = 8,
          GAP = 8,
          H_TIP = 44,
          SIDE_PAD = 12;
        const tw = LOGO_SZ + LOGO_PAD + GAP + textW + SIDE_PAD;
        let tx = px + 12;
        if (tx + tw > W - PAD.r - 2) tx = px - tw - 12;
        const ty = Math.max(PAD.t + 2, Math.min(py - 28, PAD.t + cH - H_TIP - 4));
        ctx.shadowColor = "rgba(0,0,0,0.10)";
        ctx.shadowBlur = 12;
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = "rgba(0,0,0,0.09)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(tx, ty, tw, H_TIP, 10);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        /* logo circle */
        const lx3 = tx + LOGO_PAD,
          ly3 = ty + H_TIP / 2;
        if (logoImg.complete && logoImg.naturalWidth > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(lx3 + LOGO_SZ / 2, ly3, LOGO_SZ / 2, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(logoImg, lx3, ly3 - LOGO_SZ / 2, LOGO_SZ, LOGO_SZ);
          ctx.restore();
        }
        const textX = lx3 + LOGO_SZ + GAP;
        ctx.fillStyle = MUTED;
        ctx.font = "500 10px " + SF;
        ctx.textAlign = "left";
        ctx.fillText(tStr, textX, ty + 14);
        ctx.fillStyle = TEXT;
        ctx.font = "700 12px " + SF;
        ctx.fillText(pStr, textX, ty + 30);
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fillStyle = LINE_C;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, py, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
      }
    };

    raf.current = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf.current);
      for (const [k, f] of off) el.removeEventListener(k, f);
    };
  }, []);

  return (
    <canvas
      ref={cvs}
      style={{
        width: "100%",
        height: "100%",
        display: "block",
        cursor: "crosshair",
        ...(bare && { touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none" }),
      }}
    />
  );
}
