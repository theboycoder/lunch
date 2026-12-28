import { useEffect, useState } from "react";
import Face from "../common/Face";
import { toast } from "../common/Toast";
import { BRAND, BSOFT, CARD2, DIM, SF, TEXT } from "../../constants/theme";
import { ago, forTrades, short, signing, startCopy, stopCopy } from "../../contracts/api";
import Busy from "../common/Busy";
import { haptic } from "../../utils";
import { solid, box, quiet, signed, tone } from "../agents/AgentCard";
import Amount from "../common/Amount";
import Sheet from "../layout/Sheet";
import { money } from "../social/CallRow";
import { h3, lasts, spanOf } from "../social/Who";
import { at, sideOf, usd, Versus } from "./Ticket";
import { BET_LEAST, PURSE_LEAST } from "../../../../engine/playbook.js";

/** Their leverage, kept to what fills for us, as a share of theirs. And what copying their week with this much would have made. */
const cut = b => Math.min(19, 1 / (1 / b + 0.01)) / b;
export const weekFor = (r, give) =>
  r?.most > 0 ? Math.round(((r.net * give) / r.most) * (r.style ? cut(r.style.boost) : 1) * 100) / 100 : null;
export const fast = r => r?.closed > 0 && r.hold < 300;

/** Copying a trader: how much to put in, and what that would do. Who they are is on their page. The button stays in view. */
export function CopySheet({ t, on: already, me, cash, login, onClose, onDone }) {
  const [give, setGive] = useState(25),
    [busy, setBusy] = useState(""),
    r = t.record;
  async function start() {
    setBusy(signing());
    try {
      await forTrades(me, give);
      const { agent } = await startCopy(t.who, give, () => setBusy("Starting your copy"));
      haptic.success();
      toast.success({ title: `Copying ${short(t.who)}`, sub: "Their next trade is yours too" });
      onDone(agent);
    } catch (e) {
      toast.error(e.message);
      setBusy("");
    }
  }
  // The same sum the copier uses: your money over the most they ever put in, so your copy never runs out before they do.
  const share = r?.most > 0 ? give / r.most : 0,
    like = r?.trades?.find(e => e.margin > 0),
    yours = like && like.margin * share,
    lev = like && like.size / like.margin,
    about = n => signed(Math.round(n * 100) / 100);
  const rush = fast(r),
    broke = me && cash < PURSE_LEAST,
    off = already || rush || (me && (give < PURSE_LEAST || give > cash));
  const footer = (
    <>
      <button
        disabled={!!busy || already || rush || (off && !broke)}
        onClick={!me ? login : start}
        style={{
          ...solid,
          width: "100%",
          minHeight: 56,
          borderRadius: 18,
          fontSize: 17,
          background: BRAND,
          opacity: !busy && off ? 0.6 : 1,
        }}
      >
        {busy ? (
          <Busy>{busy}</Busy>
        ) : already ? (
          "You're copying them"
        ) : rush ? (
          "Too fast to copy"
        ) : !me ? (
          "Log in to copy"
        ) : broke ? (
          `You need $${PURSE_LEAST} to copy`
        ) : give < PURSE_LEAST ? (
          `Put in at least $${PURSE_LEAST}`
        ) : (
          "Start copying"
        )}
      </button>
      <div style={{ fontSize: 13, color: DIM, textAlign: "center", marginTop: 8 }}>
        The most you can lose is ${give.toLocaleString("en-US")}. On testnet.
      </div>
    </>
  );
  return (
    <Sheet onClose={onClose} label="Copy a trader" footer={footer}>
      <div style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 44 }}>
          <Face seed={t.who} size={44} />
          <span>
            <span style={{ display: "block", fontSize: 18, fontWeight: 750, letterSpacing: "-0.02em", color: TEXT }}>
              Copy {short(t.who)}
            </span>
            <span style={{ display: "block", fontSize: 14, color: DIM, marginTop: 1 }}>
              {r?.closed ? (
                <>
                  <span style={{ fontWeight: 650, color: tone(r.net) }}>{signed(r.net)}</span>,{" "}
                  {spanOf(r).toLowerCase()}
                </>
              ) : (
                "Trades perps"
              )}
            </span>
          </span>
        </div>
        <div style={{ marginTop: 20 }}>
          <Amount
            label="You put in"
            value={give}
            onChange={setGive}
            most={Math.min(1000, me ? cash : 1000)}
            cash={me ? cash : null}
            chips={[25, 100, 500]}
          />
        </div>
        {r?.closed > 0 && share > 0 && (
          <>
            <h3 style={{ ...h3, marginBottom: 10 }}>What copying does</h3>
            <Versus
              heads={["", "Them", "You"]}
              rows={[
                like && [
                  "Last trade",
                  money(like.margin),
                  yours < BET_LEAST ? "Too small" : money(yours),
                  yours < BET_LEAST ? DIM : undefined,
                ],
                like && yours >= BET_LEAST && ["Leverage", `${Math.round(lev)}x`, `${Math.round(lev * cut(lev))}x`],
                like &&
                  yours >= BET_LEAST && [
                    "It made",
                    signed(like.profit),
                    about(like.profit * share * cut(lev)),
                    tone(like.profit),
                  ],
                [`Last ${r.days} day${r.days === 1 ? "" : "s"}`, signed(r.net), signed(weekFor(r, give)), tone(r.net)],
              ]}
            />
            <div style={{ fontSize: 14, lineHeight: 1.5, color: DIM, marginTop: 10 }}>
              {t.entry ? "They're in a trade now. Yours starts with their next one" : "It starts with their next trade"}
              : they open, you open. They close, you close.{r.hold ? ` They usually hold for ${lasts(r.hold)}.` : ""}{" "}
              Stop any time.
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

const WHY = {
  late: "Too late to get their price.",
  moved: "The price had already moved.",
  small: "Too small for what you gave it.",
  empty: "No money free in it.",
};
export function said(l) {
  const side = l.way ? sideOf(l.way).toLowerCase() : "";
  if (l.do === "half") return "Lost half, so it stopped itself";
  if (l.do === "empty") return "Out of money, so it stopped";
  if (l.do === "skip") return `Skipped a ${side}. ${WHY[l.why] ?? ""}`;
  if (l.do === "missed")
    return l.was === "close" ? "Closing didn't go through. Trying again" : `Missed a ${side}. It didn't fill in time`;
  if (l.do === "open")
    return `${l.more ? `Added to the ${side}, now ${usd(l.size)},` : `Went ${side} ${usd(l.size)}`} at ${at(l.price)}${l.theirs ? `. They got ${at(l.theirs)}` : ""}`;
  if (l.do === "close") return `Closed the ${side}${l.profit == null ? "" : `, ${signed(l.profit)}`}`;
  if (l.do === "cut") return `Took off ${Math.round(l.share * 100)}%, like they did`;
  return `Put more money behind the ${side}, like they did`;
}

/** The copies you're running: their money, what they did, and one way to stop. */
export function Copies({ list, onChange }) {
  const shown = list.filter(c => c.who && (c.state !== "done" || Date.now() - (c.log[0]?.t ?? c.made) < 600_000)),
    [busy, setBusy] = useState(""); // an agent on its own rule lives in Agents
  useEffect(() => {
    if (busy && !list.some(c => c.id === busy && c.state === "on")) setBusy("");
  }, [list, busy]);
  const stop = async id => {
    setBusy(id);
    try {
      await stopCopy(id);
      haptic.medium();
      onChange();
    } catch (e) {
      toast.error(e.message);
      setBusy("");
    }
  };
  return shown.map(c => {
    const made = Math.round((c.worth + (c.taken ?? 0) - c.budget) * 100) / 100,
      on = c.state === "on",
      log = c.log.filter(l => l.why !== "already"); // "waiting for their next trade" already says that one
    return (
      <section
        key={c.id}
        style={{ ...box, borderRadius: 24, padding: 18, fontFamily: SF, fontVariantNumeric: "tabular-nums" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Face seed={c.who} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15.5, fontWeight: 650, color: TEXT, whiteSpace: "nowrap" }}>
              Copying {short(c.who)}
            </div>
            <div style={{ fontSize: 13.5, color: DIM, marginTop: 2 }}>
              {c.state === "done" ? (
                `Ended. ${money(c.worth)} came back`
              ) : c.state === "stopping" ? (
                <Busy>Stopping</Busy>
              ) : c.open[0] ? (
                `${sideOf(c.open[0].way)} ${usd(c.open[0].size)}`
              ) : (
                "Waiting for their next trade"
              )}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 19, fontWeight: 750, letterSpacing: "-0.02em", color: TEXT }}>{money(c.worth)}</div>
            <div style={{ fontSize: 13.5, fontWeight: 650, color: tone(made), marginTop: 1 }}>{signed(made)}</div>
          </div>
        </div>
        {log.length > 0 && (
          <div style={{ marginTop: 12, borderRadius: 16, background: CARD2, padding: "4px 14px" }}>
            {log.slice(0, 3).map((l, i) => (
              <div
                key={l.t + l.do + i}
                style={{
                  padding: "9px 0",
                  borderTop: i ? "1px solid " + BSOFT : "none",
                  fontSize: 14,
                  lineHeight: 1.4,
                  color: TEXT,
                }}
              >
                {said(l)}. <span style={{ color: DIM, whiteSpace: "nowrap" }}>{ago(l.t)}</span>
              </div>
            ))}
          </div>
        )}
        {on && (
          <button
            disabled={busy === c.id}
            onClick={() => stop(c.id)}
            style={{ ...quiet, width: "100%", minHeight: 48, marginTop: 12 }}
          >
            {busy === c.id ? <Busy>Stopping</Busy> : "Stop agent"}
          </button>
        )}
      </section>
    );
  });
}
