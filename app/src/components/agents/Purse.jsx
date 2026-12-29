import { useEffect, useState } from "react";
import { toast } from "../common/Toast";
import { BRAND, BRAND_TINT, CARD2, DIM, NIGHT, SF, TEXT } from "../../constants/theme";
import {
  addToXlm,
  cache,
  changeAgent,
  forTrades,
  getAgents,
  getMe,
  moveCash,
  signing,
  takeFromXlm,
} from "../../contracts/api";
import Amount from "../common/Amount";
import Busy from "../common/Busy";
import UsdcPanel from "../wallet/UsdcPanel";
import { haptic } from "../../utils";
import Sheet from "../layout/Sheet";
import { Live } from "../perps/live";
import { money } from "../social/CallRow";
import { Face, madeOf, quiet, signed, solid, worthOf } from "./AgentCard";
import { stateOf, titleFor } from "./plays";
import { calls, pull, spare, spares, trades } from "./pull";
import { PURSE_LEAST } from "../../../../engine/playbook.js";

const pill = {
  minHeight: 50,
  padding: "0 18px",
  borderRadius: 999,
  border: "none",
  fontFamily: SF,
  fontSize: 15.5,
  fontWeight: 650,
  cursor: "pointer",
  whiteSpace: "nowrap",
};

/** What your agents hold together and what they've made: one number and a button. away: { made, n }, what they did since you last looked, in place of today's.
 *  on: the ones holding money. all: every one you've had, for what they made. row: it has a whole desktop row, so the split and the button sit beside the number. */
export function Balance({ on, all, me, mobile, row, away, onMoney }) {
  const total = me?.agents ?? on.reduce((n, a) => n + worthOf(a), 0),
    pot = me?.pot ?? 0 /* in the wallet, with no agent yet */,
    none = !on.length && pot < 0.01,
    flat = row,
    pad = mobile ? 20 : 26,
    morning = new Date().setHours(0, 0, 0, 0);
  const made = all.reduce((n, a) => n + madeOf(a), 0),
    today =
      Math.round(
        all
          .flatMap(a => a.results ?? [])
          .filter(([t]) => t >= morning)
          .reduce((n, [, p]) => n + p, 0) * 100,
      ) / 100,
    shown = away?.made ?? (today || Math.round(made * 100) / 100);
  const half = (label, value) => (
    <span>
      {label}{" "}
      <b style={{ color: "#fff", fontWeight: 650 }}>
        <Live value={value} format={money} />
      </b>
    </span>
  );
  return (
    <section
      aria-label="Agents wallet"
      style={{
        ...(flat && {
          display: "grid",
          gridTemplateColumns: none ? "1fr auto" : "auto minmax(0,1fr) auto",
          alignItems: "center",
          columnGap: 44,
        }),
        background: BRAND,
        borderRadius: 28,
        color: "#fff",
        padding: `${pad - 2}px ${pad}px ${pad}px`,
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <div>
        <div style={{ display: "flex", alignItems: "center", minHeight: 36, fontSize: 15, color: NIGHT.soft }}>
          Agents wallet
        </div>
        <div
          style={{
            fontSize: mobile ? 46 : 56,
            fontWeight: 760,
            letterSpacing: "-0.05em",
            lineHeight: 1.1,
            whiteSpace: "nowrap",
          }}
        >
          <Live value={total} format={money} />
        </div>
        {/* What's made since midnight, or since the start on a quiet day. */}
        {(away || (!none && shown !== 0)) && (
          <div
            style={{
              fontSize: 15.5,
              fontWeight: 650,
              marginTop: 4,
              color: shown > 0 ? NIGHT.good : shown < 0 ? NIGHT.bad : NIGHT.soft,
            }}
          >
            <Live value={shown} format={signed} />{" "}
            <span style={{ color: NIGHT.soft, fontWeight: 500 }}>
              {away ? `on ${away.n} bet${away.n === 1 ? "" : "s"} while you were away` : today ? "today" : ""}
            </span>
          </div>
        )}
        {none && me && (
          <div style={{ fontSize: 15.5, color: NIGHT.soft, marginTop: 6 }}>You have {money(me.cash ?? 0)} in cash.</div>
        )}
      </div>
      {!none && (
        <div style={{ marginTop: flat ? 0 : 18 }}>
          <div
            aria-hidden="true"
            style={{ height: 6, borderRadius: 3, background: "rgba(255,255,255,.18)", overflow: "hidden" }}
          >
            <div
              style={{
                width: `${Math.min(100, ((total - pot) / (total || 1)) * 100)}%`,
                height: "100%",
                borderRadius: 3,
                background: NIGHT.good,
                transition: "width .42s cubic-bezier(.32,.72,0,1)",
              }}
            />
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 12,
              marginTop: 8,
              fontSize: 14.5,
              color: NIGHT.soft,
              whiteSpace: "nowrap",
            }}
          >
            {half("With agents", Math.max(0, total - pot))}
            {half("Ready to use", pot)}
          </div>
        </div>
      )}
      <button
        onClick={() => onMoney("add")}
        style={{
          ...pill,
          width: flat ? 220 : "100%",
          minHeight: flat ? 54 : 46,
          marginTop: flat ? 0 : 20,
          fontSize: flat ? 16.5 : 15,
          background: "#fff",
          color: BRAND,
        }}
      >
        Move money
      </button>
    </section>
  );
}

