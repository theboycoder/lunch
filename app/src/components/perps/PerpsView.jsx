import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "motion/react";
import { toast } from "../common/Toast";
import { BG, CARD2, DIM, GREEN, RED, SF, TEXT } from "../../constants/theme";
import { XLM_LOGO } from "../../constants/config";
import {
  cache,
  freeIn,
  doPerp,
  forTrades,
  getCandles,
  getCopies,
  getMe,
  getMyPerps,
  getPerps,
  getTestUsdc,
  getTraders,
  session,
  signing,
} from "../../contracts/api";
import { added, mostBoost, position } from "../../../../engine/perps.js";
import useWide from "../../hooks/useWide";
import { haptic } from "../../utils";
import { sfxPick, sfxTrade } from "../../utils/sfx";
import { box, quiet, signed, solid, tone } from "../agents/AgentCard";
import LiveChart from "../charts/LiveChart";
import Busy from "../common/Busy";
import Result from "../common/Result";
import Reveal, { Fold } from "../common/Reveal";
import Slide, { toTop } from "../common/Slide";
import Skeleton from "../common/Skeleton";
import { money } from "../social/CallRow";
import { Copies } from "./Copy";
import { exitAt, nice, span } from "./exits";
import Owed from "./Paid";
import Held, { EndIt, gain, HeldRow } from "./Held";
import useXlm, { Live, every, useLine } from "./live";
import PriceChart, { Sizes, SIZES } from "./PriceChart";
import Drawer from "../layout/Drawer";
import People, { Move, Side } from "./People";
import Quick from "./Quick";
import Ticket, { at, sideOf } from "./Ticket";
import { Dock } from "../common/Toast";
import { useCopying } from "./Feed";
import { cashIn, logo, stamp } from "../common/Stamp";

const MODE = "lunch.xlm-chart",
  MENU = 52,
  TOP = 62; // the menu bar's height, and the price's under it
const RANGES = { Live: null, "1H": ["1m", 60], "1D": ["5m", 288], "1W": ["1h", 168], "1M": ["4h", 180] }; // which candles a range is drawn from, and how many
const cents = n => Math.round(n * 100) / 100;

