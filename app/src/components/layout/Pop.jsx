import { useEffect } from "react";
import { motion, useIsPresent, useReducedMotion } from "motion/react";
import { CARD, SF } from "../../constants/theme";
import { useBack } from "../../utils/route";

const GLIDE = [0.65, 0, 0.35, 1];
/** A card in the middle of the screen comes and goes the way the bet drawer does: solid, from below the bottom edge, on the same curves. */
export const RISE = {
  initial: { transform: "translateY(calc(50dvh + 50% + 80px))" },
  animate: { transform: "translateY(0px)", transition: { duration: 0.42, ease: [0.32, 0.72, 0, 1] } },
  exit: { transform: "translateY(calc(50dvh + 50% + 80px))", transition: { duration: 0.38, ease: GLIDE } },
};

/** A centered pop-up over the page. Mount it inside AnimatePresence so it leaves as smoothly as it came. */
export default function Pop({ label, onClose, width = 420, children }) {
  const still = useReducedMotion();
  const here = useIsPresent();
  useBack(here, onClose);
  useEffect(() => {
    const k = e => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    // inert while leaving: a second tap or Enter on Confirm must not place a second call.
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={onClose}
      ref={el => el && (el.inert = !here)}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 600,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: SF,
      }}
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.38, ease: GLIDE }}
        style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.38)" }}
      />
      <motion.div
        onClick={e => e.stopPropagation()}
        {...(still ? {} : RISE)}
        style={{
          position: "relative",
          background: CARD,
          borderRadius: 22,
          width: `min(${width}px,92vw)`,
          overflow: "hidden",
          boxShadow: "0 24px 64px rgba(0,0,0,0.14),0 4px 16px rgba(0,0,0,0.08)",
        }}
      >
        {children}
      </motion.div>
    </div>
  );
}
