import { Ring } from "./Busy";
import { isValidElement, useEffect, useRef } from "react";
import { Toaster, toast as base } from "sonner";
import { BORDER, BRAND, BRAND_TINT, CARD, CARD2, DIM, NIGHT, RED, REDL, SF, TEXT } from "../../constants/theme";
import { money } from "../social/CallRow";

// "It moved to 84% first. Nothing was spent" reads as a headline and a line under it.
const parts = x => {
  if (typeof x !== "string") return isValidElement(x) ? { title: x } : x;
  const [first, ...rest] = x.split(/(?<=[.!?])\s+/),
    end = s => s.replace(/\.$/, "");
  return { title: end(first[0].toUpperCase() + first.slice(1)), sub: end(rest.join(" ")) };
};
const disc = (bg, ink) => ({
  width: 38,
  height: 38,
  borderRadius: "50%",
  flexShrink: 0,
  display: "grid",
  placeItems: "center",
  background: bg,
  color: ink,
});
const Mark = ({ d }) => (
  <svg
    width="19"
    height="19"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);
const MARKS = {
  success: (
    <span style={disc(BRAND, "#fff")}>
      <Mark d="M5 12.5l4.5 4.5L19 7.5" />
    </span>
  ),
  error: (
    <span style={disc(REDL, RED)}>
      <Mark d="M12 6v7M12 17.6v.1" />
    </span>
  ),
  plain: (
    <span style={disc(BRAND_TINT, BRAND)}>
      <Mark d="M12 11v6M12 6.6v.1" />
    </span>
  ),
  loading: (
    <span style={{ ...disc(CARD2, BRAND), fontSize: 17 }}>
      <Ring />
    </span>
  ),
};

