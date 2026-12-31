import { useEffect, useRef, useState } from "react";
import { BRAND, BSOFT, CARD2, DIM, GREEN, RED, SF, TEXT } from "../../constants/theme";
import { XLM_LOGO } from "../../constants/config";
import { haptic } from "../../utils";
import Busy from "../common/Busy";
import Ruler from "../common/Ruler";
import Slide, { Settle } from "../common/Slide";
import { signed } from "../agents/AgentCard";
import { money } from "../social/CallRow";
import { bounds, exitAt, picks, typed } from "./exits";
import { gain, near as about } from "./Held";
import { Cap, Place, Versus, When, at, holding, sideOf, sized, usd, useWaits } from "./Ticket";

const pill = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 7,
  minHeight: 40,
  padding: "0 14px",
  border: "none",
  borderRadius: 999,
  background: CARD2,
  color: TEXT,
  fontFamily: SF,
  fontSize: 15,
  fontWeight: 600,
  cursor: "pointer",
  whiteSpace: "nowrap",
};
const SHARES = [0.25, 0.5, 0.75, 1],
  KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"],
  onTouch = () => matchMedia("(pointer: coarse)").matches; // a phone's keys
const tile = {
  height: "clamp(31px,5.300dvh,52px)",
  display: "grid",
  placeItems: "center",
  padding: 0,
  border: "none",
  borderRadius: 14,
  background: CARD2,
  color: TEXT,
  fontFamily: SF,
  fontSize: 24,
  fontWeight: 700,
  letterSpacing: "-0.02em",
  cursor: "pointer",
  touchAction: "manipulation",
};
export const EXITS = [
  ["win", "Take profit"],
  ["stop", "Stop loss"],
];
const Chevron = ({ turn = 0 }) => (
  <svg
    width="10"
    height="7"
    viewBox="0 0 10 7"
    aria-hidden="true"
    style={{ transform: `rotate(${turn}deg)`, transition: "transform .3s" }}
  >
    <path
      d="M1.2 1.2 5 5.2l3.800-4"
      fill="none"
      stroke={DIM}
      strokeWidth="1.800"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
const Shut = ({ onClick, disabled }) => (
  <button aria-label="Close" onClick={onClick} disabled={disabled} style={{ ...pill, width: 40, padding: 0 }}>
    <svg width="13" height="13" viewBox="0 0 13 13" aria-hidden="true">
      <path d="M2 2l9 9M11 2l-9 9" stroke={DIM} strokeWidth="1.900" strokeLinecap="round" />
    </svg>
  </button>
);
/** One line of facts: what it is, then the number. */
const Fact = ({ k, children, ink = TEXT }) => (
  <div
    style={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 12,
      minHeight: 46,
      borderTop: "1px solid " + BSOFT,
      fontSize: 15,
      whiteSpace: "nowrap",
    }}
  >
    <span style={{ color: DIM }}>{k}</span>
    <span style={{ fontWeight: 600, letterSpacing: "-0.01em", color: ink }}>{children}</span>
  </div>
);
/** What stays at the bottom of a sheet: its button, over whatever scrolls behind it. loose: nothing scrolls, so it just sits there. */
const Foot = ({ children, top = 10, loose }) => (
  <div data-foot="" style={{ paddingTop: top, ...(!loose && { position: "sticky", bottom: 0, background: "#fff" }) }}>
    {children}
  </div>
);
/** A sheet's own pages: its first one, and a step for each thing you set. They slide, and the sheet's height goes with them. at: the step, or null for the first. */
const Pages = ({ at, children }) => (
  <Slide at={at ?? "first"} back={!at} style={{ margin: "0 -20px" }}>
    <div style={{ padding: "0 20px", fontFamily: SF, fontVariantNumeric: "tabular-nums", color: TEXT }}>{children}</div>
  </Slide>
);
/** One of those steps: the way back, its name, and what it sets. */
const Step = ({ name, onBack, action, children }) => (
  <>
    <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", minHeight: 40 }}>
      <button aria-label="Back" onClick={onBack} style={{ ...pill, width: 40, padding: 0 }}>
        <svg width="9" height="15" viewBox="0 0 9 15" aria-hidden="true">
          <path
            d="M7.500 1.500 1.500 7.500l6 6"
            fill="none"
            stroke={TEXT}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <span style={{ fontSize: 16.5, fontWeight: 650, letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>{name}</span>
      <span style={{ justifySelf: "end" }}>{action}</span>
    </div>
    {children}
  </>
);
const Keys = ({ onKey, point }) => (
  <div role="group" aria-label="Keypad" style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 6 }}>
    {KEYS.filter(k => point || k !== ".").map(k => (
      <button
        key={k}
        aria-label={k === "del" ? "Delete" : k === "." ? "Point" : k}
        onClick={() => {
          haptic.light();
          onKey(k);
        }}
        style={k === "0" && !point ? { ...tile, gridColumn: "span 2" } : tile}
      >
        {k === "del" ? (
          <svg width="25" height="19" viewBox="0 0 24 18" aria-hidden="true">
            <path
              d="M8 1.500h13a1.500 1.500 0 0 1 1.500 1.500v12a1.500 1.500 0 0 1-1.500 1.500H8L1.500 9zM12 6l6 6M18 6l-6 6"
              fill="none"
              stroke={TEXT}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          k
        )}
      </button>
    ))}
  </div>
);
/** Amounts to tap, in a row between the number and its keys. list: { key, says, on, off, onTap }. */
const Chips = ({ label, list, ink }) => (
  <div
    role="group"
    aria-label={label}
    style={{
      display: "grid",
      gridTemplateColumns: `repeat(${list.length},1fr)`,
      gap: 6,
      marginBottom: "clamp(6px,1.300dvh,11px)",
    }}
  >
    {list.map(c => (
      <button
        key={c.key}
        aria-pressed={c.on}
        disabled={c.off}
        onClick={() => {
          haptic.light();
          c.onTap();
        }}
        style={{
          ...pill,
          minHeight: "clamp(30px,4.500dvh,38px)",
          padding: 0,
          fontSize: 14.5,
          letterSpacing: "-0.015em",
          background: c.on ? ink + "1c" : CARD2,
          color: c.on ? ink : TEXT,
          opacity: c.off ? 0.45 : 1,
          transition: "background .2s, color .2s",
        }}
      >
        {c.says}
      </button>
    ))}
  </div>
);

