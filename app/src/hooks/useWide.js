import { useEffect, useState } from "react";

/** Whether a media query matches, kept up as the window is resized. */
function useQuery(query) {
  const [is, setIs] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const q = matchMedia(query),
      set = () => setIs(q.matches);
    set();
    q.addEventListener("change", set);
    return () => q.removeEventListener("change", set);
  }, [query]);
  return is;
}

/** Whether the window is at least this wide. */
export default function useWide(px) {
  return useQuery(`(min-width: ${px}px)`);
}

/** The phone layout, with its menu at the bottom: any window as narrow as a phone's, and wider ones you touch. */
export const PHONE = "(max-width: 599.9px), (max-width: 767.9px) and (pointer: coarse)";
export const usePhone = () => useQuery(PHONE);
/** Room for a row to spread out: who on the left, each number in its own place, the button on the right. */
export const useRoomy = () => useWide(900);
/** Room for a drawer's extras. */
export const useTall = () => useQuery("(min-height: 700px)");
