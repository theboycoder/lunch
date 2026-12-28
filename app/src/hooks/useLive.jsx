import { useEffect, useRef, useState } from "react";
import { toast } from "../components/common/Toast";
import { titleFor } from "../components/agents/plays";
import {
  cache,
  getCalls,
  getRounds,
  getMarks,
  getOrders,
  getPerson,
  getMe,
  closeCall,
  placeCall,
  placeOrder,
} from "../contracts/api";
import { roundOf } from "../components/agents/events";
import { money } from "../components/social/CallRow";
import { sfxWin, sfxLoss } from "../utils/sfx";
import { ASSET_LOGO, ROUNDS } from "../constants/config";
import { quote, EVEN, fairChance } from "../utils/quote.js";

export { quote };

/** The fair chance [up, down] in bps right now: redrawn from the live price every tick, the same formula the engine fills at. */
export function chanceOf(round, price, now = Date.now(), exact = false) {
  const until = round ? round.open - now / 1000 : 0;
  if (until > 0 && round.sigma && price) return EVEN;
  if (round?.openPrice && round.sigma && price)
    return fairChance(round.openPrice, price, round.close - now / 1000, round.sigma, exact);
  return round?.chance ?? null;
}

/** Up and down as whole percentages. Even until the round's open price is known. */
export function oddsOf(round, price, now) {
  const chance = chanceOf(round, price, now);
  const up = chance ? Math.round(chance[0] / 100) : 50;
  return [up, 100 - up];
}

const untilMark = () => 300_000 - (Date.now() % 300_000); // rounds start and end on 5 minute marks

const label = key => ROUNDS.find(r => r.key === key)?.label ?? key;

// Who a round's close favours, from the two prices it settles on; null until both are known. A tie settles void.
const leanOf = c =>
  c.openPrice && c.closePrice
    ? c.closePrice > c.openPrice
      ? "up"
      : c.closePrice < c.openPrice
        ? "down"
        : "tie"
    : null;

// A call from the engine in the shape the panels already draw.
const asPosition = c => ({
  id: c.time + ":" + c.question,
  call: c.id,
  book: c.book,
  market: c.market,
  taker: c.taker,
  size: c.size,
  selling: !!c.selling && !c.sold,
  sold: !!c.sold,
  question: c.question,
  side: c.side.toLowerCase(),
  amt: c.amount,
  toWin: c.shares,
  ended: c.close * 1000 <= Date.now(),
  lean: leanOf(c),
  agent: c.agent ?? null,
  agentName: c.agentName ?? null,
  pricing: !!c.pending,
  entryPct: c.chance ? c.chance / 100 : c.shares ? Math.round((c.amount / c.shares) * 10000) / 100 : 0,
  /* the odds you called at, as everywhere else: the 2% is in what it pays */ round: label(c.round),
  roundKey: c.round,
  time: c.time,
  start: c.open * 1000,
  settlesAt: c.close * 1000,
  closedAt: c.sold ? c.sold.time : c.result === "open" ? null : c.close * 1000,
  pnl: c.profit,
  won: c.result === "won" || (!!c.sold && c.profit > 0),
  void: c.result === "void",
  collectedVal: c.result === "open" ? 0 : c.amount + c.profit,
});

