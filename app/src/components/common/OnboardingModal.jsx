import { useEffect, useRef, useState } from "react";
import { animate, motion, useIsPresent, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { RISE } from "../layout/Pop";
import CloseBtn from "../layout/CloseBtn";
import { BRAND, CARD, CARD3, MUTED, SF, TEXT } from "../../constants/theme";
import { SOON } from "../../constants/config";
import { haptic } from "../../utils";
import { useBack } from "../../utils/route";
import { Climb, Day, Hills } from "../onboarding/Scene";

const PAGES = [
  {
    title: "Call the price up or down",
    line: "End on the right side and you get paid.\nRounds last 5 min, 15 min or an hour.",
    scene: on => <Hills on={on} />,
    says: "Bitcoin rolls over the hills of its chart. A tap on Up, a dip below the price to beat, and it ends above it. The call makes $4.80.",
  },
  {
    title: "Trade XLM, Long or Short",
    line: "Leverage makes every move bigger.\nThe red line is where you're out.",
    scene: on => <Climb on={on} />,
    says: "A tap on Long at 5x. XLM dips towards the red liquidation line, then climbs far past the same coin at 1x. The trade makes $6.",
  },
  {
    title: "Or send an agent",
    line: "Tell it how to play and give it an amount.\nIt plays while you're away.",
    agents: true,
    scene: on => <Day on={on} />,
    says: "Someone tells an agent to back whoever's ahead. The sun sets and the moon comes up while it plays five rounds, wins three and loses two.",
  },
].filter(p => !p.agents || !SOON.agents); // not a step while Agents is still marked Soon
const LAST = PAGES.length - 1,
  MOVE = { duration: 0.42, ease: [0.32, 0.72, 0, 1] },
  DOWN = { duration: 0.36, ease: [0.65, 0, 0.35, 1] };
const DRAWER = {
  initial: { transform: "translateY(102%)" },
  animate: { transform: "translateY(0%)", transition: MOVE },
  exit: { transform: "translateY(102%)", transition: DOWN },
};
const STAGE = "clamp(248px, 44dvh, 350px)",
  SLOT = 24; // the picture's height, and the room each dot has

/** How it works: a page for each thing lunch does, a small picture that plays and a line or two under it. Drag it, or use the button, the dots or
 *  the arrow keys. onPlay: starts someone off who isn't logged in yet. Without it the last button only closes. */
export default function OnboardingModal({ onClose, onPlay }) {
  useBack(useIsPresent(), onClose);
  const [step, setStep] = useState(0),
    [reach, setReach] = useState(0),
    [phone] = useState(() => window.innerWidth < 600),
    still = useReducedMotion();
  const view = useRef(null),
    x = useMotionValue(0),
    wide = useRef(1),
    at = useRef(0),
    next = useRef(null);
  const pill = useTransform(x, v => Math.min(LAST, Math.max(0, -v / wide.current)) * SLOT);
  const go = n => {
    const to = Math.min(LAST, Math.max(0, n));
    if (to !== at.current) haptic.select();
    at.current = to;
    setStep(to);
    if (still) x.jump(-to * wide.current);
    else animate(x, -to * wide.current, MOVE);
  };
  const done = () => {
    onClose();
    if (at.current === LAST) onPlay?.();
  };

  useEffect(() => {
    // the pages stay lined up when the window changes size
    const o = new ResizeObserver(() => {
      wide.current = view.current?.clientWidth || 1;
      setReach(LAST * wide.current);
      x.jump(-at.current * wide.current);
    });
    o.observe(view.current);
    next.current.focus({ preventScroll: true });
    return () => o.disconnect();
  }, [x]);
  useEffect(() => {
    const key = e => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(at.current + 1);
      else if (e.key === "ArrowLeft") go(at.current - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How it works"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 700,
        display: "flex",
        alignItems: phone ? "flex-end" : "center",
        justifyContent: "center",
        fontFamily: SF,
      }}
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.38, ease: DOWN.ease }}
        style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.38)" }}
      />
      <motion.div
        onClick={e => e.stopPropagation()}
        {...(still ? {} : phone ? DRAWER : RISE)}
        style={{
          position: "relative",
          width: phone ? "100%" : 480,
          background: CARD,
          borderRadius: phone ? "28px 28px 0 0" : 30,
          overflow: "hidden",
          boxShadow: "0 24px 64px rgba(0,0,0,0.18)",
          paddingBottom: phone ? "env(safe-area-inset-bottom, 0px)" : 0,
        }}
      >
        <CloseBtn
          onClose={onClose}
          style={{
            position: "absolute",
            top: 14,
            right: 14,
            zIndex: 4,
            background: "rgba(255,255,255,.92)",
            color: TEXT,
          }}
        />
        <div ref={view} style={{ position: "relative", overflow: "hidden" }}>
          <motion.div
            drag="x"
            dragDirectionLock
            dragMomentum={false}
            dragElastic={0.12}
            dragConstraints={{ left: -reach, right: 0 }}
            onDragEnd={(_, i) => {
              const far = i.offset.x + i.velocity.x * 0.2,
                by = wide.current / 4;
              go(at.current + (far < -by ? 1 : far > by ? -1 : 0));
            }}
            style={{ x, display: "flex", touchAction: "pan-y", cursor: "grab" }}
          >
            {PAGES.map(({ title, line, says, scene }, i) => (
              <section
                key={title}
                ref={el => el && (el.inert = i !== step)}
                aria-label={`Step ${i + 1} of ${PAGES.length}`}
                style={{ flex: "0 0 100%", minWidth: 0 }}
              >
                <div role="img" aria-label={says} style={{ height: STAGE }}>
                  {scene(i === step)}
                </div>
                <div style={{ minHeight: 106, padding: "22px 26px 0", textAlign: "center", boxSizing: "border-box" }}>
                  <h2
                    style={{
                      margin: 0,
                      fontSize: 23,
                      fontWeight: 750,
                      letterSpacing: "-0.03em",
                      lineHeight: 1.2,
                      color: TEXT,
                    }}
                  >
                    {title}
                  </h2>
                  <p
                    style={{ margin: "7px 0 0", fontSize: 15.5, lineHeight: 1.4, color: MUTED, whiteSpace: "pre-line" }}
                  >
                    {line}
                  </p>
                </div>
              </section>
            ))}
          </motion.div>
        </div>
        <div style={{ position: "relative", display: "flex", width: SLOT * PAGES.length, margin: "10px auto 8px" }}>
          {PAGES.map((p, i) => (
            <button
              key={p.title}
              onClick={() => go(i)}
              aria-label={"Step " + (i + 1)}
              aria-current={i === step ? "step" : undefined}
              style={{
                width: SLOT,
                height: 32,
                padding: 0,
                border: "none",
                background: "none",
                display: "grid",
                placeItems: "center",
                cursor: "pointer",
              }}
            >
              <span style={{ width: 8, height: 8, borderRadius: 4, background: CARD3 }} />
            </button>
          ))}
          <motion.span
            aria-hidden="true"
            style={{
              x: pill,
              position: "absolute",
              left: 1,
              top: 12,
              width: SLOT - 2,
              height: 8,
              borderRadius: 4,
              background: BRAND,
              pointerEvents: "none",
            }}
          />
        </div>
        <div style={{ display: "flex", padding: "0 20px 20px" }}>
          <button
            ref={next}
            onClick={() => (step === LAST ? done() : go(step + 1))}
            style={{
              flex: 1,
              minWidth: 0,
              height: 58,
              border: "none",
              borderRadius: 999,
              background: BRAND,
              color: "#fff",
              fontFamily: SF,
              fontSize: 16,
              fontWeight: 700,
              whiteSpace: "nowrap",
              cursor: "pointer",
            }}
          >
            {step < LAST ? "Next" : onPlay ? "Play with 1,000 testnet USDC" : "Start playing"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
