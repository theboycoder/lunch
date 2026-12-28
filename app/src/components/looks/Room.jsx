import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import { LIVE, thing } from "../../../../engine/looks.js";
import { SF, TEXT } from "../../constants/theme";
import { useBack } from "../../utils/route";
import { Cut, On, Reel, onOf } from "../common/Face";
import { Line } from "../common/Status";
import Sticker from "../common/Sticker";
import CloseBtn from "../layout/CloseBtn";

export const IN = [0.32, 0.72, 0, 1],
  OUT = [0.65, 0, 0.35, 1];
/** Loaded before it's shown, but never a reason to hang. */
export const soon = src =>
  new Promise(r => {
    const i = new Image();
    i.onload = i.onerror = r;
    i.src = src;
    setTimeout(r, 2500);
  });
export const placeOf = id => `/looks/${thing("pic", id) && id !== "prop" ? id + "-place" : "hill"}.webp`;
/** The figure and its place, loaded. */
export const ready = id =>
  Promise.all([soon(placeOf(id)), soon(`/looks/${id}-cut.webp`), LIVE.includes(id) && soon(`/looks/${id}-scene.webp`)]);

/** How big a figure stands: as big as there's room for. */
const SIZE = max => `min(116cqw, 100cqh, ${max}px)`;
/** Somewhere to stand: the whole phone, or a tall card in the middle of a bigger screen. id: whose place it is. When that changes the new one slides up over the old.
 *  stage: { top, bottom, max } is where the figure stands, so the place behind it is the same size as in its picture. over: how far below that the place still shows. */
export default function Room({ id, label, left, onClose, stage, children, z = 690 }) {
  useBack(useIsPresent(), onClose);
  const still = useReducedMotion(),
    [phone] = useState(() => window.innerWidth < 600),
    top = useRef(0),
    away = phone ? "100%" : "calc(50dvh + 50% + 40px)";
  useEffect(() => {
    const k = e => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const src = placeOf(id);
  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: z, display: "grid", placeItems: "center" }} onClick={onClose}>
      {!phone && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.38, ease: OUT }}
          style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.38)" }}
        />
      )}
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={e => e.stopPropagation()}
        initial={still ? false : { y: away }}
        animate={{ y: 0, transition: { duration: 0.42, ease: IN } }}
        exit={still ? {} : { y: away, transition: { duration: 0.38, ease: OUT } }}
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          width: phone ? "100%" : 440,
          height: phone ? "100%" : "min(780px, calc(100dvh - 40px))",
          borderRadius: phone ? 0 : 32,
          background: "#4f9df0",
          overflow: "hidden",
          isolation: "isolate",
          fontFamily: SF,
          touchAction: "manipulation",
        }}
      >
        <AnimatePresence initial={false}>
          <Place
            key={src}
            src={src}
            live={!still && LIVE.includes(id) && thing("pic", id)}
            top={top}
            still={still}
            stage={stage}
          />
        </AnimatePresence>
        <div
          style={{
            position: "absolute",
            zIndex: 6,
            left: 16,
            right: 16,
            top: "max(16px, env(safe-area-inset-top, 0px))",
            display: "flex",
            justifyContent: "space-between",
            pointerEvents: "none",
          }}
        >
          <span style={{ pointerEvents: "auto" }}>{left}</span>
          <CloseBtn
            onClose={onClose}
            style={{ width: 44, height: 44, background: "rgba(255,255,255,.92)", color: TEXT, pointerEvents: "auto" }}
          />
        </div>
        {children}
      </motion.div>
    </div>,
    document.body,
  );
}
/** The place is drawn from where the picture of it is taken: the picture is the middle 480 of its 1344 x 1152 (art/avatars/build.sh). So it's laid right behind the figure at that size, or bigger when that wouldn't cover. */
const EDGE = "transparent, #000 12%, #000 88%, transparent";
function Place({ src, live, top, still, stage: { top: above, bottom, over = bottom, max } }) {
  const [z] = useState(() => (top.current += 1)); // the newest is on top; the one it covers stays until it's covered
  const tall = `max(2.4 * ${SIZE(max)}, 100cqh + 2 * max(${above}, ${over}), 85.8cqw)`,
    side = `calc(${tall} * 0.5417)`;
  return (
    <motion.div
      aria-hidden="true"
      initial={still ? false : { y: "100%" }}
      animate={{ y: 0 }}
      exit={{ opacity: 1, transition: { duration: 0.5 } }}
      transition={{ duration: 0.46, ease: IN }}
      style={{ position: "absolute", inset: 0, zIndex: z - 1000, overflow: "hidden" }}
    >
      <div style={{ position: "absolute", left: 0, right: 0, top: above, bottom, containerType: "size" }}>
        <img
          src={src}
          alt=""
          draggable={false}
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            translate: "-50% -50%",
            maxWidth: "none",
            aspectRatio: "7 / 6",
            height: tall,
          }}
        />
        {live && (
          <span
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              translate: "-50% -50%",
              width: side,
              height: side,
              overflow: "hidden",
              maskImage: `linear-gradient(90deg, ${EDGE}), linear-gradient(${EDGE})`,
              maskComposite: "intersect",
            }}
          >
            <Reel src={`/looks/${live.id}-scene.webp`} frames={live.frames} secs={live.secs} moves />
          </span>
        )}
      </div>
    </motion.div>
  );
}

