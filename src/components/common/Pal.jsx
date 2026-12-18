// lunch pals: every wallet gets a little lunch buddy, picked from its address so it never changes.
// Same drawing language as Jerry: ink outlines, dot eyes, pink cheeks, flat colours on a soft tile.
// Agents get a lunchbox bot instead, so a call made by a bot reads differently at a glance.

const INK = "#1f1f23";
const CHEEK = "#ff9bb3";

const CSS = `
.pal .p-eye { transform-box: fill-box; transform-origin: center; }
.pal.live .p-eye { animation: p-blink 5s ease-in-out infinite; animation-delay: var(--pd, 0s); }
.pal.live .p-body, .pal:hover .p-body { transform-box: view-box; transform-origin: 32px 58px; }
.pal:hover .p-body { animation: p-hop .55s cubic-bezier(0.34,1.56,0.64,1); }
.pal:hover .p-eye { animation: p-blink .55s ease-in-out; }
@keyframes p-blink { 0%,90%,100% { transform: scaleY(1) } 94% { transform: scaleY(.15) } }
@keyframes p-hop { 0% { transform: scale(1,1) } 25% { transform: translateY(1px) scale(1.08,.9) } 60% { transform: translateY(-4px) scale(.96,1.05) } 100% { transform: none } }
@media (prefers-reduced-motion: reduce) { .pal * { animation: none !important; } }
`;
if (typeof document !== "undefined") {
  let el = document.getElementById("pal-css");
  if (!el) { el = document.createElement("style"); el.id = "pal-css"; document.head.appendChild(el); }
  el.textContent = CSS;
}