/** Along the bottom, beside the phone's menu, which it asks to close to its round button (onBar). Long and Short first, and neither places anything: they open the amount. */
function PlaceBar({ onBar, held, onSide }) {
  useEffect(() => {
    onBar?.(true);
    return () => onBar?.(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <Dock
      className="bar-in"
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 220,
        padding: "8px 14px calc(env(safe-area-inset-bottom, 0px) + 12px)",
        background: `linear-gradient(to top,${BG} 88%,transparent)`,
        fontFamily: SF,
      }}
    >
      <div style={{ maxWidth: 612, margin: "0 auto" }}>
        <div className="tab-row">
          <Slide axis="y" at={held ? "held" : "sides"} back={!held}>
            {held ? (
              <EndIt {...held} bar />
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {[
                  [1, "Long", GREEN],
                  [-1, "Short", RED],
                ].map(([w, name, tone]) => (
                  <button
                    key={name}
                    onClick={() => onSide(w)}
                    style={{
                      ...solid,
                      minHeight: 58,
                      borderRadius: 999,
                      fontSize: 17,
                      fontWeight: 700,
                      background: tone,
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </Slide>
        </div>
      </div>
    </Dock>,
    document.body,
  );
}

/** The range buttons: across the whole width on a phone, together on the left beside a ticket. */
const Spread = ({ on, children }) => (on ? children : <span style={{ display: "flex", gap: 4 }}>{children}</span>);

/** XLM, long or short, on Zenex's live price. One price drives the number, the chart, the ticket and the profit. */
export default function PerpsView({
  start /* the side you tapped on the way here, if you did */,
  mobile,
  me,
  onMe,
  login,
  signingIn,
  onBack,
  onAgent,
  onBar,
  onWho,
  onChat,
  row /* on a computer: what else you have open */,
}) {
  const [look, setLook] = useState(cache.perps),
    [noCandles, setNoCandles] = useState(""),
    now = useXlm(),
    price = now.price ?? look?.price,
    old = now.old,
    line = useLine(look, now),
    [traders, setTraders] = useState(null),
    [mine, setMine] = useState(() => (me ? cache.mine : null)),
    [asked, setAsked] = useState(false),
    [copies, setCopies] = useState([]),
    [failed, setFailed] = useState("");
  const [way, setWay] = useState(start ?? 1),
    [picking, setPicking] = useState(!!start) /* a side is picked, so you're setting up a trade */,
    [wanted, setBoost] = useState(5),
    [picked, setStake] = useState(10),
    [exits, setExits] = useState({ win: null, stop: null }); // null: off, until you turn it on. Then what you picked: { share } of what you put in, { money }, or { at } a price
  const [collecting, setCollecting] = useState(false),
    [mode, setMode] = useState(() => (localStorage.getItem(MODE) === "candles" ? "candles" : "line")),
    [size, setSize] = useState(() =>
      SIZES[localStorage.getItem(MODE + ".size")] ? localStorage.getItem(MODE + ".size") : "5m",
    ),
    [candles, setCandles] = useState(null),
    [over, setOver] = useState(null),
    [busy, setBusy] = useState(""),
    [adding, setAdding] = useState(false),
    [ending, setEnding] = useState(null) /* the side being closed */,
    [side, setSide] = useState(null),
    [moved, setMoved] = useState(null),
    [result, setResult] = useState(null);
  const wide = useWide(860),
    stack = mobile || !wide; // stack: the chart on top, the ticket under it. Side by side only where both get real room.
  const last = useRef({ mine: null, price: null, busy: "" }),
    since = useRef({});
  last.current.price = price;
  last.current.busy = busy;
  useEffect(
    () =>
      every(60_000, () =>
        getPerps().then(
          d => {
            setLook(d);
            setFailed("");
          },
          e => setFailed(e.message),
        ),
      ),
    [],
  );
  useEffect(() => every(20_000, () => getTraders().then(setTraders, () => {})), []);

  const finish = useCallback((t, made, left, tx) => {
    window.dispatchEvent(new Event("lunch:moved"));
    const out = left ?? last.current.price ?? t.entry;
    setResult({
      tx,
      amount: cents(made),
      fees: Math.max(0, cents(t.way * t.size * (out / t.entry - 1) - made)),
      put: cents(t.put),
      title: `${sideOf(t.way)} XLM ${Math.round(t.boost)}x`,
      from: at(t.entry),
      to: at(left ?? last.current.price ?? t.entry),
      left,
      entry: t.entry,
      way: t.way,
      at: last.current.opened?.[t.way] ?? since.current[t.way],
      end: Date.now(),
    });
  }, []);
  // What you have, and anything that closed by itself since the last look: a stop, a take profit, or liquidation.
  const read = useCallback(
    next => {
      const was = last.current.mine;
      if (was && !last.current.busy)
        for (const t of was.open)
          if (!next.open.some(o => o.way === t.way) && next.usdc !== null) {
            const price = last.current.price ?? t.entry,
              ends = [t.stop, t.win, t.out]
                .filter(Boolean)
                .sort((a, b) => Math.abs(a - price) - Math.abs(b - price))[0],
              guess = gain(t, ends),
              back = next.usdc - was.usdc - t.put;
            finish(t, Math.abs(back - guess) < Math.max(1, t.put * 0.5) ? back : guess);
          }
      last.current.mine = next;
      setMine(next);
    },
    [finish],
  );
  const feed = useCopying({ me, onMe, login, onChat });
  useEffect(() => {
    if (mode !== "candles") return;
    let on = true;
    const stop = every(10_000, () =>
      getCandles(size).then(
        bars => {
          if (on) {
            setCandles({ every: size, bars });
            setNoCandles("");
          }
        },
        e => on && setNoCandles(e.message),
      ),
    );
    return () => {
      on = false;
      stop();
    };
  }, [mode, size]);
  const refresh = useCallback(
      () =>
        getMyPerps()
          .then(read, () => {})
          .finally(() => setAsked(true)),
      [read],
    ),
    loadCopies = useCallback(() => getCopies().then(setCopies, () => {}), []);
  useEffect(() => {
    if (!me) {
      last.current.mine = null;
      setMine(null);
      setCopies([]);
      return;
    }
    const a = every(5_000, refresh),
      b = every(8_000, loadCopies);
    return () => {
      a();
      b();
    };
  }, [!!me, refresh, loadCopies]); // eslint-disable-line react-hooks/exhaustive-deps
  // When each side was opened, if it happened while you were watching: that's where its dot goes on the line.
  const [opened, setOpened] = useState({}),
    was = useRef(null);
  last.current.opened = opened;
  useEffect(() => {
    const now = mine && mine.open.map(o => o.way),
      fresh = was.current && now ? now.filter(w => !was.current.includes(w)) : [];
    if (fresh.length) setOpened(s => ({ ...s, ...Object.fromEntries(fresh.map(w => [w, Date.now()])) }));
    was.current = now;
  }, [mine]);

  // On a phone the amount is a sheet under the chart. The page goes to its top, and the chart takes what's left above the sheet.
  const setup = stack && (adding || (picking && !mine?.open.length)),
    [detail, setDetail] = useState(false),
    [tall, setTall] = useState(0),
    sheet = useRef(null),
    kept = useRef(null);
  const [show, setShow] = useState("keys") /* what the amount sheet has open */,
    [range, setRange] = useState("1D"),
    [spans, setSpans] = useState({});
  const ready = !!(look && price) && !!(mine || asked || !session()); // never the page for someone with nothing open while it's still asking what you have
  const above = setup || detail,
    [up, setUp] = useState(false); // up: a sheet is still sliding away, so it keeps what it said
  useEffect(() => {
    if (above) {
      setUp(true);
      setShow("keys");
      return;
    }
    const id = setTimeout(() => {
      setUp(false);
      setShow("keys");
    }, 420);
    return () => clearTimeout(id);
  }, [above]);
  useEffect(() => {
    if (mine && !mine.open.length) setDetail(false);
  }, [mine]);
  // Beside the chart, the page starts on the side you're already in, so its lines are your trade's.
  useEffect(() => {
    if (!mine || last.current.sided) return;
    last.current.sided = true;
    if (!stack && !start && mine.open.length) setWay(mine.open[0].way);
  }, [mine]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!above) return;
    toTop();
    const el = sheet.current,
      o = new ResizeObserver(() => setTall(el.parentElement.offsetHeight));
    if (el) o.observe(el);
    // The page holds still behind the sheet, or a scroll takes the chart away.
    const root = document.documentElement.style,
      id = setTimeout(() => window.scrollTo(0, 0), 460);
    root.overflow = "hidden";
    root.scrollbarGutter = "stable";
    return () => {
      o.disconnect();
      clearTimeout(id);
      root.overflow = root.scrollbarGutter = "";
    };
  }, [above, ready]);
  useEffect(() => {
    if (setup) setStake(0);
  }, [setup]); // the sheet opens empty, so what you type is what you get
  useEffect(() => {
    const [every_, n] = RANGES[range] ?? [];
    if (!every_ || mode !== "line") return;
    return every(30_000, () =>
      getCandles(every_).then(
        b => setSpans(s => ({ ...s, [range]: b.slice(-n).map(k => ({ t: k[0], v: k[4] })) })),
        () => {},
      ),
    );
  }, [range, mode]);

  if (!ready)
    return (
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: mobile ? "16px 14px" : "28px 28px" }}>
        {failed ? <div style={{ color: DIM, fontFamily: SF, fontSize: 15 }}>{failed}</div> : <Skeleton h={520} />}
      </div>
    );

  const rules = look.rules,
    held = (mine?.open ?? []).map(t => ({ ...t, seenAt: mine.price })),
    t = (!stack && held.find(h => h.way === way)) || held.find(h => h.way === side) || held[0] || null,
    more = !!t && (adding || !stack) /* beside the chart the ticket is always there for one more */,
    onto = more && way === t.way ? t : null,
    waiting = mine?.waiting ?? [];
  const looking = stack && !t && !picking; // just the price and who's trading, until you tap Long or Short
  // One balance for everything. Never more than you have, or than one trade can be. The amount wins: leverage stops at what Zenex fills for it.
  const cash = me ? Math.max(0, me.cash - rules.order * 4) : null,
    side0 = way > 0 ? "up" : "down",
    fits = Math.max(0, Math.min(rules.biggest - (onto?.size ?? 0), rules.room[side0])),
    most = Math.floor(Math.min(cash ?? 1000, fits)),
    stake = Math.min(picked, most),
    broke = me && cash < 1,
    put = Math.max(1, stake);
  const top = Math.max(1, Math.min(mostBoost(put, rules, onto ?? undefined), Math.floor(fits / put))),
    boost = Math.min(wanted, top);
  const p = position({ way, price, margin: put, boost }, rules),
    then = onto && added(onto, p, put, rules);
  // Take profit and stop loss for a side: what closing at a price makes, and the price that what you picked comes to.
  const outsOf = (trade, picks, set) =>
    Object.fromEntries(
      [
        ["win", 1],
        ["stop", -1],
      ].map(([k, sign]) => {
        const side = { ...trade, sign, price },
          pick = picks?.[k];
        return [k, { side, at: pick ? exitAt(pick, trade.put, side) : (set?.[k] ?? null) }];
      }),
    );
  const outs = outsOf({ way, put, out: p.out, made: v => p.left(v) - put }, exits),
    stop = outs.stop.at,
    win = outs.win.at;
  const pickExit = (name, pick) => setExits(e => ({ ...e, [name]: pick }));
  // A price you picked is on the wrong side once you switch: the money it stood for is kept instead.
  const turn = w => {
    setWay(w);
    setExits(e =>
      Object.fromEntries(
        Object.entries(e).map(([k, pick]) => [
          k,
          pick?.at ? { money: Math.max(0.01, outs[k].side.sign * outs[k].side.made(outs[k].at)) } : pick,
        ]),
      ),
    );
  };

  // The one that's open: its own exits, or what you're setting them to but haven't saved yet.
  const mv = moved?.way === t?.way ? moved : null,
    value = t && gain(t, price),
    has = t && outsOf({ way: t.way, put: t.put, out: t.out, made: v => gain(t, v) }, mv, t);
  // Dragged on the chart with no sheet up: the sheet comes once you let go, to set it.
  const move = (name, pick) => {
    clearTimeout(last.current.drag);
    if (stack && !detail && pick) last.current.drag = setTimeout(() => setDetail(true), 700);
    setMoved(m => {
      const { way: _, ...rest } = m?.way === t.way ? m : {};
      if (pick) rest[name] = pick;
      else delete rest[name];
      return Object.keys(rest).length ? { way: t.way, ...rest } : null;
    });
  };
  const buys = t?.buys ?? [],
    fresh = !t || (more && !onto); // fresh: the ticket is a new trade, so the lines are that one's
  const of = fresh ? outs : has,
    change = fresh ? pickExit : more && stack ? null : move,
    after = stack ? then : null;
  const farOf = key => {
    const { at, side } = of[key],
      end = exitAt({ money: span(fresh ? put : t.put, side)[1] }, 0, side);
    return (end - at) * side.way * side.sign > 0 ? end : at;
  };
  const levels = looking
    ? []
    : [
        fresh
          ? { key: "in", at: p.entry, label: "Entry", tone: TEXT, quiet: true }
          : {
              key: "in",
              at: after?.entry ?? t.entry,
              label: after ? "New average" : buys.length > 1 ? "Average" : "Entry",
              tone: TEXT,
              since: opened[t.way] ?? buys[0]?.t,
              dots: buys.slice(1).map(b => b.t),
            },
        ...[
          ["win", "Take profit", GREEN],
          ["stop", "Stop loss", RED],
        ].map(
          ([key, label, tone]) =>
            of[key].at && {
              key,
              label,
              tone,
              at: of[key].at,
              value: signed(cents(of[key].side.made(of[key].at))),
              far: farOf(key),
              ...(change && { onMove: v => change(key, { at: v }) }),
            },
        ),
        {
          key: "out",
          at: fresh ? p.out : (after?.out ?? t.out),
          label: setup && /keys|boost/.test(show) ? "" /* the sheet says it, right under */ : "Liquidation",
          tone: RED,
        },
      ].filter(Boolean);

  const go = async (act, first, done) => {
    setBusy(act.do === "close" ? "Closing it" : signing());
    last.current.busy = "yes";
    try {
      if (act.do === "open") onMe(await forTrades(me, stake + rules.order * 4));
      const next = await doPerp(act, () => setBusy(first));
      last.current.mine = next;
      setMine(next);
      getMe().then(onMe, () => {});
      done(next);
    } catch (e) {
      haptic.error();
      toast.error(e.message);
      getMyPerps().then(
        n => {
          last.current.mine = n;
          setMine(n);
        },
        () => {},
      );
    } finally {
      last.current.busy = "";
      setBusy("");
    }
  };
  const claim = async () => {
    setBusy("Adding 1,000 testnet USDC");
    try {
      const { amount } = await getTestUsdc();
      onMe(await getMe());
      cashIn(amount);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy("");
    }
  };
  const pickSide = w => {
    haptic.light();
    sfxPick(w > 0 ? "up" : "down");
    if (w !== way) turn(w);
    last.current.picked = Date.now();
    setPicking(true);
  };
  const open = () =>
    Date.now() - (last.current.picked ?? 0) > 700 /* a second tap on Long isn't a trade */ &&
    go(
      { do: "open", way, margin: stake, boost, ...(!onto && stop && { stop }), ...(!onto && win && { win }) },
      onto ? "Adding it" : "Placing it",
      next => {
        if (onto)
          toast.success({
            title: `Added to your ${sideOf(way).toLowerCase()}`,
            sub: `Average entry ${at(next.open.find(o => o.way === way)?.entry ?? then.entry)}`,
            logo: XLM_LOGO,
          });
        else {
          since.current[way] = Date.now();
          stamp({
            lines: ["going", sideOf(way).toLowerCase()],
            tag: boost + "x",
            ball: logo(XLM_LOGO),
            says: `Your ${sideOf(way).toLowerCase()} is open`,
          });
        }
        haptic.success();
        sfxTrade();
        setExits({ win: null, stop: null });
        setAdding(false);
        setPicking(false);
        setSide(way);
        setRange("Live");
        toTop();
      },
    );
  const button = !me
    ? [signingIn ? "Logging in" : "Log in to trade", signingIn ? null : login, null, signingIn]
    : broke
      ? signingIn
        ? ["Adding 1,000 testnet USDC", null, null, true]
        : [freeIn(me) ? `Your next 1,000 is free ${freeIn(me)}` : "Add 1,000 testnet USDC", freeIn(me) ? null : claim]
      : fits < 1
        ? [rules.room[side0] < 1 ? `${way > 0 ? "Longs" : "Shorts"} are full right now` : "This trade is at its max"]
        : stake < 1
          ? ["Pick an amount"]
          : old
            ? ["Waiting for the price"]
            : [
                onto
                  ? `Add $${stake.toLocaleString("en-US")}`
                  : `${sideOf(way)} with $${stake.toLocaleString("en-US")}`,
                open,
                way > 0 ? GREEN : RED,
              ];
  const day = look.day,
    today = day.length ? (price / day[0][1] - 1) * 100 : 0,
    path = result && [
      [result.at ?? 0, result.entry],
      ...(!result.at
        ? []
        : Date.now() - result.at < 4 * 60_000
          ? line.map(k => [k.t, k.v])
          : day.map(b => [b[0], b[4]])
      ).filter(([t]) => t > result.at),
      [result.end, result.left ?? price],
    ]; // only what the trade lived through

  const sizes = (
    <Sizes
      value={size}
      onChange={s => {
        haptic.light();
        setOver(null);
        setSize(s);
        localStorage.setItem(MODE + ".size", s);
      }}
    />
  );
  const owed = mine && (
    <Owed
      key="owed"
      credit={mine.credit}
      off={!!busy}
      busy={collecting && busy}
      onCollect={() => {
        setCollecting(true);
        go({ do: "collect" }, "Collecting", haptic.success).finally(() => setCollecting(false));
      }}
    />
  );
  const late = [
    owed,
    ...waiting
      .filter(w => w.late || !busy)
      .map(w =>
        !w.late ? (
          <div key={w.id} style={{ ...box, borderRadius: 20, padding: "16px 18px", fontSize: 14.5, color: TEXT }}>
            <Busy>
              Placing your {sideOf(w.way).toLowerCase()} with {money(w.margin)}
            </Busy>
          </div>
        ) : (
          <div
            key={w.id}
            style={{
              ...box,
              borderRadius: 20,
              padding: "12px 12px 12px 18px",
              display: "flex",
              alignItems: "center",
              gap: 12,
              fontSize: 14.5,
              color: TEXT,
            }}
          >
            <span style={{ flex: 1, lineHeight: 1.4 }}>
              Your {sideOf(w.way).toLowerCase()} didn't fill. {money(w.margin)} is being held.
            </span>
            <button
              disabled={!!busy}
              style={quiet}
              onClick={() =>
                go({ do: "cancel", id: w.id }, "Getting it back", () => toast.success("Your money is back"))
              }
            >
              Take it back
            </button>
          </div>
        ),
      ),
  ].filter(Boolean);
  const onAdd = () => {
      haptic.light();
      setMoved(null);
      setWay(t.way);
      setBoost(Math.min(rules.most, Math.max(1, Math.round(t.boost))));
      setAdding(true);
    },
    onClose = () => go({ do: "close", way: t.way }, "Closing it", n => finish(t, n.made ?? value, n.at, n.tx));
  const shut = () => {
    if (busy) return;
    haptic.light();
    setPicking(false);
    setAdding(false);
    setDetail(false);
    setMoved(null);
  };
  const holding = t && (
    <Held
      t={t}
      value={value}
      look={look}
      moved={mv}
      outs={has}
      old={old}
      busy={busy}
      mobile={mobile}
      onAdd={onAdd}
      onClose={onClose}
      onShut={stack ? shut : undefined}
      onMove={move}
      onSave={(change, name, key) =>
        go({ do: "guard", way: t.way, ...change }, "Setting it", () => {
          move(key);
          haptic.success();
          const to = Object.values(change)[0];
          toast.success(to ? { title: `${name} is on`, sub: `This trade closes at ${at(to)}` } : `${name} removed`);
        })
      }
    />
  );
  const ticket = (
    <Ticket
      then={then}
      way={way}
      onWay={turn}
      top={top}
      boost={boost}
      onBoost={setBoost}
      stake={stake}
      onStake={setStake}
      most={most}
      cash={me ? me.cash : null}
      p={p}
      rules={rules}
      look={look}
      price={price}
      outs={outs}
      onExit={pickExit}
      button={button}
      note={broke ? "" : `${put >= 1 ? `The most you can lose is ${money(then ? then.put : put)}. ` : ""}On testnet.`}
      busy={busy}
    />
  );
  // The panel is for the next trade. It only makes way while you set where an open one closes by itself.
  const setting = !!has && Object.keys(mv ?? {}).some(k => k in has),
    panel = (
      <Slide at={setting ? "set" + t.way : "ticket"} back={!setting} style={{ ...box, borderRadius: 24 }}>
        {setting ? <div style={{ padding: 20 }}>{holding}</div> : ticket}
      </Slide>
    );
  const mineRows =
    !stack &&
    held.map((h, i) => (
      <HeldRow
        key={h.way}
        first={!i}
        t={h}
        value={gain(h, price)}
        look={look}
        old={old}
        busy={busy && ending && ending !== h.way ? "Wait" : busy}
        onExit={k => {
          haptic.light();
          setWay(h.way);
          setMoved({ way: h.way, [k]: h[k] ? { at: h[k] } : { money: nice(0.5, h.put) } });
        }}
        onClose={() => {
          setEnding(h.way);
          go({ do: "close", way: h.way }, "Closing it", n => finish(h, n.made ?? gain(h, price), n.at, n.tx)).finally(
            () => setEnding(null),
          );
        }}
      />
    ));
  // The line for the range you picked, its end moving with the live price, and how far XLM went over it.
  const past = range === "Live" ? line : (spans[range] ?? (range === "1D" ? day.map(k => ({ t: k[0], v: k[4] })) : [])),
    pts =
      range === "Live" || !past.length
        ? past
        : [...past.filter(k => k.t < Date.now() - 1_000), { t: Date.now(), v: price }];
  const went = range === "Live" || mode === "candles" || !pts.length ? today : (price / pts[0].v - 1) * 100,
    tint = t && !fresh ? (value >= 0 ? GREEN : RED) : went >= 0 ? GREEN : RED;
  const room = window.innerHeight - MENU - TOP,
    high = !stack
      ? 380
      : above && tall
        ? Math.max(80, Math.min(300, room - tall + 14))
        : Math.min(300, Math.max(190, room * 0.42));
  if (holding) kept.current = holding;
  const tab = {
    minHeight: 36,
    padding: "0 clamp(8px,3vw,14px)",
    border: "none",
    borderRadius: 999,
    fontFamily: SF,
    fontSize: 14,
    fontWeight: 650,
    cursor: "pointer",
    transition: "background .2s, color .2s",
  };
  const people = (
    <div style={{ paddingTop: stack ? 12 : 26 }}>
      <People wide={!stack} data={traders} me={me?.address} onWho={onWho} feed={feed} look={look} onAgent={onAgent} />
    </div>
  );
  const ranges = (
    <Reveal show={!above}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: stack ? "8px 14px 0" : "0 14px 6px 6px",
        }}
      >
        {mode === "line" ? (
          <Spread on={stack}>
            {Object.keys(RANGES).map(k => (
              <button
                key={k}
                aria-pressed={range === k}
                onClick={() => {
                  haptic.light();
                  setOver(null);
                  setRange(k);
                }}
                style={{ ...tab, background: range === k ? CARD2 : "none", color: range === k ? TEXT : DIM }}
              >
                {k}
              </button>
            ))}
          </Spread>
        ) : (
          <span style={{ flex: 1, minWidth: 0, marginRight: 8 }}>{sizes}</span>
        )}
        <button
          aria-label={mode === "line" ? "Show candles" : "Show the line"}
          onClick={() => {
            const m = mode === "line" ? "candles" : "line";
            haptic.light();
            setOver(null);
            setMode(m);
            localStorage.setItem(MODE, m);
          }}
          style={{
            ...tab,
            minWidth: 44,
            display: "grid",
            placeItems: "center",
            background: mode === "line" ? "none" : CARD2,
            color: DIM,
          }}
        >
          {mode === "line" ? (
            <svg width="19" height="19" viewBox="0 0 19 19" aria-hidden="true">
              <path d="M5 2v15M14 2v15" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" />
              <rect x="2.500" y="5" width="5" height="8" rx="1.300" fill="currentColor" />
              <rect x="11.500" y="7" width="5" height="6" rx="1.300" fill="currentColor" />
            </svg>
          ) : (
            <svg width="19" height="19" viewBox="0 0 19 19" fill="none" aria-hidden="true">
              <path
                d="M1.500 13l4.500-5 4 3.500 7-7.500"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </button>
      </div>
    </Reveal>
  );
  const page = (
    <div style={{ minWidth: 0, display: stack ? "block" : "flex", flexDirection: "column" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          height: TOP,
          padding: "0 18px 0 6px",
          whiteSpace: "nowrap",
        }}
      >
        <button
          aria-label="Back"
          className="soft"
          onClick={above ? shut : onBack}
          style={{
            width: 40,
            height: 44,
            padding: 0,
            border: "none",
            background: "none",
            display: "grid",
            placeItems: "center",
            cursor: "pointer",
          }}
        >
          <svg width="10" height="18" viewBox="0 0 10 18" aria-hidden="true">
            <path
              d="M8.500 1.500 1.500 9l7 7.500"
              fill="none"
              stroke={TEXT}
              strokeWidth="2.200"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <img src={XLM_LOGO} alt="" width="38" height="38" style={{ borderRadius: "50%" }} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 17, fontWeight: 650, letterSpacing: "-0.02em" }}>XLM</span>
          <span style={{ display: "block", fontSize: 13.5, color: DIM }}>Stellar</span>
        </span>
        <span style={{ textAlign: "right" }}>
          <span
            data-price=""
            style={{
              display: "block",
              fontSize: 17,
              fontWeight: 650,
              letterSpacing: "-0.02em",
              color: old ? DIM : TEXT,
            }}
          >
            {over ? at(over.v) : <Live value={price} format={at} />}
          </span>
          {over ? (
            <span style={{ fontSize: 13.5, color: DIM }}>{over.when}</span>
          ) : old > 0 ? (
            <span style={{ fontSize: 13.5, color: DIM }}>Paused, {old}s old</span>
          ) : (
            <Move n={went} />
          )}
        </span>
      </div>
      {!stack && ranges}
      <div
        style={{
          ...(stack ? { height: high } : { flex: "1 1 380px", maxHeight: 640, minHeight: 0 }),
          transition: "height .42s cubic-bezier(.32,.72,0,1), opacity .2s",
          opacity: old || (mode === "candles" && candles && candles.every !== size) ? 0.35 : 1,
          ...(mode === "candles" && { padding: "0 6px 0 0" }),
        }}
      >
        {mode === "line" ? (
          <LiveChart data={pts} now={price} marks={levels} fmt={at} bare={{ ink: tint }} onHover={setOver} />
        ) : candles ? (
          <PriceChart candles={candles} price={price} levels={levels} onHover={setOver} short={above} />
        ) : noCandles ? (
          <div style={{ height: "100%", display: "grid", placeItems: "center", color: DIM, fontSize: 15 }}>
            {noCandles}
          </div>
        ) : (
          <Skeleton h="100%" />
        )}
      </div>
      {stack && ranges}
      <div style={{ display: "grid", gap: 10, padding: "14px 14px 0", gridTemplateColumns: "minmax(0,1fr)" }}>
        {stack && late}
        {stack &&
          held.map(h => {
            const made = gain(h, price);
            return (
              <button
                key={h.way}
                className="arow"
                aria-label={`Your ${sideOf(h.way).toLowerCase()}, ${signed(cents(made))}. See it`}
                onClick={() => {
                  haptic.light();
                  setAdding(false);
                  setMoved(null);
                  setSide(h.way);
                  setDetail(stack);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  width: "100%",
                  padding: "14px 16px",
                  border: "none",
                  borderRadius: 22,
                  background: CARD2,
                  color: TEXT,
                  fontFamily: SF,
                  fontVariantNumeric: "tabular-nums",
                  textAlign: "left",
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                }}
              >
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 15, fontWeight: 600 }}>
                    <img src={XLM_LOGO} alt="XLM" width="22" height="22" style={{ borderRadius: "50%" }} />
                    Your trade
                    <Side way={h.way} boost={h.boost} />
                  </span>
                  <span
                    style={{
                      display: "block",
                      marginTop: 6,
                      fontSize: 30,
                      fontWeight: 700,
                      letterSpacing: "-0.04em",
                      lineHeight: 1.1,
                    }}
                  >
                    <Live value={Math.max(0, h.put + made)} format={money} />
                  </span>
                </span>
                <span style={{ textAlign: "right" }}>
                  <span
                    style={{
                      display: "block",
                      fontSize: 19,
                      fontWeight: 700,
                      letterSpacing: "-0.03em",
                      color: old ? DIM : tone(cents(made)),
                    }}
                  >
                    <Live value={made} format={v => signed(cents(v))} />
                  </span>
                  <Move n={(made / h.put) * 100} size={14} />
                </span>
              </button>
            );
          })}
        {stack && <Copies list={copies} onChange={loadCopies} />}
      </div>
      {stack && people}
    </div>
  );
  return (
    <div
      style={{
        maxWidth: stack ? 640 : 1120,
        margin: "0 auto",
        padding: stack ? "0 0 130px" : "10px 28px 100px",
        boxSizing: "border-box",
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
        color: TEXT,
      }}
    >
      {stack ? (
        <>
          {page}
          <PlaceBar
            onBar={onBar}
            held={holding ? { t, value, old, busy: setup ? "" : busy, mobile, onAdd, onClose } : null}
            onSide={pickSide}
          />
          {createPortal(
            <>
              <Drawer clear={180} open={setup} onDismiss={shut}>
                <div ref={setup ? sheet : undefined}>
                  {(setup || (up && !detail)) && (
                    <Quick
                      {...{
                        have: more ? t : null,
                        then,
                        way,
                        top,
                        boost,
                        stake,
                        most,
                        p,
                        rules,
                        price,
                        outs,
                        button,
                        busy,
                      }}
                      cash={me ? me.cash : null}
                      onBoost={setBoost}
                      onStake={setStake}
                      onExit={pickExit}
                      onClose={shut}
                      show={show}
                      onShow={setShow}
                    />
                  )}
                </div>
              </Drawer>
              <Drawer clear={290} open={detail && !!t} onDismiss={shut}>
                <div ref={detail ? sheet : undefined}>{(detail || up) && kept.current}</div>
              </Drawer>
            </>,
            document.body,
          )}
        </>
      ) : (
        /* The chart and the ticket end on the same line, and everything else has the whole width under them. */
        <div>
          {row && <div style={{ maxWidth: 420, margin: "0 auto 14px" }}>{row}</div>}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0,1fr) clamp(332px,36%,372px)",
              gap: "clamp(16px,2.5vw,28px)",
            }}
          >
            {page}
            <div
              style={{
                display: "grid",
                gap: 16,
                paddingTop: 8,
                alignContent: "start",
                gridTemplateColumns: "minmax(0,1fr)",
              }}
            >
              {panel}
            </div>
          </div>
          <AnimatePresence initial={false}>
            {late.length > 0 && (
              <Fold key="late">
                <div style={{ display: "grid", gap: 10, paddingTop: 20 }}>{late}</div>
              </Fold>
            )}
            {held.length > 0 && (
              <Fold key="mine">
                <section aria-label="Your trades" style={{ ...box, borderRadius: 24, marginTop: 20 }}>
                  {mineRows}
                </section>
              </Fold>
            )}
          </AnimatePresence>
          {copies.length > 0 && (
            <div
              style={{
                display: "grid",
                gap: 14,
                paddingTop: 20,
                gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
              }}
            >
              <Copies list={copies} onChange={loadCopies} />
            </div>
          )}
          {people}
        </div>
      )}
      {feed.sheet(mobile)}
      <AnimatePresence>
        {result && (
          <Result
            key="result"
            coin="xlm"
            tx={result.tx}
            amount={result.amount}
            put={result.put}
            title={result.title}
            from={result.from}
            to={result.to}
            fromLabel="Entry"
            toLabel="Closed at"
            after={result.fees || true}
            line={path}
            entry={result.entry}
            way={result.way}
            mobile={mobile}
            onClose={() => setResult(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
