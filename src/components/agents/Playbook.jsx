import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { GREEN, RED, TEXT, MUTED, SF } from "../../constants/theme";

const INK = "#1f1f23", DEEP = "#15803d";
const boing = { type: "spring", stiffness: 420, damping: 13 };
export const chunky = { background: "#fff", borderStyle: "solid", borderColor: "#e6e6eb", borderWidth: "2px 2px 5px", borderRadius: 20 };
export const greenCard = { background: "#245c3c", borderStyle: "solid", borderColor: "#1d4d32", borderWidth: "2px 2px 5px", borderRadius: 20 };

const CSS = `/* Playbook mechanisms, in yui540's grammar: flat shapes, short steps with holds between them,
   his slide curve and his pop curve. Each loop starts and ends on the finished picture, so a card at rest
   shows the whole idea and a loop can stop at its end without a jump. */
.pb * { transform-box: view-box; }
.pb.on .pb-a { animation-duration: 3.2s; animation-iteration-count: infinite; animation-fill-mode: both; }
@media (prefers-reduced-motion: reduce) { .pb * { animation: none !important; } }
.pb .f-block { transform: translate(24px, -18px); transform-origin: 14px 50px; }
.pb.on .f-block { animation-name: f-block; }
@keyframes f-block {
  0.0% { transform: translate(24px, -18px); animation-timing-function: ease-in-out }
  9.37% { transform: translate(0px, 0px); animation-timing-function: ease-in-out }
  25.0% { transform: translate(0px, 0px); animation-timing-function: cubic-bezier(0.7, -0.01, 0.32, 0.98) }
  35.94% { transform: translate(12px, -9px); animation-timing-function: ease-in-out }
  46.88% { transform: translate(12px, -9px); animation-timing-function: cubic-bezier(0.7, -0.01, 0.32, 0.98) }
  57.81% { transform: translate(24px, -18px); animation-timing-function: ease-in-out }
  100% { transform: translate(24px, -18px) }
}
.pb .f-ghost1 { transform: scale(1); transform-origin: 14px 50px; }
.pb.on .f-ghost1 { animation-name: f-ghost1; }
@keyframes f-ghost1 {
  0.0% { transform: scale(1); animation-timing-function: ease-in-out }
  7.81% { transform: scale(0); animation-timing-function: ease-in-out }
  26.56% { transform: scale(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  35.94% { transform: scale(1); animation-timing-function: ease-in-out }
  100% { transform: scale(1) }
}
.pb .f-ghost2 { transform: scale(1); transform-origin: 26px 41px; }
.pb.on .f-ghost2 { animation-name: f-ghost2; }
@keyframes f-ghost2 {
  0.0% { transform: scale(1); animation-timing-function: ease-in-out }
  7.81% { transform: scale(0); animation-timing-function: ease-in-out }
  48.44% { transform: scale(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  57.81% { transform: scale(1); animation-timing-function: ease-in-out }
  100% { transform: scale(1) }
}
.pb .f-card { transform: scaleX(1); transform-origin: 64px 18px; }
.pb.on .f-card { animation-name: f-card; }
@keyframes f-card {
  0.0% { transform: scaleX(1); animation-timing-function: ease-in-out }
  7.81% { transform: scaleX(0); animation-timing-function: ease-in-out }
  65.62% { transform: scaleX(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  78.12% { transform: scaleX(1); animation-timing-function: ease-in-out }
  100% { transform: scaleX(1) }
}
.pb .b-block { transform: translate(22px, 0px); transform-origin: 14px 56px; }
.pb.on .b-block { animation-name: b-block; }
@keyframes b-block {
  0.0% { transform: translate(22px, 0px); animation-timing-function: ease-in-out }
  9.37% { transform: translate(0px, 0px); animation-timing-function: ease-in-out }
  18.75% { transform: translate(0px, 0px); animation-timing-function: cubic-bezier(0.7, -0.01, 0.32, 0.98) }
  29.69% { transform: translate(10px, -16px); animation-timing-function: ease-in-out }
  62.5% { transform: translate(10px, -16px); animation-timing-function: cubic-bezier(0.7, -0.01, 0.32, 0.98) }
  75.0% { transform: translate(22px, 0px); animation-timing-function: ease-in-out }
  100% { transform: translate(22px, 0px) }
}
.pb .b-squash { transform: scale(1, 1); transform-origin: 14px 56px; }
.pb.on .b-squash { animation-name: b-squash; }
@keyframes b-squash {
  0.0% { transform: scale(1, 1); animation-timing-function: ease-in-out }
  74.37% { transform: scale(1, 1); animation-timing-function: ease-in-out }
  77.5% { transform: scale(1.25, 0.75); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  85.94% { transform: scale(1, 1); animation-timing-function: ease-in-out }
  100% { transform: scale(1, 1) }
}
.pb .b-card { transform: scaleX(1); transform-origin: 64px 18px; }
.pb.on .b-card { animation-name: b-card; }
@keyframes b-card {
  0.0% { transform: scaleX(1); animation-timing-function: ease-in-out }
  7.81% { transform: scaleX(0); animation-timing-function: ease-in-out }
  40.62% { transform: scaleX(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  53.12% { transform: scaleX(1); animation-timing-function: ease-in-out }
  100% { transform: scaleX(1) }
}
.pb .l-block { transform: translate(12px, -28px); transform-origin: 14px 50px; }
.pb.on .l-block { animation-name: l-block; }
@keyframes l-block {
  0.0% { transform: translate(12px, -28px); animation-timing-function: ease-in-out }
  9.37% { transform: translate(0px, 0px); animation-timing-function: ease-in-out }
  21.87% { transform: translate(0px, 0px); animation-timing-function: cubic-bezier(0.7, -0.01, 0.32, 0.98) }
  37.5% { transform: translate(12px, -28px); animation-timing-function: ease-in-out }
  100% { transform: translate(12px, -28px) }
}
.pb .l-card { transform: scaleX(1); transform-origin: 64px 18px; }
.pb.on .l-card { animation-name: l-card; }
@keyframes l-card {
  0.0% { transform: scaleX(1); animation-timing-function: ease-in-out }
  7.81% { transform: scaleX(0); animation-timing-function: ease-in-out }
  53.12% { transform: scaleX(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  65.62% { transform: scaleX(1); animation-timing-function: ease-in-out }
  100% { transform: scaleX(1) }
}
.pb .l-pay { transform: scale(1); transform-origin: 64px 40px; }
.pb.on .l-pay { animation-name: l-pay; }
@keyframes l-pay {
  0.0% { transform: scale(1); animation-timing-function: ease-in-out }
  7.81% { transform: scale(0); animation-timing-function: ease-in-out }
  70.31% { transform: scale(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  81.25% { transform: scale(1); animation-timing-function: ease-in-out }
  100% { transform: scale(1) }
}
.pb .u-card { transform: scaleX(1); transform-origin: 40px 27px; }
.pb.on .u-card { animation-name: u-card; }
@keyframes u-card {
  0.0% { transform: scaleX(1); animation-timing-function: ease-in-out }
  6.25% { transform: scaleX(1); animation-timing-function: ease-in-out }
  12.5% { transform: scaleX(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  23.44% { transform: scaleX(1); animation-timing-function: ease-in-out }
  37.5% { transform: scaleX(1); animation-timing-function: ease-in-out }
  43.75% { transform: scaleX(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  54.69% { transform: scaleX(1); animation-timing-function: ease-in-out }
  68.75% { transform: scaleX(1); animation-timing-function: ease-in-out }
  75.0% { transform: scaleX(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  85.94% { transform: scaleX(1); animation-timing-function: ease-in-out }
  100% { transform: scaleX(1) }
}
.pb .u-dot0 { transform: scale(1); transform-origin: 30px 58px; }
.pb.on .u-dot0 { animation-name: u-dot0; }
@keyframes u-dot0 {
  0.0% { transform: scale(1); animation-timing-function: ease-in-out }
  6.25% { transform: scale(0); animation-timing-function: ease-in-out }
  21.87% { transform: scale(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  31.25% { transform: scale(1); animation-timing-function: ease-in-out }
  100% { transform: scale(1) }
}
.pb .u-dot1 { transform: scale(1); transform-origin: 40px 58px; }
.pb.on .u-dot1 { animation-name: u-dot1; }
@keyframes u-dot1 {
  0.0% { transform: scale(1); animation-timing-function: ease-in-out }
  6.25% { transform: scale(0); animation-timing-function: ease-in-out }
  53.12% { transform: scale(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  62.5% { transform: scale(1); animation-timing-function: ease-in-out }
  100% { transform: scale(1) }
}
.pb .u-dot2 { transform: scale(1); transform-origin: 50px 58px; }
.pb.on .u-dot2 { animation-name: u-dot2; }
@keyframes u-dot2 {
  0.0% { transform: scale(1); animation-timing-function: ease-in-out }
  6.25% { transform: scale(0); animation-timing-function: ease-in-out }
  84.38% { transform: scale(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  93.75% { transform: scale(1); animation-timing-function: ease-in-out }
  100% { transform: scale(1) }
}
.pb .d-card { transform: scaleX(1); transform-origin: 40px 27px; }
.pb.on .d-card { animation-name: d-card; }
@keyframes d-card {
  0.0% { transform: scaleX(1); animation-timing-function: ease-in-out }
  6.25% { transform: scaleX(1); animation-timing-function: ease-in-out }
  12.5% { transform: scaleX(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  23.44% { transform: scaleX(1); animation-timing-function: ease-in-out }
  37.5% { transform: scaleX(1); animation-timing-function: ease-in-out }
  43.75% { transform: scaleX(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  54.69% { transform: scaleX(1); animation-timing-function: ease-in-out }
  68.75% { transform: scaleX(1); animation-timing-function: ease-in-out }
  75.0% { transform: scaleX(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  85.94% { transform: scaleX(1); animation-timing-function: ease-in-out }
  100% { transform: scaleX(1) }
}
.pb .d-dot0 { transform: scale(1); transform-origin: 30px 58px; }
.pb.on .d-dot0 { animation-name: d-dot0; }
@keyframes d-dot0 {
  0.0% { transform: scale(1); animation-timing-function: ease-in-out }
  6.25% { transform: scale(0); animation-timing-function: ease-in-out }
  21.87% { transform: scale(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  31.25% { transform: scale(1); animation-timing-function: ease-in-out }
  100% { transform: scale(1) }
}
.pb .d-dot1 { transform: scale(1); transform-origin: 40px 58px; }
.pb.on .d-dot1 { animation-name: d-dot1; }
@keyframes d-dot1 {
  0.0% { transform: scale(1); animation-timing-function: ease-in-out }
  6.25% { transform: scale(0); animation-timing-function: ease-in-out }
  53.12% { transform: scale(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  62.5% { transform: scale(1); animation-timing-function: ease-in-out }
  100% { transform: scale(1) }
}
.pb .d-dot2 { transform: scale(1); transform-origin: 50px 58px; }
.pb.on .d-dot2 { animation-name: d-dot2; }
@keyframes d-dot2 {
  0.0% { transform: scale(1); animation-timing-function: ease-in-out }
  6.25% { transform: scale(0); animation-timing-function: ease-in-out }
  84.38% { transform: scale(0); animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  93.75% { transform: scale(1); animation-timing-function: ease-in-out }
  100% { transform: scale(1) }
}
.pb .w-piece0 { transform: translateY(0) scale(1, 1); opacity: 1; transform-origin: 17px 42px; }
.pb.on .w-piece0 { animation-name: w-piece0; }
@keyframes w-piece0 {
  0.0% { transform: translateY(0) scale(1, 1); opacity: 1; animation-timing-function: ease-in-out }
  7.81% { transform: translateY(-6px) scale(1, 1); opacity: 0; animation-timing-function: ease-in-out }
  15.62% { transform: translateY(-16px) scale(1, 1); opacity: 0; animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  25.0% { transform: translateY(0) scale(1, 1); opacity: 1; animation-timing-function: ease-in-out }
  28.12% { transform: translateY(0) scale(1.14, 0.86); opacity: 1; animation-timing-function: ease-in-out }
  32.81% { transform: translateY(0) scale(1, 1); opacity: 1; animation-timing-function: ease-in-out }
  100% { transform: translateY(0) scale(1, 1); opacity: 1 }
}
.pb .w-piece1 { transform: translateY(0) scale(1, 1); opacity: 1; transform-origin: 40px 42px; }
.pb.on .w-piece1 { animation-name: w-piece1; }
@keyframes w-piece1 {
  0.0% { transform: translateY(0) scale(1, 1); opacity: 1; animation-timing-function: ease-in-out }
  7.81% { transform: translateY(-6px) scale(1, 1); opacity: 0; animation-timing-function: ease-in-out }
  31.25% { transform: translateY(-16px) scale(1, 1); opacity: 0; animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  40.62% { transform: translateY(0) scale(1, 1); opacity: 1; animation-timing-function: ease-in-out }
  43.75% { transform: translateY(0) scale(1.14, 0.86); opacity: 1; animation-timing-function: ease-in-out }
  48.44% { transform: translateY(0) scale(1, 1); opacity: 1; animation-timing-function: ease-in-out }
  100% { transform: translateY(0) scale(1, 1); opacity: 1 }
}
.pb .w-piece2 { transform: translateY(0) scale(1, 1); opacity: 1; transform-origin: 63px 42px; }
.pb.on .w-piece2 { animation-name: w-piece2; }
@keyframes w-piece2 {
  0.0% { transform: translateY(0) scale(1, 1); opacity: 1; animation-timing-function: ease-in-out }
  7.81% { transform: translateY(-6px) scale(1, 1); opacity: 0; animation-timing-function: ease-in-out }
  46.88% { transform: translateY(-16px) scale(1, 1); opacity: 0; animation-timing-function: cubic-bezier(0.04, 0.91, 0.51, 0.97) }
  56.25% { transform: translateY(0) scale(1, 1); opacity: 1; animation-timing-function: ease-in-out }
  59.37% { transform: translateY(0) scale(1.14, 0.86); opacity: 1; animation-timing-function: ease-in-out }
  64.06% { transform: translateY(0) scale(1, 1); opacity: 1; animation-timing-function: ease-in-out }
  100% { transform: translateY(0) scale(1, 1); opacity: 1 }
}
.pb .w-line { transform: scaleX(1); transform-origin: 8px 54px; }
.pb.on .w-line { animation-name: w-line; }
@keyframes w-line {
  0.0% { transform: scaleX(1); animation-timing-function: ease-in-out }
  7.81% { transform: scaleX(0); animation-timing-function: ease-in-out }
  65.62% { transform: scaleX(0); animation-timing-function: cubic-bezier(0.7, -0.01, 0.32, 0.98) }
  78.12% { transform: scaleX(1); animation-timing-function: ease-in-out }
  100% { transform: scaleX(1) }
}`;
if (typeof document !== "undefined") {
  let el = document.getElementById("pb-css");
  if (!el) {
    el = document.createElement("style");
    el.id = "pb-css";
    document.head.appendChild(el);
  }
  el.textContent = CSS;
}

