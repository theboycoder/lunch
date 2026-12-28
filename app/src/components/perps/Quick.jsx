import { useEffect, useRef, useState } from "react";
import { BSOFT, CARD2, CARD3, DIM, GREEN, RED, SF, TEXT } from "../../constants/theme";
import { XLM_LOGO } from "../../constants/config";
import { haptic } from "../../utils";
import Ruler from "../common/Ruler";
import Slide, { Settle } from "../common/Slide";
import { signed, tone } from "../agents/AgentCard";
import { money } from "../social/CallRow";
import ExitPick from "./ExitPick";
import { Cap, Place, Versus, at, holding, sideOf, usd } from "./Ticket";

export const pill = {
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
  KEYS = ["1", "2", "3", 0.25, "4", "5", "6", 0.5, "7", "8", "9", 0.75, "00", "0", "del", 1]; // a phone's keys, with a share of your money at the end of each row
const tile = {
  height: "clamp(36px,5.900dvh,54px)",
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
export const Shut = ({ onClick, disabled }) => (
  <button aria-label="Close" onClick={onClick} disabled={disabled} style={{ ...pill, width: 40, padding: 0 }}>
    <svg width="13" height="13" viewBox="0 0 13 13" aria-hidden="true">
      <path d="M2 2l9 9M11 2l-9 9" stroke={DIM} strokeWidth="1.900" strokeLinecap="round" />
    </svg>
  </button>
);
/** One line of facts: what it is, then the number. */
export const Fact = ({ k, children, ink = TEXT }) => (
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
/** What stays at the bottom of a sheet: its button, over whatever scrolls behind it. */
export const Foot = ({ children, top = 10, fade }) => (
  <div
    data-foot=""
    style={{
      position: "sticky",
      bottom: 0,
      paddingTop: top,
      background: "#fff",
      ...(fade && { boxShadow: "0 -10px 10px -2px #fff" }),
    }}
  >
    {children}
  </div>
);
/** A sheet's own pages: its first one, and a step for each thing you set. They slide, and the sheet's height goes with them. at: the step, or null for the first. */
export const Pages = ({ at, children }) => (
  <Slide at={at ?? "first"} back={!at} style={{ margin: "0 -20px" }}>
    <div style={{ padding: "0 20px", fontFamily: SF, fontVariantNumeric: "tabular-nums", color: TEXT }}>{children}</div>
  </Slide>
);
/** One of those steps: the way back, its name, and what it sets. */
export const Step = ({ name, onBack, action, children }) => (
  <>
    <div style={{ display: "flex", alignItems: "center", marginBottom: 10 }}>
      <button aria-label="Back" onClick={onBack} style={{ ...pill, width: 40, padding: 0, marginRight: 10 }}>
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
      <span style={{ flex: 1, fontSize: 16.5, fontWeight: 650, letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>
        {name}
      </span>
      {action}
    </div>
    {children}
  </>
);
/** Take profit and stop loss, side by side: add one, or see what it's set to make. made: { win, stop }, null when it's off. */
export const Exits = ({ made, onOpen, disabled }) => (
  <div role="group" aria-label="Close by itself" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
    {EXITS.map(([k, name]) => {
      const n = made[k],
        on = n !== null,
        ink = tone(n ?? 0);
      return (
        <button
          key={k}
          disabled={disabled}
          aria-label={`${on ? "Change" : "Add"} ${name.toLowerCase()}`}
          onClick={() => {
            haptic.light();
            onOpen(k);
          }}
          style={{
            ...pill,
            minHeight: 40,
            padding: "0 6px",
            gap: 6,
            fontSize: 14.5,
            background: on ? ink + "14" : "none",
            boxShadow: on ? "none" : "inset 0 0 0 1.5px " + CARD3,
            opacity: disabled ? 0.45 : 1,
          }}
        >
          {!on && (
            <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
              <path d="M5.500 1v9M1 5.500h9" stroke={DIM} strokeWidth="1.900" strokeLinecap="round" />
            </svg>
          )}
          {name}
          {on && <span style={{ fontWeight: 700, color: ink }}>{signed(n).replace(".00", "")}</span>}
        </button>
      );
    })}
  </div>
);

/** The number you're typing, with a bar that blinks where the next digit goes. On a computer any digit you press lands here. */
function Amount({ value, onSet, ink, touch, sub }) {
  const field = useRef(null),
    says = value.toLocaleString("en-US"),
    end = e => {
      const el = e.target,
        n = el.value.length;
      if (el.selectionStart === el.selectionEnd && el.selectionEnd !== n) el.setSelectionRange(n, n);
    };
  let digit = 0;
  useEffect(() => {
    if (touch) return;
    const focus = () => field.current?.focus({ preventScroll: true }),
      typed = e => {
        if (
          /^(\d|Backspace)$/.test(e.key) &&
          !e.metaKey &&
          !e.ctrlKey &&
          !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)
        )
          focus();
      };
    focus();
    window.addEventListener("keydown", typed);
    return () => window.removeEventListener("keydown", typed);
  }, [touch]);
  return (
    <label
      style={{
        display: "block",
        textAlign: "center",
        padding: "clamp(2px,1.800dvh - 6px,20px) 0 clamp(6px,1.600dvh - 2px,16px)",
        cursor: "text",
      }}
    >
      <span
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          fontSize: "clamp(46px,7.200dvh,62px)",
          fontWeight: 700,
          letterSpacing: "-0.045em",
          lineHeight: 1.05,
          color: value ? TEXT : "#b4b4bd",
        }}
      >
        <span aria-hidden="true">$</span>
        <span style={{ position: "relative" }}>
          <span aria-hidden="true">
            {value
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
            inputMode={touch ? "none" : "numeric"}
            readOnly={touch}
            aria-label="Amount"
            value={value ? says : ""}
            onFocus={end}
            onSelect={end}
            onChange={e => onSet(parseInt(e.target.value.split(".")[0].replace(/\D/g, ""), 10))}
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
        <i key={value} aria-hidden="true" className="caret" style={{ background: ink }} />
      </span>
      <span style={{ display: "block", marginTop: 5, fontSize: 14.5, color: DIM }}>{sub}</span>
    </label>
  );
}

/** The amount, on a sheet under the chart: one big number, its keys on a phone, and the button that places it. Leverage opens in place of the keys. Take profit, stop loss and the fees are each a step of their own.
 *  have, then: adding to a trade that's open, and what it becomes. The rest is what Ticket takes. */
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
  cash,
  p,
  rules,
  price,
  outs,
  onExit,
  button,
  busy,
  onClose,
  show,
  onShow: setShow,
}) {
  const [touch] = useState(() => matchMedia("(pointer: coarse)").matches);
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
    haptic.light();
    set(k === "del" ? Math.floor(stake / 10) : Number(`${stake || ""}${k}`));
  };
  const share = (k, style) => {
    const v = Math.floor(most * k),
      on = v > 0 && v === stake;
    return (
      <button
        key={"of" + k}
        aria-pressed={on}
        disabled={v < 1}
        onClick={() => {
          haptic.light();
          set(v);
        }}
        style={{
          ...style,
          background: on ? ink + "1c" : style.background,
          color: on ? ink : TEXT,
          opacity: v < 1 ? 0.45 : 1,
          transition: "background .2s, color .2s",
        }}
      >
        {k === 1 ? "Max" : k * 100 + "%"}
      </button>
    );
  };
  const step = { win: "Take profit", stop: "Stop loss", cost: "Fees", after: "After you add" }[show];
  if (step)
    return (
      <Pages at={show}>
        <Step
          name={step}
          onBack={back}
          action={
            outs[show]?.at && (
              <button
                onClick={() => {
                  onExit(show, null);
                  back();
                }}
                style={pill}
              >
                Remove
              </button>
            )
          }
        >
          {show === "cost" ? (
            <div>
              <Fact k="In and out, up to">{money(fees)}</Fact>
              <Fact k="Holding it">{holding(p.hold)}</Fact>
              <Fact k="Breaks even at">{at(p.even)}</Fact>
              <Fact k="Trades like">{usd(p.size)}</Fact>
            </div>
          ) : show === "after" ? (
            then && (
              <Versus
                heads={["", "Now", "After"]}
                rows={[
                  ["Average entry", at(have.entry), at(then.entry)],
                  ["You put in", money(have.put), money(then.put)],
                  ["Trades like", usd(have.size), usd(then.size)],
                  ["Leverage", `${Math.round(have.boost)}x`, `${Math.round(then.boost)}x`],
                  ["Liquidation", at(have.out), at(then.out), RED],
                ]}
              />
            )
          ) : (
            outs[show].at && (
              <ExitPick
                name={step}
                put={put}
                side={outs[show].side}
                at={outs[show].at}
                onPick={pick => onExit(show, pick)}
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
      <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <img src={XLM_LOGO} alt="" width="26" height="26" style={{ borderRadius: "50%" }} />
        <span style={{ flex: 1, fontSize: 16.5, fontWeight: 650, letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>
          {then ? `Add to your ${sideOf(way).toLowerCase()}` : `${sideOf(way)} XLM`}
        </span>
        <button
          aria-expanded={show === "boost"}
          aria-label={`Leverage, ${boost}x`}
          onClick={() => go(show === "boost" ? "keys" : "boost")}
          style={pill}
        >
          {boost}x<Chevron turn={show === "boost" ? 180 : 0} />
        </button>
        <Shut onClick={onClose} disabled={!!busy} />
      </div>
      <Amount
        value={stake}
        onSet={set}
        ink={ink}
        touch={touch}
        sub={
          cash === null
            ? "On testnet"
            : stake && stake === most && most < Math.floor(cash) - 1
              ? "The most one trade can take"
              : `${money(cash)} available`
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
            <Ruler label="Leverage" value={boost} max={rules.most} most={top} onChange={onBoost} tone={ink} />
            <div style={{ padding: "8px 2px 0" }}>
              <Cap
                size={(then?.size ?? p.size) - (stake ? 0 : p.size)}
                more={stake ? p.size : 0}
                way={way}
                rules={rules}
              />
            </div>
          </div>
        ) : touch ? (
          <div
            role="group"
            aria-label="Keypad"
            style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 6 }}
          >
            {KEYS.map(k =>
              typeof k === "number" ? (
                share(k, { ...tile, background: CARD3, fontSize: 15.5, fontWeight: 650 })
              ) : (
                <button key={k} aria-label={k === "del" ? "Delete" : k} onClick={() => key(k)} style={tile}>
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
              ),
            )}
          </div>
        ) : (
          <div
            role="group"
            aria-label="Quick amounts"
            style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}
          >
            {SHARES.map(k => share(k, { ...pill, minHeight: 36, padding: 0, fontSize: 14.5 }))}
          </div>
        )}
      </Settle>
      <div style={{ marginTop: 10 }}>
        {then ? (
          <button
            disabled={!stake}
            onClick={() => go("after")}
            style={{
              ...pill,
              width: "100%",
              minHeight: 40,
              fontSize: 14.5,
              background: "none",
              boxShadow: "inset 0 0 0 1.5px " + CARD3,
              opacity: stake ? 1 : 0.45,
            }}
          >
            New average {at(then.entry)}
            <Chevron turn={-90} />
          </button>
        ) : (
          <Exits
            disabled={!stake}
            made={Object.fromEntries(EXITS.map(([k]) => [k, outs[k].at ? outs[k].side.made(outs[k].at) : null]))}
            onOpen={k => {
              if (!outs[k].at) onExit(k, { share: 0.5 });
              setShow(k);
            }}
          />
        )}
      </div>
      <Foot top={0}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            height: 38,
            padding: "0 2px",
            color: DIM,
            fontSize: 14,
            whiteSpace: "nowrap",
          }}
        >
          <span>
            Liquidation <span style={{ color: RED, fontWeight: 600 }}>{at(then?.out ?? p.out)}</span>
          </span>
          {stake > 0 && (
            <button
              onClick={() => go("cost")}
              style={{
                ...pill,
                gap: 5,
                minHeight: 42,
                padding: "0 0 0 14px",
                background: "none",
                color: DIM,
                fontSize: 14,
                fontWeight: 400,
              }}
            >
              Fees up to {money(fees)}
              <Chevron turn={-90} />
            </button>
          )}
        </div>
        <Place button={button} busy={busy} />
      </Foot>
    </Pages>
  );
}