/** How a round went for you, as a result card. ended: your calls on it. path: BTC's price through it, [[s, price]], when it's known. */
export function cardOf(ended, path) {
  const [c] = ended,
    sides = new Set(ended.map(e => e.side)),
    up = c.closePrice > c.openPrice,
    sum = f => ended.reduce((s, e) => s + f(e), 0);
  return {
    id: c.close,
    tx: c.closeTx ?? c.fillTx ?? c.tx,
    open: c.open * 1000,
    close: c.close * 1000,
    put: sum(e => e.amount),
    amount:
      Math.round(
        sum(e => (e.result === "open" ? ((e.side === "Up") === up ? e.shares : 0) - e.amount : e.profit)) * 100,
      ) / 100,
    title: `${sides.size > 1 ? "Both sides" : c.side} on Bitcoin, ${label(c.round)}`,
    entry: c.openPrice,
    ended: c.closePrice,
    way: sides.size > 1 ? (up ? 1 : -1) : c.side === "Up" ? 1 : -1,
    line: path ? path.map(([s, v]) => [s * 1000, v]) : undefined,
  };
}
/** Several bets that finished while you were away, as one card: what they made together, bet by bet. */
export function cardOfAll(done) {
  const cards = done.toReversed().map(c => cardOf([c])),
    line = cards.reduce((l, c) => [...l, [c.close, l.at(-1)[1] + c.amount]], [[cards[0].open, 0]]);
  return {
    id: "away" + cards.at(-1).id,
    put: cards.reduce((s, c) => s + c.put, 0),
    amount: Math.round(line.at(-1)[1] * 100) / 100,
    title: `${cards.length} bets while you were away`,
    entry: 0,
    way: 1,
    line,
    fromLabel: "Won",
    from: String(cards.filter(c => c.amount > 0).length),
    toLabel: "Lost",
    to: String(cards.filter(c => c.amount < 0).length),
  };
}
const SEEN = "lunch.seen:"; // when you last had lunch open, by wallet

