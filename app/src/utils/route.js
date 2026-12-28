import { useEffect, useRef } from "react";

// One address per page, so a link opens it and the phone's Back goes back a page instead of leaving lunch.
export const path = () => decodeURIComponent(location.hash.replace(/^#\/?/, ""));
export const push = to => {
  const next = to === "home" ? "" : to;
  if (next !== path()) history.pushState({ in: true }, "", next ? "#/" + next : location.pathname + location.search);
};
/** Back to the page you came from inside lunch, or somewhere sensible if a link brought you here. */
export const back = otherwise => (history.state?.in ? history.back() : otherwise());

// Whatever is open on top of a page is a step of its own, so the phone's Back closes it and not the page under it.
const tops = [];
let going = false,
  timer;
const steps = () => history.state?.top ?? 0;
/** As many steps as things open: one more when something opens, one back when it closes another way. */
const match = () => {
  if (going || steps() === tops.length) return;
  if (steps() < tops.length) return history.pushState({ in: true, top: tops.length }, "", location.href);
  going = true;
  history.go(tops.length - steps());
};
const soon = () => {
  clearTimeout(timer);
  timer = setTimeout(match);
}; // one closing as another opens is no step at all
window.addEventListener("popstate", () => {
  if (going) going = false;
  else while (tops.length > steps()) tops.pop()();
  match();
});
soon(); // refreshed with something open: it's gone, so its step goes too
/** close: what Back does while it's open. */
export function useBack(open, close) {
  const last = useRef(close);
  last.current = close;
  useEffect(() => {
    if (!open) return;
    const it = () => last.current();
    tops.push(it);
    soon();
    return () => {
      const i = tops.indexOf(it);
      if (i >= 0) tops.splice(i, 1);
      soon();
    };
  }, [open]);
}