const drop = {
  hat: { from: { y: "-52%", rotate: 14 }, to: { type: "spring", stiffness: 400, damping: 20 } },
  shades: { from: { y: "-46%", rotate: -16 }, to: { type: "spring", stiffness: 420, damping: 21 } },
  mouth: { from: { x: "46%", y: "-10%", rotate: 40 }, to: { type: "spring", stiffness: 380, damping: 22 } },
  hand: { from: { x: "30%", y: "44%", rotate: 18 }, to: { type: "spring", stiffness: 340, damping: 21 } },
};
/** Someone, as big as there's room for, with all of it on. Things drop onto them and fly off again. id: the picture. wear: { hat, shades, mouth, hand, line, sticker }. */
export function Figure({ id, wear = {}, signs, max = 480 }) {
  const still = useReducedMotion(),
    it = wear.sticker && thing("sticker", wear.sticker),
    full = { position: "absolute", inset: 0 };
  return (
    <span
      aria-hidden="true"
      style={{ position: "relative", display: "block", width: "100%", height: "100%", containerType: "size" }}
    >
      <span
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          translate: "-50% -50%",
          width: SIZE(max),
          height: SIZE(max),
        }}
      >
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={id}
            initial={still ? false : { y: "60%", scaleY: 0.5, scaleX: 1.12 }}
            animate={{ y: 0, scaleY: 1, scaleX: 1 }}
            exit={still ? {} : { y: "-150%", rotate: -14, transition: { duration: 0.34, ease: [0.5, 0, 0.9, 0.5] } }}
            transition={{ type: "spring", stiffness: 330, damping: 19 }}
            style={{ ...full, transformOrigin: "50% 84%" }}
          >
            <span
              style={{
                position: "absolute",
                left: "26%",
                right: "14%",
                bottom: "4%",
                height: "15%",
                borderRadius: "50%",
                background: "radial-gradient(closest-side, rgba(8,24,20,.5), rgba(8,24,20,0))",
              }}
            />
            <span style={{ ...full, overflow: "hidden" }}>
              <Cut id={id} on={onOf(wear)} moves={!still} />
            </span>
            <AnimatePresence initial={false}>
              {onOf(wear).map(x => {
                const d = drop[x.kind];
                return (
                  <motion.span
                    key={x.id}
                    initial={still ? false : { ...d.from, opacity: 0 }}
                    animate={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                    exit={
                      still ? {} : { ...d.from, opacity: 0, transition: { duration: 0.2, ease: [0.5, 0, 0.9, 0.6] } }
                    }
                    transition={{ ...d.to, opacity: { duration: 0.08 } }}
                    style={{ ...full, overflow: "hidden", transformOrigin: "50% 40%" }}
                  >
                    <On x={x} pic={id} moves={!still} />
                  </motion.span>
                );
              })}
            </AnimatePresence>
          </motion.span>
        </AnimatePresence>
        {signs && (
          <>
            <span style={{ position: "absolute", left: "50%", bottom: "2%", translate: "-50% 0" }}>
              <AnimatePresence initial={false} mode="popLayout">
                {wear.line && (
                  <motion.span
                    key={wear.line}
                    initial={still ? false : { y: 18, scale: 0.6 }}
                    animate={{ y: 0, scale: 1 }}
                    exit={{ scale: 0, transition: { duration: 0.14 } }}
                    transition={{ type: "spring", stiffness: 420, damping: 22 }}
                    style={{ display: "block" }}
                  >
                    <Line id={wear.line} h={30} />
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
            <span style={{ position: "absolute", left: "2%", top: "47%" }}>
              <AnimatePresence initial={false} mode="popLayout">
                {it && (
                  <motion.span
                    key={it.id}
                    initial={still ? false : { scale: 2.1, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0, transition: { duration: 0.14 } }}
                    transition={{ type: "spring", stiffness: 480, damping: 24, opacity: { duration: 0.08 } }}
                    style={{ display: "block" }}
                  >
                    <Sticker day skin={it.look} lines={it.lines} width={96} high={78} tilt={-8} />
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
          </>
        )}
      </span>
    </span>
  );
}
