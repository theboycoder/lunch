import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useIsPresent, useReducedMotion } from "motion/react";
import { toast } from "./Toast";
import { BRAND, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils/haptic";
import { useBack } from "../../utils/route";
import { sfxLoss, sfxWin } from "../../utils/sfx";
import Confetti from "./Confetti";
import { artOf, H, paint, W } from "./card";

const TIME = 1300,
  RISE = 460,
  BITE = 620; // it slides up, the line is drawn, and then the coin gets bitten
const cash = n => "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** How a call or a trade ended: one picture, drawn in front of you, that you can share. A win gets the noise, a loss stays calm.
 *  amount: made or lost. put: what went in. line: [[ms, price], ...]. entry: the price it was decided against. way: 1 if higher won, -1 if lower. after: what the fees came to, for a trade. note: a few more words under the percent. coin: "btc" or "xlm". */
export default function Result({ mobile, onClose, coin = "btc", ...r }) {
  useBack(useIsPresent(), onClose);
  const cvs = useRef(null),
    art = useRef(null),
    first = useRef(null),
    still = useReducedMotion(),
    won = r.amount > 0,
    [party, setParty] = useState(false);
  useEffect(() => {
    const ctx = cvs.current.getContext("2d"),
      back = document.activeElement;
    let raf,
      gone = false,
      chomps = 0;
    const end = () => {
      if (won) {
        sfxWin();
        haptic.success();
        if (!still) setParty(true);
      }
    };
    Promise.all([artOf(coin, won, r.line?.length > 1 ? 1 : 2.1), document.fonts?.ready]).then(([a]) => {
      if (gone) return;
      art.current = a;
      const t0 = performance.now();
      const frame = t => {
        const at = Math.max(0, t - t0 - RISE),
          k = still ? 1 : Math.min(1, at / TIME),
          b = still ? 1 : won ? Math.min(1, Math.max(0, (at - TIME - 90) / BITE)) : 1;
        paint(ctx, r, a, 1 - (1 - k) ** 3, b);
        if (won && !still && Math.floor(b * 3.999) > chomps) {
          chomps++;
          haptic.light();
        }
        if (k < 1 || b < 1) raf = requestAnimationFrame(frame);
        else end();
      };
      raf = requestAnimationFrame(frame);
    });
    if (!won) {
      sfxLoss();
      haptic.light();
    }
    first.current.focus({ preventScroll: true });
    document.documentElement.toggleAttribute("data-card", true); // nothing pops up over it
    const key = e => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => {
      gone = true;
      document.documentElement.toggleAttribute("data-card", false);
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", key);
      back?.focus?.({ preventScroll: true });
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const share = () => {
    if (!art.current) return;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    paint(c.getContext("2d"), r, art.current);
    c.toBlob(async blob => {
      const file = new File([blob], "lunch.png", { type: "image/png" });
      if (mobile && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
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
  };
  const down = { transform: `translateY(${Math.round(window.innerHeight * 0.95)}px)` };
  return createPortal(
    <div
      ref={first}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`${won ? "You won" : "You lost"} ${cash(r.amount)}. ${r.title}.`}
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
      {/* The dark behind fades by itself, so the card stays solid the whole way up and down */}
      <motion.div
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3, ease: [0.65, 0, 0.35, 1] }}
        style={{ position: "absolute", inset: 0, background: won ? "rgba(10,28,18,.62)" : "rgba(10,10,11,.45)" }}
      />
      <motion.div
        {...(still
          ? {}
          : {
              initial: down,
              animate: {
                transform: "translateY(0px)",
                transition: { duration: RISE / 1000, ease: [0.32, 0.72, 0, 1] },
              },
              exit: { ...down, transition: { duration: 0.36, ease: [0.65, 0, 0.35, 1] } },
            })}
        style={{ position: "relative", width: "min(100%, 372px, calc((100dvh - 130px) * 0.8))" }}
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
            borderRadius: 30,
            background: won ? "#bff3d1" : "#eeeef1",
            boxShadow: "0 24px 70px rgba(0,0,0,.34)",
          }}
        />
        <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
          <button onClick={share} style={{ ...button, background: "#fff", color: TEXT }}>
            Share
          </button>
          <button onClick={onClose} style={{ ...button, background: BRAND, color: "#fff" }}>
            Done
          </button>
        </div>
        {/* What happened, where anyone can check it */}
        {r.tx && (
          <a
            href={`https://stellar.expert/explorer/testnet/tx/${r.tx}`}
            target="_blank"
            rel="noreferrer"
            style={{
              ...button,
              display: "grid",
              placeItems: "center",
              boxSizing: "border-box",
              width: "100%",
              marginTop: 10,
              background: "#fff",
              color: TEXT,
              textDecoration: "none",
            }}
          >
            See transaction
          </a>
        )}
      </motion.div>
      {party && <Confetti onDone={() => setParty(false)} />}
    </div>,
    document.body,
  );
}
