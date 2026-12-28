import { useRef, useEffect, useState } from "react";
import { TEXT, MUTED, GREEN, LINE_C, RED, SF } from "../../constants/theme";
import { fmtUSD } from "../../utils";
import { apart, entries, nameLine, roomFor, scaleOf } from "./levels";
import LineTag from "./LineTag";

/** A line that runs as the price does, from edge to edge. On a round: green over the price to beat, red under it, BTC's price at its end unless the page has
 *  just said it (quiet), and a dot for each of your bets. bare: { ink }, XLM's, in one colour. fmt: how a price reads, for a coin that needs more decimals.
 *  marks: named prices on XLM's, each { key, at, label, tone, since?, quiet?, value?, far?, onMove? }; `since` puts a dot on the line at that time. "win" and
 *  "stop", where it closes by itself, get a handle you can drag; far is about as far as a take profit goes. "in" is always on the chart. "out", where you'd be
 *  liquidated, always has its line too: when it's too far off to fit the price's scale it gets a strip of its own, and moves through it as it nears.
 *  onHover: the price and time under a finger, or null. */
export default function LiveChart({ data, openPrice, logoB64, fmt = fmtUSD, marks, now, calls, quiet, bare, onHover }) {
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
  const st = useRef({
    yMin: null,
    yMax: null,
    lerpY: null,
    end: null,
    span: null,
    buf: null,
    from: null,
    tick: 0,
    low: null,
    high: 0,
    outY: null,
    ys: {},
  });
  const dRef = useRef(data);
  const oRef = useRef(openPrice);
  const mRef = useRef(marks);
  mRef.current = marks;
  const chart = useRef({ ys: {} }),
    pills = useRef({}),
    [grab, setGrab] = useState(null),
    gRef = useRef(grab);
  gRef.current = grab;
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
        PAD = B ? { t: 16 + s.high, r: 26, b: 14, l: 0 } : { t: 30, r: 24, b: 26, l: 0 };
      const cW = W - PAD.l - PAD.r,
        cH = H - PAD.t - PAD.b - (s.low || 0); // the price's own part of the chart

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
      const inAt = mRef.current?.find(m => m.key === "in")?.at;
      if (inAt) vals.push(inAt);
      let mn = Math.min(...vals),
        mx = Math.max(...vals);
      const out = mRef.current?.find(m => m.key === "out")?.at,
        reach = (mx - mn || mn * 0.0003) * 0.9;
      if (out > 0 && out > mn - reach && out < mx + reach) {
        mn = Math.min(mn, out);
        mx = Math.max(mx, out);
      } // near enough to share the price's scale
      const sp = mx - mn || mn * 0.0003;
      const tMin = mn - sp * 0.28,
        tMax = mx + sp * 0.28;
      if (s.yMin === null) {
        s.yMin = tMin;
        s.yMax = tMax;
      }
      s.yMin += (tMin - s.yMin) * 0.07;
      s.yMax += (tMax - s.yMax) * 0.07;
      const all = mRef.current || [],
        [up, down] = all.length
          ? roomFor(all, viewPts[viewPts.length - 1].v, !(out > 0) ? 0 : out < tMin ? -1 : out > tMax ? 1 : 0, H)
          : [0, 0];
      if (s.low === null) {
        s.low = down;
        s.high = up;
      } else {
        s.low += (down - s.low) * 0.12;
        s.high += (up - s.high) * 0.12;
      }

      const toX = i =>
        i >= viewPts.length - 1 ? PAD.l + cW : Math.min(PAD.l + cW, PAD.l + ((viewPts[i].t - startT) / s.span) * cW);
      const toY = v => PAD.t + cH - ((v - s.yMin) / (s.yMax - s.yMin || 0.001)) * cH;
      const lastV = viewPts[viewPts.length - 1].v;
      if (s.lerpY === null) s.lerpY = lastV;
      s.lerpY += (lastV - s.lerpY) * 0.15;
      s.yMin = Math.min(s.yMin, s.lerpY - sp * 0.06);
      s.yMax = Math.max(s.yMax, s.lerpY + sp * 0.06); // the end of the line never leaves the chart
      const valAt = i => (i === viewPts.length - 1 ? s.lerpY : viewPts[i].v); // the line ends where its dot is

      /* where the named prices sit: at their own height, on the price's scale or in the strips past it, and their names never on top of each other */
      const sc = all.length
        ? scaleOf({
            lo: s.yMin,
            hi: s.yMax,
            top: PAD.t,
            end: PAD.t + cH,
            up: s.high,
            down: s.low,
            price: lastV,
            out,
            wide: all.some(m => m.key === "stop"),
            far: all.find(m => m.key === "win")?.far,
          })
        : null;
      for (const k in s.ys) if (!all.some(m => m.key === k)) delete s.ys[k];
      const tags = all.map(m => {
        const want = sc.Y(m.at),
          was = s.ys[m.key],
          exit = m.key === "win" || m.key === "stop",
          y = (s.ys[m.key] =
            was === undefined || m.key === "in" || gRef.current === m.key ? want : was + (want - was) * 0.2);
        return {
          ...m,
          raw: y,
          exit,
          h: exit ? 18 : 30,
          fixed: m.key === "in",
          y: Math.min(H - PAD.b - 6, Math.max(exit ? 14 : 20, y)),
        };
      });
      apart(tags, (a, b) => (a.h + b.h) / 2 + 4, 18, H - PAD.b - 6);
      chart.current.V = sc?.V;
      chart.current.ys = s.ys;
      const grips = tags
        .filter(m => m.exit)
        .map(m => ({ key: m.key, raw: m.raw, y: Math.min(H - PAD.b - 12, Math.max(16, m.raw)) }));
      apart(grips, 32, 16, H - PAD.b - 12);
      for (const m of grips) {
        const d = pills.current[m.key];
        if (d) {
          d.style.transform = `translateY(${(m.y - 22).toFixed(1)}px)`;
          d.style.opacity = 1;
        }
      }
      if (op) {
        // the price to beat, all the way across
        const y = toY(op);
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = "rgba(80,80,90,0.38)";
        ctx.lineWidth = 1;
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
        live = lastV >= op ? GREEN : RED;
        for (const [ink, up] of [
          [GREEN, true],
          [RED, false],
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
      ctx.arc(lx2, ly2, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = live;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lx2, ly2, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();

      for (const m of tags) {
        if (!m.quiet) {
          ctx.setLineDash(m.exit ? [] : [1.5, 5]);
          ctx.strokeStyle = m.tone + (gRef.current === m.key ? "" : "99");
          ctx.lineWidth = gRef.current === m.key ? 2 : 1.2;
          ctx.beginPath();
          ctx.moveTo(PAD.l, m.raw);
          ctx.lineTo(PAD.l + cW, m.raw);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = m.tone;
        ctx.textAlign = "left";
        if (m.exit || m.quiet) continue; // an exit's handle has its name; a trade you haven't opened gets in at the price now
        if (m.fixed && tags.some(o => o !== m && o.raw <= m.raw && m.raw - o.raw < 20)) continue; // no room for its name: its dot and line are enough
        nameLine(ctx, {
          x: 18,
          y: Math.max(14, Math.min(H - PAD.b, m.raw) - 7),
          label: m.label,
          price: fmt(m.at),
          tone: m.tone,
          halo: "#fff",
          font: SF,
        });
        for (const when of [m.since, ...(m.dots || [])]) {
          const i = when ? viewPts.findIndex(p => p.t >= when) : -1;
          if (i <= 0 || toX(i) < PAD.l) continue;
          ctx.beginPath();
          ctx.arc(toX(i), toY(viewPts[i].v), 6.5, 0, Math.PI * 2);
          ctx.fillStyle = "#fff";
          ctx.fill();
          ctx.beginPath();
          ctx.arc(toX(i), toY(viewPts[i].v), 4.5, 0, Math.PI * 2);
          ctx.fillStyle = m.tone;
          ctx.fill();
        }
      }

      /* where you called: a dot on the line at that moment for every bet, each with its name (`entries` keeps them apart) */
      const mine = (cRef.current || [])
        .filter(c => c.t >= startT - 1000)
        .sort((a, b) => a.t - b.t)
        .map(c => {
          const f = viewPts.findIndex(p => p.t >= c.t),
            i = f < 0 ? viewPts.length - 1 : f;
          return { x: Math.max(PAD.l + 7, toX(i)), y: toY(valAt(i)), up: c.up };
        });
      for (const { x, y, up } of mine) {
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fillStyle = up ? GREEN : RED;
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
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 5;
          ctx.lineJoin = "round";
          ctx.fillStyle = e.up ? GREEN : RED;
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

  const canvas = (
    <canvas
      ref={cvs}
      style={{
        width: "100%",
        height: "100%",
        display: "block",
        cursor: "crosshair",
        ...(bare && { touchAction: "pan-y" }),
      }}
    />
  );
  if (!marks) return canvas;
  return (
    <div style={{ position: "relative", height: "100%", userSelect: "none", WebkitUserSelect: "none" }}>
      {canvas}
      {marks
        .filter(m => m.key === "win" || m.key === "stop")
        .map(m => (
          <LineTag
            key={m.key}
            line={m}
            chart={chart}
            grab={grab}
            onGrab={setGrab}
            fmt={fmt}
            pad={18}
            gut={26}
            put={d => {
              pills.current[m.key] = d;
            }}
          />
        ))}
    </div>
  );
}
