// What Explore shows, worked out from what the engine already sends: open trades and recent moves on Zenex, and calls on lunch.
const DAY = 86_400_000;
const word = way => (way > 0 ? "Long" : "Short");
const over = c => c.result !== "open" && c.result !== "void",
  mineOf = c => c.agent ?? c.account;
/** How far the price has to go to liquidate a trade, in percent. */
export const awayOf = (o, price) => Math.abs(o.out / price - 1) * 100;

/** One market's posts: "perps" or "calls". */
export const inTab = (list, on) => list.filter(p => !!(p.call || p.calls) === (on === "calls"));

/** What people just did, newest first: { id, kind, t, who, agent, did, profit, pct }, with what to draw it from.
 *  live: a call that's running (call). group: people who did the same together (list: trades, or the posts it stands for if it has a call). open: a trade that's on (trade, and near when it's
 *  close to liquidation: how much of the way there it is, 0 to 1). end: a trade or a call that finished. run: someone's last calls (calls). */
export function postsOf({ market, calls = [] }, now = Date.now()) {
  const out = [],
    { open = [], recent = [], price, up = 0, down = 0 } = market ?? {},
    all = up + down || 1;
  const trade = o => ({
      who: o.who,
      way: o.way,
      size: o.size,
      boost: o.boost,
      entry: o.entry,
      from: o.since,
      exit: null,
      to: null,
      out: o.out,
      profit: o.profit,
    }),
    pct = o => (o.put > 0 ? (o.profit / o.put) * 100 : null);
  const close = o => awayOf(o, price) < 5,
    alone = new Set(open);
  // Two or more people who went the same way within half an hour are one post.
  for (const way of [1, -1]) {
    let set = [];
    const done = () => {
      if (new Set(set.map(o => o.who)).size > 1) {
        set.forEach(o => alone.delete(o));
        out.push({
          id: `group:${way}${set[0].since}`,
          kind: "group",
          t: set[0].since,
          way,
          did: `${set.length} traders went ${word(way)}`,
          list: set.toSorted((a, b) => b.size - a.size).map(trade),
          profit: set.reduce((s, o) => s + o.profit, 0),
          pct: null,
        });
      }
      set = [];
    };
    for (const o of open.filter(o => o.way === way && o.since && !close(o)).sort((a, b) => b.since - a.since)) {
      if (set.length && set.at(-1).since - o.since > 1_800_000) done();
      if (!set.some(x => x.who === o.who)) set.push(o);
    }
    done();
  }
  for (const o of alone) {
    const near = close(o);
    if (!near && o.size < 500) continue;
    const share = (o.way > 0 ? up : down) / all,
      flip = recent.some(
        e => e.who === o.who && e.kind === "close" && e.way === -o.way && Math.abs(o.since - e.t) < DAY / 2,
      );
    const did = near
      ? "On the edge"
      : !o.since
        ? `Still ${word(o.way)}`
        : share < 0.45
          ? "Bet against the crowd"
          : flip
            ? `Flipped to ${word(o.way)}`
            : `Went ${word(o.way)}`;
    out.push({
      id: `open:${o.who}${o.way}`,
      kind: "open",
      did,
      t: o.since ?? now - 2 * DAY,
      who: o.who,
      profit: o.profit,
      pct: pct(o),
      trade: trade(o),
      price,
      near: near ? Math.min(1, Math.max(0, (price - o.entry) / (o.out - o.entry))) : null,
    }); // no start: older than what we can see, so last
  }
  const told = new Set();
  for (const e of recent.toSorted((a, b) => b.t - a.t)) {
    if (e.profit === null || told.has(e.who) || (e.kind !== "wiped" && Math.abs(e.profit) < 5)) continue;
    told.add(e.who);
    out.push({
      id: `${e.kind}:${e.who}${e.t}`,
      kind: "end",
      did:
        e.kind === "wiped"
          ? "Got liquidated"
          : e.profit < 0
            ? "Closed at a loss"
            : e.kind === "less"
              ? "Took some profit"
              : "Took profit",
      t: e.t,
      who: e.who,
      profit: e.profit,
      pct: e.margin > 0 ? (e.profit / e.margin) * 100 : null,
      trade: {
        who: e.who,
        way: e.way,
        size: e.size,
        boost: e.margin > 0 ? e.size / e.margin : null,
        entry: e.from?.price ?? null,
        from: e.from?.t ?? null,
        exit: e.price,
        to: e.t,
        wiped: e.kind === "wiped",
      },
    });
  }
  const by = new Map(),
    sum = l => l.reduce((s, x) => s + x.profit, 0);
  for (const c of calls) by.set(mineOf(c), [...(by.get(mineOf(c)) ?? []), c]);
  let live = null;
  const ends = [];
  for (const [id, theirs] of by) {
    const done = theirs
        .filter(c => over(c) && now - c.close * 1000 < 2 * DAY)
        .sort((a, b) => (b.sold?.time ?? b.close * 1000) - (a.sold?.time ?? a.close * 1000)),
      base = c => ({
        t: c.sold?.time ?? c.close * 1000,
        who: c.account,
        agent: c.agent,
        name: c.name,
        face: c.face,
        rule: c.playbook ? { round: c.round, playbook: c.playbook } : null,
      });
    const on = theirs.find(c => c.result === "open" && now < c.close * 1000 + 60_000);
    if (on && !(live?.t > on.time))
      live = {
        ...base(on),
        id: "live:" + id,
        kind: "live",
        did: "Playing now",
        t: on.time,
        call: on,
        profit: 0,
        pct: null,
      };
    const last = done.slice(0, 10),
      lost = done.findIndex(c => c.profit <= 0),
      won = lost < 0 ? done.length : lost,
      big = done.toSorted((a, b) => Math.abs(b.profit) - Math.abs(a.profit))[0];
    if (big && Math.abs(big.profit) >= 20)
      ends.push({
        ...base(big),
        id: "call:" + big.id,
        kind: "end",
        did: big.sold ? `Closed ${big.side} early` : `${big.profit > 0 ? "Won" : "Lost"} on ${big.side}`,
        call: big,
        profit: big.profit,
        pct: (big.profit / big.amount) * 100,
      });
    if (won >= 3)
      out.push({
        ...base(done[0]),
        id: "run:" + id,
        kind: "run",
        did: `Won ${won} in a row`,
        calls: done.slice(0, Math.min(10, won)),
        profit: sum(done.slice(0, Math.min(10, won))),
        pct: null,
      });
    else if (last.length >= 5)
      out.push({
        ...base(done[0]),
        id: "run:" + id,
        kind: "run",
        did: `Won ${last.filter(c => c.profit > 0).length} of the last ${last.length}`,
        calls: last,
        profit: sum(last),
        pct: null,
      });
  }
  // Everyone who ended the same round on the same side is one post too.
  for (const same of Map.groupBy(ends, p => (p.call.sold ? p.id : p.call.open + p.call.round + p.call.side)).values()) {
    if (same.length < 2) {
      out.push(...same);
      continue;
    }
    const c = same[0].call;
    out.push({
      id: "same:" + c.open + c.round + c.side,
      kind: "group",
      t: c.close * 1000,
      call: c,
      did: `${same.length} players ${same[0].profit > 0 ? "won" : "lost"} on ${c.side}`,
      list: same.toSorted((a, b) => Math.abs(b.profit) - Math.abs(a.profit)),
      profit: sum(same),
      pct: null,
    });
  }
  // Someone playing right now is one post: the live one.
  return [
    ...(live ? [live] : []),
    ...out
      .filter(p => !(live && p.kind === "run" && (p.agent ?? p.who) === (live.agent ?? live.who)))
      .filter(p => p.near != null || now - p.t <= 2 * DAY)
      .sort((a, b) => b.t - a.t),
  ];
}

