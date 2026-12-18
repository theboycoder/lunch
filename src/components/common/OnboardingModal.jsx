import { useState, useEffect } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { CARD, CARD2, CARD3, TEXT, MUTED, GREEN, RED, BRAND, SF } from '../../constants/theme';
import Wordmark from './Wordmark';

// Bouncy, like the logo: low damping so things overshoot and settle.
const boing = { type: "spring", stiffness: 420, damping: 14 };
const soft = { type: "spring", stiffness: 380, damping: 32 };
const glass = "rgba(255,255,255,0.14)";

// 1. The name drops in letter by letter over a price line that draws itself.
function HelloScene() {
  const d = "M6 40 C26 40 34 26 54 28 S82 40 102 24 S138 16 158 10 S190 6 206 8";
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
      <Wordmark color="#fff" height={64} bounce delay={0.3} />
      <svg width="212" height="48" viewBox="0 0 212 48" style={{ overflow: "visible" }}>
        <motion.path d={d} fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.75, duration: 1.1, ease: "easeInOut" }} />
        <motion.circle cx="206" cy="8" r="6" fill="#fff" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...boing, delay: 1.75 }} />
      </svg>
    </div>
  );
}

// 2. A tap squishes Up, and its payout pops out with a wobble.
function PickScene() {
  return (
    <div style={{ display: "flex", gap: 12 }}>
      {[["Up 47%", GREEN, "2.13x"], ["Down 53%", RED, "1.89x"]].map(([l, c, x], i) => (
        <div key={l} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          <motion.div
            initial={{ background: glass, scale: 0.6, rotate: i ? 6 : -6, opacity: 0 }}
            animate={i === 0
              ? { background: [glass, glass, c], scale: [0.6, 1, 0.86, 1.08, 1], rotate: [-6, 0, 0, -3, 0], opacity: 1 }
              : { scale: 1, rotate: 0, opacity: 1 }}
            transition={i === 0 ? { duration: 1.3, times: [0, 0.3, 0.55, 0.75, 1] } : { ...boing, delay: 0.08 }}
            style={{ padding: "14px 24px", borderRadius: 999, color: "#fff", fontSize: 17, fontWeight: 650, fontVariantNumeric: "tabular-nums" }}>{l}</motion.div>
          <motion.span initial={{ opacity: 0, y: -10, rotate: -8 }} animate={{ opacity: i === 0 ? 1 : 0.6, y: 0, rotate: 0 }}
            transition={{ ...boing, delay: i === 0 ? 1.05 : 0.3 }}
            style={{ fontSize: 14, fontWeight: 650, color: "#fff" }}>{x}</motion.span>
        </div>
      ))}
    </div>
  );
}

