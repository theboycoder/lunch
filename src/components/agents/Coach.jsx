import { motion } from "motion/react";
import { TEXT, SF } from "../../constants/theme";

const INK = "#1f1f23";
// Coach's motion, in the same grammar as the playbook pictures: holds, then short moves on a back-out curve.
// Idle: smoke curls off the cigarette, the brows pop up now and then, the mustache twitches. Thinking: he leans in,
// brows knit, the cigarette bobs and he puffs bigger clouds.
const CSS = `
.coach .c-eye, .coach .c-brow, .coach .c-stache, .coach .c-ember, .coach .c-smoke, .coach .c-ring { transform-box: fill-box; }
.coach .c-head { transform-box: view-box; transform-origin: 32px 56px; animation: c-sway 3.6s ease-in-out infinite; }
.coach .c-eye { transform-origin: center; animation: c-blink 4.6s ease-in-out infinite; }
.coach .c-brow { transform-origin: center; animation: c-brow 4.8s cubic-bezier(0.34,1.56,0.64,1) infinite; }
.coach .c-stache { transform-origin: center; animation: c-twitch 4.8s ease-in-out infinite; }
.coach .c-ring { opacity: 0; transform-box: fill-box; transform-origin: center; animation: c-ring 4.8s ease-out infinite; }
.coach .c-ring.r2 { animation-delay: .25s; }
.coach .c-ember { animation: c-drag 4.8s ease-in-out infinite; }
.coach .c-cig { transform-box: view-box; transform-origin: 35.4px 48.3px; }
.coach .c-ember { transform-origin: center; }
.coach .c-smoke { opacity: 0; transform-origin: bottom center; animation: c-smoke 2.4s ease-out infinite; }
.coach .c-smoke.s2 { animation-delay: 1.2s; }
.coach.think .c-head { animation: c-lean 1.2s ease-in-out infinite; }
.coach.think .c-brow.l { animation: none; transform: rotate(14deg) translateY(1px); }
.coach.think .c-brow.r { animation: none; transform: rotate(-14deg) translateY(1px); }
.coach.think .c-cig { animation: c-puff .6s ease-in-out infinite; }
.coach .c-mic { transform-box: view-box; transform-origin: 14px 38px; }
.coach.think .c-mic { animation: c-mic .6s ease-in-out infinite; }
@keyframes c-mic { 0%,100% { transform: rotate(0) } 50% { transform: rotate(4deg) } }
.coach.think .c-smoke { animation-duration: 1.2s; }
.coach.think .c-smoke.s2 { animation-delay: .6s; }
@keyframes c-sway { 0%,100% { transform: rotate(0deg) } 50% { transform: rotate(-2deg) } }
@keyframes c-lean { 0%,100% { transform: rotate(3deg) translateY(0) } 50% { transform: rotate(3deg) translateY(-1px) } }
@keyframes c-blink { 0%,88%,100% { transform: scaleY(1) } 92% { transform: scaleY(.15) } }
@keyframes c-brow { 0%,66%,84%,100% { transform: translateY(0) } 70%,80% { transform: translateY(-2.4px) } }
@keyframes c-twitch { 0%,72%,84%,100% { transform: scaleX(1) rotate(0) } 76% { transform: scaleX(1.06) rotate(-3deg) } 80% { transform: scaleX(1.06) rotate(3deg) } }
@keyframes c-drag { 0%,100% { opacity: .8; transform: scale(1) } 52%,60% { opacity: 1; transform: scale(1.6) } 66% { opacity: .8; transform: scale(1) } }
/* after a long drag on the cigarette he blows a smoke ring, and his brows pop at the same time */
@keyframes c-ring { 0%,66% { opacity: 0; transform: translate(0,0) scale(.4) } 70% { opacity: .95 } 100% { opacity: 0; transform: translate(4px,-14px) scale(1.7) } }
@keyframes c-smoke { 0% { opacity: 0; transform: translate(0,2px) scale(.6) } 20% { opacity: .9 } 100% { opacity: 0; transform: translate(2px,-9px) scale(1.25) } }
@keyframes c-puff { 0%,100% { transform: rotate(0) } 50% { transform: rotate(-9deg) } }
@media (prefers-reduced-motion: reduce) { .coach * { animation: none !important; } }
`;
if (typeof document !== "undefined") {
  let el = document.getElementById("coach-css");
  if (!el) { el = document.createElement("style"); el.id = "coach-css"; document.head.appendChild(el); }
  el.textContent = CSS;
}

const SKIN = "#f2c6a0", HAIR = "#3a2b22";

