import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

// Life behind a sticker: slow rays and coins tumbling past. Drawn in lunch's own mint, always behind the words, and asleep when it's out of sight.
// [where across, size, seconds to fall, seconds to turn over, how far in it starts, into the sticker]. The words are in the middle, so coins keep to the sides,
// and the ones that don't drop behind the sticker and are gone.
const COINS = [
  [3, 34, 9.5, 2.9, 0.12],
  [97, 40, 8.6, 3.4, 0.62],
  [5, 20, 12.4, 2.1, 0.7],
  [94, 22, 11.2, 2.4, 0.16],
  [35, 26, 4.6, 2.6, 0.5, true],
  [64, 22, 5.8, 3.1, 0.05, true],
];

/** One coin, thick enough to see its edge as it turns. rocks: it only leans from side to side, for a big one. */
export const Coin = ({ size, turn = 3, rocks }) => (
  <b className={rocks ? "coin rocks" : "coin"} style={{ "--s": size + "px", "--turn": turn + "s" }}>
    <i />
    <i />
    <i />
    <i />
    <i />
    <em>$</em>
    <em>$</em>
  </b>
);

/** Puts a ref on something that moves by itself: it holds still while it's out of sight. */
export function useAsleep() {
  const ref = useRef(null);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => {
      ref.current?.toggleAttribute("data-asleep", !e.isIntersecting);
    });
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return ref;
}

/** Goes inside something with position: relative and isolation: isolate, behind all that's in it. top and x: where the rays come from, in px from the top and across. wide: how far they reach. coins: other ones than for a sticker; coins only fall where there's money or a win. foot: coins fade out this far above the bottom. day: on a pale card. */
export default function Party({ top = 130, x = "50%", wide = 1100, foot = 0, coins = COINS, day }) {
  const ref = useAsleep(),
    calm = useReducedMotion();
  return (
    <span ref={ref} aria-hidden="true" className="party" data-day={day || undefined}>
      <span className="rays" style={{ top, left: x, width: wide, height: wide, margin: -wide / 2 }} />
      {!calm &&
        coins.map(([x, s, fall, turn, at, into], i) => (
          <span
            key={i}
            className="fall"
            style={{
              height: into ? top - 20 : `calc(100% - ${foot}px)`,
              animationName: foot && !into ? "fall,gone" : undefined,
              left: `calc(${x}% - ${s / 2}px)`,
              "--fall": fall + "s",
              "--at": -at * fall + "s",
            }}
          >
            <Coin size={s} turn={turn} />
          </span>
        ))}
    </span>
  );
}
