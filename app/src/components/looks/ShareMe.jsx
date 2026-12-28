import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useIsPresent, useReducedMotion } from "motion/react";
import { thing } from "../../../../engine/looks.js";
import { BRAND, SF, TEXT } from "../../constants/theme";
import { useLook } from "../../hooks/useLooks";
import { haptic } from "../../utils/haptic";
import { useBack } from "../../utils/route";
import send from "../../utils/share";
import { plainOf } from "../common/Face";
import Sticker from "../common/Sticker";
import { toast } from "../common/Toast";
import { artOf, H, paint, W } from "./me";
import { IN, OUT } from "./Room";

/** You as a picture to send: what you wear, where you stand and how you've done, with a link to your page. facts: up to three [number, what it counts]. */
export default function ShareMe({ who, name, facts, phone, onClose }) {
  useBack(useIsPresent(), onClose);
  const look = useLook(who),
    wear = { ...look, pic: look.pic ?? plainOf(who) },
    it = wear.sticker && thing("sticker", wear.sticker),
    cvs = useRef(null),
    paper = useRef(null),
    art = useRef(null),
    first = useRef(null),
    still = useReducedMotion(),
    [here, setHere] = useState(false);
  useEffect(() => {
    let raf,
      gone = false,
      last = 0;
    const c = cvs.current.getContext("2d"),
      t0 = performance.now();
    artOf(wear, paper.current).then(a => {
      if (gone) return;
      art.current = a;
      paint(c, a, name, facts);
      setHere(true);
      if (still || !a.figure.some(s => s.frames > 1)) return;
      const tick = t => {
        if (t - last > 60) {
          last = t;
          paint(c, a, name, facts, t - t0);
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    first.current.focus({ preventScroll: true });
    const key = e => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", key);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const url = `${location.origin}/#/player/${who}`;
  const share = () => {
    if (!art.current) return;
    haptic.light();
    const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
    paint(c.getContext("2d"), art.current, name, facts);
    c.toBlob(async blob => {
      const file = new File([blob], "lunch.png", { type: "image/png" });
      if (phone && navigator.canShare?.({ files: [file] }))
        return navigator.share({ files: [file], text: url }).catch(() => {});
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "lunch.png" });
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success("Picture saved");
    }, "image/png");
  };
  const button = {
      flex: 1,
      minHeight: 54,
      borderRadius: 999,
      border: "none",
      fontFamily: SF,
      fontSize: 16.5,
      fontWeight: 700,
      cursor: "pointer",
      whiteSpace: "nowrap",
    },
    away = { y: "calc(50dvh + 50% + 40px)" };
  return createPortal(
    <div
      ref={first}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`${name}, to share`}
      onClick={e => e.target === e.currentTarget && onClose()}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 750,
        outline: "none",
        display: "grid",
        placeItems: "center",
        padding: 20,
        overflow: "hidden",
      }}
    >
      <motion.div
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.34, ease: OUT }}
        style={{ position: "absolute", inset: 0, background: "rgba(10,20,30,.5)" }}
      />
      {it && (
        <span ref={paper} style={{ position: "absolute", left: -999 }}>
          <Sticker day skin={it.look} lines={it.lines} width={96} high={78} tilt={0} />
        </span>
      )}
      <motion.div
        initial={still ? false : away}
        animate={here ? { y: 0, transition: { duration: 0.42, ease: IN } } : undefined}
        exit={still ? {} : { ...away, transition: { duration: 0.36, ease: OUT } }}
        style={{ position: "relative", width: "min(100%, 380px, calc((100dvh - 120px) * 0.8))" }}
      >
        <canvas
          ref={cvs}
          width={W}
          height={H}
          aria-hidden="true"
          style={{
            display: "block",
            width: "100%",
            aspectRatio: "4 / 5",
            borderRadius: 32,
            background: "#fff",
            boxShadow: "0 24px 70px rgba(0,0,0,.34)",
          }}
        />
        <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
          <button onClick={() => send({ url }, false)} style={{ ...button, background: "#fff", color: TEXT }}>
            Copy link
          </button>
          <button onClick={share} style={{ ...button, background: BRAND, color: "#fff" }}>
            {phone ? "Share" : "Save picture"}
          </button>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
