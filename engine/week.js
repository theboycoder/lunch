const DAY = 86_400_000,
    cents = n => Math.round(n * 100) / 100;
/** The last 7 days of any market, from its trades: [{ t, who, size, profit }], profit null until one is closed.
 *  days: money traded in each 24 hours, oldest first. ahead: how many of the people who closed something came out up. */
export function weekOf(trades, now = Date.now()) {
    const rows = trades.filter(r => r.t > now - 7 * DAY && r.t <= now),
        closed = rows.filter(r => r.profit !== null),
        made = new Map(),
        days = Array(7).fill(0);
    for (const r of rows) days[6 - Math.min(6, Math.floor((now - r.t) / DAY))] += r.size;
    for (const r of closed) made.set(r.who, (made.get(r.who) ?? 0) + r.profit);
    const sorted = closed.toSorted((a, b) => b.profit - a.profit),
        top = sorted[0],
        low = sorted.at(-1);
    return {
        people: new Set(rows.map(r => r.who)).size,
        trades: rows.length,
        traded: cents(days.reduce((a, b) => a + b, 0)),
        days: days.map(cents),
        ahead: [...made.values()].filter(n => n > 0).length,
        closed: made.size,
        best: top?.profit > 0 ? { who: top.who, profit: top.profit } : null,
        worst: low?.profit < 0 ? { who: low.who, profit: low.profit } : null
    };
}
/** The same week, person by person, best first: what they made, how many trades they won, and the running total to draw.
 *  Counted the way recordOf counts, so a person's profile never says something else. days: how far back, 7 or 1. */
export function boardOf(trades, now = Date.now(), days = 7) {
    const week = trades.filter(r => r.t > now - days * DAY && r.t <= now).toSorted((a, b) => a.t - b.t);
    return [...new Set(week.filter(r => r.profit !== null).map(r => r.who))]
        .map(who => {
            const { net, closed, won, most } = recordOf(who, week);
            let sum = 0;
            return {
                who,
                net,
                closed,
                won,
                most,
                path: [
                    0,
                    ...week.filter(r => r.who === who && r.profit !== null).map(r => (sum = cents(sum + r.profit)))
                ].slice(-60)
            };
        })
        .sort((a, b) => b.net - a.net);
}
/** Takes what it cost to get in off what each close made. events: oldest first, { who, way, kind, size, fee, made }, made null
 *  until something is closed. A trade from before the first event is charged what getting out cost: the two are close. */
export function afterFees(events) {
    const held = new Map();
    return events.map(e => {
        const key = e.who + e.way,
            had = held.get(key) ?? { size: 0, fee: 0 };
        if (e.made === null) {
            held.set(key, { size: had.size + e.size, fee: had.fee + e.fee });
            return { ...e, profit: null };
        }
        const part = e.kind === 'less' && had.size > 0 ? Math.min(1, e.size / had.size) : 1,
            fee = had.size > 0 ? had.fee * part : e.fee;
        held.set(key, { size: had.size * (1 - part), fee: had.fee * (1 - part) });
        return { ...e, profit: cents(e.made - fee) };
    });
}
/** What someone has already taken off trades that are still open, one sum for each: closing part of one is money made. */
export function bankedOf(who, events) {
    const sum = {};
    for (const e of events)
        if (e.who === who && e.profit !== null) {
            if (e.kind === 'less') sum[e.way] = (sum[e.way] ?? 0) + e.profit;
            else delete sum[e.way];
        }
    return Object.values(sum).map(cents);
}
/** A record with those added: each open trade counts once, won if what came off it is up. */
export function withBanked(r, banked) {
    const all = [...(r.last ?? []), ...banked];
    return !banked.length
        ? r
        : {
              ...r,
              closed: r.closed + banked.length,
              won: r.won + banked.filter(n => n > 0).length,
              net: cents(r.net + banked.reduce((a, b) => a + b, 0)),
              worst: Math.min(r.worst, ...banked),
              best: Math.max(r.best, ...banked),
              last: all.slice(-60)
          };
}
/** One trader's trades from the same events: how they've done this week, when there's nothing longer to go by. */
export function recordOf(who, events) {
    const mine = events.filter(e => e.who === who),
        at = {},
        holds = [],
        nets = [];
    let most = 0,
        sum = {},
        put = {};
    for (const e of mine) {
        if (e.profit === null) {
            at[e.way] ??= e.t;
            put[e.way] = (put[e.way] ?? 0) + e.margin;
            most = Math.max(most, put[e.way]);
            continue;
        }
        sum[e.way] = (sum[e.way] ?? 0) + e.profit;
        if (e.kind === 'less') continue;
        nets.push(cents(sum[e.way]));
        if (at[e.way]) holds.push((e.t - at[e.way]) / 1000);
        most = Math.max(most, e.margin ?? 0);
        delete at[e.way];
        delete sum[e.way];
        delete put[e.way];
    }
    nets.push(...bankedOf(who, mine));
    holds.sort((a, b) => a - b);
    return !nets.length
        ? { closed: 0 }
        : {
              closed: nets.length,
              won: nets.filter(n => n > 0).length,
              net: cents(nets.reduce((a, b) => a + b, 0)),
              worst: Math.min(...nets),
              best: Math.max(...nets),
              wiped: mine.filter(e => e.kind === 'wiped').length,
              days: 7,
              hold: holds[Math.floor(holds.length / 2)] ?? 86_400,
              most,
              last: nets.slice(-60)
          };
}