/** The number you're typing, with a bar that blinks where the next digit goes. On a computer any digit you press lands here. text: what's typed so far. onText: what it is now, and what was just put on its end. */
function Amount({
  text,
  onText,
  ink,
  num = TEXT,
  size = "clamp(44px,7.200dvh,62px)",
  touch,
  sub,
  name = "Amount",
  sign = "",
}) {
  const field = useRef(null),
    [whole, part] = text.split("."),
    says = text && Number(whole).toLocaleString("en-US") + (part === undefined ? "" : "." + part),
    end = e => {
      const el = e.target,
        n = el.value.length;
      if (el.selectionStart === el.selectionEnd && el.selectionEnd !== n) el.setSelectionRange(n, n);
    };
  let digit = 0;
  useEffect(() => {
    if (touch) return;
    const focus = () => field.current?.focus({ preventScroll: true }),
      key = e => {
        if (
          /^([\d.]|Backspace)$/.test(e.key) &&
          !e.metaKey &&
          !e.ctrlKey &&
          !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)
        )
          focus();
      };
    focus();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [touch]);
  return (
    <label
      style={{
        display: "block",
        textAlign: "center",
        padding: "clamp(2px,1.800dvh - 6px,14px) 0 clamp(6px,1.600dvh - 2px,14px)",
        cursor: "text",
      }}
    >
      <span
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          fontSize: size,
          fontWeight: 700,
          letterSpacing: "-0.045em",
          lineHeight: 1.05,
          color: text ? num : "#b4b4bd",
        }}
      >
        <span aria-hidden="true">{sign}$</span>
        <span style={{ position: "relative" }}>
          <span aria-hidden="true">
            {text
              ? [...says].map((c, i) => (
                  <span key={c === "," ? "c" + (says.length - i) : digit++} className="typed">
                    {c}
                  </span>
                ))
              : "0"}
          </span>
          <input
            ref={field}
            className="amount"
            type="text"
            inputMode={touch ? "none" : "decimal"}
            readOnly={touch}
            aria-label={name}
            value={says}
            onFocus={end}
            onSelect={end}
            onChange={e => {
              const v = e.target.value;
              onText(v, v.startsWith(says) ? v.slice(says.length) : "");
            }}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              padding: 0,
              border: "none",
              outline: "none",
              background: "none",
              font: "inherit",
              letterSpacing: "inherit",
              color: "transparent",
              caretColor: "transparent",
            }}
          />
        </span>
        <i key={text} aria-hidden="true" className="caret" style={{ background: ink }} />
      </span>
      {sub && (
        <span style={{ display: "block", marginTop: 3, fontSize: 14.5, lineHeight: 1.25, color: DIM }}>{sub}</span>
      )}
    </label>
  );
}