/** The engine's rounds and, once signed in, your calls: open ones as positions, settled ones as history. */
export default function useLive(walletState) {
  const { me, setMe } = walletState;
  const [rounds, setRounds] = useState({});
  const [marks, setMarks] = useState({}); // BTC's price at each 5-minute mark, by its time in ms
  const [calls, setCalls] = useState([]);
  const [result, setResult] = useState(null); // how your last call ended, until you close it
  const seen = useRef(null);

  useEffect(() => {
    let live = true;
    let id;
    // Every 2 seconds, and right as rounds end and start: the new price to beat is there within a second.
    const pull = async () => {
      const list = await getRounds().catch(() => []);
      if (!live) return;
      if (list.length) setRounds(Object.fromEntries(list.map(r => [r.key, r])));
      id = setTimeout(
        pull,
        list.some(r => !r.openPrice && r.open * 1000 <= Date.now()) ? 400 : Math.min(2000, untilMark() + 500),
      );
    };
    pull();
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, []);

  useEffect(() => {
    let live = true;
    const pull = () =>
      getMarks()
        .then(({ points }) => live && setMarks(Object.fromEntries(points.map(p => [p.t, p.v]))))
        .catch(() => {});
    pull();
    const id = setInterval(pull, 15_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, []);

  const address = me?.address;
  const pullCalls = useRef(() => {});
  useEffect(() => {
    seen.current = null;
    setCalls([]);
    if (!address) return;
    let live = true;
    const pull = () =>
      getPerson(address)
        .then(async ({ calls }) => {
          // A new call and the balance it came out of show together, or your total counts it twice for a moment.
          if (seen.current && calls.some(c => !seen.current.has(c.time + ":" + c.question)))
            await getMe().then(
              me => live && setMe(me),
              () => {},
            );
          if (!live) return;
          // Tell the trader who won the moment a round closes, then again only when a win is paid (not on the first load).
          if (seen.current) {
            let fresh = false;
            const ended = [];
            for (const c of calls) {
              const key = c.time + ":" + c.question;
              const before = seen.current.get(key);
              const agent = c.agentName && (cache.agents?.find(a => a.id === c.agent) ?? { name: c.agentName });
              if (!before) fresh = true; // an agent called for you: lunch money changed
              const lean = leanOf(c);
              // Your own call gets the full result, below. An agent's gets a line, and its own chat shows it happen.
              if (before && !before.lean && lean && lean !== "tie" && !agent) {
                ended.push(c);
                fresh ||= c.result !== "open";
                continue;
              }
              if (agent) {
                // An agent: said once, the moment its round is decided.
                if (before && !before.lean && lean)
                  toast(
                    {
                      title: titleFor(agent),
                      sub: lean === "tie" ? "Tied" : `${c.side} on Bitcoin, ${label(c.round)}`,
                      logo: ASSET_LOGO,
                      ...(lean !== "tie" && {
                        amount: c.side === (lean === "up" ? "Up" : "Down") ? c.shares - c.amount : -c.amount,
                      }),
                    },
                    {
                      action: {
                        label: "See it",
                        onClick: () => {
                          location.hash = "#/agents/" + c.agent;
                        },
                      },
                    },
                  );
                fresh ||= !!before && before.result === "open" && c.result !== "open";
                continue;
              }
              if (before && !before.lean && lean && c.result === "open") {
                const winner = lean === "tie" ? null : lean === "up" ? "Up" : "Down";
                if (!winner) toast.info("A tie. Each side gets half, so you get " + money(c.shares / 2) + ".");
                else if (winner === c.side) {
                  toast.success(
                    winner + " won. Your call pays " + money(c.shares) + " (+" + money(c.shares - c.amount) + ").",
                  );
                  sfxWin();
                } else {
                  toast.error(winner + " won. You lost " + money(c.amount) + " on " + c.side + ".");
                  sfxLoss();
                }
              }
              if (before && before.result === "open" && c.result !== "open") {
                if (c.result === "won") {
                  if (!before.lean) {
                    toast.success({
                      title: "You won",
                      sub: `${c.side} on Bitcoin, ${label(c.round)}`,
                      amount: c.profit,
                      logo: ASSET_LOGO,
                    });
                    sfxWin();
                  }
                } else if (c.result === "lost" && !before.lean) {
                  toast({
                    title: "Lost",
                    sub: `${c.side} on Bitcoin, ${label(c.round)}`,
                    amount: -c.amount,
                    logo: ASSET_LOGO,
                  });
                  sfxLoss();
                } else if (c.result === "void")
                  toast({
                    title: "A tie",
                    sub: "Each side gets half back",
                    amount: c.amount + c.profit,
                    logo: ASSET_LOGO,
                  });
                fresh = true;
              }
            }
            if (ended.length) {
              setResult(cardOf(ended));
            }
            if (fresh)
              getMe()
                .then(setMe)
                .catch(() => {});
          } else {
            // What finished since you were last here. An agent's bets are on its own page.
            const since = Number(localStorage.getItem(SEEN + address)),
              done = since
                ? calls.filter(
                    c => !c.agentName && !c.sold && c.close * 1000 > since && ["up", "down"].includes(leanOf(c)),
                  )
                : [];
            if (done.length) {
              const paths = (await getCalls().catch(() => null))?.paths;
              if (!live) return;
              setResult(
                new Set(done.map(c => c.question)).size > 1
                  ? cardOfAll(done)
                  : cardOf(
                      done,
                      roundOf(done[0], paths) ?? [
                        [done[0].open, done[0].openPrice],
                        [done[0].close, done[0].closePrice],
                      ],
                    ),
              );
            }
          }
          try {
            localStorage.setItem(SEEN + address, Date.now());
          } catch {
            /* private window */
          }
          seen.current = new Map(
            calls.map(c => [c.time + ":" + c.question, { result: c.result, lean: c.sold ? "sold" : leanOf(c) }]),
          ); // closed early: its card was shown then, the round's own is about the rest
          setCalls(calls);
        })
        .catch(() => {});
    pullCalls.current = pull;
    let id;
    const next = () => {
      id = setTimeout(() => pull().then(() => live && next()), Math.min(4000, untilMark() + 900));
    }; // and right as a round ends
    pull();
    next();
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [address, setMe]);

  // round: the engine's round the trader was looking at, so a call can never land on the one after it.
  async function place(round, side, amount, worst) {
    if (!round?.question) throw new Error("This round isn't open yet. Try again in a few seconds.");
    const { final, ...call } = await placeCall(round, side, amount, worst),
      again = () => Promise.all([pullCalls.current(), getMe().then(setMe, () => {})]);
    // On the page at once, with its money gone from the balance. Asking for both again comes after.
    setCalls(all => (all.some(c => c.id === call.id) ? all : [{ ...call, result: "open" }, ...all]));
    setMe(
      me =>
        me && {
          ...me,
          cash: Math.max(0, Math.round((me.cash - call.amount) * 100) / 100),
          lunch: Math.max(0, me.lunch - call.amount),
        },
    );
    pullCalls.current();
    return { ...call, final: final.finally(again) }; // the list and the balance are right before anyone says it's in
  }

  /** Closes a call before its round ends. `entry`: the round's price to beat, if it has one yet, for the result card. */
  async function sell(p, least, saw) {
    const was = Object.values(rounds)
      .flatMap(r => [r, r.next])
      .find(r => r?.question === p.question);
    if (!was) throw new Error("Too late to close it. The result is almost in.");
    if (was.book !== p.book)
      throw new Error("This round started before lunch moved to its new order book. Let it play out.");
    // Anything else of yours in that round, waiting orders too, changes what a sale takes.
    const alone =
      !calls.some(x => x.id !== p.call && x.taker === p.taker && x.market === p.market && !x.sold) &&
      !Object.values(await getOrders()).some(o => o?.state === "open" && o.market === p.market);
    const c = await closeCall(p, was, least, alone),
      made = Math.round((c.sold.back - c.amount) * 100) / 100,
      less = saw && c.sold.back < saw * 0.99 ? `Paid ${money(c.sold.back)}, you saw ${money(saw)}` : undefined;
    if (was.openPrice)
      setResult({
        id: c.sold.time,
        tx: c.closeTx,
        open: c.open * 1000,
        close: c.sold.time,
        early: c.close * 1000,
        put: c.amount,
        amount: made,
        title: `${c.side} on Bitcoin, ${label(c.round)}`,
        entry: was.openPrice,
        ended: c.sold.btc,
        way: c.side === "Up" ? 1 : -1,
        note: less,
      });
    else
      toast.success({
        title: "Closed",
        sub: less ?? `${c.side} on Bitcoin, ${label(c.round)}`,
        amount: made,
        logo: ASSET_LOGO,
      });
    getMe()
      .then(setMe)
      .catch(() => {});
    await pullCalls.current();
  }

  // A limit order: waits on the book until somebody takes that price.
  async function order(round, side, amount, percent, account) {
    if (!round?.question) throw new Error("This round isn't open yet. Try again in a few seconds.");
    return placeOrder(round, side, amount, percent, account);
  }

  const mine = calls.map(asPosition);
  return {
    on: !!address,
    rounds,
    marks,
    positions: mine.filter(p => p.closedAt == null),
    closed: mine.filter(p => p.closedAt != null),
    place,
    sell,
    order,
    result,
    closeResult: () => setResult(null),
    /** The card of something you finished earlier, from a list. */
    showResult: async p => {
      if (p.xlm)
        return (
          p.from &&
          setResult({
            id: p.id,
            tx: p.tx,
            put: p.amt,
            amount: p.pnl,
            title: p.name,
            entry: p.from.price,
            ended: p.price,
            way: p.way,
            line: [
              [p.from.t, p.from.price],
              [p.closedAt, p.price],
            ],
            from: "$" + p.from.price.toFixed(5),
            to: "$" + p.price.toFixed(5),
            fromLabel: "Entry",
            toLabel: "Closed at",
          })
        );
      const c = calls.find(c => c.id === p.call);
      if (!c?.openPrice || !(c.sold || c.closePrice)) return;
      const path = roundOf(c, (cache.calls ?? (await getCalls().catch(() => null)))?.paths) ?? [
        [c.open, c.openPrice],
        [c.close, c.closePrice ?? c.sold.btc],
      ];
      setResult(
        c.sold
          ? {
              ...cardOf(
                [{ ...c, closePrice: c.sold.btc, result: "sold" }],
                [...path.filter(([s]) => s * 1000 < c.sold.time), [c.sold.time / 1000, c.sold.btc]],
              ),
              toLabel: "Closed at",
            }
          : cardOf([c], path),
      );
    },
  };
}