// 3. A clock ring empties while the seconds bounce down, standing in for a whole round.
function ClockScene() {
  const [n, setN] = useState(5);
  useEffect(() => { const id = setInterval(() => setN(v => (v > 0 ? v - 1 : 5)), 800); return () => clearInterval(id); }, []);
  return (
    <motion.div initial={{ scale: 0.5, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={boing}
      style={{ position: "relative", width: 112, height: 112 }}>
      <svg width="112" height="112" viewBox="0 0 112 112" style={{ position: "absolute", inset: 0, transform: "rotate(-90deg)" }}>
        <circle cx="56" cy="56" r="48" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="9" />
        <motion.circle cx="56" cy="56" r="48" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round"
          animate={{ pathLength: n / 5 }} transition={{ duration: 0.6, ease: "easeOut" }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30, fontWeight: 700, color: "#fff", fontVariantNumeric: "tabular-nums" }}>
        0:0
        <span style={{ position: "relative", display: "inline-block", width: "0.62em", height: 38, overflow: "hidden" }}>
          <AnimatePresence initial={false}>
            <motion.span key={n} initial={{ y: 38 }} animate={{ y: 0 }} exit={{ y: -38 }} transition={{ type: "spring", stiffness: 500, damping: 30 }}
              style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>{n}</motion.span>
          </AnimatePresence>
        </span>
      </div>
    </motion.div>
  );
}

// 4. Lock and close drop in, then the result stamps down.
function SettleScene() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, fontVariantNumeric: "tabular-nums" }}>
      {[["Lock", "$100,000", TEXT, 0.05, -5], ["Close", "$100,042", GREEN, 0.3, 4]].map(([l, v, c, d, r]) => (
        <motion.div key={l} initial={{ opacity: 0, y: -40, rotate: r * 2 }} animate={{ opacity: 1, y: 0, rotate: r / 2 }} transition={{ ...boing, delay: d }}
          style={{ padding: "11px 16px", borderRadius: 18, background: "#fff", textAlign: "center", boxShadow: "0 6px 18px rgba(0,0,0,0.15)" }}>
          <div style={{ fontSize: 12, color: MUTED, fontWeight: 600 }}>{l}</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: c }}>{v}</div>
        </motion.div>
      ))}
      <motion.div initial={{ scale: 2.2, rotate: -35, opacity: 0 }} animate={{ scale: 1, rotate: -8, opacity: 1 }} transition={{ ...boing, delay: 0.75 }}
        style={{ padding: "10px 14px", borderRadius: 14, background: GREEN, color: "#fff", fontSize: 16, fontWeight: 750, whiteSpace: "nowrap", boxShadow: "0 6px 18px rgba(0,0,0,0.15)" }}>
        Up won
      </motion.div>
    </div>
  );
}

const STEPS = [
  { title: "Got a hunch?", desc: "Call whether a price ends the round up or down. Bitcoin first, more markets soon.", Scene: HelloScene },
  { title: "Pick a side", desc: "Tap Up or Down and set an amount. The number under each side is what a win pays.", Scene: PickScene },
  { title: "Watch the clock", desc: "Rounds run 2 minutes, 15 minutes or an hour. When the clock hits zero, the round is over.", Scene: ClockScene },
  { title: "Settled on Stellar", desc: "A contract checks Pyth's signed closing price. Higher pays Up, lower pays Down, a tie is void. Testnet only, no real money.", Scene: SettleScene },
];

// Step dots: one green pill drawn above the grey dots. Moving to another step it stretches across to it
// like a drop of ink (front edge first, back edge catching up), so the dots it passes are covered, never shown through.
const DOT = 9, WIDE = 26, GAP = 7;
export function Dots({ step, count, go, reduce }) {
  const [from, setFrom] = useState(step);
  useEffect(() => {
    const t = setTimeout(() => setFrom(step), 480);
    return () => clearTimeout(t);
  }, [step]);
  const x = i => i * (DOT + GAP);
  const a = x(Math.min(from, step)), b = x(Math.max(from, step));
  const moving = from !== step && !reduce;
  const ease = { duration: 0.46, ease: [0.65, 0, 0.35, 1], times: [0, 0.5, 1] };
  return (
    <div style={{ position: "relative", display: "flex", gap: GAP }}>
      {Array.from({ length: count }, (_, i) => (
        <motion.button key={i} onClick={() => go(i)} aria-label={"Step " + (i + 1)} aria-current={i === step ? "step" : undefined}
          animate={{ width: i === step ? WIDE : DOT }} transition={{ duration: reduce ? 0 : 0.46, ease: [0.65, 0, 0.35, 1] }}
          style={{ height: DOT, borderRadius: 5, border: "none", padding: 0, background: CARD3, cursor: "pointer" }} />
      ))}
      <motion.span aria-hidden
        animate={moving
          ? { x: step > from ? [null, a, x(step)] : [null, x(step), x(step)], width: [null, b - a + WIDE, WIDE] }
          : { x: x(step), width: WIDE }}
        transition={moving ? ease : { duration: 0 }}
        style={{ position: "absolute", left: 0, top: 0, height: DOT, borderRadius: 5, background: BRAND, pointerEvents: "none" }} />
    </div>
  );
}

