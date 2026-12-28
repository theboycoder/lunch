import { useEffect, useState } from "react";
import { BSOFT, RED, BRAND, CARD2, DIM, TEXT } from "../../constants/theme";
import { solid, quiet, signed, tone } from "../agents/AgentCard";
import Busy, { Usdc } from "../common/Busy";
import { money } from "../social/CallRow";
import useWide from "../../hooks/useWide";
import InfoTip from "../common/InfoTip";
import Reveal from "../common/Reveal";
import ExitPick from "./ExitPick";
import { nice } from "./exits";
import { Live } from "./live";
import { Move, Side } from "./People";
import { EXITS, Exits, Fact, Foot, Pages, Shut, Step, pill } from "./Quick";
import { at, holding, Rows, usd } from "./Ticket";
import { XLM_LOGO } from "../../constants/config";

/** The two things you do with an open trade. No onAdd: just closing it, small, at the end of its row. bar: they're along the bottom of the page, in reach wherever you've scrolled to. */
export function EndIt({ t, value, old, busy, mobile, onAdd, onClose, bar }) {
  // Zenex holds a new trade for its first 35 seconds. Closing can be asked for right away: it goes through when that's over.
  const left = () => Math.max(0, Math.ceil(((t.free ?? 0) - Date.now()) / 1000)),
    [wait, setWait] = useState(left);
  useEffect(() => {
    setWait(left());
    const tick = setInterval(() => setWait(left()), 500);
    return () => clearInterval(tick);
  }, [t.free]); // eslint-disable-line react-hooks/exhaustive-deps
  const closing = busy === "Closing it",
    long = mobile && t.put + value >= 1000 /* four figures need the room */,
    tight = long || (bar && window.innerWidth < 480); /* so does the menu's circle, beside them on a phone */
  const close = closing ? (
    <Busy>{wait ? `Closing in ${wait}s` : busy}</Busy>
  ) : old ? (
    "Close it"
  ) : (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      Close for {onAdd && !(bar && long) && <Usdc size={tight ? 17 : 19} />}
      <Live value={Math.max(0, t.put + value)} format={money} />
    </span>
  );
  if (!onAdd)
    return (
      <button
        disabled={!!busy}
        onClick={onClose}
        style={{
          ...solid,
          minWidth: 148,
          minHeight: 46,
          padding: "0 16px",
          borderRadius: 999,
          fontSize: 15,
          fontWeight: 700,
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}
      >
        {close}
      </button>
    );
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: tight ? "auto minmax(0,1fr)" : "1fr 1.55fr", gap: 8 }}>
        <button
          disabled={!!busy}
          onClick={onAdd}
          style={{
            ...quiet,
            minHeight: 56,
            padding: tight ? "0 10px" : "0 12px",
            borderRadius: bar ? 999 : 18,
            fontSize: tight ? 15 : 16.5,
            fontWeight: 700,
            background: CARD2,
            color: TEXT,
          }}
        >
          Add more
        </button>
        <button
          disabled={!!busy}
          onClick={onClose}
          style={{
            ...solid,
            minHeight: 56,
            padding: tight ? "0 8px" : "0 10px",
            borderRadius: bar ? 999 : 18,
            fontSize: tight ? 15 : 16.5,
            fontWeight: 700,
            whiteSpace: "nowrap",
          }}
        >
          {close}
        </button>
      </div>
      <Reveal show={closing && wait > 0}>
        <div style={{ paddingTop: 10, fontSize: 13.5, color: DIM, textAlign: "center" }}>
          Zenex holds new trades for 35 seconds. You get the price then.
        </div>
      </Reveal>
    </>
  );
}

export const Cell = ({ k, ink = TEXT, children }) => (
  <span style={{ flex: "1 1 0", minWidth: 0, whiteSpace: "nowrap" }}>
    <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13.5, color: DIM }}>{k}</span>
    <span
      style={{ display: "block", marginTop: 3, fontSize: 15.5, fontWeight: 650, letterSpacing: "-0.015em", color: ink }}
    >
      {children}
    </span>
  </span>
);
/** An open trade as one row under the chart, where there's a ticket beside it: what it is, where it gets out, what it's made, and closing it.
 *  onExit(name): sets take profit or stop loss. first: nothing above it. */
export function HeldRow({ t, value, look, old, busy, first, onExit, onClose }) {
  const room = useWide(1080),
    carry = t.size * look.rules.carry[t.way > 0 ? "up" : "down"] * 24,
    fees = Math.max(0, t.way * t.size * (t.seenAt / t.entry - 1) - t.profit),
    many = (t.buys ?? []).length > 1;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        minHeight: 82,
        padding: "12px 14px 12px 18px",
        borderTop: first ? "none" : "1px solid " + BSOFT,
        boxSizing: "border-box",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <img src={XLM_LOGO} alt="" width="38" height="38" style={{ borderRadius: "50%", flexShrink: 0 }} />
      <span style={{ flex: "0 0 auto", minWidth: room ? 170 : 128, whiteSpace: "nowrap" }}>
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            fontSize: 16,
            fontWeight: 650,
            letterSpacing: "-0.015em",
          }}
        >
          XLM
          <Side way={t.way} boost={t.boost} />
        </span>
        <span style={{ display: "block", marginTop: 3, fontSize: 13.5, color: DIM }}>{money(t.put)} in</span>
      </span>
      {room && <Cell k={many ? "Average" : "Entry"}>{at(t.entry)}</Cell>}
      <Cell k="Liquidation" ink={RED}>
        {at(t.out)}
      </Cell>
      {EXITS.map(([k, name]) => (
        <button
          key={k}
          className="soft"
          disabled={!!busy}
          aria-label={`${t[k] ? "Change" : "Add"} ${name.toLowerCase()}`}
          onClick={() => onExit(k)}
          style={{
            flex: "1 1 0",
            minWidth: 0,
            minHeight: 52,
            margin: "0 -8px",
            padding: "0 8px",
            border: "none",
            borderRadius: 14,
            background: "none",
            fontFamily: "inherit",
            textAlign: "left",
            cursor: "pointer",
          }}
        >
          <Cell k={name} ink={t[k] ? tone(gain(t, t[k])) : BRAND}>
            {t[k] ? signed(gain(t, t[k])).replace(".00", "") : "+ Add"}
          </Cell>
        </button>
      ))}
      <Cell
        k={
          <>
            Profit{" "}
            <InfoTip
              text={`After fees: ${money(fees)} to get in and out. It trades like ${usd(t.size)} of XLM. Holding it: ${holding(carry).replace(/^[UP]/, l => l.toLowerCase())}.`}
            />
          </>
        }
        ink={old ? DIM : tone(value)}
      >
        <Live value={value} format={v => signed(Math.round(v * 100) / 100)} />
      </Cell>
      <EndIt {...{ t, value, old, busy, onClose }} />
    </div>
  );
}