/** What one has on bets and trades right now. The rest of what it holds is idle. */
export const inPlay = a => (a.riding ?? 0) + (a.xlm?.open ?? []).reduce((n, p) => n + Math.max(0, p.put + p.profit), 0);
/** Told to open a trade: what your agents wallet can put on it by itself, or null. The amount you said, or up to $50. */
export const fromPot = (me, put) => {
  const pot = me?.pot ?? 0,
    n = put ?? Math.min(50, Math.floor(pot));
  return n >= PURSE_LEAST && pot >= n ? n : null;
};
/** What to tap when it can't by itself. go(amount) */
export const openWith = (way, put, go) =>
  (put ? [put] : [10, 50]).map(n => ({ label: `Go ${way} with $${n.toLocaleString("en-US")}`, go: () => go(n) }));
/** Money out of an agent while it plays on. It lands in your agents wallet. */
export async function takeOut(a, n) {
  const fromBtc = Math.min(n, spare(a).calls),
    rest = n - fromBtc;
  if (fromBtc) await changeAgent(a.id, { take: fromBtc });
  if (rest) await takeFromXlm(a.xlm.id, rest);
}
/** What it puts on each trade, on every market it picks its own size for. Copying a trader follows their size. */
export const sizesOf = a => [...new Set([a.playbook?.amount, trades(a) && a.xlm.rule && a.xlm.stake].filter(Boolean))];

