import { createContext, Fragment, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import { BG, BORDER, BRAND, BRAND_TINT, CARD, CARD2, CARD3, DIM, SF, TEXT } from "../../constants/theme";
import { Dots } from "../common/Busy";
import Slide from "../common/Slide";
import { Dock } from "../common/Toast";
import { Face } from "./AgentCard";
import { hueOf } from "../common/Orb";
import { haptic } from "../../utils";

const CURVE = [0.32, 0.72, 0, 1]; // the bet drawer's

const CSS = `@keyframes think{0%,100%{opacity:.35}50%{opacity:1}}.think{animation:think 1.4s ease-in-out infinite}
.say-box::placeholder{color:#8a8a94}.soft:hover{background:${CARD2}}
@media(prefers-reduced-motion:reduce){.think{animation:none}}`;

/** Something new in the talk. It rises into place on the drawer's curve, solid, and what's above glides up with it. quick: gets out of
 *  the way at once, for a wait that's over. */
export function Enter({ children, now = true, gap = 18, tall, quick, className }) {
  const still = useReducedMotion(),
    opens = now && !still,
    transition = { duration: still ? 0 : tall ? 0.6 : 0.42, ease: CURVE };
  return (
    <motion.div
      className={className}
      initial={opens ? { height: 0, overflowY: "clip" } : false}
      animate={{ height: "auto", transitionEnd: { overflowY: "visible" } }}
      exit={{ height: 0, overflowY: "clip", ...(quick && { transition: { duration: still ? 0 : 0.3, ease: CURVE } }) }}
      transition={transition}
    >
      <motion.div
        initial={opens ? { y: 40 } : false}
        animate={{ y: 0 }}
        transition={transition}
        style={{ paddingTop: gap }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

/** A line across the talk, with a few words in it: a new day, or a change that counts from here. */
export const Divide = ({ children }) => (
  <div
    role="separator"
    style={{
      display: "flex",
      alignItems: "center",
      gap: 12,
      fontSize: 13,
      fontWeight: 600,
      color: DIM,
      textAlign: "center",
      textWrap: "balance",
    }}
  >
    <span style={{ flex: "1 0 16px", height: 1, background: BORDER }} />
    {children}
    <span style={{ flex: "1 0 16px", height: 1, background: BORDER }} />
  </div>
);
const on = t => new Date(t).toDateString();
/** The day t is on, when that's a different one from before: "Today", "Yesterday", "Mon, Dec 22". */
export const newDay = (t, before) =>
  on(t) === on(before)
    ? null
    : on(t) === on(Date.now())
      ? "Today"
      : on(t) === on(Date.now() - 86_400_000)
        ? "Yesterday"
        : new Date(t).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

/** One line of the talk: yours in a soft bubble, the agent's in plain words, a note as a line across. */
/** What you asked for in dollars, ready to tap. Reading an amount never moves it: only a tap here does. items: { label, go }, the first one leads. */
export const Ready = ({ items, busy }) => (
  <Enter gap={14}>
    <div style={{ display: "grid", gap: 8, maxWidth: 420 }}>
      {items.map((i, n) => (
        <button
          key={i.label}
          className={n ? "soft" : undefined}
          disabled={busy}
          onClick={() => {
            haptic.light();
            i.go();
          }}
          style={{
            minHeight: 50,
            padding: "0 20px",
            border: "none",
            borderRadius: 999,
            background: n ? BRAND_TINT : BRAND,
            color: n ? BRAND : "#fff",
            fontFamily: SF,
            fontSize: 16,
            fontWeight: 650,
            letterSpacing: "-0.01em",
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {i.label}
        </button>
      ))}
    </div>
  </Enter>
);

/** Under an answer to somebody who may be in danger, instead of anything about trading. */
export const Care = () => (
  <Ready
    items={[
      {
        label: "Call 988",
        go: () => {
          location.href = "tel:988";
        },
      },
      {
        label: "Text 988",
        go: () => {
          location.href = "sms:988";
        },
      },
      { label: "Numbers in other countries", go: () => window.open("https://findahelpline.com", "_blank", "noopener") },
    ]}
  />
);

const Who = createContext(null); // whose talk this is: the agent's id, for its orb beside what it says
const Beside = ({ pace }) => {
  const who = useContext(Who);
  return (
    who && (
      <span className="beside">
        <Face name={who} size={30} pace={pace} />
      </span>
    )
  );
};

/** What it says, a word at a time when it's new. A long one doesn't take longer than a second. */
const Words = ({ text, fresh }) => {
  const all = text.split(/(\s+)/),
    each = Math.min(34, 1900 / all.length);
  return fresh
    ? all.map((w, i) =>
        w.trim() ? (
          <span key={i} className="word" style={{ animationDelay: `${Math.round(120 + (i * each) / 2)}ms` }}>
            {w}
          </span>
        ) : (
          <Fragment key={i}>{w}</Fragment>
        ),
      )
    : text;
};

/** It's working on an answer: its own orb, stirred up, and the step it's on. */
const Thinking = ({ big, children }) => {
  const who = useContext(Who),
    size = big ? 150 : 58;
  return (
    <div role="status" className={"thinks" + (big ? " big" : "")}>
      <span className="stir" style={{ "--s": size + "px" }}>
        {who ? <Face name={who} size={size} pace="busy" /> : <Dots color={BRAND} />}
        <i />
        <i />
        <i />
        <i />
      </span>
      <span key={children} className="step">
        <span className="gleam">{children}</span>
      </span>
    </div>
  );
};

/** alive: what the note says is still happening. */
export function Line({ who, text, t, alive }) {
  const [fresh] = useState(() => Date.now() - t < 1500);
  const words = {
    fontSize: 16,
    lineHeight: 1.5,
    color: TEXT,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    fontVariantNumeric: "tabular-nums",
  };
  return (
    <Enter now={fresh} gap={who === "you" ? 24 : 14} className={"by-" + who + (who === "you" && fresh ? " sent" : "")}>
      {who === "note" ? (
        <Divide>
          {text}
          {alive && <Dots color={BRAND} />}
        </Divide>
      ) : who === "you" ? (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <span
            style={{
              ...words,
              maxWidth: "82%",
              padding: "10px 16px",
              borderRadius: "22px 22px 7px 22px",
              background: BRAND,
              color: "#fff",
            }}
          >
            {text}
          </span>
        </div>
      ) : (
        <div style={{ ...words, position: "relative" }}>
          <Beside />
          <Words text={text} fresh={fresh} />
        </div>
      )}
    </Enter>
  );
}

/** The one place you type, with the orb you're talking to in it. Enter sends, Shift and Enter starts a new line. */
function Say({ onSend, busy, placeholder, focus, face, pace }) {
  const [text, setText] = useState(""),
    box = useRef(null),
    ready = text.trim() && !busy;
  // As tall as what's in it. It grows a line at a time instead of snapping.
  useLayoutEffect(() => {
    const b = box.current,
      was = b.offsetHeight;
    b.style.transition = "none";
    b.style.height = "auto";
    const now = Math.min(b.scrollHeight, 140);
    b.style.height = was + "px";
    void b.offsetHeight;
    b.style.transition = "height .26s cubic-bezier(.32,.72,0,1)";
    b.style.height = now + "px";
  }, [text]);
  const send = () => {
    if (!ready) return;
    setText("");
    onSend(text.trim());
    if (matchMedia("(pointer:coarse)").matches)
      box.current.blur(); /* the keyboard goes, so there is room for the answer */
  };
  return (
    <form
      className="say"
      onSubmit={e => {
        e.preventDefault();
        send();
      }}
      onClick={() => box.current.focus()}
      style={{
        display: "flex",
        alignItems: "flex-end",
        gap: 10,
        padding: face ? "6px 6px 6px 12px" : "6px 6px 6px 20px",
        borderRadius: 28,
        cursor: "text",
      }}
    >
      {face && (
        <span style={{ height: 44, display: "grid", placeItems: "center", flexShrink: 0 }}>
          <Face name={face} size={28} pace={pace} />
        </span>
      )}
      <textarea
        ref={box}
        className="say-box"
        rows={1}
        maxLength={400}
        value={text}
        autoFocus={focus}
        enterKeyHint="send"
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
        style={{
          flex: 1,
          minWidth: 0,
          border: "none",
          outline: "none",
          resize: "none",
          background: "none",
          fontFamily: SF,
          fontSize: 16,
          lineHeight: "24px",
          color: TEXT,
          padding: "10px 0",
        }}
      />
      <button
        type="submit"
        aria-label="Send"
        disabled={!ready}
        style={{
          width: 44,
          height: 44,
          borderRadius: "50%",
          border: "none",
          flexShrink: 0,
          background: ready ? BRAND : CARD3,
          color: ready ? "#fff" : "#8e8e98",
          display: "grid",
          placeItems: "center",
          cursor: ready ? "pointer" : "default",
          transition: "background 0.2s, color 0.2s",
        }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" />
        </svg>
      </button>
    </form>
  );
}

/** Things you can tap instead of typing. They sit in the talk, under the newest line, and never cover it. */
export function Taps({ items, onTap, mobile, centre, label, busy }) {
  return (
    <Slide axis="y" at={items.map(it => it.say).join()} style={{ margin: mobile ? "0 -18px" : 0 }}>
      <div
        role="group"
        aria-label={label}
        className="noscroll"
        style={{
          display: "flex",
          gap: 8,
          justifyContent: centre ? "center" : "flex-start",
          flexWrap: mobile ? "nowrap" : "wrap",
          overflowX: mobile ? "auto" : "visible",
          padding: mobile ? "0 18px" : 0,
          scrollbarWidth: "none",
          opacity: busy ? 0.45 : 1,
          pointerEvents: busy ? "none" : "auto",
          transition: "opacity 0.2s",
        }}
      >
        {items.map(it => (
          <button
            key={it.say}
            className="soft"
            onClick={() => onTap(it)}
            style={{
              flexShrink: 0,
              minHeight: 44,
              padding: "0 16px",
              borderRadius: 999,
              border: "1px solid " + BORDER,
              background: CARD,
              color: TEXT,
              fontFamily: SF,
              fontSize: 14.5,
              fontWeight: 600,
              cursor: "pointer",
              whiteSpace: "nowrap",
              transition: "background 0.15s",
            }}
          >
            {it.say}
          </button>
        ))}
      </div>
    </Slide>
  );
}

/** On a phone the box to type in shares its row with the menu (layout/Tabs.jsx). Its height in the page stays the same when the menu opens, so what you read never moves. */
const beside = { marginTop: "calc(0px - var(--tab-b, 0px))", transition: "margin .55s var(--soft, ease)" };

const TOP = "max(52px, var(--vt, 0px))"; // under the top bar, or at the top of what an iPhone's keyboard leaves (hooks/useTyping.js)

/** One screen for every talk with an agent: who it is on top, the talk, and where you type, always in the same place. face: a name, or a picture. No onSend: nothing to type. foot: a button there instead. room: leaves space at the end for the open menu. tabs: a row that stays under the name. stage: its orb is on the page at full size, so nothing divides the two until it has scrolled away. alone: nothing else is on the page yet, so it thinks at full size. back: where the arrow goes. It says so, with the name in the middle, or it reads as "go back to" whoever this is. An agent's bar never changes as you scroll. */
export default function Screen({
  mobile,
  room,
  top,
  tabs,
  onBack,
  back = "Agents",
  face,
  stage,
  alone,
  pace,
  title,
  sub,
  onTitle,
  action,
  thinking,
  busy,
  placeholder,
  onSend,
  foot,
  half = 340,
  children,
}) {
  const talk = useRef(null),
    bar = useRef(null),
    stick = useRef(!top),
    run = useRef(null),
    ask = useRef(null),
    last = useRef(null),
    at = useRef(thinking),
    [more, setMore] = useState(false);
  at.current = thinking; // top: start at the first line, not the newest. ask: what you just said, while its answer comes in
  const full = () => document.documentElement.scrollHeight - window.innerHeight;
  // The newest line. But an answer taller than the screen stops with its first words at the top, so you read down from there.
  const goal = useCallback(
    () =>
      ask.current?.isConnected
        ? Math.min(
            full(),
            Math.max(
              0,
              window.scrollY +
                ask.current.getBoundingClientRect().bottom +
                2 -
                bar.current.getBoundingClientRect().bottom,
            ),
          )
        : full(),
    [],
  );
  const down = useCallback(() => run.current || window.scrollTo(0, goal()), [goal]);
  const see = useCallback(() => setMore(full() - window.scrollY > 140), []);
  // From further up, on the same curve. Where to is read again each frame, because the talk is growing.
  const follow = useCallback(() => {
    const from = window.scrollY;
    stick.current = true;
    run.current?.stop();
    run.current = null;
    if (Math.abs(goal() - from) < 4) return;
    run.current = animate(0, 1, {
      duration: 0.42,
      ease: CURVE,
      onUpdate: v => window.scrollTo(0, from + (goal() - from) * v),
      onComplete: () => {
        run.current = null;
        down();
        see();
      },
    });
  }, [down, goal, see]);
  useLayoutEffect(() => {
    if (stick.current) down();
  }, [down]); // on the newest line from its first frame
  const opened = useRef(top);
  useLayoutEffect(() => {
    if (opened.current && !top) {
      if (tabs) {
        stick.current = true;
        down();
      } else follow();
    } else if (!opened.current && top) {
      stick.current = false;
      run.current?.stop();
      run.current = null;
      window.scrollTo(0, 0);
    }
    opened.current = top;
  }, [top, follow]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const you = [...talk.current.querySelectorAll(".by-you.sent")].at(-1);
    if (you && you !== last.current) {
      last.current = ask.current = you;
      follow();
    }
  }); // you said something, typed or tapped
  // Stay there while the talk grows, unless you've scrolled off to read something.
  useEffect(() => {
    let was = window.scrollY,
      rest,
      hand = -1e9; // hand: when you last moved the page yourself. It moves by itself too, when something above you shrinks
    const held = e => {
        if (
          e.type === "keydown"
            ? /^(Page|Arrow|Home|End)/.test(e.key) && !e.target.matches("textarea,input")
            : e.type !== "mousedown" || e.clientX >= document.documentElement.clientWidth /* the scrollbar */
        ) {
          hand = performance.now();
          run.current?.stop();
          run.current = null;
        }
      },
      KINDS = ["wheel", "touchmove", "keydown", "mousedown"];
    const grew = () => {
      if (stick.current) down();
      see();
      clearTimeout(rest);
      rest = setTimeout(() => {
        if (!at.current && full() - goal() < 4) ask.current = null; /* it all fit, so back to following the end */
      }, 1500);
    };
    const moved = () => {
      const y = window.scrollY,
        yours = performance.now() - hand < 800;
      if (full() - y < 60) {
        stick.current ||= y > 0;
        if (yours && full() - goal() > 60) ask.current = null;
      } // read to the end
      else if (yours && (y < was - 2 || (ask.current && Math.abs(y - goal()) > 4))) stick.current = false;
      was = y;
      if (!run.current) see();
    };
    const o = new ResizeObserver(grew);
    o.observe(talk.current);
    window.addEventListener("scroll", moved, { passive: true });
    for (const k of KINDS) window.addEventListener(k, held, { passive: true });
    const fit = () => stick.current && down();
    window.addEventListener("resize", fit); // a keyboard that takes room from the page
    return () => {
      o.disconnect();
      clearTimeout(rest);
      run.current?.stop();
      window.removeEventListener("scroll", moved);
      for (const k of KINDS) window.removeEventListener(k, held);
      window.removeEventListener("resize", fit);
    };
  }, [down, goal, see]);
  const [past, setPast] = useState(!stage);
  useEffect(() => {
    if (!stage) return setPast(true);
    const see = () => setPast(window.scrollY > 110);
    see();
    window.addEventListener("scroll", see, { passive: true });
    return () => window.removeEventListener("scroll", see);
  }, [stage]);
  const den = typeof face === "string",
    near =
      mobile && !den /* only an arrow and buttons on a phone: the name sits beside the arrow, not centred on nothing */,
    side = mobile ? 18 : 24,
    edge = (px = side, out = 0) => `max(${px}px, calc(50% - ${half + out}px))`,
    Name = onTitle ? "button" : "div"; // edge: the bars run the full width, what's in them lines up with the talk, half of its width each way
  return (
    <div
      style={{
        width: "100%",
        minHeight: "calc(100dvh - 53px)",
        display: "flex",
        flexDirection: "column",
        fontFamily: SF,
        ...(den && { "--h": hueOf(face) }),
      }}
    >
      <style>{CSS}</style>
      <header
        ref={bar}
        style={{
          position: "sticky",
          top: TOP,
          zIndex: 30,
          ...(onBack
            ? {
                display: "grid",
                gridTemplateColumns: near
                  ? "auto minmax(0,1fr) auto"
                  : "minmax(max-content,1fr) minmax(0,auto) minmax(max-content,1fr)",
              }
            : { display: "flex" }),
          alignItems: "center",
          gap: 10,
          height: 68,
          boxSizing: "border-box",
          padding: `0 ${edge()}`,
          background: BG,
          borderBottom: "1px solid " + (stage && !past ? "transparent" : BORDER),
          transition: "border-color .25s",
          boxShadow: `0 -52px 0 ${BG}` /* behind the top bar too, for when the page slides without it */,
        }}
      >
        {onBack && (
          <button
            className="soft"
            onClick={onBack}
            aria-label={back === "Agents" ? "Back to agents" : back}
            style={{
              justifySelf: "start",
              marginLeft: -12 /* its arrow lines up with the talk, and the name stays in the middle */,
              minHeight: 44,
              padding: near ? "0 6px" : "0 12px 0 6px",
              borderRadius: 999,
              border: "none",
              background: "transparent",
              color: DIM,
              display: "flex",
              alignItems: "center",
              gap: 3,
              fontFamily: SF,
              fontSize: 15.5,
              fontWeight: 650,
              letterSpacing: "-0.01em",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M15 5l-7 7 7 7" />
            </svg>
            {!near && back /* a picture beside the name says whose this is, so on a phone the arrow is enough */}
          </button>
        )}
        {onBack && !title && <span />}
        {title && (
          <Name
            onClick={onTitle}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              flex: 1,
              minWidth: 0,
              minHeight: 44,
              padding: 0,
              border: "none",
              background: "none",
              textAlign: onBack && den ? "center" : "left",
              fontFamily: SF,
              cursor: onTitle ? "pointer" : "default",
            }}
          >
            {!den && face}
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 16, fontWeight: 700, color: TEXT, letterSpacing: "-0.015em" }}>
                <Slide axis="y" at={title} style={{ minWidth: 0 }}>
                  <span
                    style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  >
                    {title}
                  </span>
                </Slide>
              </span>
              {sub && (
                <span
                  style={{
                    display: "block",
                    fontSize: 13.5,
                    color: DIM,
                    marginTop: 1,
                    fontVariantNumeric: "tabular-nums",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {typeof sub === "string" ? (
                    <Slide axis="y" at={sub}>
                      {sub}
                    </Slide>
                  ) : (
                    sub
                  )}
                </span>
              )}
            </span>
          </Name>
        )}
        {onBack ? (
          <span style={{ justifySelf: "end", display: "flex", alignItems: "center", gap: 8 }}>{action}</span>
        ) : (
          action
        )}
      </header>
      {tabs && (
        <div
          style={{
            position: "sticky",
            top: `calc(${TOP} + 68px)`,
            zIndex: 29,
            padding: `10px ${edge()}`,
            background: BG,
          }}
        >
          {tabs}
        </div>
      )}

      <div
        ref={talk}
        className="talk"
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          padding: `16px ${edge()} ${mobile && (room || !(onSend || foot)) ? 94 : 30}px`,
        }}
      >
        <div role="log" aria-live="polite">
          <Who.Provider value={den ? face : null}>
            {children}
            <AnimatePresence>
              {thinking && (
                <Enter key="think" gap={16} quick>
                  <Thinking big={alone}>{thinking === true ? "Thinking" : thinking}</Thinking>
                </Enter>
              )}
            </AnimatePresence>
          </Who.Provider>
        </div>
      </div>

      {(onSend || foot) && (
        <Dock
          className={mobile ? "dock" : undefined}
          style={{
            position: "sticky",
            bottom: "var(--vb, 0px)",
            zIndex: 20,
            ...(mobile && beside),
            padding: `4px ${edge(12)} ${mobile ? "var(--under)" : "20px"}`,
            background: BG,
            boxShadow: `0 -18px 18px -6px ${BG}`,
          }}
        >
          <AnimatePresence>
            {more && !top && onSend && (
              <motion.button
                key="down"
                type="button"
                className="soft"
                aria-label="Newest message"
                onClick={() => {
                  ask.current = null;
                  follow();
                }}
                initial={{ y: 24, scale: 0.6 }}
                animate={{ y: 0, scale: 1 }}
                exit={{ y: 60, scale: 0.6 }}
                transition={{ duration: 0.3, ease: CURVE }}
                style={{
                  position: "absolute",
                  zIndex: -1,
                  right: edge(8),
                  top: -48,
                  width: 44,
                  height: 44,
                  borderRadius: "50%",
                  border: "1px solid " + BORDER,
                  background: BG,
                  color: TEXT,
                  boxShadow: "0 4px 14px rgba(0,0,0,.1)",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                }}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 5v14M5.5 12.5L12 19l6.5-6.5" />
                </svg>
              </motion.button>
            )}
          </AnimatePresence>
          <div className="tab-row">
            {foot ?? (
              <Say
                face={den && face}
                pace={pace}
                placeholder={placeholder}
                busy={!!thinking || busy}
                focus={!mobile}
                onSend={onSend}
              />
            )}
          </div>
        </Dock>
      )}
    </div>
  );
}
