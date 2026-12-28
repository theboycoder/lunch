import { AnimatePresence, motion, useReducedMotion } from "motion/react";

/** A row that opens and closes on the drawer's curve, so whatever holds it grows and shrinks with it instead of snapping. */
export default function Reveal({ show, children }) {
  const still = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={{ height: 0, overflow: "hidden" }}
          exit={{ height: 0, overflow: "hidden" }}
          animate={{ height: "auto", transitionEnd: { overflow: "visible" } }} // visible once open: the tips inside hang out of it
          transition={{ duration: still ? 0 : 0.42, ease: [0.32, 0.72, 0, 1] }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** One of a list, inside AnimatePresence: it opens its own space when it's added and closes it when it goes. */
export const Fold = ({ children }) => (
  <motion.div
    initial={{ height: 0 }}
    animate={{ height: "auto" }}
    exit={{ height: 0 }}
    transition={{ duration: 0.42, ease: [0.32, 0.72, 0, 1] }}
    style={{ overflow: "hidden" }}
  >
    {children}
  </motion.div>
);
