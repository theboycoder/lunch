import { useEffect, useRef } from "react";

// An agent's picture: a small glass orb whose colours swirl. It's made from the agent's id, so it's always the same one.
// People are flat circles of colour (Face.jsx), so you can tell the two apart at a glance.
const HUES = [155, 255, 25, 300, 85, 200, 340, 230, 125, 5, 275, 55]; // far apart, so the first few agents never look alike
const hash = text => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h ^ (h >>> 15)) >>> 0;
};
// One watcher for all of them: an orb nobody can see stands still.
const seen = new IntersectionObserver(l => l.forEach(e => e.target.toggleAttribute("data-asleep", !e.isIntersecting)), {
  rootMargin: "60px",
});
const RATE = { off: 0, on: 1, busy: 1.6 };

/** Its colour, for the room it is in. */
export const hueOf = seed => HUES[hash(seed) % HUES.length];

/** seed: whose it is. Without one it's lunch's own green. hue: to choose it. pace: still when it's off, quicker with money on something. */
export default function Orb({ seed, hue, size = 34, pace = "on" }) {
  const ref = useRef(null),
    h = seed ? hash(seed) : 0;
  useEffect(() => {
    for (const a of ref.current.getAnimations?.({ subtree: true }) ?? []) a.updatePlaybackRate(RATE[pace]);
  }, [pace]);
  useEffect(() => {
    const el = ref.current;
    seen.observe(el);
    return () => seen.unobserve(el);
  }, []);
  return (
    <span
      ref={ref}
      className="orb"
      aria-hidden="true"
      data-off={pace === "off" || undefined}
      style={{
        "--h": hue ?? (seed ? HUES[h % HUES.length] : HUES[0]),
        "--s": size + "px",
        "--at": -(h % 16000) + "ms",
      }}
    >
      <i />
      <i />
      <i />
    </span>
  );
}
/** Who's in a lunch run: lunch's own five have a colour each, everyone else is their agent. */
export const runnerOf = e =>
  e.letter ? { hue: HUES["lunch".indexOf(e.letter)], seed: e.letter } : { seed: e.face ?? e.id };