/** Another size for a running agent's trades. Same agent, same rule and record: only the next ones are bigger or smaller. */
export function SizeSheet({ agent: a, first, onChanged, onClose }) {
  const was = sizesOf(a),
    perp = trades(a) && a.xlm.rule,
    held = worthOf(a),
    [n, setN] = useState(first ?? was[0]),
    [busy, setBusy] = useState(false);
  const most = Math.max(
      was[0],
      Math.floor(
        Math.min(
          1000,
          calls(a) ? (a.cash ?? 0) + (a.riding ?? 0) : Infinity,
          perp ? a.xlm.worth : Infinity,
          a.loss && calls(a) ? a.loss + (a.profit ?? 0) : Infinity,
        ),
      ),
    ),
    same = was.length === 1 && n === was[0];
  const go = async () => {
    setBusy(true);
    try {
      await changeAgent(a.id, {
        ...(a.playbook && { playbook: { ...a.playbook, amount: n } }),
        ...(perp && { xlm: a.xlm.rule, stake: n }),
      });
      await onChanged?.(n);
      toast.success({ title: `$${n} a trade`, sub: "From its next one" });
      onClose();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet label="Each trade" onClose={onClose}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 44, margin: "0 44px 22px 0" }}>
        <Face name={a.face ?? a.id} size={44} />
        <span style={{ minWidth: 0 }}>
          <span
            style={{
              display: "block",
              fontSize: 18,
              fontWeight: 750,
              letterSpacing: "-0.02em",
              color: TEXT,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {titleFor(a)}
          </span>
          <span style={{ display: "block", fontSize: 14, color: DIM, marginTop: 1 }}>
            {was.map(x => "$" + x).join(" and ")} a trade now
          </span>
        </span>
      </div>
      <Amount label="Each trade" value={n} onChange={setN} most={most} chips={[1, 5, 20]} />
      <div
        style={{ fontSize: 14.5, color: DIM, margin: "14px 0 18px", minHeight: 21, fontVariantNumeric: "tabular-nums" }}
      >
        {n > 0 &&
          `Its ${money(held).replace(".00", "")} covers ${Math.floor(held / n).toLocaleString("en-US")} trade${Math.floor(held / n) === 1 ? "" : "s"}.`}
      </div>
      <button
        onClick={go}
        disabled={busy || same || n < 1}
        style={{
          ...solid,
          width: "100%",
          minHeight: 54,
          borderRadius: 999,
          fontSize: 16,
          opacity: !busy && (same || n < 1) ? 0.6 : 1,
        }}
      >
        {busy ? <Busy>Changing it</Busy> : n < 1 ? "At least $1" : `Trade $${n} each time`}
      </button>
    </Sheet>
  );
}

const short$ = n => money(n).replace(".00", "");
/** How much: one big number you can type over, and a few to tap. under: what it can come from. */
function Much({ value, most, chips, onChange, under, busy }) {
  const all = [...chips.filter(c => c < most), most];
  return (
    <>
      <label
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "baseline",
          padding: "30px 0 2px",
          fontSize: 64,
          fontWeight: 760,
          letterSpacing: "-0.05em",
          lineHeight: 1.1,
          cursor: "text",
        }}
      >
        $
        <input
          aria-label="Amount"
          inputMode="numeric"
          value={value || ""}
          placeholder="0"
          disabled={!!busy}
          onFocus={e => e.target.select()}
          onChange={e => onChange(Math.min(most, +e.target.value.replace(/\D/g, "") || 0))}
          style={{
            width: `${Math.max(1, String(value || 0).length) * 0.62 + 0.1}em`,
            padding: 0,
            border: "none",
            outline: "none",
            background: "none",
            font: "inherit",
            letterSpacing: "inherit",
            color: TEXT,
          }}
        />
      </label>
      <div style={{ textAlign: "center", fontSize: 15, color: DIM, minHeight: under ? 20 : 0, marginBottom: 24 }}>
        {under}
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        {all.map((c, i) => (
          <button
            key={i}
            className="soft"
            aria-pressed={value === c}
            disabled={!!busy}
            onClick={() => {
              haptic.light();
              onChange(c);
            }}
            style={{
              ...pill,
              flex: 1,
              minHeight: 46,
              padding: 0,
              fontSize: 15,
              background: value === c ? BRAND_TINT : CARD2,
              color: value === c ? BRAND : TEXT,
            }}
          >
            {i === all.length - 1 ? "Max" : "$" + c}
          </button>
        ))}
      </div>
    </>
  );
}
const Do = ({ busy, off, onClick, children }) => (
  <button
    onClick={onClick}
    disabled={!!busy || off}
    style={{
      ...solid,
      width: "100%",
      minHeight: 54,
      borderRadius: 999,
      fontSize: 16.5,
      opacity: !busy && off ? 0.6 : 1,
    }}
  >
    {busy ? <Busy>{busy}</Busy> : off ? "Pick an amount" : children}
  </button>
);

