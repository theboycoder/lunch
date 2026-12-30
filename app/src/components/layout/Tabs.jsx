import { useEffect, useLayoutEffect, useState } from "react";
import { useDock } from "../common/Toast";
import { SOON } from "../../constants/config";
import { BRAND, BRAND_TINT, MUTED, SF } from "../../constants/theme";
import { haptic } from "../../utils";

// Each is drawn in line, and fills in on the tab you're on (.f and .cut in global.js).
const icon = d => (
  <svg
    width="26"
    height="26"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {d}
  </svg>
);
const TABS = [
  {
    v: "home",
    label: "Home",
    icon: icon(
      <>
        <path className="f" d="M4 10.8 12 4.2l8 6.6V18a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 18z" />
        <path className="cut" d="M12 20v-4.6" />
      </>,
    ),
  },
  {
    v: "markets",
    label: "Markets",
    icon: icon(
      <>
        <rect className="f" x="3.6" y="3.6" width="16.8" height="16.8" rx="5" />
        <path className="cut" d="M7.6 14.6l3-3.4 2.4 2.2 3.6-4.4" />
      </>,
    ),
  },
  {
    v: "agents",
    label: "Agents",
    icon: icon(
      <>
        <circle className="f" cx="12" cy="12" r="8.4" />
        <path className="cut" d="M7.9 11.2a4.5 4.5 0 0 1 3.6-3.6" />
      </>,
    ),
  }, // an agent: an orb, with the light on it
  {
    v: "explore",
    label: "Explore",
    icon: icon(
      <>
        <circle className="f" cx="12" cy="12" r="8.4" />
        <path className="cut" d="M15.2 8.8l-1.8 4.6-4.6 1.8 1.8-4.6z" />
      </>,
    ),
  },
  {
    v: "profile",
    label: "Profile",
    icon: icon(
      <>
        <circle className="f" cx="12" cy="8" r="3.9" />
        <path className="f" d="M4.6 20c.5-3.5 3.5-5.7 7.4-5.7s6.9 2.2 7.4 5.7z" />
      </>,
    ),
  },
];
export const UNDER = {
  market: "markets",
  berserk: "markets",
  xlm: "markets",
  bet: "markets",
  agentdocs: "agents",
  agent: "explore",
  person: "explore",
  trader: "explore",
  settings: "profile",
  board: "home",
}; // whose tab a page belongs to

/** The phone's menu, floating along the bottom. It stays put. Only when something else sits there too (mate: Up and Down, or what
 *  you have open) does it close to one round button as you scroll down, so both fit in one row: that reads --tab-l and --tab-b, the room the
 *  menu takes beside it and under it. Scroll up, or tap the button, and it opens again. tight: closed from the start.
 *  away: not there at all, as in a chat, where the arrow takes you back. It also leaves while you type (hooks/useTyping.js). */
export default function Tabs({ view, onGo, mate, tight, away }) {
  const [going, setGoing] = useState(null),
    at = going ?? TABS.findIndex(t => t.v === (UNDER[view] ?? view)),
    [low, setLow] = useState(false),
    [tapped, setTapped] = useState(false),
    dock = useDock();
  const small = !tapped && (tight || (mate && low));
  useEffect(() => {
    let was = scrollY,
      run = 0;
    setLow(false);
    setTapped(false);
    setGoing(null);
    const moved = () => {
      const y = Math.max(0, scrollY),
        d = y - was,
        end = document.documentElement.scrollHeight - innerHeight;
      was = y;
      if (y < 24) {
        run = 0;
        return setLow(false);
      }
      if (!d || (d < 0 && y > end - 60)) return; // the bounce at the end of a page isn't scrolling up
      run = Math.sign(d) === Math.sign(run) ? run + d : d;
      if (run > 40) {
        setLow(true);
        setTapped(false);
      } else if (run < -60) setLow(false);
    };
    const off = e => {
      if (!e.target.closest?.(".tabs")) setTapped(false);
    };
    addEventListener("scroll", moved, { passive: true });
    addEventListener("pointerdown", off);
    return () => {
      removeEventListener("scroll", moved);
      removeEventListener("pointerdown", off);
    };
  }, [view, tight]);
  useLayoutEffect(() => {
    const s = document.documentElement.style;
    s.setProperty("--tab-l", small && !away ? "66px" : "0px");
    s.setProperty("--tab-b", small || away ? "0px" : "66px");
    return () => {
      s.removeProperty("--tab-l");
      s.removeProperty("--tab-b");
    };
  }, [small, away]);
  // The highlight answers the tap at once and is on its way before the new page, the heavy part, gets built.
  const go = (v, i) => {
    haptic.select();
    setTapped(false);
    setGoing(i);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        onGo(v);
        if (v === view) setGoing(null);
      }),
    );
  };
  return (
    <>
      {!away && <div className="tabs-fade" aria-hidden="true" />}
      <div
        ref={dock}
        inert={away ? "" : undefined}
        className={"tabs" + (small && !away ? " small" : "") + (away ? " away" : "")}
        style={{ "--at": Math.max(at, 0), fontFamily: SF }}
      >
        <nav aria-label="Menu">
          <div className="strip" inert={small ? "" : undefined}>
            {at >= 0 && <span className="here" style={{ background: BRAND_TINT }} />}
            {TABS.map((t, i) => (
              <button
                key={t.v}
                aria-label={t.label}
                aria-current={i === at ? "page" : undefined}
                onClick={() => go(t.v, i)}
                style={{ color: i === at ? BRAND : MUTED }}
              >
                {t.icon}
                {SOON[t.v] && (
                  <span className="soon" style={{ background: BRAND_TINT, color: BRAND }}>
                    Soon
                  </span>
                )}
              </button>
            ))}
          </div>
          {small && (
            <button
              className="open"
              aria-label="Open the menu"
              onClick={() => {
                haptic.light();
                setTapped(true);
              }}
            />
          )}
        </nav>
      </div>
    </>
  );
}
