import { useEffect, useState } from "react";

// The traders you follow. Kept on this device, so it works before you log in.
const KEY = "lunch.following",
  CHANGED = "lunch-following";
const read = () => {
  try {
    const all = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(all) ? all.filter(w => /^[CG][A-Z2-7]{55}$/.test(w)) : [];
  } catch {
    return [];
  }
};

export default function useFollowing() {
  const [list, setList] = useState(read);
  useEffect(() => {
    const again = () => setList(read());
    addEventListener(CHANGED, again);
    addEventListener("storage", again);
    return () => {
      removeEventListener(CHANGED, again);
      removeEventListener("storage", again);
    };
  }, []);
  const flip = who => {
    const all = read();
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify(all.includes(who) ? all.filter(w => w !== who) : [who, ...all].slice(0, 20)),
      );
    } catch {
      /* private window */
    }
    dispatchEvent(new Event(CHANGED));
  };
  return [list, flip];
}
