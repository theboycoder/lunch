import { useEffect, useRef } from "react";

const COLORS = ["#16a34a", "#22c55e", "#4ade80", "#86efac", "#f59e0b", "#fbbf24", "#245c3c", "#7fb08f"];

export default function Confetti({ duration = 2800, onDone }) {
  const cvs = useRef(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const el = cvs.current;
    if (!el) return;
    const dpr = window.devicePixelRatio || 1;
    const W = window.innerWidth;
    const H = window.innerHeight;
    el.width = W * dpr;
    el.height = H * dpr;
    el.style.width = W + "px";
    el.style.height = H + "px";
    const ctx = el.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const N = 120;
    const pieces = Array.from({ length: N }, () => ({
      x: W * 0.5 + (Math.random() - 0.5) * W * 0.4,
      y: H * 0.45,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 16 - 6,
      w: Math.random() * 8 + 4,
      h: Math.random() * 5 + 2,
      rot: Math.random() * Math.PI * 2,
      rv: (Math.random() - 0.5) * 0.3,
      color: COLORS[~~(Math.random() * COLORS.length)],
      opacity: 1,
    }));

    const t0 = performance.now();
    let raf;
    let done = false;
    const gravity = 0.35;
    const drag = 0.98;

    function draw(now) {
      if (done) return;
      const elapsed = now - t0;
      const fadeStart = duration * 0.6;
      ctx.clearRect(0, 0, W, H);

      for (const p of pieces) {
        p.vy += gravity;
        p.vx *= drag;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.rv;
        if (elapsed > fadeStart) {
          p.opacity = Math.max(0, 1 - (elapsed - fadeStart) / (duration - fadeStart));
        }
        ctx.save();
        ctx.globalAlpha = p.opacity;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (elapsed < duration) {
        raf = requestAnimationFrame(draw);
      } else {
        done = true;
        onDoneRef.current?.();
      }
    }
    raf = requestAnimationFrame(draw);
    return () => {
      done = true;
      cancelAnimationFrame(raf);
    };
  }, [duration]);

  return (
    <canvas
      ref={cvs}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        pointerEvents: "none",
      }}
    />
  );
}
