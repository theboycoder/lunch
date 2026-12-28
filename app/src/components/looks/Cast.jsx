import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { USDC_LOGO } from "../../constants/config";
import { BRAND, CARD, DIM, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils";
import { solid } from "../agents/AgentCard";
import { Cut, On, onOf } from "../common/Face";
import { Line } from "../common/Status";
import { HILLS } from "./Parade";

// Who you could be: a picture, what it wears, and what it says.
const CAST = [
    [{ pic: "prop" }, "gm"],
    [{ pic: "cherry", hat: "hat-cowboy", mouth: "cig-red" }, "bro"],
    [{ pic: "crown", shades: "black" }, "money"],
    [{ pic: "smile" }, "vibes"],
    [{ pic: "blendy" }, "soup"],
    [{ pic: "bluey", hat: "hat-beanie", shades: "rose" }, "send"],
    [{ pic: "wizard" }, "few"],
    [{ pic: "grape", hat: "hat-party", hand: "tile" }, "wagmi"],
  ],
  N = CAST.length,
  MOVE = { duration: 0.55, ease: [0.32, 0.72, 0, 1] };

/** Your profile before you have one: the characters go by one at a time on their hill, and a tap on any brings it forward. */
export default function Cast({ mobile, big, onLogin }) {
  const [at, setAt] = useState(0),
    still = useReducedMotion(),
    size = big ? 300 : mobile ? 200 : 236,
    gap = big ? 256 : mobile ? 142 : 196;
  useEffect(() => {
    if (still) return;
    const t = setTimeout(() => document.hidden || setAt(n => n + 1), 2800);
    return () => clearTimeout(t);
  }, [at, still]);
  return (
    <section
      aria-label="Your character"
      style={{
        position: "relative",
        isolation: "isolate",
        borderRadius: 28,
        padding: 8,
        background: HILLS,
        overflow: "hidden",
        fontFamily: SF,
      }}
    >
      <div style={{ position: "relative", height: size + (big ? 130 : mobile ? 96 : 112) }}>
        {[-2, -1, 0, 1, 2].map(off => {
          const n = at + off,
            [wear, line] = CAST[((n % N) + N) % N],
            main = !off;
          return (
            <motion.button
              key={n}
              aria-label={main ? "Log in" : "Bring this one forward"}
              tabIndex={main ? 0 : -1}
              onClick={() => {
                haptic.light();
                if (main) onLogin();
                else setAt(n);
              }}
              initial={{ x: (off < 0 ? -3 : 3) * gap, scale: 0.56 }}
              animate={{ x: off * gap, scale: main ? 1 : 0.56 }}
              transition={still ? { duration: 0 } : MOVE}
              style={{
                position: "absolute",
                bottom: 4,
                left: `calc(50% - ${size / 2}px)`,
                width: size,
                height: size,
                padding: 0,
                border: "none",
                background: "none",
                transformOrigin: "50% 92%",
                cursor: "pointer",
                zIndex: main ? 1 : 0,
              }}
            >
              <span aria-hidden="true" style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
                <Cut id={wear.pic} on={onOf(wear)} moves />
                {onOf(wear).map(x => (
                  <On key={x.kind} x={x} pic={wear.pic} moves />
                ))}
              </span>
              {main && (
                <motion.span
                  initial={still ? false : { scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ ...MOVE, delay: 0.3 }}
                  style={{ position: "absolute", left: "50%", bottom: "100%", display: "flex", translate: "-50% 0" }}
                >
                  <Line id={line} h={34} />
                </motion.span>
              )}
            </motion.button>
          );
        })}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 14,
          padding: "14px 14px 14px 20px",
          borderRadius: 21,
          background: CARD,
        }}
      >
        <span>
          <span style={{ display: "block", fontSize: 14.5, color: DIM }}>Start with testnet USDC</span>
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              fontSize: 30,
              fontWeight: 760,
              letterSpacing: "-0.045em",
              lineHeight: 1.15,
              color: TEXT,
            }}
          >
            $1,000
            <img src={USDC_LOGO} alt="" width={21} height={21} />
          </span>
        </span>
        <button
          onClick={onLogin}
          style={{
            ...solid,
            minHeight: 54,
            padding: "0 32px",
            borderRadius: 999,
            background: BRAND,
            fontSize: 16.5,
            fontWeight: 700,
          }}
        >
          Log in
        </button>
      </div>
    </section>
  );
}