/** The two places money goes between, with what each can give. Tap the arrows and they change places. sides: [{ face, name, sum }, { face, name, sum }]. back: from the second to the first. */
function Between({ sides, back, onSwap, busy }) {
  return (
    <div
      style={{
        position: "relative",
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: 8,
        overflow: "hidden",
        borderRadius: 22,
      }}
    >
      {sides.map(({ face, name, sum }, i) => (
        <div
          key={i}
          style={{
            minWidth: 0,
            display: "grid",
            justifyItems: "center",
            gap: 2,
            padding: "16px 24px 15px",
            boxSizing: "border-box",
            borderRadius: 22,
            background: CARD2,
            transform: back ? `translateX(calc(${i ? "-" : ""}1 * (100% + 8px)))` : "none",
            transition: "transform .42s cubic-bezier(.32,.72,0,1)",
          }}
        >
          {face}
          <span
            style={{
              maxWidth: "100%",
              marginTop: 7,
              fontSize: 14,
              fontWeight: 600,
              color: DIM,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {name}
          </span>
          <b style={{ fontSize: 18, fontWeight: 760, letterSpacing: "-0.03em", whiteSpace: "nowrap" }}>{money(sum)}</b>
        </div>
      ))}
      <button
        aria-label="Swap"
        disabled={!!busy}
        onClick={() => {
          haptic.light();
          onSwap();
        }}
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 46,
          height: 46,
          margin: -23,
          display: "grid",
          placeItems: "center",
          padding: 0,
          border: "4px solid #fff",
          borderRadius: "50%",
          background: BRAND,
          color: "#fff",
          cursor: "pointer",
        }}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{ transform: `rotate(${back ? 180 : 0}deg)`, transition: "transform .42s cubic-bezier(.32,.72,0,1)" }}
        >
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </button>
    </div>
  );
}
const CASH = <img src="/logos/usdc.png" alt="" width={38} height={38} style={{ borderRadius: "50%" }} />;
/** The sheet both of these are: two places, how much, and the button. empty: why nothing can move that way. */
function Moving({ sides, back, onSwap, value, all, most, onChange, under, empty, busy, onGo, onClose }) {
  return (
    <Sheet label="Move money" onClose={onClose}>
      <div style={{ fontFamily: SF, color: TEXT, fontVariantNumeric: "tabular-nums" }}>
        <h2
          style={{
            margin: "0 0 18px",
            minHeight: 36,
            display: "flex",
            alignItems: "center",
            fontSize: 21,
            fontWeight: 780,
            letterSpacing: "-0.03em",
          }}
        >
          Move money
        </h2>
        <Between sides={sides} back={back} onSwap={onSwap} busy={busy} />
        {most < 1 ? (
          empty
        ) : (
          <>
            <Much value={value} most={most} chips={[10, 50, 250]} onChange={onChange} busy={busy} under={under} />
            <Do busy={busy} off={value < 1} onClick={onGo}>
              Move {all && value === most ? short$(all) : `$${value.toLocaleString("en-US")}`}
            </Do>
          </>
        )}
      </div>
    </Sheet>
  );
}
const Nope = ({ children }) => (
  <div style={{ fontSize: 15.5, color: DIM, lineHeight: 1.5, padding: "26px 0 20px", textAlign: "center" }}>
    {children}
  </div>
);

/** Between your cash and your agents wallet, from any page. It's all in your own wallet, so it moves at once. Taking out uses what's in there first, then what
 *  the ones that are playing can spare, so nobody has to go through fifty of them. first: "add" or "take". */
export function MoveMoney({ me, onMe, first = "add", onClose }) {
  const [way, setWay] = useState(first),
    [n, setN] = useState(null),
    [busy, setBusy] = useState(""),
    [list, setList] = useState(cache.agents ?? []),
    adding = way === "add";
  useEffect(() => {
    getAgents().then(setList, () => {});
  }, []);
  const playing = holding(list),
    pot = me.pot ?? 0,
    cash = me.cash ?? 0,
    theirs = pot + playing.reduce((s, a) => s + spares(a), 0),
    has = adding ? cash : theirs,
    most = Math.floor(has),
    value = Math.min(n ?? 50, most),
    from = adding ? [] : pull(playing, Math.max(0, Math.ceil(value - pot)));
  const go = async () => {
    try {
      if (adding) {
        setBusy("Moving it");
        onMe(await moveCash(value === most ? has : value));
      } else {
        for (const [i, [a, x]] of from.entries()) {
          setBusy(from.length > 1 ? `Moving it, ${i + 1} of ${from.length}` : "Moving it");
          await takeOut(a, x);
        }
        const now = await getMe();
        onMe(await moveCash(-Math.min(value === most ? has : value, now.pot ?? 0)));
      }
      haptic.success();
      toast.success({
        title: `${short$(value === most ? has : value)} moved`,
        sub: adding ? "Ready for your agents" : "It's in your cash",
        logo: "/logos/usdc.png",
      });
      onClose();
    } catch (e) {
      toast.error(e.message);
      getMe().then(onMe, () => {});
      getAgents().then(setList, () => {});
      setBusy("");
    }
  };
  return (
    <Moving
      sides={[
        { face: CASH, name: "Cash", sum: cash },
        { face: <Face name="agents" size={38} />, name: "Agents wallet", sum: theirs },
      ]}
      back={!adding}
      onSwap={() => {
        setWay(adding ? "take" : "add");
        setN(null);
      }}
      value={value}
      all={has}
      most={most}
      onChange={setN}
      busy={busy}
      onGo={go}
      onClose={onClose}
      under={
        from.length > 0
          ? `From ${from.length === 1 ? titleFor(from[0][0]) : `${from.length} agents`}. ${from.length === 1 ? "It keeps" : "They keep"} playing`
          : null
      }
      empty={
        adding ? (
          <>
            <Nope>You're out of cash.</Nope>
            <UsdcPanel button me={me} onMe={onMe} />
          </>
        ) : (
          <Nope>
            {playing.length ? "Your agents need what they have to keep playing." : "Your agents have no money."}
          </Nope>
        )
      }
    />
  );
}

