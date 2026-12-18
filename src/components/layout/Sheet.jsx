import { useEffect } from "react";
import { motion, useDragControls, useReducedMotion } from "motion/react";
import { CARD, CARD3, BORDER, SF } from "../../constants/theme";

// A bottom drawer, the same on phones and desktop: it rises on the trade drawer's curve, drags down by its
// handle to close, and closes on a tap outside or Escape. Mount it inside AnimatePresence so it can glide out.
export default function Sheet({ onClose, label, mobile, children }) {
  const still = useReducedMotion();
  const drag = useDragControls();
  useEffect(() => {
    const k = e => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <>
      <motion.div onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: [0.65, 0, 0.35, 1] }}
        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.3)", zIndex: 700 }} />
      <motion.div role="dialog" aria-modal="true" aria-label={label}
        initial={still ? false : { y: "100%" }} animate={{ y: 0, transition: { duration: 0.42, ease: [0.32, 0.72, 0, 1] } }}
        exit={{ y: "110%", transition: { duration: 0.34, ease: [0.65, 0, 0.35, 1] } }}
        drag="y" dragControls={drag} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => (info.offset.y > 90 || info.velocity.y > 600) && onClose()}
        style={{ position: "fixed", bottom: 0, left: 0, right: 0, margin: "0 auto", width: "100%", maxWidth: mobile ? "none" : 600, zIndex: 701,
          background: CARD, borderTop: "1px solid " + BORDER, borderRadius: "24px 24px 0 0", maxHeight: "calc(100dvh - 16px)", overflowY: "auto", overscrollBehavior: "contain",
          padding: `0 ${mobile ? 18 : 26}px calc(env(safe-area-inset-bottom, 0px) + 22px)`, fontFamily: SF, boxShadow: "0 -4px 40px rgba(0,0,0,0.09)" }}>
        <div onPointerDown={e => drag.start(e)} style={{ display: "flex", justifyContent: "center", padding: "10px 0 14px", cursor: "grab", touchAction: "none", position: "sticky", top: 0, zIndex: 2, background: CARD }}>
          <div style={{ width: 48, height: 5, borderRadius: 99, background: CARD3 }} />
        </div>
        {children}
      </motion.div>
    </>
  );
}
