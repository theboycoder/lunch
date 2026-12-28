import { useEffect, useState, useSyncExternalStore } from "react";
import { getLooks, myLooks } from "../contracts/api";

// What everyone wears, asked for once for the whole app and again every minute while something shows it. { address: { pic, line, sticker } }
let worn = {},
  own = null,
  timer = null,
  lists = 0;
const seen = new Set();
const tell = () => seen.forEach(f => f());
const load = () => {
  if (!document.hidden)
    getLooks().then(
      d => {
        worn = own ? { ...d, [own.of]: own.wear } : d;
        tell();
      },
      () => {},
    );
};
const watch = f => {
  if (!lists++) {
    load();
    timer = setInterval(load, 60_000);
  }
  seen.add(f);
  return () => {
    seen.delete(f);
    if (!--lists) clearInterval(timer);
  };
};
const NONE = {};
/** What one person wears, or nothing yet. */
export const useLook = address => useSyncExternalStore(watch, () => worn[address] ?? NONE);
/** Yours, with what's in your collection and whether today's pack is waiting: [it, set it]. address: null when you're logged out. */
export function useMine(address) {
  const [mine, setMine] = useState(() => (own?.of === address ? own : null));
  const keep = d => {
    if (!address) return;
    own = { ...d, of: address };
    worn = { ...worn, [address]: d.wear };
    tell();
  };
  useEffect(() => {
    if (!address) return setMine(null);
    let on = true;
    const get = () =>
        myLooks().then(
          d => on && keep(d),
          () => {},
        ),
      sync = () => on && setMine(own?.of === address ? own : null);
    seen.add(sync);
    get();
    const t = setInterval(get, 300_000);
    window.addEventListener("lunch:moved", get);
    /* what you just did may have earned points */ return () => {
      on = false;
      window.removeEventListener("lunch:moved", get);
      seen.delete(sync);
      clearInterval(t);
    };
  }, [address]); // eslint-disable-line react-hooks/exhaustive-deps
  return [mine, keep];
}
