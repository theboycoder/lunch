import { motion, useReducedMotion } from "motion/react";
import { TEXT, MUTED, GREEN, RED, SF } from "../../constants/theme";
import { chunky } from "./Playbook";

// Each rule is a tiny scene in ink with one colour, with the onboarding's springy timing.
const W = "#1f1f23", ORANGE = "#f7931a";
const boing = { type: "spring", stiffness: 420, damping: 12 };
const forever = (duration, times, extra) => ({ duration, times, repeat: Infinity, ease: "easeInOut", ...extra });

// The house hangs one price tag, and everyone pays it.
function PriceTag({ still }) {
  return (
    <motion.g initial={false} animate={still ? {} : { rotate: [-12, 12, -12] }} transition={forever(2.6)} style={{ originX: "28px", originY: "6px" }}>
      <path d="M28 6 V16" stroke={W} strokeWidth="2" strokeLinecap="round" />
      <circle cx="28" cy="6" r="2.4" fill={W} />
      <rect x="12" y="16" width="32" height="22" rx="6" fill={ORANGE} />
      <text x="28" y="32" textAnchor="middle" fontFamily={SF} fontSize="12" fontWeight="800" fill="#fff">52%</text>
    </motion.g>
  );
}

// A stopwatch: the hand sweeps 2 seconds, then the call fills with a check.
function Stopwatch({ still }) {
  return (
    <g>
      <rect x="25" y="6" width="6" height="5" rx="1.5" fill={W} />
      <circle cx="28" cy="31" r="17" stroke={W} strokeWidth="2.4" fill="none" />
      <motion.path d="M28 31 V19" stroke={W} strokeWidth="2.6" strokeLinecap="round" initial={false}
        animate={still ? {} : { rotate: [0, 360, 360, 360] }} transition={forever(2.8, [0, 0.55, 0.9, 1], { ease: "linear" })} style={{ originX: "28px", originY: "31px" }} />
      <motion.g initial={false} animate={still ? { scale: 0 } : { scale: [0, 0, 1.2, 1, 1, 0] }} transition={forever(2.8, [0, 0.55, 0.64, 0.7, 0.9, 1])} style={{ originX: "28px", originY: "31px" }}>
        <circle cx="28" cy="31" r="12" fill={GREEN} />
        <path d="M22.5 31.5 L26.5 35.5 L33.5 27.5" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </motion.g>
    </g>
  );
}

// A gate arm drops across the road with a bounce: betting's closed.
function Gate({ still }) {
  return (
    <g>
      <rect x="8" y="22" width="6" height="26" rx="2" fill={W} />
      <motion.g initial={false} animate={still ? { rotate: 0 } : { rotate: [-80, -80, 0, -6, 0, 0, -80] }}
        transition={forever(3.2, [0, 0.25, 0.42, 0.5, 0.56, 0.86, 1])} style={{ originX: "11px", originY: "25px" }}>
        <rect x="9" y="22" width="40" height="7" rx="3.5" fill={RED} />
        {[18, 28, 38].map(x => <rect key={x} x={x} y="22" width="4" height="7" fill="#fff" />)}
      </motion.g>
      <motion.circle cx="44" cy="44" r="3" fill={RED} initial={false} animate={still ? {} : { opacity: [1, 0.2, 1] }} transition={forever(1.2)} />
    </g>
  );
}

// 95% runs at a wall, bounces off, and gets crossed out.
function Bounce({ still }) {
  return (
    <g>
      <path d="M46 10 V46" stroke={W} strokeWidth="3" strokeLinecap="round" strokeDasharray="1 5" />
      <motion.g initial={false} animate={still ? {} : { x: [-6, 8, 2, 3, -6] }} transition={forever(2.8, [0, 0.35, 0.45, 0.85, 1])}>
        <rect x="6" y="18" width="34" height="20" rx="10" fill={W} />
        <text x="23" y="32" textAnchor="middle" fontFamily={SF} fontSize="11.5" fontWeight="800" fill="#fff">95%</text>
      </motion.g>
      <motion.path d="M10 40 L38 16" stroke={RED} strokeWidth="3.2" strokeLinecap="round" initial={false}
        animate={still ? { pathLength: 1 } : { pathLength: [0, 0, 1, 1, 0] }} transition={forever(2.8, [0, 0.42, 0.55, 0.85, 1])} />
    </g>
  );
}