/** One question on a sheet: a number, some to tap, the keys for any other, and the button that sets it. The first key starts the number over. */
function Ask({
  name,
  onBack,
  action,
  text,
  onText,
  chips,
  point,
  sub,
  says,
  off,
  busy,
  onDone,
  ink = BRAND,
  num,
  sign,
  size,
}) {
  const [touch] = useState(onTouch),
    fresh = useRef(true);
  const type = (whole, end) => {
      onText(fresh.current && end ? end : whole);
      fresh.current = false;
    },
    key = k => (k === "del" ? type(text.slice(0, -1)) : type(text + k, k));
  return (
    <div style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums", color: TEXT }}>
      <Step name={name} onBack={onBack} action={action}>
        <Amount {...{ text, ink, num, sign, size, touch, sub, name }} onText={type} />
        <Chips
          label="Quick picks"
          ink={ink}
          list={chips.map(c => ({
            ...c,
            onTap: () => {
              c.onTap();
              fresh.current = true;
            },
          }))}
        />
        {touch && <Keys onKey={key} point={point} />}
        <Foot top={12} loose={!touch}>
          <button
            disabled={off || !!busy}
            onClick={onDone}
            style={{
              ...pill,
              width: "100%",
              minHeight: 56,
              fontSize: 17,
              fontWeight: 700,
              background: BRAND,
              color: "#fff",
              opacity: off ? 0.45 : 1,
            }}
          >
            {busy ? <Busy>{busy}</Busy> : says}
          </button>
        </Foot>
      </Step>
    </div>
  );
}

