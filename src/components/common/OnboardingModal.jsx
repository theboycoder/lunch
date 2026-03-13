import { useState, useEffect } from "react";
import { CARD, CARD2, CARD3, BORDER, TEXT, MUTED, GREEN, RED, BLUE, SF } from '../../constants/theme';

const STEPS = [
  {
    title: "Welcome to Stellar.Fun",
    desc: "Predict whether XLM's price will go up or down in 15-minute windows. It's simple, fast, and built on the Stellar network.",
  },
  {
    title: "Pick a Market",
    desc: "Each market is a 15-minute window. Choose a live market to trade now, or browse upcoming windows on the Markets page.",
  },
  {
    title: "Choose Up or Down",
    desc: "Think the price will rise? Tap Up. Think it'll fall? Tap Down. Then set your amount — start with as little as $1.",
  },
  {
    title: "Watch it Play Out",
    desc: "The live chart tracks XLM's price against the target. When the 15-minute window closes, the result is locked in.",
  },
  {
    title: "Collect Your Winnings",
    desc: "Guessed right? Your payout is sent automatically. The odds set your multiplier — higher risk means higher reward.",
  },
];

export default function OnboardingModal({ onClose }) {
  const [step, setStep] = useState(0);
  const [hoveredDot, setHoveredDot] = useState(-1);

  useEffect(() => {
    const esc = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const isLast = step === STEPS.length - 1;
  const s = STEPS[step];

  return (
    <div role="dialog" aria-modal="true" aria-label="How it Works" style={{
      position: "fixed", inset: 0, zIndex: 700,
      display: "flex", alignItems: "center", justifyContent: "center",
      background: "rgba(0,0,0,0.38)", backdropFilter: "blur(6px)",
      fontFamily: SF,
    }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{
        background: CARD, borderRadius: 22, width: "min(440px,92vw)",
        boxShadow: "0 24px 64px rgba(0,0,0,0.14),0 4px 16px rgba(0,0,0,0.08)",
        overflow: "hidden",
        animation: "modalIn 0.22s cubic-bezier(0.16,1,0.3,1)",
      }}>
        <style>{`@keyframes modalIn{from{opacity:0;transform:scale(0.97) translateY(8px)}to{opacity:1;transform:none}}@keyframes stepFade{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}`}</style>

        {/* Close button */}
        <div style={{ display: "flex", justifyContent: "flex-end", padding: "16px 16px 0" }}>
          <button className="nav-item" onClick={onClose} aria-label="Close" style={{
            width: 28, height: 28, borderRadius: "50%", border: "none",
            background: CARD2, color: MUTED, fontSize: 15, fontWeight: 600,
            display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
            transition: "background 0.12s",
          }}
          onMouseEnter={e=>e.currentTarget.style.background=CARD3}
          onMouseLeave={e=>e.currentTarget.style.background=CARD2}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
            </svg>
          </button>
        </div>

        {/* Content */}
        <div key={step} style={{
          padding: "20px 32px 0",
          textAlign: "center",
          animation: "stepFade 0.2s ease",
        }}>
          {/* Title */}
          <div style={{
            fontSize: 21, fontWeight: 800, color: TEXT, fontFamily: SF,
            letterSpacing: "-0.02em", lineHeight: 1.2, marginBottom: 12,
          }}>
            {s.title}
          </div>

          {/* Description */}
          <div style={{
            fontSize: 14, fontWeight: 500, color: MUTED, fontFamily: SF,
            lineHeight: 1.6, marginBottom: 28, maxWidth: 340, margin: "0 auto 28px",
          }}>
            {s.desc}
          </div>
        </div>

        {/* Step dots — clickable */}
        <div style={{
          display: "flex", justifyContent: "center", gap: 8, marginBottom: 22,
          padding: "4px 0",
        }}>
          {STEPS.map((_, i) => {
            const isActive = i === step;
            const isHovered = i === hoveredDot;
            return (
              <div
                key={i}
                onClick={() => setStep(i)}
                onMouseEnter={() => setHoveredDot(i)}
                onMouseLeave={() => setHoveredDot(-1)}
                style={{
                  width: isActive ? 22 : (isHovered ? 16 : 7),
                  height: 7,
                  borderRadius: 4,
                  background: isActive ? TEXT : (isHovered ? MUTED : CARD3),
                  transition: "all 0.2s cubic-bezier(0.34,1.36,0.64,1)",
                  cursor: "pointer",
                }}
              />
            );
          })}
        </div>

        {/* Buttons */}
        <div style={{
          display: "flex", gap: 8, padding: "0 24px 24px",
        }}>
          {step > 0 && (
            <button className="nav-item" onClick={() => setStep(s => s - 1)} style={{
              flex: 1, padding: "12px 0", borderRadius: 12, border: "none",
              background: CARD2, color: TEXT, fontSize: 14, fontWeight: 700,
              fontFamily: SF, cursor: "pointer", transition: "background 0.12s",
            }}
            onMouseEnter={e=>e.currentTarget.style.background=CARD3}
            onMouseLeave={e=>e.currentTarget.style.background=CARD2}>
              Back
            </button>
          )}
          <button className="nav-item" onClick={() => isLast ? onClose() : setStep(s => s + 1)} style={{
            flex: step > 0 ? 2 : 1, padding: "12px 0", borderRadius: 12, border: "none",
            background: TEXT, color: "#fff", fontSize: 14, fontWeight: 700,
            fontFamily: SF, cursor: "pointer", transition: "opacity 0.12s",
          }}
          onMouseEnter={e=>e.currentTarget.style.opacity="0.85"}
          onMouseLeave={e=>e.currentTarget.style.opacity="1"}>
            {isLast ? "Get Started" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