/** One message: what happened, a line under it (or anything else: under), and the money on the right if there is any. Money won wears the win card's green. */
function Note({ id, kind, title, sub, under, amount, logo, action }) {
  const won = amount > 0,
    line = { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden" };
  return (
    <div
      onClick={() => {
        base.dismiss(id);
        if (amount !== undefined) action?.onClick();
      }}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 13,
        width: "100%",
        minHeight: 66,
        padding: "13px 18px 13px 14px",
        borderRadius: 22,
        background: won ? BRAND : CARD,
        border: "1px solid " + (won ? BRAND : BORDER),
        boxShadow: "0 12px 36px rgba(0,0,0,.14)",
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
        cursor: "pointer",
      }}
    >
      {isValidElement(logo) ? (
        logo
      ) : logo ? (
        <img src={logo} alt="" style={{ width: 38, height: 38, borderRadius: "50%", flexShrink: 0 }} />
      ) : (
        MARKS[kind]
      )}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{
            ...line,
            fontSize: 15.5,
            fontWeight: 700,
            letterSpacing: "-0.015em",
            lineHeight: 1.3,
            color: won ? "#fff" : TEXT,
          }}
        >
          {title}
        </span>
        {sub && (
          <span style={{ ...line, fontSize: 13.5, lineHeight: 1.35, marginTop: 2, color: won ? NIGHT.soft : DIM }}>
            {sub}
          </span>
        )}
        {under}
      </span>
      {amount !== undefined && (
        <span
          style={{
            flexShrink: 0,
            fontSize: 21,
            fontWeight: 780,
            letterSpacing: "-0.035em",
            color: won ? NIGHT.number : amount < 0 ? RED : TEXT,
          }}
        >
          {won ? "+" : ""}
          {money(amount)}
        </span>
      )}
      {action && amount === undefined && (
        <button
          onClick={e => {
            e.stopPropagation();
            base.dismiss(id);
            action.onClick();
          }}
          style={{
            flexShrink: 0,
            minHeight: 38,
            padding: "0 15px",
            borderRadius: 999,
            border: "none",
            background: CARD2,
            color: TEXT,
            fontFamily: SF,
            fontSize: 14,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

// Each one goes on its own clock. Left to sonner, one under the mouse never went, and it was over the button you were about to press.
const due = new Map(); // the ones that are done with, and when they go
const clear = (but, errors) => {
  for (const [id, { t, bad }] of due)
    if (id !== but && (errors || !bad)) {
      clearTimeout(t);
      due.delete(id);
      base.dismiss(id);
    }
};
const show = (kind, x, { id, ...rest } = {}) => {
  if (innerWidth < 768) clear(id, true); // one at a time where there's no room for a column
  const says = { ...parts(x), ...rest },
    it = base.custom(i => <Note id={i} kind={kind} {...says} />, {
      ...(id !== undefined && { id }),
      duration: Infinity,
    });
  clearTimeout(due.get(it)?.t);
  due.delete(it);
  const go = () =>
    document.hidden
      ? due.set(it, { t: setTimeout(go, 2_000), bad: kind === "error" })
      : (due.delete(it), base.dismiss(it));
  if (kind !== "loading")
    due.set(it, { t: setTimeout(go, says.action ? 8_000 : kind === "error" ? 4_800 : 3_800), bad: kind === "error" });
  return it;
};

/** Every message in the app. Takes a sentence, or { title, sub, under, amount, logo }. logo: a picture's address, or something drawn. */
export const toast = Object.assign((x, o) => show("plain", x, o), {
  loading: (x, o) => show("loading", x, o),
  success: (x, o) => show("success", x, o),
  error: (x, o) => show("error", x, o),
  info: (x, o) => show("plain", x, o),
  dismiss: base.dismiss,
  clear: () => clear(), // clear: old news goes, what's still happening and what went wrong stay
  /** Says it's on its way, then the same card turns into how it went. */
  promise(work, { loading, success, error }) {
    const id = show("loading", loading),
      say = (f, v) => (typeof f === "function" ? f(v) : f);
    work.then(
      v => show("success", say(success, v), { id }),
      e => show("error", say(error, e), { id }),
    );
  },
});

const docks = new Map(),
  lift = () => {
    const all = [...docks.values()];
    document.documentElement.style.setProperty(
      "--dock",
      (all.findLast(d => d.over)?.h ?? Math.max(0, ...all.map(d => d.h))) + "px",
    );
  }; // a drawer is on top of the rest, the newest one first; on a page it's whatever is tallest
/** For whatever sits along the bottom of the screen: messages stay above it. A drawer that fills the screen only keeps them off its button. over: it's a drawer, not part of the page. */
export function useDock(on = true, over = false) {
  const el = useRef(null);
  useEffect(() => {
    if (!on || !el.current) return;
    const o = new ResizeObserver(() => {
      const h = el.current?.offsetHeight ?? 0;
      docks.set(el, {
        over,
        h: h > innerHeight * 0.75 ? (el.current.querySelector("[data-foot]")?.offsetHeight ?? 0) : h,
      });
      lift();
    });
    o.observe(el.current);
    return () => {
      o.disconnect();
      docks.delete(el);
      lift();
    };
  }, [on]);
  return el;
}
export const Dock = props => <div ref={useDock()} {...props} />;

/** How wide what sits along the bottom of a computer's page is: in the middle, and clear of the buttons in the card on the right. */
export const BAR = 340;
/** Where they come in: at the bottom, over the bar or drawer that's there. All one width, in one column: left to itself each is as wide as its words. */
export default function Toasts({ mobile }) {
  const low = { bottom: "calc(var(--dock, 0px) + 10px)", left: 10, right: 10 };
  return (
    <Toaster
      position="bottom-center"
      mobileOffset={low}
      offset={mobile ? low : { bottom: `calc(max(var(--dock, 0px), 8px) + 12px)` }}
      expand
      gap={10}
      visibleToasts={3}
      style={{ "--width": mobile ? "calc(100vw - 20px)" : BAR + "px" }}
    />
  );
}