export default function OnboardingModal({ onClose }) {
  const [[step, dir], setStep] = useState([0, 1]);
  const reduce = useReducedMotion();
  const go = n => setStep([n, n > step ? 1 : -1]);

  useEffect(() => {
    const key = e => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && step < STEPS.length - 1) go(step + 1);
      if (e.key === "ArrowLeft" && step > 0) go(step - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const isLast = step === STEPS.length - 1;
  const { title, desc, Scene } = STEPS[step];
  const slide = reduce ? 0 : 28;
  const steps = {
    enter: d => ({ x: d * slide, opacity: 0 }),
    center: { x: 0, opacity: 1, transition: soft },
    exit: d => ({ x: -d * slide, opacity: 0, transition: { duration: 0.14, ease: "easeIn" } }),
  };

  return (
    <motion.div role="dialog" aria-modal="true" aria-label="How it works" onClick={onClose}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}
      style={{ position: "fixed", inset: 0, zIndex: 700, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.42)", fontFamily: SF }}>
      <motion.div onClick={e => e.stopPropagation()}
        initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 380, damping: 32 }}
        style={{ background: CARD, borderRadius: 30, width: "min(460px,92vw)", boxShadow: "0 24px 64px rgba(0,0,0,0.18)", overflow: "hidden" }}>

        {/* Green stage, like the logo: white drawings on brand green. */}
        <div style={{ position: "relative", height: 230, background: BRAND, overflow: "hidden" }}>
          <button className="nav-item" onClick={onClose} aria-label="Close" style={{ position: "absolute", top: 14, right: 14, zIndex: 2, width: 32, height: 32, borderRadius: "50%", border: "none", background: glass, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
          <AnimatePresence initial={false} custom={dir} mode="wait">
            <motion.div key={step} custom={dir} variants={steps} initial="enter" animate="center" exit="exit"
              style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Scene />
            </motion.div>
          </AnimatePresence>
        </div>

        <div style={{ minHeight: 140, overflow: "hidden" }}>
          <AnimatePresence initial={false} custom={dir} mode="wait">
            <motion.div key={step} custom={dir} variants={steps} initial="enter" animate="center" exit="exit"
              style={{ padding: "24px 32px 0", textAlign: "center" }}>
              <div style={{ fontSize: 24, fontWeight: 700, color: TEXT, letterSpacing: "-0.02em", marginBottom: 8 }}>{title}</div>
              <div style={{ fontSize: 15, fontWeight: 450, color: MUTED, lineHeight: 1.5, maxWidth: 370, margin: "0 auto" }}>{desc}</div>
            </motion.div>
          </AnimatePresence>
        </div>

        <div style={{ display: "flex", justifyContent: "center", margin: "10px 0 20px" }}>
          <Dots step={step} count={STEPS.length} go={go} reduce={reduce} />
        </div>

        <div style={{ display: "flex", gap: 8, padding: "0 22px 22px" }}>
          <AnimatePresence initial={false}>
            {step > 0 && (
              <motion.button key="back" className="nav-item" onClick={() => go(step - 1)}
                initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: "33%" }} exit={{ opacity: 0, width: 0 }} transition={soft}
                whileTap={{ scale: 0.94 }}
                style={{ padding: "15px 0", borderRadius: 999, border: "none", background: CARD2, color: TEXT, fontSize: 15, fontWeight: 650, overflow: "hidden", whiteSpace: "nowrap" }}>
                Back
              </motion.button>
            )}
          </AnimatePresence>
          <motion.button className="nav-item" onClick={() => (isLast ? onClose() : go(step + 1))} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.94 }} layout transition={boing}
            style={{ flex: 1, padding: "15px 0", borderRadius: 999, border: "none", background: TEXT, color: "#fff", fontSize: 15, fontWeight: 650 }}>
            {isLast ? "Start playing" : "Next"}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}
