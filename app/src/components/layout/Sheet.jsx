import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useDragControls, useIsPresent, useReducedMotion } from "motion/react";
import { CARD, CARD3, BORDER, SF } from "../../constants/theme";
import { toast, useDock } from "../common/Toast";
import CloseBtn from "./CloseBtn";
import Pop from "./Pop";
import { useBack } from "../../utils/route";

// A pop-up in the middle of the screen, or on a phone a drawer from the bottom. Its own width check, not `mobile`: that's true up
// to 768 px, for page layout, and a drawer looks wrong in a small desktop window. Mount it inside AnimatePresence so it can glide out.
// It lives on the body: inside a page, the page's own load-in fade (.page>*>* in global.js) would replace the slide.
// footer: stays in view at the bottom while the rest scrolls under it.
export default function Sheet({ children, footer, ...rest }) {
  const [phone] = useState(() => window.innerWidth < 600);
  // The X floats, so whatever comes first sits beside it, and it stays in the corner while the rest scrolls.
  const inside = side => (
    <>
      <CloseBtn
        onClose={rest.onClose}
        style={{
          float: "right",
          position: "sticky",
          top: phone ? 25 : -4 /* counted from inside the padding */,
          zIndex: 3,
          margin: "-4px -6px 0 14px",
        }}
      />
      {children}
      {footer && (
        <div
          data-foot=""
          style={{
            position: "sticky",
            bottom: 0,
            zIndex: 2,
            margin: `0 -${side}px`,
            padding: `14px ${side}px ${phone ? "calc(env(safe-area-inset-bottom, 0px) + 18px)" : "20px"}`,
            background: `linear-gradient(transparent, ${CARD} 14px)`,
          }}
        >
          {footer}
        </div>
      )}
    </>
  );
  if (phone)
    return (
      <Drawer {...rest} flush={!!footer}>
        {inside(18)}
      </Drawer>
    );
  return createPortal(
    <Pop label={rest.label} onClose={rest.onClose} width={480}>
      <div
        className="hush"
        style={{
          padding: footer ? "26px 26px 0" : 26,
          maxHeight: "calc(100dvh - 48px)",
          overflowY: "auto",
          overscrollBehavior: "contain",
        }}
      >
        {inside(26)}
      </div>
    </Pop>,
    document.body,
  );
}

// It rises on the trade drawer's curve, drags down by its handle to close, and closes on a tap outside or Escape.
function Drawer({ onClose, label, children, flush }) {
  const still = useReducedMotion();
  const drag = useDragControls(),
    here = useIsPresent(),
    dock = useDock(here, true);
  useBack(here, onClose);
  useEffect(() => {
    toast.clear();
  }, []); // nothing old over its button
  useEffect(() => {
    const k = e => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return createPortal(
    <>
      <motion.div
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.38, ease: [0.32, 0.72, 0, 1] } }}
        exit={{ opacity: 0, transition: { duration: 0.34, ease: [0.65, 0, 0.35, 1] } }}
        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.3)", zIndex: 700 }}
      />
      <motion.div
        ref={dock}
        layoutScroll
        className="hush"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        initial={still ? false : { y: "100%" }}
        animate={{ y: 0, transition: { duration: 0.38, ease: [0.32, 0.72, 0, 1] } }}
        exit={{ y: "110%", transition: { duration: 0.34, ease: [0.65, 0, 0.35, 1] } }}
        drag="y"
        dragControls={drag}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => (info.offset.y > 90 || info.velocity.y > 600) && onClose()}
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 701,
          background: CARD,
          borderTop: "1px solid " + BORDER,
          borderRadius: "24px 24px 0 0",
          maxHeight: "calc(100dvh - 16px)",
          overflowY: "auto",
          overscrollBehavior: "contain",
          padding: flush ? "0 18px" : `0 18px calc(env(safe-area-inset-bottom, 0px) + 22px)`,
          fontFamily: SF,
          boxShadow: "0 -4px 40px rgba(0,0,0,0.09)",
        }}
      >
        <div
          onPointerDown={e => drag.start(e)}
          style={{
            display: "flex",
            justifyContent: "center",
            padding: "10px 0 14px",
            cursor: "grab",
            touchAction: "none",
            position: "sticky",
            top: 0,
            zIndex: 2,
            background: CARD,
          }}
        >
          <div style={{ width: 48, height: 5, borderRadius: 99, background: CARD3 }} />
        </div>
        {children}
      </motion.div>
    </>,
    document.body,
  );
}