/** What you have open: add to it, close it, and where it gets out by itself. Its profit is the big number over the chart.
 *  moved: exits you're setting that aren't on the trade yet. outs: { win, stop }, each { at, side }, as on the ticket. onShut: it's on a sheet. */
export default function Held({
  t,
  value,
  look,
  old,
  moved,
  outs,
  onMove,
  onSave,
  onClose,
  onAdd,
  onShut,
  busy,
  mobile,
}) {
  const [saving, setSaving] = useState("");
  const fees = Math.max(0, t.way * t.size * (t.seenAt / t.entry - 1) - t.profit),
    carry = t.size * look.rules.carry[t.way > 0 ? "up" : "down"] * 24,
    buys = t.buys ?? [];
  const step = Object.keys(moved ?? {})
      .filter(k => k in outs)
      .at(-1),
    name = EXITS.find(([k]) => k === step)?.[1]; // the one you're setting, or whose line you just dragged
  const save = price => {
      setSaving(price ? "set" : "off");
      onSave({ [step]: price }, name, step);
    },
    says = (id, words) => (busy && saving === id ? <Busy>{busy}</Busy> : words);
  if (step)
    return (
      <Pages at={step}>
        <Step
          name={name}
          onBack={() => onMove(step)}
          action={
            t[step] && (
              <button disabled={!!busy} onClick={() => save(null)} style={pill}>
                {says("off", "Remove")}
              </button>
            )
          }
        >
          <ExitPick
            name={name}
            put={t.put}
            side={outs[step].side}
            at={outs[step].at}
            onPick={pick => onMove(step, pick)}
          />
          <Foot top={6}>
            <button
              disabled={!!busy}
              onClick={() => save(outs[step].at)}
              style={{
                ...solid,
                width: "100%",
                minHeight: 56,
                borderRadius: 999,
                fontSize: 17,
                fontWeight: 700,
                background: BRAND,
              }}
            >
              {says("set", `Set ${name.toLowerCase()}`)}
            </button>
          </Foot>
        </Step>
      </Pages>
    );
  const added = buys.length > 1 && (
      <div style={{ borderRadius: 16, background: CARD2, padding: "8px 14px", margin: "4px 0 12px" }}>
        <Rows rows={buys.map((b, i) => [`${i ? "Added" : "First"} ${usd(b.size)}`, at(b.price)])} />
      </div>
    ),
    entry = buys.length > 1 ? "Average entry" : "Entry";
  return (
    <Pages>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 9,
          minHeight: 40,
          fontSize: 16.5,
          fontWeight: 650,
          letterSpacing: "-0.02em",
        }}
      >
        <img src={XLM_LOGO} alt="" width="26" height="26" style={{ borderRadius: "50%" }} />
        XLM
        <Side way={t.way} boost={t.boost} />
        {onShut && (
          <span style={{ marginLeft: "auto" }}>
            <Shut onClick={onShut} disabled={!!busy} />
          </span>
        )}
      </div>
      <div style={{ margin: "6px 0 14px", whiteSpace: "nowrap" }}>
        <div
          data-big=""
          style={{
            fontSize: 48,
            fontWeight: 700,
            letterSpacing: "-0.05em",
            lineHeight: 1.05,
            color: old ? DIM : tone(value),
          }}
        >
          <Live value={value} format={v => signed(Math.round(v * 100) / 100)} />
        </div>
        <div style={{ marginTop: 5, fontSize: 15, color: DIM }}>
          <Move n={(value / t.put) * 100} size={15} /> after fees
        </div>
      </div>
      <div style={{ marginBottom: 12 }}>
        <Exits
          disabled={!!busy}
          made={Object.fromEntries(EXITS.map(([k]) => [k, t[k] ? gain(t, t[k]) : null]))}
          onOpen={k => onMove(k, t[k] ? { at: t[k] } : { money: nice(0.5, t.put) })}
        />
      </div>
      <Fact k="You put in">{money(t.put)}</Fact>
      <Fact k={entry}>{at(t.entry)}</Fact>
      {added}
      <Fact k="Liquidation" ink={RED}>
        {at(t.out)}
      </Fact>
      <Fact k="Trades like">{usd(t.size)}</Fact>
      <Fact k="Fees, in and out">{money(fees)}</Fact>
      <Fact k="Holding it">{holding(carry)}</Fact>
      <Foot fade>
        <EndIt {...{ t, value, old, busy, mobile, onAdd, onClose }} bar />
      </Foot>
    </Pages>
  );
}
/** What closing at a price would make, from what it's worth where it was last read. */
export const gain = (t, to) => t.profit + ((t.way * t.size) / t.entry) * (to - t.seenAt);