/** How someone trades, from the same events: how much of it is long (0 to 1), and their usual size and leverage. Null without a trade. */
export function styleOf(who, events) {
    const ins = events.filter(e => e.who === who && (e.kind === 'open' || e.kind === 'more') && e.margin > 0),
        sum = f => ins.reduce((a, e) => a + f(e), 0),
        size = sum(e => e.size);
    return !ins.length
        ? null
        : {
              long: sum(e => (e.way > 0 ? e.size : 0)) / size,
              size: size / ins.length,
              boost: size / sum(e => e.margin)
          };
}

/** Each time someone bought into what they have open on a side now, oldest first. Their average entry comes from these. */
export function buysOf(who, way, events) {
    const mine = events.filter(e => e.who === who && e.way === way),
        from = mine.findLastIndex(e => e.kind === 'close' || e.kind === 'wiped');
    return mine
        .slice(from + 1)
        .filter(e => e.kind === 'open' || e.kind === 'more')
        .map(({ t, price, size, margin, fee }) => ({ t, price, size, margin, fee }));
}

/** Where a trade that was closed got in: when, and the average price of what was bought. Null when it opened before these events. */
export function inOf(e, events) {
    const buys = buysOf(e.who, e.way, events.slice(0, events.indexOf(e))),
        size = buys.reduce((a, b) => a + b.size, 0);
    return size > 0 ? { t: buys[0].t, price: size / buys.reduce((a, b) => a + b.size / b.price, 0) } : null;
}

/** A player's or an agent's calls, as the same record a trader has, so all three are shown the same way.
 *  calls: { time, result, profit, amount, side, round }. A call closed early counts, one that was called off doesn't. */
export function callsRecord(calls, now = Date.now()) {
    const done = calls.filter(c => ['won', 'lost', 'sold'].includes(c.result)).toSorted((a, b) => a.time - b.time),
        nets = done.map(c => c.profit);
    const put = calls.filter(c => c.amount > 0),
        sum = list => list.reduce((a, c) => a + c.amount, 0),
        count = {};
    for (const c of put) count[c.round] = (count[c.round] ?? 0) + 1;
    return {
        closed: nets.length,
        round: Object.keys(count).sort((a, b) => count[b] - count[a])[0] ?? null,
        style: put.length
            ? { long: sum(put.filter(c => c.side === 'Up')) / sum(put), size: sum(put) / put.length }
            : null,
        ...(nets.length && {
            won: nets.filter(n => n > 0).length,
            net: cents(nets.reduce((a, b) => a + b, 0)),
            worst: Math.min(...nets),
            best: Math.max(...nets),
            days: Math.max(1, Math.ceil((now - Math.min(...calls.map(c => c.time))) / DAY)),
            last: nets.slice(-60)
        })
    };
}
