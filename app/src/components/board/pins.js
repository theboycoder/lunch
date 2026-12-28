import { useEffect, useSyncExternalStore } from "react";
import { changeBoard, getBoard } from "../../contracts/api";
import { haptic } from "../../utils";
import { toast } from "../common/Toast";

// Your board, kept once for every pin button in the app. null until it's read, and for someone who isn't logged in.
let board = null,
  who = null,
  login = null,
  wanted = null; // wanted: what they tapped before logging in
const ears = new Set(),
  hear = f => {
    ears.add(f);
    return () => ears.delete(f);
  };
const set = b => {
  board = b;
  ears.forEach(f => f());
  return b;
};
export const keyOf = p => `${p.k}:${p.id}`;
/** What's on it, in a few words: "2 markets, 1 agent and 1 note". */
export function onIt(pins) {
  if (!pins?.length) return "Charts, agents and notes you pick";
  const n = ks => pins.filter(p => ks.includes(p.k)).length,
    some = [
      [n(["round", "xlm"]), "market"],
      [n(["agent"]), "agent"],
      [n(["trader", "person"]), "trader"],
      [n(["note"]), "note"],
      [n(["test", "rule"]), "chart"],
    ]
      .filter(([c]) => c)
      .map(([c, w]) => `${c} ${w}${c === 1 ? "" : "s"}`);
  return some.length > 1 ? some.slice(0, -1).join(", ") + " and " + some.at(-1) : (some[0] ?? "Your own words");
}
export const useBoard = () => useSyncExternalStore(hear, () => board);

/** Called once, by the app: reads the board when you log in, forgets it when you log out. */
export function useMyBoard(address, onLogin) {
  login = onLogin;
  useEffect(() => {
    who = address ?? null;
    if (!who) {
      set(null);
      return;
    }
    getBoard().then(
      b => {
        if (who !== address) return;
        set(b);
        const p = wanted;
        wanted = null;
        if (p && Date.now() - p.t < 180_000) pin(p.k, p.id);
      },
      () => {},
    );
  }, [address]);
}

let sending = 0; // the last answer wins, not one that was overtaken
/** One change to your board, shown at once and put right by the answer. Gives the board, or null when it didn't go through. */
export async function change(what, guess) {
  const before = board,
    n = ++sending;
  if (guess && board) set({ ...board, ...guess });
  try {
    const b = await changeBoard(what);
    if (n === sending) set(b);
    return b;
  } catch (e) {
    if (n === sending) set(before);
    haptic.error();
    toast.error(e.message);
    return null;
  }
}
/** On your board, or off it if it's there. off: only ever one of the two. quiet: whoever asked says so itself. */
export async function pin(k, id, { off, quiet } = {}) {
  if (!who) {
    wanted = { k, id, t: Date.now() };
    return login?.();
  }
  const pins = board?.pins ?? [],
    key = `${k}:${id}`,
    on = pins.some(p => keyOf(p) === key),
    take = off ?? on;
  if (take === !on) return board;
  haptic.light();
  const b = await change(take ? { drop: key } : { add: { k, id } }, {
    pins: take ? pins.filter(p => keyOf(p) !== key) : [{ k, id }, ...pins],
  });
  if (b && !take && !quiet)
    toast.success({
      title: "On your board",
      action: {
        label: "See it",
        onClick: () => {
          location.hash = "/board";
        },
      },
    });
  return b;
}
