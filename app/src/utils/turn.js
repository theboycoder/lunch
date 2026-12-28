import { flushSync } from "react-dom";

// Going to another page. It's just there, the way a real app changes tabs: nothing slides, and only what opens on top of a page moves.
// Going back puts you where you were on it.
const DEPTH = { home: 1, markets: 1, explore: 1, agents: 1, profile: 1, inbox: 1 },
  deep = view => DEPTH[view] ?? 2,
  left = {};

/** from, to: page names. change: sets the new page. */
export default function turn(from, to, change) {
  const back = deep(to) < deep(from),
    at = back ? (left[to] ?? 0) : 0;
  left[from] = scrollY;
  flushSync(change);
  if (at) {
    const s = document.body.style;
    s.minHeight = at + innerHeight + "px";
    setTimeout(() => {
      s.minHeight = "";
    }, 2500);
  } // a page that's still loading is held as tall as it was
  window.scrollTo(0, at);
}
