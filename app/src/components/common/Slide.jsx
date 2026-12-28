import { useLayoutEffect, useRef } from "react";
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";

const MOVE = { duration: 0.42, ease: [0.32, 0.72, 0, 1] };
/** Back to the top on the same curve, or to `goal`: how far down to stop, asked on every frame because the page can still be opening. The browser's own smooth scroll gives up when something on the page changes height on the way. */
export const toTop = (goal = () => 0) => {
  const from = window.scrollY,
    run = animate(0, 1, { ...MOVE, onUpdate: k => window.scrollTo(0, from + (goal() - from) * k) });
  for (const e of ["wheel", "touchstart"]) window.addEventListener(e, () => run.stop(), { once: true, passive: true });
};

/** What a box holds changed: its height follows on the same curve instead of jumping. */
function useHeight(box, at) {
  const still = useReducedMotion(),
    was = useRef(null);
  useLayoutEffect(() => {
    const el = box.current,
      h = el.offsetHeight,
      from = was.current;
    was.current = { at, h };
    if (still || !from || from.at === at || from.h === h) return;
    el.style.height = from.h + "px"; // before anything is drawn, or the new height shows for one frame
    const run = animate(
      el,
      { height: [from.h, h] },
      {
        ...MOVE,
        onComplete: () => {
          el.style.height = "";
        },
      },
    );
    return () => {
      run.stop();
      el.style.height = "";
    };
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (was.current?.at === at && !box.current.style.height) was.current.h = box.current.offsetHeight;
  });
  return still;
}

/** What it holds changes in place: nothing travels, only the height moves. at: what's showing. */
export function Settle({ at, children }) {
  const box = useRef(null);
  useHeight(box, at);
  return (
    <div ref={box} style={{ overflow: "clip" }}>
      {children}
    </div>
  );
}

/** Swaps what a card shows the way the drawer moves: the next one slides in solid as the old one leaves, and the card's height goes
 *  with it. at: what's showing. back: slide the other way. axis "y" is for a line of text. */
export default function Slide({ at, back, axis = "x", style, children }) {
  const box = useRef(null),
    still = useHeight(box, at),
    far = d => ({ [axis]: d ? "-104%" : "104%" });
  return (
    <div ref={box} style={{ position: "relative", overflow: "clip", ...style }}>
      <AnimatePresence initial={false} mode="popLayout" custom={back}>
        <motion.div
          key={at}
          custom={back}
          variants={{ in: far, on: { x: 0, y: 0 }, out: d => far(!d) }}
          initial="in"
          animate="on"
          exit="out"
          transition={still ? { duration: 0 } : MOVE}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
