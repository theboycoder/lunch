import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Sticker from "./Sticker";
import { Coin } from "./Party";
import { USDC_LOGO } from "../../constants/config";

let show = null;
const STAY = 1450;
let free = 0; // how long one stays, and when the screen is free again
/** Something of yours just went in: its sticker is slapped on the middle of the screen, coins jump, and it drops away again. Only for things that really happened.
 *  lines, tag, ball: see Sticker. says: the same, for someone who can't see it. It never takes a tap. */
export const stamp = s => {
  const now = Date.now(),
    at = Math.max(now, free);
  free = at + STAY + 420;
  setTimeout(() => show?.({ ...s, id: at }), at - now);
}; // one at a time: the next waits until the last one has dropped away
export const stamping = () => Date.now() < free;
/** What sits beside the words when it's a coin with a logo. */
export const logo = src => size => (
  <img src={src} alt="" width={size} height={size} style={{ display: "block", borderRadius: "50%" }} />
);
export const cashIn = amount => {
  stamp({
    lines: ["cash", "is in"],
    tag: `+$${amount.toLocaleString("en-US")}`,
    ball: logo(USDC_LOGO),
    says: "Testnet USDC is in",
  });
};

const JUMP = [
  [-150, -120, 30],
  [-96, -178, 22],
  [-30, -204, 26],
  [44, -190, 20],
  [104, -164, 32],
  [158, -104, 24],
]; // where each coin gets to at its highest, and its size
export default function Stamps() {
  const [s, setS] = useState(null),
    [on, setOn] = useState(false),
    still = useReducedMotion();
  useEffect(() => {
    show = setS;
    return () => {
      show = null;
    };
  }, []);
  useEffect(() => {
    if (!s) return;
    setOn(!!still);
    const tag = setTimeout(() => setOn(true), 300),
      off = setTimeout(() => setS(null), STAY);
    return () => {
      clearTimeout(tag);
      clearTimeout(off);
    };
  }, [s, still]);
  const away = {
    y: Math.round(window.innerHeight * 0.75),
    rotate: 14,
    transition: { duration: 0.36, ease: [0.65, 0, 0.35, 1] },
  };
  return createPortal(
    <div
      role="status"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 640,
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      <AnimatePresence>
        {s && (
          <motion.div
            key={s.id}
            style={{ gridArea: "1/1", position: "relative" }}
            initial={still ? false : { scale: 1.7, rotate: 12, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            exit={still ? {} : away}
            transition={{ type: "spring", stiffness: 520, damping: 21, opacity: { duration: 0.08 } }}
          >
            {!still &&
              JUMP.map(([x, y, size], i) => (
                <motion.span
                  key={i}
                  aria-hidden="true"
                  style={{ position: "absolute", left: "50%", top: "50%", marginLeft: -size / 2, perspective: 420 }}
                  initial={{ x: 0, y: 0 }}
                  animate={{ x: [0, x, x * 1.35], y: [0, y, 420] }}
                  transition={{
                    duration: 1.15,
                    delay: 0.1 + i * 0.015,
                    times: [0, 0.36, 1],
                    ease: ["easeOut", "easeIn"],
                  }}
                >
                  <Coin size={size} turn={0.7 + i * 0.08} />
                </motion.span>
              ))}
            <Sticker
              day
              lines={s.lines}
              fat={s.fat}
              lead={s.lead}
              tag={s.tag}
              ball={s.ball}
              off={!on}
              width={s.lines.length > 1 ? 280 : 260}
            />
            <span
              style={{
                position: "absolute",
                width: 1,
                height: 1,
                overflow: "hidden",
                clipPath: "inset(50%)",
                whiteSpace: "nowrap",
              }}
            >
              {s.says}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