/** The part of the price a trade happened in, with a little of what came before, and exactly where it got in and out: [[ms, price]].
 *  bars: candles of any size, [ms, open, high, low, close], the finest first; the first set that reaches back far enough is used. */
export function linesOf({ from, to, entry, exit }, bars, price, now = Date.now()) {
  const end = to ?? now,
    start = from ?? end - DAY,
    span = Math.max(end - start, 3_600_000),
    left = start - span * 0.25,
    right = to ? Math.min(now, end + span * 0.1) : end;
  const set = bars.find(b => b?.length && b[0][0] <= left) ?? bars.findLast(b => b?.length) ?? [],
    pts = set.filter(b => b[0] >= left && b[0] < right).map(b => [b[0], b[4]]);
  if (from && entry && from >= left) pts.push([from, entry]);
  if (to && exit) pts.push([to, exit]);
  if (!to && price) pts.push([end, price]);
  return pts.sort((a, b) => a[0] - b[0]);
}

/** Everyone who finished something on a market, best first: { id, who, agent, face, perps, net, won, closed, path }. span: "today" or "board", the whole week. */
export const leadersOf = ({ market, week }, span, on) =>
  (on === "perps"
    ? (market?.[span] ?? []).map(b => ({ ...b, id: "x" + b.who, perps: true }))
    : (week?.[span] ?? []).map(b => ({ ...b, who: b.account }))
  )
    .filter(b => b.closed > 0)
    .sort((a, b) => b.net - a.net);
/** One lucky bet isn't a record. On Predictions only those with 5 behind them count, or 3, as soon as enough of them are ahead to fill the podium. */
export const proven = list =>
  [5, 3].map(n => list.filter(b => b.perps || b.closed >= n)).find(tried => tried.filter(b => b.net > 0).length >= 3) ??
  list;