const UP = "#16a34a", DOWN = RED, LINE = "#c9c9d0", GHOST = "#dcdce2";
const Line = () => <path d="M6 56 H74" stroke={LINE} strokeWidth="2" strokeDasharray="3 3" strokeLinecap="round" />;
const Block = ({ x = 8, y = 44 }) => <rect x={x} y={y} width="12" height="12" rx="3.5" fill={INK} />;
// The call: a card with an arrow. `up` picks the side.
const Card = ({ cls, up, x = 53, y = 7, s = 22 }) => (
  <g className={"pb-a " + cls}>
    <rect x={x} y={y} width={s} height={s} rx="6.5" fill={up ? UP : DOWN} />
    <path d={up ? `M${x + s / 2} ${y + s - 6} V${y + 6} M${x + s / 2 - 5} ${y + 11} L${x + s / 2} ${y + 6} L${x + s / 2 + 5} ${y + 11}`
      : `M${x + s / 2} ${y + 6} V${y + s - 6} M${x + s / 2 - 5} ${y + s - 11} L${x + s / 2} ${y + s - 6} L${x + s / 2 + 5} ${y + s - 11}`}
      stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

const Follow = () => (
  <g>
    <Line />
    <rect className="pb-a f-ghost1" x="8" y="44" width="12" height="12" rx="3.5" fill={GHOST} />
    <rect className="pb-a f-ghost2" x="20" y="35" width="12" height="12" rx="3.5" fill={GHOST} />
    <g className="pb-a f-block"><Block /></g>
    <Card cls="f-card" up />
  </g>
);

const Bounce = () => (
  <g>
    <Line />
    <g className="pb-a b-block"><g className="pb-a b-squash"><Block /></g></g>
    <Card cls="b-card" up={false} />
  </g>
);

const Long = () => (
  <g>
    <Line />
    <path d="M14 42 V22" stroke={GHOST} strokeWidth="2" strokeLinecap="round" strokeDasharray="2 4" />
    <g className="pb-a l-block"><Block /></g>
    <Card cls="l-card" up={false} />
    <g className="pb-a l-pay">
      <rect x="52" y="33" width="24" height="14" rx="7" fill={INK} />
      <text x="64" y="43.5" textAnchor="middle" fontFamily={SF} fontSize="9.5" fontWeight="800" fill="#fff">3x</text>
    </g>
  </g>
);

const Always = ({ up }) => {
  const k = up ? "u" : "d";
  return (
    <g>
      <Card cls={k + "-card"} up={up} x={27} y={14} s={26} />
      {[30, 40, 50].map((x, i) => (
        <g key={x}>
          <circle cx={x} cy="58" r="3.4" fill={GHOST} />
          <circle className={`pb-a ${k}-dot${i}`} cx={x} cy="58" r="3.4" fill={up ? UP : DOWN} />
        </g>
      ))}
    </g>
  );
};

const Write = () => (
  <g>
    {[8, 31, 54].map(x => <rect key={x} x={x} y="36" width="18" height="12" rx="4" fill="none" stroke={LINE} strokeWidth="1.6" strokeDasharray="3 2.5" />)}
    {[[8, INK], [31, "#9a9aa4"], [54, UP]].map(([x, fill], i) => (
      <rect key={x} className={`pb-a w-piece${i}`} x={x} y="36" width="18" height="12" rx="4" fill={fill} />
    ))}
    <rect x="8" y="53" width="64" height="3" rx="1.5" fill={GHOST} />
    <rect className="pb-a w-line" x="8" y="53" width="64" height="3" rx="1.5" fill={INK} />
  </g>
);

const ART = { run: Follow, reverse: Bounce, hail: Long, blitz: () => <Always up />, sack: () => <Always up={false} />, custom: Write };

/** The playbook's picture. `on` plays its loop; when `on` goes false the loop finishes and rests, so nothing jumps. */
export function PlayIcon({ id, size = 72, on = false }) {
  const [play, setPlay] = useState(on);
  const want = useRef(on);
  want.current = on;
  useEffect(() => { if (on) setPlay(true); }, [on]);
  const Art = ART[id] ?? Follow;
  return (
    <svg className={"pb" + (play ? " on" : "")} width={size} height={size} viewBox="0 0 80 80" aria-hidden="true" style={{ display: "block", overflow: "visible" }}
      onAnimationIteration={() => { if (!want.current) setPlay(false); }}>
      <Art />
    </svg>
  );
}

/** One playbook: its picture, its name, one line under it, and what it would do on the live round. */
export function PlayCard({ p, read, onPick }) {
  const [hover, setHover] = useState(false);
  return (
    <motion.button type="button" onClick={onPick} onHoverStart={() => setHover(true)} onHoverEnd={() => setHover(false)}
      onFocus={() => setHover(true)} onBlur={() => setHover(false)}
      whileHover={{ y: -3 }} whileTap={{ y: 2, scale: 0.99 }} transition={boing}
      style={{ ...greenCard, padding: "16px 16px 14px", textAlign: "left", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "flex-start", minWidth: 0, fontFamily: SF }}>
      <div style={{ width: 84, height: 84, borderRadius: 22, background: "#fff", display: "grid", placeItems: "center", marginBottom: 12, boxShadow: "0 4px 0 #1d4d32" }}>
        <PlayIcon id={p.id} size={66} on={hover} />
      </div>
      <div style={{ fontSize: 17, fontWeight: 800, color: "#fff", letterSpacing: "-0.02em", lineHeight: 1.15 }}>{p.name}</div>
      <div style={{ fontSize: 13.5, color: "rgba(255,255,255,0.75)", lineHeight: 1.35, marginTop: 4 }}>{p.line}</div>
      {read && <LiveRead read={read} />}
    </motion.button>
  );
}

/** What a rule would do on the live round, in a small chip. */
export function LiveRead({ read }) {
  const go = read?.go;
  const color = !go ? "#6a6a74" : read.side ? RED : DEEP;
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 7, marginTop: 12, fontFamily: SF, fontSize: 12.5, fontWeight: 650, color,
      background: go ? (read.side ? "#fee2e2" : "#dcfce7") : "#fff", padding: "5px 10px", borderRadius: 999, maxWidth: "100%" }}>
      <span style={{ position: "relative", width: 7, height: 7, flexShrink: 0 }}>
        <span style={{ position: "absolute", inset: 0, borderRadius: "50%", background: go ? color : "#b4b4bc" }} />
        {go && <motion.span style={{ position: "absolute", inset: 0, borderRadius: "50%", background: color }} animate={{ scale: [1, 2.4], opacity: [0.5, 0] }} transition={{ duration: 1.4, repeat: Infinity }} />}
      </span>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{read?.text ?? "Getting the price"}</span>
    </div>
  );
}