/** The same with one agent, while it keeps playing. What it gets comes out of your cash, the number in the top bar, and goes back there. Only with none left is it what's in your agents wallet. amount: what you said. */
export function MoneySheet({ agent: a, first, amount, me, onMe, onChanged, onClose }) {
  const [adding, setAdding] = useState(first !== "take"),
    free = spare(a),
    cash = me?.cash ?? 0,
    pot = me?.pot ?? 0,
    own = cash >= 1 && !(amount > cash && pot >= amount),
    spares = free.calls + free.trades,
    has = !adding ? spares : own ? cash : pot,
    most = Math.min(adding ? 1000 : Infinity, Math.floor(has)),
    [n, setN] = useState(amount ?? null),
    [busy, setBusy] = useState(""),
    value = Math.min(n ?? 10, most);
  const act = async (doing, work, said, n) => {
    setBusy(doing);
    try {
      await work();
      haptic.success();
      toast.success(said);
      await onChanged?.(n);
      getMe().then(onMe, () => {});
      onClose();
    } catch (e) {
      toast.error(e.message);
      setBusy("");
    }
  };
  const go = () =>
    adding
      ? act(
          signing(),
          async () => {
            const forBtc = calls(a) ? (trades(a) ? Math.ceil(value / 2) : value) : 0,
              xlm = value - forBtc; // one that plays both gets half for each
            if (own) onMe(await moveCash(value)); // an agent is only ever paid from the agents wallet, so cash goes through it
            let left = value; // what hasn't reached the agent goes back to your cash
            try {
              if (forBtc) {
                await changeAgent(a.id, { add: forBtc, paused: false });
                left -= forBtc;
              }
              if (xlm) {
                onMe(await forTrades(await getMe(), xlm));
                await addToXlm(a.xlm.id, xlm, () => setBusy("Sending it"));
              }
            } catch (e) {
              if (own) await moveCash(-left).then(onMe, () => {});
              throw e;
            }
          },
          `${titleFor(a)} got ${short$(value)}`,
          value,
        )
      : act(
          "Moving it",
          async () => {
            await takeOut(a, value);
            onMe(await moveCash(-Math.min(value, (await getMe()).pot ?? 0)));
          },
          { title: `${short$(value)} moved`, sub: "It's in your cash", logo: "/logos/usdc.png" },
          -value,
        );
  const home =
    adding && !own
      ? { face: <Face name="agents" size={38} />, name: "Agents wallet", sum: pot }
      : { face: CASH, name: "Cash", sum: cash };
  return (
    <Moving
      sides={[home, { face: <Face name={a.face ?? a.id} size={38} />, name: titleFor(a), sum: worthOf(a) }]}
      back={!adding}
      onSwap={() => {
        setAdding(!adding);
        setN(null);
      }}
      value={value}
      most={most}
      onChange={setN}
      busy={busy}
      onGo={go}
      onClose={onClose}
      under={!adding && spares < worthOf(a) - 1 ? `Up to ${short$(Math.floor(spares))} while it plays` : null}
      empty={
        adding ? (
          <>
            <Nope>You're out of cash.</Nope>
            <UsdcPanel button me={me} onMe={onMe} />
          </>
        ) : (
          <>
            <Nope>It needs what it has to keep playing.</Nope>
            <button
              onClick={() => act("Stopping", () => changeAgent(a.id, { paused: true }), "Agent off")}
              disabled={!!busy}
              style={{ ...quiet, width: "100%", minHeight: 50, borderRadius: 999 }}
            >
              {busy ? <Busy>{busy}</Busy> : "Stop agent"}
            </button>
          </>
        )
      }
    />
  );
}

/** The ones holding money that's yours. */
export const holding = list =>
  (list ?? []).filter(a => !a.practice && !a.revoked && stateOf(a) === "On" && worthOf(a) > 0);