// A face at (x, y): eyes, cheeks and one of three mouths.
function Face({ x = 32, y = 36, mood = 0, k = 1 }) {
  const mouth = [
    `M${x - 3 * k} ${y + 4 * k}q${3 * k} ${2.6 * k} ${6 * k} 0`,
    `M${x - 2.6 * k} ${y + 3.6 * k}h${5.2 * k}q0 ${3.6 * k} ${-2.6 * k} ${3.6 * k}t${-2.6 * k} ${-3.6 * k}z`,
    `M${x - 4 * k} ${y + 4 * k}q${2 * k} ${2 * k} ${4 * k} 0q${2 * k} ${2 * k} ${4 * k} 0`,
  ][mood % 3];
  return (
    <g>
      <ellipse className="p-eye" cx={x - 5.5 * k} cy={y} rx={1.7 * k} ry={2.1 * k} fill={INK} />
      <ellipse className="p-eye" cx={x + 5.5 * k} cy={y} rx={1.7 * k} ry={2.1 * k} fill={INK} />
      <ellipse cx={x - 9.5 * k} cy={y + 4.2 * k} rx={2.4 * k} ry={1.4 * k} fill={CHEEK} opacity=".8" />
      <ellipse cx={x + 9.5 * k} cy={y + 4.2 * k} rx={2.4 * k} ry={1.4 * k} fill={CHEEK} opacity=".8" />
      <path d={mouth} fill={mood % 3 === 1 ? INK : "none"} stroke={INK} strokeWidth={1.6 * k} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

const S = { stroke: INK, strokeWidth: 2, strokeLinejoin: "round" };

// Each buddy: its tile colour and its drawing. Faces sit where the food has room for one.
const PALS = [
  { name: "onigiri", tile: "#e5efe8", draw: m => <>
    <path d="M32 11c4 0 22 28 22 35 0 7-8 9-22 9s-22-2-22-9c0-7 18-35 22-35z" fill="#fff" {...S} />
    <path d="M22 45h20v9.6c-3 .3-6.4.4-10 .4s-7-.1-10-.4z" fill="#22382c" {...S} />
    <Face y={35} mood={m} /></> },
  { name: "toast", tile: "#f7ead6", draw: m => <>
    <path d="M14 27c-4-11 8-16 18-14 10-2 22 3 18 14v24c0 3-2 4-4 4H18c-2 0-4-1-4-4z" fill="#e7a95c" {...S} />
    <path d="M19 28c-2-7 5-10 13-9 8-1 15 2 13 9v21H19z" fill="#fbe1b2" />
    <Face y={36} mood={m} /></> },
  { name: "dumpling", tile: "#f3ece4", draw: m => <>
    <path d="M7 44c0-17 11-27 25-27s25 10 25 27c0 6-7 9-25 9S7 50 7 44z" fill="#fbf5ea" {...S} />
    <path d="M23 21q3 5 0 9M32 18q3 5 0 9M41 21q3 5 0 9" fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
    <Face y={40} mood={m} /></> },
  { name: "apple", tile: "#fbe5e1", draw: m => <>
    <path d="M32 20c-8-6-22-2-22 14 0 14 10 24 18 22 2-1 6-1 8 0 8 2 18-8 18-22 0-16-14-20-22-14z" fill="#ec5a4a" {...S} />
    <path d="M32 20c0-6 2-10 5-12" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
    <path d="M35 13c4-7 11-7 13-4-4 5-9 6-13 4z" fill="#3f9c5b" {...S} />
    <Face y={36} mood={m} /></> },
  { name: "egg", tile: "#f1f1f4", draw: m => <>
    <path d="M10 36c-2-14 12-22 22-18 10-6 26 2 22 18 4 12-10 22-22 18-12 4-24-4-22-18z" fill="#fff" {...S} />
    <circle cx="32" cy="36" r="12.5" fill="#ffc53d" stroke={INK} strokeWidth="1.8" />
    <Face y={35} mood={m} k={0.8} /></> },
  { name: "donut", tile: "#efe7f0", draw: m => <>
    <circle cx="32" cy="34" r="22" fill="#e4a467" {...S} />
    <path d="M12 32c2-10 10-17 20-17s18 7 20 17c-1 6-3 9-6 9-2 0-3-3-6-3-3 0-4 4-8 4s-5-4-8-4c-3 0-4 3-6 3-3 0-5-3-6-9z" fill="#f48fb1" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
    <circle cx="32" cy="27" r="5.6" fill="#efe7f0" stroke={INK} strokeWidth="1.8" />
    <path d="M20 23l3-2M42 21l2 3M44 30l3-1M18 31l2 2" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    <Face y={42} mood={m} k={0.85} /></> },
  { name: "avocado", tile: "#e8efdc", draw: m => <>
    <path d="M32 9c8 0 13 9 15 17 4 6 7 11 7 17 0 10-9 15-22 15S10 53 10 43c0-6 3-11 7-17 2-8 7-17 15-17z" fill="#3f7d3a" {...S} />
    <path d="M32 14c6 0 9 7 11 14 3 5 6 9 6 14 0 8-7 11-17 11s-17-3-17-11c0-5 3-9 6-14 2-7 5-14 11-14z" fill="#cfe28f" />
    <circle cx="32" cy="45" r="6" fill="#8a5a3b" stroke={INK} strokeWidth="1.6" />
    <Face y={31} mood={m} k={0.85} /></> },
  { name: "juice", tile: "#e3eef9", draw: m => <>
    <path d="M40 18l4-11h6" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="15" y="17" width="34" height="40" rx="5" fill="#4f9fe0" {...S} />
    <rect x="15" y="17" width="34" height="8" rx="4" fill="#3a86c8" {...S} />
    <Face y={38} mood={m} /></> },
];

// Lunchbox bots, one colour per agent.
const BOT_COLORS = ["#245c3c", "#2f6fde", "#e2553f", "#7a4fd6", "#1f1f23"];
function Bot({ color }) {
  return <>
    <path d="M24 21v-5c0-2 1.6-3.4 3.4-3.4h9.2c1.8 0 3.4 1.4 3.4 3.4v5" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
    <rect x="10" y="21" width="44" height="34" rx="9" fill={color} {...S} />
    <rect x="15.5" y="27" width="33" height="16" rx="8" fill="#15161a" />
    <rect className="p-eye" x="22" y="31" width="5.4" height="7" rx="1.6" fill="#7cf0a0" />
    <rect className="p-eye" x="36.6" y="31" width="5.4" height="7" rx="1.6" fill="#7cf0a0" />
    <rect x="28" y="47" width="8" height="4" rx="2" fill="#fff" stroke={INK} strokeWidth="1.4" />
  </>;
}

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A wallet's lunch pal, or an agent's lunchbox bot. `live` adds a slow blink for big avatars; every pal hops on hover. */
export default function Pal({ seed = "", size = 34, bot = false, live = false, title }) {
  const h = hash(seed || "?");
  const pal = PALS[h % PALS.length];
  return (
    <svg className={"pal" + (live ? " live" : "")} width={size} height={size} viewBox="0 0 64 64" role={title ? "img" : undefined}
      aria-label={title} aria-hidden={title ? undefined : "true"} style={{ flexShrink: 0, display: "block", ["--pd"]: (h % 40) / 10 + "s" }}>
      <circle cx="32" cy="32" r="32" fill={bot ? "#eceef2" : pal.tile} />
      <g className="p-body">{bot ? <Bot color={BOT_COLORS[h % BOT_COLORS.length]} /> : pal.draw((h >>> 8) % 3)}</g>
    </svg>
  );
}
