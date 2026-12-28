import { BALD, ON, shapeOf, thing } from "../../../../engine/looks.js";
import { useLook } from "../../hooks/useLooks";

const hash = s => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h ^ (h >>> 15)) >>> 0;
};

export const round = size => Math.round(size * 0.28);
/** The plain figure someone's wallet always gets, until they put on something else. */
export const plainOf = seed => "p" + (hash(seed ?? "") % 12);

const LOOKING = {
  smile: 4,
  dead: 4,
  bluey: 4,
  pinky: 4,
  wow: 28,
  cool: 28,
  limey: 28,
  blendy: 2,
  space: 0,
  long: 0,
  short: 0,
}; // these move as a whole, and what they wear moves with them; the frame where each one looks at you
const RIDES = { smile: 32, blendy: 16, space: 16, long: 16, short: 16 }; // the shapes that do, and how many frames what they wear has
const looking = id => LOOKING[id] ?? LOOKING[shapeOf(id)];
const together = el =>
  el?.getAnimations?.().forEach(a => {
    a.startTime = 0;
  }); // every loop runs on one clock, so what a smiley wears turns with it whenever it was put on
/** A strip of frames as a loop, or held on one of them (a single picture has only the one). It fills whatever it's in. */
export function Reel({ src, frames = 1, secs = 1, at = 0, moves, crisp }) {
  return (
    <img
      loading="lazy"
      /* before src, or it's fetched anyway */ ref={moves ? together : undefined}
      className={moves && frames > 1 ? "reel" : undefined}
      src={src}
      alt=""
      draggable={false}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        height: "100%",
        width: `${frames * 100}%`,
        maxWidth: "none",
        transform: `translateX(${(-100 * (at % frames)) / frames}%)`,
        "--last": `${-100 * (1 - 1 / frames)}%`,
        imageRendering: crisp ? "pixelated" : undefined,
        animationDuration: secs + "s",
        animationTimingFunction: `steps(${frames}, jump-none)`,
      }}
    />
  );
}
/** What shows on the figure itself, bottom one first: { kind, id }. A pumpkin goes right over the head, so shades and a smoke go on the pumpkin (under it on the ones that spin, whose head is all they are). */
export const onOf = wear =>
  (wear?.hat === "hat-pumpkin" && !RIDES[shapeOf(wear.pic)] ? ["hand", "hat", "mouth", "shades"] : ON)
    .filter(kind => wear?.[kind])
    .map(kind => ({ kind, id: wear[kind] }));
const hatOn = (id, on) => BALD.includes(id) && on.some(x => x.kind === "hat");
/** The strips that make up one of those on this picture. A cigarette is one that smokes, with its brand's paper over it. */
export function partsOf(x, pic) {
  const p = thing("pic", pic),
    shape = shapeOf(pic),
    rides = x.kind !== "hand" && RIDES[shape],
    cig = x.id.startsWith("cig-"),
    it = thing(x.kind, x.id);
  if (cig && pic === "smoke") return []; // he has one
  const strip = (name, frames, secs) => ({
    src: `/looks/on-${name}-${shape}.webp`,
    frames: rides || frames,
    secs: rides ? p.secs : secs,
    at: looking(pic) ?? 0,
    still: !!rides && p.frames === 1,
  });
  return [...(cig ? [strip("cig", 16, 3.2)] : []), strip(x.id, it.frames ?? 1, it.secs)];
}
/** The strip that is the figure without its place. */
export const cutOf = (id, on = []) => {
  const p = thing("pic", id),
    bald = hatOn(id, on);
  return {
    src: `/looks/${bald ? id + "-bald" : id}-cut.webp`,
    frames:
      (bald && !["aqua", "fisher", "stroopy", "fall", "wizard", "blendy-ice", "blendy-lava", "usa"].includes(id)
        ? 1
        : p?.frames) ?? 1,
    secs: p?.secs,
    at: looking(id) ?? 0,
  };
};
/** One of those, drawn to sit right on this picture. */
export const On = ({ x, pic, moves }) =>
  partsOf(x, pic).map(({ still, ...s }) => <Reel key={s.src} {...s} moves={moves && !still} />);
/** The figure without its place, standing free. Fills whatever it's in. on: from onOf. */
export const Cut = ({ id, on, moves }) => {
  const s = cutOf(id, on);
  return <Reel key={s.src} {...s} moves={moves} />;
};

/** One picture. id: one of PICS, or p0 to p11, the plain figures. on: from onOf. At a size you'd look at, it moves. */
export function Pic({ id, on = [], size = 40, still }) {
  const p = thing("pic", id),
    moves = size >= 50 && !still,
    name = hatOn(id, on) ? id + "-bald" : id;
  return (
    <span
      aria-hidden="true"
      style={{
        position: "relative",
        display: "block",
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: round(size),
        overflow: "hidden",
        isolation: "isolate",
        background: `#8cc4f5 url(/looks/${name}.webp) center/cover`,
      }}
    >
      {p?.frames > 1 && moves && (
        <Reel key={name} src={`/looks/${name}-loop.webp`} frames={p.frames} secs={p.secs} moves />
      )}
      {on.map(x => (
        <On key={x.kind} x={x} pic={id} moves={moves} />
      ))}
    </span>
  );
}
/** Someone's picture with what they put on. People are tiles, agents are orbs. */
export default function Face({ seed, size = 40 }) {
  const look = useLook(seed);
  return <Pic id={look.pic ?? plainOf(seed)} on={onOf(look)} size={size} />;
}