// A gauge's needle climbs to your limit and stops there with a bump.
function Gauge({ still }) {
  return (
    <g>
      <path d="M10 40 A 18 18 0 0 1 46 40" stroke={W} strokeWidth="3" fill="none" strokeLinecap="round" strokeOpacity="0.2" />
      <path d="M41 27 L46 24" stroke={RED} strokeWidth="3.4" strokeLinecap="round" />
      <motion.path d="M28 40 L28 25" stroke={W} strokeWidth="3" strokeLinecap="round" initial={false}
        animate={still ? { rotate: 50 } : { rotate: [-80, 56, 50, 54, 50, 50, -80] }} transition={forever(3.2, [0, 0.4, 0.46, 0.5, 0.54, 0.85, 1])}
        style={{ originX: "28px", originY: "40px" }} />
      <circle cx="28" cy="40" r="3.6" fill={W} />
    </g>
  );
}

// A metronome ticks, one call each beat.
function Metronome({ still }) {
  return (
    <g>
      <path d="M18 48 L24 10 H32 L38 48 Z" stroke={W} strokeWidth="2.4" fill="none" strokeLinejoin="round" />
      <motion.g initial={false} animate={still ? {} : { rotate: [-24, 24, -24] }} transition={forever(2, [0, 0.5, 1])} style={{ originX: "28px", originY: "44px" }}>
        <path d="M28 44 V14" stroke={W} strokeWidth="2.4" strokeLinecap="round" />
        <rect x="24" y="20" width="8" height="6" rx="2" fill={ORANGE} />
      </motion.g>
      {[[8, 0], [48, 1]].map(([x, i]) => (
        <motion.circle key={x} cx={x} cy="14" r="3.4" fill={ORANGE} initial={false}
          animate={still ? {} : { scale: [0, 1.3, 0] }} transition={{ ...forever(2, [0, 0.12, 0.3]), delay: i }} style={{ originX: x + "px", originY: "14px" }} />
      ))}
    </g>
  );
}

const RULES = [
  ["Same odds for everyone", "The house prices both sides from the live BTC price. Nobody brings their own odds.", PriceTag],
  ["Money first, odds after", "Your stake is taken the moment you call, then the odds are set at the price a few seconds later. No take-backs.", Stopwatch],
  ["Betting stops near the end", "20 seconds before a 2 min round ends. A minute for 15 min, 3 for an hour.", Gate],
  ["No sure things", "Once a side costs 95% or more, it can't be called.", Bounce],
  ["Your limits hold", "At most $5 a round per wallet, and $20 paid on one call. Agents also keep your lunch money and end date.", Gauge],
  ["One call a second", "Per agent, so nobody floods a round.", Metronome],
];

// One rule sheet: short rows in a single card, hairlines between them, two columns on desktop.
export default function HouseRules({ mobile }) {
  const still = useReducedMotion();
  return (
    <section style={{ marginTop: 32, fontFamily: SF }}>
      <div style={{ fontSize: 20, fontWeight: 800, color: TEXT, letterSpacing: "-0.02em" }}>House rules</div>
      <div style={{ fontSize: 14, color: MUTED, marginTop: 4 }}>They hold for every trader and every agent. Nobody can change them.</div>
      <div style={{ ...chunky, marginTop: 14, padding: 0, overflow: "hidden", display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 1, background: "#ececf0" }}>
        {RULES.map(([title, text, Scene], i) => (
          <motion.div key={title} whileHover={still ? undefined : "hover"} style={{ display: "flex", gap: 14, alignItems: "center", padding: mobile ? "14px 16px" : "16px 20px", background: "#fff" }}>
            <motion.div variants={{ hover: { rotate: i % 2 ? 5 : -5, scale: 1.06 } }} transition={boing}
              style={{ width: 48, height: 48, borderRadius: 14, background: "#f4f4f6", flexShrink: 0, display: "grid", placeItems: "center" }}>
              <svg width="42" height="42" viewBox="0 0 56 56" aria-hidden="true"><Scene still={still} /></svg>
            </motion.div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 750, color: TEXT }}>{title}</div>
              <div style={{ fontSize: 13.5, color: MUTED, marginTop: 2, lineHeight: 1.4 }}>{text}</div>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