/** Jerry: an old-school coach in a green lunch cap, bushy brows, a big mustache and a cigarette. `thinking` makes him lean in and puff. */
export function CoachIcon({ size = 48, thinking = false }) {
  return (
    <svg className={"coach" + (thinking ? " think" : "")} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill="#e5efe8" />
      {/* polo and lanyard */}
      <path d="M10 64v-5c0-8 10-11 22-11s22 3 22 11v5z" fill="#fff" stroke={INK} strokeWidth="2" />
      <path d="M25 49l7 6 7-6" fill="#245c3c" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M22 50q10 11 20 0" fill="none" stroke="#e2553f" strokeWidth="1.6" />
      <rect x="27.5" y="57" width="9" height="5.5" rx="2.6" fill="#c9ccd3" stroke={INK} strokeWidth="1.4" />
      <g className="c-head">
        {/* ears, then a wide jaw */}
        <ellipse cx="15.5" cy="34" rx="3" ry="4" fill={SKIN} stroke={INK} strokeWidth="1.8" />
        <ellipse cx="48.5" cy="34" rx="3" ry="4" fill={SKIN} stroke={INK} strokeWidth="1.8" />
        <path d="M16 28c0-9 7-13 16-13s16 4 16 13v8c0 9-7 14-16 14s-16-5-16-14z" fill={SKIN} stroke={INK} strokeWidth="2" />
        {/* cap: crown, the lunch mark, brim kicked out to the right */}
        <path d="M15.5 27c0-11 7.5-17 16.5-17s16.5 6 16.5 17z" fill="#245c3c" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <rect x="29.6" y="14.5" width="4.8" height="8.5" rx="2.4" fill="#fff" />
        <path d="M14 26.5h36c5 0 9 1.4 9 3.2 0 1.2-1.6 1.8-4 1.8H14z" fill="#1d4d32" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        {/* sideline headset: band over the cap, a cup on each ear */}
        <path d="M14.2 31C13 17 21 8.6 32 8.6S51 17 49.8 31" fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
        <rect x="10.4" y="28.6" width="8" height="11.4" rx="3.6" fill="#2b2b31" stroke={INK} strokeWidth="1.6" />
        <rect x="45.6" y="28.6" width="8" height="11.4" rx="3.6" fill="#2b2b31" stroke={INK} strokeWidth="1.6" />
        {/* bushy brows and squinty eyes */}
        <path className="c-brow l" d="M20.5 33.4l7-1.6" stroke={HAIR} strokeWidth="3.4" strokeLinecap="round" />
        <path className="c-brow r" d="M36.5 31.8l7 1.6" stroke={HAIR} strokeWidth="3.4" strokeLinecap="round" />
        <ellipse className="c-eye" cx="25" cy="36.6" rx="1.7" ry="1.9" fill={INK} />
        <ellipse className="c-eye" cx="39" cy="36.6" rx="1.7" ry="1.9" fill={INK} />
        {/* big round nose, then the mustache over the mouth */}
        <circle cx="32" cy="39.4" r="3.6" fill="#e8a283" stroke={INK} strokeWidth="1.6" />
        <path className="c-stache" d="M32 42.6c-3-2.2-8.5-2.6-11.6.4-1.8 1.8-1.6 4 .2 4 1.6-2.4 5.4-3 11.4-1.4 6-1.6 9.8-1 11.4 1.4 1.8 0 2-2.2.2-4-3.1-3-8.6-2.6-11.6-.4z" fill={HAIR} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
        {/* the mic on its boom, round to the left of his mouth */}
        <path className="c-mic" d="M13.6 39.4c-.4 5.4 1.8 8.6 5.8 8.8" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
        <rect className="c-mic" x="18.4" y="46" width="5.4" height="4.4" rx="2.2" fill="#2b2b31" stroke={INK} strokeWidth="1.3" />
        {/* mouth under the mustache, cigarette clamped in its corner, smoke curling off the ember */}
        <ellipse cx="35.4" cy="48.3" rx="2.6" ry="1.5" fill="#7a2f2f" stroke={INK} strokeWidth="1.2" />
        <g className="c-cig">
          <g transform="rotate(14 35.4 48.3)">
            <rect x="35.4" y="46.8" width="13" height="3" rx="1" fill="#fff" stroke={INK} strokeWidth="1.2" />
            <rect x="35.4" y="46.8" width="3.6" height="3" rx="1" fill="#e2a35a" stroke={INK} strokeWidth="1.2" />
            <circle className="c-ember" cx="48.4" cy="48.3" r="1.5" fill="#ff6a3d" />
          </g>
          <path className="c-smoke" d="M49 49.4c-2-2.4 1.6-3.8 0-6.4" fill="none" stroke="#a9acb5" strokeWidth="1.7" strokeLinecap="round" />
          <ellipse className="c-ring" cx="41" cy="51.5" rx="2.6" ry="1.9" fill="none" stroke="#a9acb5" strokeWidth="1.5" />
          <ellipse className="c-ring r2" cx="41" cy="51.5" rx="1.8" ry="1.3" fill="none" stroke="#c3c6cd" strokeWidth="1.2" />
          <path className="c-smoke s2" d="M50.4 48.9c1.4-2.6-1.8-3.6-.4-6.6" fill="none" stroke="#a9acb5" strokeWidth="1.7" strokeLinecap="round" />
        </g>
        {/* lips closed around the filter */}
        <path d="M32.9 48.9q2.5 1.6 5 0" fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/**
 * Jerry talking: his face and a speech bubble. Everything he says is written here in the app from the live
 * numbers, no AI behind it, so it costs nothing and says the same thing to everyone.
 */
export default function Jerry({ children, size = 44, big, mobile, style }) {
  // His face sits inside the bubble, so it reads as one thing: Jerry saying a line.
  const face = big ? (mobile ? size - 4 : size) : (mobile ? 34 : 38);
  return (
    <motion.div key={typeof children === "string" ? children : undefined} initial={{ y: 6, scale: 0.98 }} animate={{ y: 0, scale: 1 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      style={{ display: "flex", alignItems: "center", gap: big ? 16 : 10, background: "#f4f4f6", padding: big ? "12px 20px 12px 12px" : "7px 14px 7px 7px", borderRadius: big ? 28 : 22, fontFamily: SF, ...style }}>
      <div style={{ flexShrink: 0, lineHeight: 0 }}><CoachIcon size={face} /></div>
      <div style={{ flex: 1, minWidth: 0, color: TEXT, fontSize: big ? 16 : 14, fontWeight: big ? 600 : 500, lineHeight: 1.4 }}>{children}</div>
    </motion.div>
  );
}