/** Where an open trade closes by itself, in dollars made or lost. k: win or stop. onSave: the price it comes to, or null to take it off. */
export function ExitStep({ t, k, price, busy, onSave, onBack }) {
  const sign = k === "win" ? 1 : -1,
    ink = sign > 0 ? GREEN : RED,
    name = EXITS.find(([x]) => x === k)[1],
    side = { way: t.way, sign, price, out: t.out, made: to => gain(t, to) };
  const [near, most] = bounds(side).map(to => Math.round(sign * side.made(to) * 100) / 100),
    least = Math.max(0.01, near),
    list = picks(t.put, side),
    says = n => String(Math.round(n * 100) / 100);
  const [text, setText] = useState(() => {
      const n = t[k]
        ? sign * about(gain(t, t[k]))
        : (list.find(q => q.ok && q.share > 0.3) ?? list.find(q => q.ok))?.money;
      return n > 0 ? says(n) : "";
    }),
    [off, setOff] = useState(false),
    n = Number(text),
    ok = n >= least && n <= most,
    to = ok && exitAt({ money: n }, t.put, side);
  return (
    <Ask
      name={name}
      onBack={onBack}
      text={text}
      onText={v => setText(typed(v, 2))}
      num={ink}
      ink={ink}
      sign={sign > 0 ? "+" : "-"}
      size="clamp(44px,6.900dvh,58px)"
      action={
        t[k] && (
          <button
            disabled={!!busy}
            onClick={() => {
              setOff(true);
              onSave(null);
            }}
            style={{ ...pill, fontSize: 14.5, padding: "0 13px" }}
          >
            Remove
          </button>
        )
      }
      sub={
        ok ? (
          <>
            Closes by itself when XLM hits <b style={{ fontWeight: 600, color: TEXT }}>{at(to)}</b>
          </>
        ) : n > most ? (
          `It can be ${money(most)} at most`
        ) : (
          `It has to be at least ${money(least)}`
        )
      }
      chips={list.map(q => ({
        key: q.share,
        says: signed(sign * q.money).replace(".00", ""),
        on: Math.abs(q.money - n) < 0.005,
        off: !q.ok,
        onTap: () => setText(says(q.money)),
      }))}
      says={`Set ${name.toLowerCase()}`}
      off={!ok}
      busy={busy && !off ? busy : ""}
      onDone={() => {
        setOff(false);
        onSave(to);
      }}
    />
  );
}

/** The price a limit waits for. */
function LimitStep({ way, price, limit, onUse, onBack }) {
  const w = useWaits(way, price, limit);
  return (
    <Ask
      name={`${sideOf(way)} when XLM ${way > 0 ? "drops" : "rises"} to`}
      onBack={onBack}
      text={w.text}
      onText={w.type}
      chips={w.chips}
      point
      sub={w.sub}
      size="clamp(40px,6.200dvh,52px)"
      says="Use this price"
      off={!w.ok}
      onDone={() => onUse(w.v)}
    />
  );
}

/** The amount, on a sheet under the chart: one big number, some to tap, the keys, and the button that places it. Leverage opens in place of the keys. A limit's price and the fees are each a step of their own.
 *  have, then: adding to a trade that's open, and what it becomes. now: the price now. price: the one it gets in at, now or a limit's. */
export default function Quick({
  have,
  then,
  way,
  top,
  boost,
  onBoost,
  stake,
  onStake,
  most,
  p,
  rules,
  price,
  now,
  button,
  busy,
  onClose,
  show,
  onShow: setShow,
  limit,
  onLimit,
}) {
  const [touch] = useState(onTouch);
  const ink = way > 0 ? GREEN : RED,
    put = Math.max(1, stake),
    fees = put - p.left(price),
    five = Math.round((p.left(price * (1 + way * 0.05)) - put) * 100) / 100;
  const set = n => {
      const next = Math.max(0, Math.min(Math.floor(most), n || 0));
      if (next !== stake) onStake(next);
    },
    go = to => {
      haptic.light();
      setShow(to);
    },
    back = () => go("keys");
  const key = k => {
    set(k === "del" ? Math.floor(stake / 10) : Number(`${stake || ""}${k}`));
  };
  if (show === "limit")
    return (
      <Pages at={show}>
        <LimitStep
          way={way}
          price={now}
          limit={limit}
          onBack={back}
          onUse={v => {
            onLimit(v);
            back();
          }}
        />
      </Pages>
    );
  const step = { cost: "Fees", after: "After you add" }[show];
  if (step)
    return (
      <Pages at={show}>
        <Step name={step} onBack={back}>
          {show === "cost" ? (
            <div>
              <Fact k="In and out, up to">{money(fees)}</Fact>
              <Fact k="Holding it">{holding(p.hold)}</Fact>
              <Fact k="Breaks even at">{at(p.even)}</Fact>
            </div>
          ) : (
            then && (
              <Versus
                heads={["", "Now", "After"]}
                rows={[
                  ["Average entry", at(have.entry), at(then.entry)],
                  ["You put in", money(have.put), money(then.put)],
                  ["Size", usd(have.size), usd(then.size)],
                  ["Leverage", `${Math.round(have.boost)}x`, `${Math.round(then.boost)}x`],
                  ["Liquidation", at(have.out), at(then.out), RED],
                ]}
              />
            )
          )}
          <Foot top={6}>
            <button onClick={back} style={{ ...pill, width: "100%", minHeight: 56, fontSize: 17, fontWeight: 700 }}>
              Done
            </button>
          </Foot>
        </Step>
      </Pages>
    );
  return (
    <Pages>
      <div style={{ display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
        <img src={XLM_LOGO} alt="" width="26" height="26" style={{ borderRadius: "50%" }} />
        <span style={{ flex: 1, fontSize: 16.5, fontWeight: 650, letterSpacing: "-0.02em" }}>
          {then ? `Add to ${sideOf(way)}` : `${sideOf(way)} XLM`}
        </span>
        <button aria-expanded={show === "boost"} onClick={() => go(show === "boost" ? "keys" : "boost")} style={pill}>
          {boost}x leverage
          <Chevron turn={show === "boost" ? 180 : 0} />
        </button>
        <Shut onClick={onClose} disabled={!!busy} />
      </div>
      <Amount
        text={stake ? String(stake) : ""}
        onText={v => set(Number(typed(v)))}
        ink={ink}
        touch={touch}
        sub={
          <>
            Size <b style={{ fontWeight: 650, color: stake ? TEXT : DIM }}>{sized(stake, p)}</b>
          </>
        }
      />
      <Settle at={show}>
        {show === "boost" ? (
          <div style={{ paddingBottom: 6 }}>
            <div style={{ textAlign: "center", fontSize: 14.5, color: DIM }}>
              5% {way > 0 ? "up" : "down"} makes{" "}
              <b style={{ fontWeight: 700, color: five > 0 ? GREEN : RED }}>
                {five > 0 ? "+" : ""}
                {money(five)}
              </b>
            </div>
            <Ruler label="Leverage" value={boost} max={rules.most} most={top} onChange={onBoost} tone={TEXT} />
            <div style={{ marginTop: 8, textAlign: "center", fontSize: 14.5, color: DIM }}>
              Liquidation <b style={{ fontWeight: 650, color: TEXT }}>{at((then ?? p).out)}</b>
            </div>
            {(then?.size ?? p.size) > rules.biggest / 2 && (
              <div style={{ padding: "8px 2px 0" }}>
                <Cap
                  size={(then?.size ?? p.size) - (stake ? 0 : p.size)}
                  more={stake ? p.size : 0}
                  way={way}
                  rules={rules}
                />
              </div>
            )}
          </div>
        ) : (
          <>
            <Chips
              label="Quick amounts"
              ink={ink}
              list={SHARES.map(k => {
                const v = Math.floor(most * k);
                return {
                  key: k,
                  says: k === 1 ? "Max" : k * 100 + "%",
                  on: v > 0 && v === stake,
                  off: v < 1,
                  onTap: () => set(v),
                };
              })}
            />
            {touch && <Keys onKey={key} />}
          </>
        )}
      </Settle>
      <Foot top={0}>
        <div
          style={{
            display: "flex",
            justifyContent: then ? "center" : "space-between",
            alignItems: "center",
            height: "clamp(50px,6.600dvh,60px)",
            whiteSpace: "nowrap",
          }}
        >
          {!then && <When limit={limit} onLimit={on => (on ? go("limit") : onLimit(null))} />}
          {stake > 0 && (
            <button
              onClick={() => go(then ? "after" : "cost")}
              style={{
                ...pill,
                gap: 6,
                minHeight: 42,
                padding: "0 4px",
                background: "none",
                color: DIM,
                fontSize: 14,
                fontWeight: 400,
              }}
            >
              {then ? `New average ${at(then.entry)}` : `Fees up to ${money(fees)}`}
              <Chevron turn={-90} />
            </button>
          )}
        </div>
        <Place button={button} busy={busy} />
      </Foot>
    </Pages>
  );
}
