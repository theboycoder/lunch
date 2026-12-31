// lunch: XLM up or down with a boost, the way Zenex's market works. What a strategy would have done on real hourly prices,
// with Zenex's fees and wipe-outs. Where one hour could have gone either way, it counts the worse one.
import { halves } from './playbook.js';
import { once } from './spot.js';
import { statsOf } from './stats.js';

// Zenex's mainnet settings as the chain had them on 2026-12-24, for tests and for when they can't be read. The engine reads
// them fresh (zenex.js): they change, and their docs lag behind.
export const ZENEX = {
    trade: 0.0007, // of the size, to open and again to close: the higher of its two rates
    impact: 1e-7, // of the size, times the size: 0.02% at 2,000 USDC
    order: 0.01, // USDC to whoever fills an order, on top of what you put in
    borrow: 1, // of the size a year, what the dearer side pays to hold
    start: 0.05, // of the size has to be left behind it once the fee to get in is paid, or it never fills
    keep: 0.01, // below this much of the size, the position is closed for you
    penalty: 0.005, // and this much of the size is taken
    slip: 0.0003, // our guess at the gap between the price seen and the price filled
    most: 19,
    biggest: 2000 // 20x never fills: the fee to get in leaves too little behind it
};
const HOUR = 3600,
    YEAR = 8760,
    STEPS = 72,
    FOUND = 0.7;
const HOURS = 'https://api.exchange.coinbase.com/products/';
export const SIDES = ['trend', 'dip', 'break', 'up', 'down', 'paid'];
const WAITS = ['trend', 'dip', 'break']; // the ones that wait for a price to move
/** The simple ways lunch starts from on XLM. The app offers them, and the agents' AI is told how each one really did. */
export const WAYS = [
    {
        way: 'Bet XLM snaps back after a hard move',
        rule: { look: 6, move: 4.5, boost: 10, win: 3, stop: 1.5, hold: 24, side: 'dip' }
    },
    { way: 'Go with a big move', rule: { look: 24, move: 5, boost: 5, win: 8, stop: 4, hold: 48, side: 'trend' } },
    {
        way: 'Go with a new high or low for the week',
        rule: { look: 168, move: 0, boost: 5, win: 10, stop: 5, hold: 96, side: 'break' }
    },
    {
        way: 'Trade XLM the way Bitcoin just moved',
        rule: { look: 6, move: 2, boost: 3, win: 4, stop: 2, hold: 24, side: 'trend', watch: 'btc' }
    }
];
const cents = n => Math.round(n * 100) / 100;
/** Which side is paid to hold, and how much a day in percent of its size: { way, day }, way 0 when neither is. When there's more money on
 *  one side of XLM, Zenex has it pay the other. */
export function payOf(carry) {
    const way = carry?.up < 0 ? 1 : carry?.down < 0 ? -1 : 0;
    return { way, day: way ? cents(-(way > 0 ? carry.up : carry.down) * 2400) : 0 };
}
/** The same, once it's worth saying: a day of it covers the fees to get in and out. { way, day, hours: until it has }, or null. */
export function paidOf(z) {
    const { way, day } = payOf(z?.carry),
        fees = z ? (z.trade + z.slip) * 200 : 0;
    return way && day >= fees ? { way, day, hours: Math.ceil((fees / day) * 24) } : null;
}
/** Rates move with the money on each side and nobody keeps the old ones, so this rule has no past to be tried on. */
export const triable = rule => rule?.side !== 'paid';
const UNTRIED = "Zenex doesn't keep its old rates, so this one can't be tried on past prices.";
/** The widest stop that still fires before you're liquidated, in percent. */
export const lastStop = boost => Math.floor((1 - position({ way: 1, price: 1, margin: 10, boost }).out) * 900) / 10;

/** A strategy, checked: { side, look, move, boost, win, stop, hold, only, watch }. look and hold are hours, the rest percent. only: 'long' or 'short',
 *  to take just one way of a side that could go either way: buying dips without shorting jumps. watch: 'btc' waits for Bitcoin to move and
 *  then trades XLM. win and stop are always XLM's. */
export function readPerp(plan) {
    if (!plan || typeof plan !== 'object') return { error: 'send a strategy' };
    const {
        side,
        look = 6,
        move = plan.side === 'paid' ? 0.15 : 0,
        boost = 5,
        win = 4,
        stop = 2,
        hold = 24,
        only,
        watch
    } = plan;
    if (!SIDES.includes(side)) return { error: `side is one of ${SIDES.join(', ')}` };
    if (only !== undefined && !['long', 'short'].includes(only)) return { error: 'only is long or short' };
    if (![undefined, 'xlm', 'btc'].includes(watch)) return { error: 'watch is xlm or btc' };
    for (const [name, n, low, high] of [
        ['look', look, 1, 168],
        ['move', move, 0, 20],
        ['boost', boost, 1, ZENEX.most],
        ['win', win, 0.2, 50],
        ['stop', stop, 0.2, 50],
        ['hold', hold, 1, 336]
    ])
        if (typeof n !== 'number' || !(n >= low && n <= high)) return { error: `${name} is ${low} to ${high}` };
    return {
        rule: {
            side,
            look: side === 'paid' ? 1 : Math.round(look),
            move: side === 'paid' ? Math.max(0.05, move) : move,
            boost,
            win,
            stop: Math.min(stop, lastStop(boost)),
            hold: Math.round(hold),
            ...(only && side !== 'up' && side !== 'down' && { only }),
            ...(watch === 'btc' && WAITS.includes(side) && { watch })
        }
    };
}

/** The prices a rule goes long and short at during hour n, from the hours before it: { long, short }, null for a way it never goes.
 *  bars: the hours that have closed, oldest first, each with Bitcoin's same hour in btc. A rule that watches Bitcoin gets Bitcoin's prices. */
const seen = (rule, bar) => (rule.watch ? bar?.btc : bar);
function levels(rule, bars, n = bars.length) {
    if (n < rule.look || !seen(rule, bars[n - rule.look])) return null;
    let long, short;
    if (rule.side === 'break') {
        long = -Infinity;
        short = Infinity;
        for (let j = n - rule.look; j < n; j++) {
            const b = seen(rule, bars[j]);
            if (!b) return null;
            long = Math.max(long, b.h);
            short = Math.min(short, b.l);
        }
        long *= 1 + 1e-6;
        short *= 1 - 1e-6; // past it, not at it
    } else {
        const base = seen(rule, bars[n - rule.look]).c,
            far = Math.max(rule.move, 0.01) / 100;
        [long, short] =
            rule.side === 'trend' ? [base * (1 + far), base * (1 - far)] : [base * (1 - far), base * (1 + far)];
    }
    return { long: rule.only === 'short' ? null : long, short: rule.only === 'long' ? null : short };
}
const sideName = way => (way > 0 ? 'long' : 'short'),
    Named = side => (side === 'long' ? 'Long' : 'Short'); // the second is how people read it
const always = rule => (rule.side === 'up' ? 1 : rule.side === 'down' ? -1 : 0);
const rises = (rule, way) => way > 0 === (rule.side !== 'dip'); // the price has to come up to the level, or down to it
/** What it wants at this price, of what it watches: 1 for long, -1 for short, 0 to wait. */
export function wants(rule, bars, price, carry) {
    // carry: what each side pays, for a rule that goes by it
    if (rule.side === 'paid') {
        const { way, day } = payOf(carry);
        return way && day >= rule.move && (rule.only ?? sideName(way)) === sideName(way) ? way : 0;
    }
    const go = always(rule) ? null : levels(rule, bars);
    return (
        always(rule) ||
        ([1, -1].find(way => {
            const at = go && (way > 0 ? go.long : go.short);
            return at && (rises(rule, way) ? price >= at : price <= at);
        }) ??
            0)
    );
}

/** What an agent on its own rule does now: { do: 'open' or 'close', way }, or null to wait. It's asked every few seconds with the live
 *  price. after: the hour it last finished a trade in. It sits the rest of that one out, as on past prices, so one move can't cost it
 *  fees over and over. open: { way, since } when it's in a trade. btc: Bitcoin's price, for a rule that watches it. */
export function step(rule, bars, { now = Date.now(), price, btc, after = 0, open = null, carry } = {}) {
    if (open)
        return now - open.since >= rule.hold * HOUR * 1000 ||
            (rule.side === 'paid' &&
                carry &&
                !open.told &&
                payOf(carry).way !== open.way) /* it stopped being paid. One it was told to open stays */
            ? { do: 'close', way: open.way }
            : null;
    const hour = Math.floor(now / 1000 / HOUR) * HOUR;
    if (
        !(price > 0) ||
        hour <= after ||
        (!always(rule) && rule.side !== 'paid' && !(bars.at(-1)?.t >= hour - 2 * HOUR))
    )
        return null; // no price, or past prices too old to go by
    const at = rule.watch ? btc : price,
        way = at > 0 ? wants(rule, bars, at, carry) : 0;
    if (!way) return null;
    const saw = sawOf(rule, bars, at, way);
    return { do: 'open', way, ...(saw && { saw }) };
}
/** What set it off, for the line in its chat: "Bitcoin dropped 1.1% in an hour". null for one that waits for no price. */
function sawOf(rule, bars, at, way) {
    if (!WAITS.includes(rule.side)) return null;
    const it = rule.watch ? 'Bitcoin' : 'XLM',
        up = rises(rule, way);
    return rule.side === 'break'
        ? `${it} hit its ${up ? 'highest' : 'lowest'} in ${span(rule.look)}`
        : `${it} ${up ? 'jumped' : 'dropped'} ${pct(Math.round(Math.abs(at / seen(rule, bars.at(-rule.look)).c - 1) * 1000) / 10)} in ${span(rule.look)}`;
}
/** The one way a rule goes, as 'long' or 'short', or null when it goes both. */
export const wayOf = rule => rule?.only ?? (always(rule ?? {}) > 0 ? 'long' : always(rule ?? {}) < 0 ? 'short' : null);
/** "Open it", "short it now": told to be in an XLM trade right now, as 'long' or 'short', or null. side: the way to go when they don't say.
 *  An order is the whole message: with any other word in it ("my friend told me to open a long") the AI reads it. */
const ORDER = new Set(
    "ok okay yes yeah yep sure no now just pls please and then go bro man hey rn asap right away already immediately it one this a an the my new up in into on me for to xlm trade position open place enter get put start take make give do lets let's long short".split(
        ' '
    )
);
export function orderIn(text, side = null) {
    const t = text
        .toLowerCase()
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[^a-z0-9%.$'? ]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (
        /\?$|\b(don'?t|dont|not|never|stop|close|why|how|when|if|once|until|unless|is|are|was|did|what|should|shall|would|could|think|every|always|(?:the|my|this|that|no) open)\b/.test(
            t
        ) ||
        !t.split(/[ .]+/).every(word => !word || ORDER.has(word))
    )
        return null;
    const said = new Set(t.match(/\b(long|short)\b/g)),
        now = /\b(now|rn|asap|immediately|right away|already)\b/.test(t);
    if (said.size > 1) return null;
    if (said.size)
        return /\b(open|place|enter)\b/.test(t) ||
            (now && (/\b(go|get|put|start|take|make|give|do)\b/.test(t) || /^(just )?(long|short)\b/.test(t)))
            ? [...said][0]
            : null;
    return /(^|\b(and|then|just|yes|yeah|yep|ok|okay|sure|pls|please|no|now|go|to|bro|man) )(open|enter|place)( (it|one|now|up|rn|pls|please|a|the|trade|position|this|that|right|asap|bro|man|already|away))*[ .!]*$/.test(
        t
    )
        ? side
        : null;
}
/** What it's waiting for, in a few words. */
export function waiting(rule, bars, price, { now = Date.now(), after = 0, held = false, carry, btc } = {}) {
    if (held) return 'Waiting for your word';
    const hour = Math.floor(now / 1000 / HOUR) * HOUR,
        left = Math.ceil((hour + HOUR - now / 1000) / 60);
    if (hour <= after) return `Just closed one. Looks again in ${left} minute${left === 1 ? '' : 's'}`;
    if (always(rule)) return `Going ${rule.side === 'up' ? 'Long' : 'Short'}`;
    if (rule.side === 'paid') {
        const { way, day } = payOf(carry),
            go = wants(rule, bars, price, carry);
        return go
            ? `Going ${Named(sideName(go))}`
            : `Waiting for ${rule.only ? Named(rule.only) + 's' : 'a side'} to get paid ${pct(rule.move)} a day. ${way ? `${way > 0 ? 'Longs' : 'Shorts'} get ${pct(day)} now` : 'Nobody gets paid now'}`;
    }
    const go = levels(rule, bars),
        at = rule.watch ? btc : price;
    if (!go || bars.length <= rule.look || !(at > 0)) return 'Reading past prices';
    const way = wants(rule, bars, at);
    if (way) return `Going ${Named(sideName(way))}`;
    if (rule.side === 'break') {
        const usd = n => '$' + (rule.watch ? Math.round(n).toLocaleString('en-US') : n.toFixed(4)),
            over = go.long && `pass ${usd(go.long)}`,
            under = go.short && `drop under ${usd(go.short)}`;
        return `Waiting for ${rule.watch ? 'Bitcoin' : 'XLM'} to ${rule.only === 'long' ? over : rule.only === 'short' ? under : `${over} or ${under}`}`;
    }
    const moved = (at / seen(rule, bars.at(-rule.look)).c - 1) * 100;
    return `Waiting for ${waitsFor(rule)}. It's ${Math.abs(moved) < 0.05 ? '' : moved < 0 ? '-' : '+'}${Math.abs(moved).toFixed(1)}% now`;
}

/** "Close it", "get out now": told to get out of what's open. With a question mark anywhere, of any keyboard, it's asked and not told, and with a number it isn't all of it. */
export const closeIn = text =>
    !/[?\uFF1F\u061F\d]/.test(text) &&
    /^((ok|okay|yes|yeah|yep|just|pls|please|and|then|now|go|bro|man) )*(close|exit|sell|get out|cash out)( (it|now|the|my|your|this|that|of|trade|position|long|short|xlm|rn|asap|right|away|already|please|pls|bro|man))*$/.test(
        text
            .toLowerCase()
            .replace(/[^a-z ]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
    );
/** What it can't do with what's open, in words: close a part of it, or a side it isn't on. Null when nobody asked for that. */
export function cantClose(text, open) {
    const named = /\b(?:close|exit|sell|out of)\b (?:(?:out|of|the|my|your|this|that|open) )*(long|short)\b/i
        .exec(text)?.[1]
        .toLowerCase();
    if (
        /\b(?:close|sell|exit|cash out|take out|get out of)\b (?:(?:me|out|of|about|around|only|just|like|maybe|the|my|your|it|this|that|trade|position|by) )*(?:half|some|part|most|(?:an?|one|two|three) (?:half|quarters?|thirds?|part|bit|little|piece)|\$?(?!100 ?%|0[.,])\d+(?:[.,]\d+)?(?!\d|[.,]\d| ?(?:min|sec|hour|day|x\b|h\b|m\b|s\b)))|\btake (?:half|some|an? (?:half|quarter|third|bit)|\d+ ?%) (?:of (?:it|that) )?(?:off|out)\b|\bcut (?:it|this|that|the trade|my \w+) (?:in|by) (?:half|\d+ ?%)|\b(?:trim|scale out)\b|\breduce (?:it|this|that|the trade|my (?:trade|position|long|short))\b/i.test(
            text
        )
    )
        return 'I can only close all of it, not a part. Say "close it" and I do.';
    return named && !open.some(p => sideName(p.way) === named)
        ? `I'm ${Named(sideName(open[0].way))}, not ${Named(named)}. Say "close it" and I get out.`
        : null;
}
/** Small talk, whatever the AI made of it: "thanks, nice work today", "tell me about shorts", "my friend says it goes up". Anything that might be an order isn't. */
export const smallTalk = text =>
    /\b(thanks|thank you|thx|ty|nice|good (job|work)|well done|tell me|explain|about|says?|said|heard)\b/i.test(text) &&
    !/\b(open|enter|go|get|buy|sell|put|start|do|take|close|exit|out|stop|move|set|change|make|place|yes|yeah|ok|okay|now|bet|flip|switch|let'?s|lock|cut|send|dump|bail|use|add)\b/i.test(
        text
    );
/** Told NOT to do something about a trade: "don't close it", "I'd never go long here". */
export const notNow = text =>
    /\b(don'?t|do not|never|no need to|won'?t|(?:should|would|could|did)n'?t|not going to|rather not|instead of)\b[^,.;!?]{0,40}\b(clos(e|ing)|open(ing)?|long(ing)?|short(ing)?|sell(ing)?|buy(ing)?|exit|get out|enter|trade|trading|bet|move|touch)\b/i.test(
        text.replace(/[\u2018\u2019]/g, "'")
    );

/** Clearly told to do something: "get me out", "lock in some profit", "can you open a short?". A worry, a guess or a question isn't, so when an AI
 *  wants to trade on one of those it asks first. */
export function tells(text) {
    const t = text
            .toLowerCase()
            .replace(/[\u2018\u2019]/g, "'")
            .replace(/\s+/g, ' ')
            .trim(),
        does =
            'open|enter|close|exit|buy|sell|short|long|go|get|take|move|set|put|flip|switch|lock|cut|start|make|do|place|tighten|dump|bail';
    if (
        /\?\W*$/.test(t) &&
        !new RegExp(
            `^\\W*((ok|okay|yo|hey|so|and|please|pls|bro|man|now|just)\\W+)*(can|could|will|would) (you|u|ya)\\b`
        ).test(t)
    )
        return false;
    if (
        new RegExp(
            `\\b(${does})( (it|me|us|in|out|a|an|the|my|your|some|that|this|now|long|short|profits?|xlm|btc|bitcoin|half|all))+\\b`
        ).test(t)
    )
        return true;
    return (
        !/\b(think|feel|guess|maybe|might|probably|worried|scared|nervous|looks?|looking|seems?|hope|wonder|wish)\b/.test(
            t
        ) &&
        new RegExp(
            `\\b(${does}|yes|yeah|yep|ya|sure|ok|okay|stop|tp|sl|in|out|up|down|trade|trades|position|perps?|bet|call|raise|lower|trail|manage|reverse|use|add|now)\\b`
        ).test(t)
    );
}

/** What a rule that doesn't trade right away waits for: "a 4.5% drop in 6 hours", "Bitcoin to drop 1% in an hour". */
export const waitsFor = r =>
    r.side === 'paid'
        ? `${r.only ? Named(r.only) + 's' : 'a side'} to get paid ${pct(r.move)} a day`
        : r.watch && r.only && r.side !== 'break'
          ? `Bitcoin to ${moveOf(r)} ${pct(r.move)} in ${span(r.look)}`
          : r.side === 'break'
            ? `a new ${r.watch ? 'Bitcoin ' : ''}${r.only ? (r.only === 'long' ? 'high' : 'low') : 'high or low'} in ${span(r.look)}`
            : `a ${pct(r.move)} ${r.only ? moveOf(r) : r.watch ? 'Bitcoin move' : 'move'} in ${span(r.look)}`;
/** The prices a rule goes long and short at right now. null for a way it never goes; now: it opens whatever the price.
 *  hours: [ms, high, low, close], oldest first. For a rule that watches Bitcoin, hours and price are Bitcoin's. */
export function triggers(rule, hours, price, carry) {
    if (rule.side === 'paid') {
        const way = wants(rule, [], price, carry);
        return { now: !!way, long: way > 0 ? price : null, short: way < 0 ? price : null };
    }
    const way = always(rule),
        go = way
            ? null
            : levels(
                  { ...rule, watch: undefined },
                  hours.slice(-rule.look).map(([, h, l, c]) => ({ h, l, c }))
              );
    return way
        ? { now: true, long: way > 0 ? price : null, short: way < 0 ? price : null }
        : go && { now: false, ...go };
}

/** One position's numbers at a glance, for the ticket too: what it costs, and the price that wipes it out. */
export function position({ way, price, margin, boost, hours = 0 }, z = ZENEX) {
    const size = margin * boost,
        rate = z.trade + z.impact * size,
        entry = price * (1 + way * z.slip),
        yearly = z.carry ? (way > 0 ? z.carry.up : z.carry.down) * YEAR : z.borrow;
    const open = size * rate,
        held = margin - open,
        borrowed = (size * yearly * hours) / YEAR,
        owed = Math.max(0, borrowed);
    // What's left at a price once it's closed there.
    const left = at =>
        held + size * way * ((at * (1 - way * z.slip)) / entry - 1) - borrowed - size * rate - 2 * z.order;
    const out = entry * (1 + (way * (size * z.keep + size * rate + owed - held)) / size);
    return {
        size,
        entry,
        open,
        out: Math.max(0, out),
        left,
        hold: (size * yearly * 24) / YEAR,
        even: (entry * (1 + (way * (open + size * rate + borrowed + 2 * z.order)) / size)) / (1 - way * z.slip),
        wiped: Math.max(0, size * (z.keep - z.penalty)) - z.order
    };
}

/** The most leverage Zenex will fill for this much money. It falls as the money grows: bigger trades pay a bigger fee, and what's
 *  left has to cover `start` of the size. on: an open trade on that side this would be added to. */
export function mostBoost(margin, z = ZENEX, on = { size: 0, margin: 0 }) {
    for (let b = z.most; b > 1; b--) {
        const size = margin * b,
            left = margin - size * (z.trade + z.impact * size);
        if (left >= z.start * size && on.margin + left >= z.start * (on.size + size)) return b;
    }
    return 1;
}

/** An open trade after adding to it: Zenex keeps one trade a side, so the entry becomes the average of everything you bought.
 *  t: what's open, { way, size, entry, put, margin }. p: what's being added, from position(). put: what goes in now. */
export function added(t, p, put, z = ZENEX) {
    const size = t.size + p.size,
        entry = size / (t.size / t.entry + p.size / p.entry),
        held = t.margin + put - p.open;
    return {
        size,
        entry,
        put: t.put + put,
        boost: size / (t.put + put),
        out: Math.max(0, entry * (1 + (t.way * (size * (z.keep + z.trade + z.impact * size) - held)) / size))
    };
}

/** Where it gets in during hour i, the way it does live: when the price gets there, or at the open if it's there already. */
function entryIn(rule, bars, i) {
    const bar = bars[i],
        way = always(rule);
    if (way) return { way, at: bar.o };
    if (rule.watch) {
        // Bitcoin got there somewhere in the hour before. An hour doesn't say when, so it gets in as late as it could have: as this one opens.
        const go = levels(rule, bars, i - 1),
            b = bars[i - 1].btc,
            far = way => Math.abs((way > 0 ? go.long : go.short) - b.o);
        const hits =
            go && b
                ? [1, -1]
                      .filter(way => {
                          const at = way > 0 ? go.long : go.short;
                          return at && (rises(rule, way) ? b.h >= at : b.l <= at);
                      })
                      .sort((x, y) => far(x) - far(y))
                : [];
        return hits.length ? { way: hits[0], at: bar.o } : null;
    }
    const go = levels(rule, bars, i);
    if (!go) return null;
    let first = null;
    for (const way of [1, -1]) {
        const at = way > 0 ? go.long : go.short,
            up = rises(rule, way);
        if (!at) continue;
        const hit = (up ? bar.o >= at : bar.o <= at)
            ? { way, at: bar.o }
            : (up ? bar.h >= at : bar.l <= at)
              ? { way, at, midway: true }
              : null;
        if (hit && (!first || Math.abs(hit.at - bar.o) < Math.abs(first.at - bar.o))) first = hit; // it reaches the nearer one first
    }
    return first;
}

/** Plays it over the bars, one position at a time, `margin` USDC each. */
export function trades(rule, bars, margin = 10, z = ZENEX) {
    const done = [];
    for (let i = 1; i < bars.length; i++) {
        const into = entryIn(rule, bars, i);
        if (!into) continue;
        const { way, at } = into,
            start = i,
            first = position({ way, price: at, margin, boost: rule.boost }, z);
        const goal = first.entry * (1 + (way * rule.win) / 100),
            stop = first.entry * (1 - (way * rule.stop) / 100);
        let end = null;
        for (let j = start; j < bars.length && !end; j++) {
            const bar = bars[j],
                now = position({ way, price: at, margin, boost: rule.boost, hours: j - start + 1 }, z),
                early = j === start && into.midway && rises(rule, way) !== way > 0; // its best price may have come before it got in
            const worst = way > 0 ? bar.l : bar.h,
                best = early ? bar.c : way > 0 ? bar.h : bar.l,
                past = (a, b) => (a - b) * way <= 0; // a is at b or worse
            // Whichever is nearer on the losing side comes first: the stop, or being wiped out.
            const guard = (stop - now.out) * way > 0 ? stop : null;
            if (guard && past(worst, guard))
                end = { at: j, back: now.left(j > start && past(bar.o, guard) ? bar.o : guard), why: 'stop' }; // it opened past the stop: that's the price it got
            else if (past(worst, now.out)) end = { at: j, back: now.wiped, why: 'wiped' };
            else if ((best - goal) * way >= 0) end = { at: j, back: now.left(goal), why: 'win' };
            else if (j - start + 1 >= rule.hold) end = { at: j, back: now.left(bar.c), why: 'time' };
        }
        if (!end) break; // still open at the end of the prices: not counted
        // A gap can take all of it, never more: what you put in, and the fees to fill the orders.
        const profit = Math.max(end.back, -2 * z.order) - margin;
        done.push({ way, from: bars[start].t, to: bars[end.at].t + HOUR, why: end.why, profit });
        i = end.at + (rule.watch ? 1 : 0); // it sits out the rest of that hour, whatever Bitcoin did in it
    }
    return done;
}

function sums(list) {
    const won = list.filter(t => t.profit > 0),
        lost = list.filter(t => t.profit <= 0),
        avg = l => (l.length ? Math.abs(l.reduce((s, t) => s + t.profit, 0)) / l.length : 0);
    const w = avg(won),
        l = avg(lost);
    return {
        calls: list.length,
        settled: list.length,
        won: won.length,
        wiped: list.filter(t => t.why === 'wiped').length,
        needed: w + l > 0 && won.length ? Math.round(((list.length * l) / (w + l)) * 10) / 10 : null,
        profit: cents(list.reduce((s, t) => s + t.profit, 0))
    };
}

/** One strategy over all the bars: its running total as a line, and how it did before and after the cut. */
export function lineOf(rule, bars, margin, z) {
    const list = trades(rule, bars, margin, z),
        from = bars[0].t,
        span = bars.at(-1).t + HOUR - from,
        cut = from + span * FOUND,
        path = [];
    let sum = 0,
        k = 0;
    for (let s = 0; s < STEPS; s++) {
        const until = from + (span * s) / (STEPS - 1);
        while (k < list.length && list[k].to <= until) sum += list[k++].profit;
        path.push(cents(sum));
    }
    path[STEPS - 1] = sums(list).profit;
    return {
        playbook: rule,
        path,
        ...sums(list),
        ...halves(
            list.filter(t => t.to <= cut),
            list.filter(t => t.to > cut),
            sums
        ),
        last: list.at(-1) ?? null
    };
}

/** A strategy and small changes to it: more or less boost, a tighter or looser exit, a bigger move to start. */
export function versions(rule, most) {
    const out = new Map(),
        add = change => {
            const { rule: r } = readPerp({ ...rule, ...change });
            if (r) out.set(JSON.stringify(r), r);
        };
    for (const scale of [1, 2, 0.5])
        for (const boost of [rule.boost, 3, 10])
            for (const move of rule.move ? [rule.move, rule.move * 1.5] : [0])
                add({ boost, move, win: rule.win * scale, stop: rule.stop * scale });
    return [...out.values()].slice(0, most);
}

/** Many versions on the same prices, in the shape the chart reads. The best is picked on the first 70% of the time and
 *  judged on the rest. */
export function simulatePerps(rules, bars, { most = 36, margin = 10, z = ZENEX } = {}) {
    const seen = new Map();
    for (const rule of rules)
        for (const v of versions(rule, Math.ceil(most / rules.length))) seen.set(JSON.stringify(v), v);
    const lines = [...seen.values()].map(v => ({ ...lineOf(v, bars, margin, z), says: describePerp(v) }));
    const best = lines.reduce(
        (top, l, i) => (l.calls >= 10 && l.found > 0 && (top < 0 || l.found > lines[top].found) ? i : top),
        -1
    );
    const turn = bars[Math.floor(bars.length * FOUND)].o,
        moved = (a, b) => Math.round((b / a - 1) * 10_000) / 100;
    return {
        market: { found: moved(bars[0].o, turn), kept: moved(turn, bars.at(-1).c) },
        margin,
        from: bars[0].t,
        to: bars.at(-1).t + HOUR,
        cut: FOUND,
        best,
        up: lines.filter(l => l.profit > 0).length,
        held: lines.filter(l => l.kept > 0).length,
        lines
    };
}

const pct = n => `${Math.round(n * 100) / 100}%`;
export const span = h =>
    h % 24 === 0 && h > 24 ? `${h / 24} days` : h === 24 ? 'a day' : h === 1 ? 'an hour' : `${h} hours`;
/** Which move a one-way rule waits for. */
const moveOf = r => ((r.side === 'trend') === (r.only === 'long') ? 'jump' : 'drop');
/** A strategy in words, in the chart's parts. */
export function describePerp(r) {
    const b = r.watch ? 'Bitcoin ' : '',
        when = {
            trend: `Follows a ${pct(r.move)} ${b}move in ${span(r.look)}`,
            dip: b
                ? `Goes against a ${pct(r.move)} Bitcoin move in ${span(r.look)}`
                : `Bets a ${pct(r.move)} move in ${span(r.look)} turns back`,
            break: `Follows a new ${b}high or low in ${span(r.look)}`,
            up: 'Always Long',
            down: 'Always Short',
            paid: r.only ? `Goes ${Named(r.only)} while it gets paid` : 'Goes with the side that gets paid'
        }[r.side],
        one =
            r.only &&
            r.side !== 'paid' &&
            (r.side === 'break'
                ? `Goes ${Named(r.only)} on a new ${b}${r.only === 'long' ? 'high' : 'low'} in ${span(r.look)}`
                : `Goes ${Named(r.only)} after ${b ? `Bitcoin ${moveOf(r)}s ${pct(r.move)}` : `a ${pct(r.move)} ${moveOf(r)}`} in ${span(r.look)}`);
    return [
        { k: 'side', text: one || when },
        { k: 'boost', text: `${r.boost}x` },
        { k: 'win', text: `Takes profit at ${pct(r.win)}` },
        { k: 'stop', text: `Stops at -${pct(r.stop)}` },
        { k: 'hold', text: `Out after ${span(r.hold)}` }
    ];
}

/** Hourly prices from `from` (seconds) to now, oldest first: { t, o, h, l, c }. Coinbase gives 300 at a time. */
export async function hoursSince(from, have = [], gap = 350, market = 'XLM-USD') {
    const end = Math.floor(Date.now() / 1000 / HOUR) * HOUR,
        page = 300 * HOUR,
        start = have.length ? have.at(-1).t + HOUR : from,
        fresh = [];
    for (let to = end; to > start; to -= page) {
        const iso = s => new Date(s * 1000).toISOString();
        const response = await fetch(
            `${HOURS}${market}/candles?granularity=3600&start=${iso(Math.max(start, to - page))}&end=${iso(to - HOUR)}`,
            { headers: { 'User-Agent': 'api-check/1.0' }, signal: AbortSignal.timeout(8_000) }
        );
        if (!response.ok) throw new Error(`coinbase candles: ${response.status}`);
        fresh.push(...(await response.json()));
        await new Promise(done => setTimeout(done, gap));
    }
    const all = new Map([...have, ...fresh.map(([t, l, h, o, c]) => ({ t, o, h, l, c }))].map(b => [b.t, b]));
    return [...all.values()].filter(b => b.t >= from && b.t < end).sort((a, b) => a.t - b.t);
}

/** How often XLM fell or rose this far within a week, counted from every hour: down[k] is the share that went k tenths of a
 *  percent or further. */
export function swings(bars, hours = 168) {
    const n = bars.length - hours + 1,
        down = Array(501).fill(0),
        up = Array(501).fill(0),
        add = (list, far) => {
            list[Math.max(0, Math.min(500, Math.floor(far * 1000)))]++;
        };
    if (n < 1) return null;
    for (let i = 0; i < n; i++) {
        let low = Infinity,
            high = -Infinity;
        for (let j = i; j < i + hours; j++) {
            low = Math.min(low, bars[j].l);
            high = Math.max(high, bars[j].h);
        }
        add(down, 1 - low / bars[i].o);
        add(up, high / bars[i].o - 1);
    }
    const share = list => {
        let sum = 0;
        for (let k = 500; k >= 0; k--) {
            sum += list[k];
            list[k] = Math.round((sum / n) * 1e4) / 1e4;
        }
        return list;
    };
    return { days: Math.round(bars.length / 24), down: share(down), up: share(up) };
}

// The sizes Zenex's own chart comes in, and each one's seconds.
const CANDLES = 'https://api.zenex.trade/v1/prices/udf/history?symbol=XLMUSD',
    SIZES = {
        '1m': ['1', 60],
        '5m': ['5', 300],
        '15m': ['15', 900],
        '1h': ['60', 3600],
        '4h': ['240', 14_400],
        '1D': ['1D', 86_400]
    };
const FIVE = 'https://api.exchange.coinbase.com/products/XLM-USD/candles?granularity=300';
const fail = message => {
    throw Object.assign(new Error(message), { plain: true, status: 400 });
};

/** The XLM market behind lunch's API. zenex: the chain side (../zenex/zenex.js). price: reads XLM's price in dollars. */
export class Perps {
    #zenex;
    #price;
    #bars = [];
    #day = { t: 0, bars: [] };
    #ticks = [];
    #candles = new Map();
    #asked = 0;
    #tests = new Map();
    #swings = null;
    #hourAsked = 0;

    copies; // copy trading (../zenex/copy.js), when there's testnet USDC to give a copy
    btc = () => null; // Bitcoin's price right now, or null when it's too old to trade on. The engine sets it

    constructor({ zenex, price, copies = null }) {
        this.#zenex = zenex;
        this.#price = price;
        this.copies = copies;
        if (copies) {
            copies.hours = () => this.hours();
            copies.btc = () => this.btc();
        }
    }

    /** The hourly prices, with the hour that just closed. */
    async hours() {
        const last = this.#bars.at(-1);
        if (last && Date.now() / 1000 >= last.t + 2 * HOUR + 5 && Date.now() - this.#hourAsked > 20_000) {
            this.#hourAsked = Date.now();
            this.#bars = await hoursSince(this.#bars[0].t, this.#bars).catch(() => this.#bars);
            await this.#pair();
        }
        return this.#bars;
    }
    /** Bitcoin's same hour beside each of XLM's, for the rules that watch it. An hour Coinbase left out stood still. */
    async #pair() {
        const bars = this.#bars,
            first = bars.findIndex(b => !b.btc);
        if (first < 0) return;
        const got = await hoursSince(bars[first].t, [], 350, 'BTC-USD').catch(error => {
                console.error('btc hours:', error.message);
                return [];
            }),
            at = new Map(got.map(b => [b.t, b]));
        for (let i = first; i < bars.length; i++) {
            const c = bars[i - 1]?.btc?.c;
            bars[i].btc ??=
                at.get(bars[i].t) ??
                (c && bars[i].t < got.at(-1)?.t ? { t: bars[i].t, o: c, h: c, l: c, c } : undefined);
        }
    }

    /** Six months of hourly prices, read once and then hour by hour. */
    start(days = 180) {
        this.copies?.start();
        const read = async () => {
            this.#bars = await hoursSince(Math.floor(Date.now() / 1000 / HOUR) * HOUR - days * 86_400, this.#bars);
            this.#swings = swings(this.#bars);
            await this.#pair();
            this.#tests.clear();
        };
        const again = () => read().catch(error => console.error('xlm prices:', error.message));
        again();
        setInterval(again, 10 * 60_000).unref();
        // The live line: every second while someone watches, now and then when nobody does.
        const tick = () =>
            this.price()
                .catch(() => {})
                .finally(() => setTimeout(tick, Date.now() - this.#asked < 30_000 ? 1_000 : 15_000).unref());
        tick();
    }

    #next = once(async () => {
        const { price, bid, ask } = await this.#price();
        this.#ticks.push({ t: Date.now(), price, bid, ask });
        const old = this.#ticks.findIndex(k => k.t > Date.now() - 16 * 60_000);
        if (old > 60) this.#ticks.splice(0, old);
    });
    #today = once(async () => {
        const response = await fetch(FIVE, {
            headers: { 'User-Agent': 'api-check/1.0' },
            signal: AbortSignal.timeout(8_000)
        });
        if (response.ok)
            this.#day = {
                t: Date.now(),
                bars: (await response.json())
                    .map(([t, l, h, o, c]) => [t * 1000, o, h, l, c])
                    .filter(b => b[0] > Date.now() - 86_400_000)
                    .sort((a, b) => a[0] - b[0])
            };
    });

    /** { price, bid, ask }: what XLM goes for now, what you'd sell at and what you'd buy at. */
    async price() {
        const age = Date.now() - (this.#ticks.at(-1)?.t ?? 0);
        if (age > 900) {
            const next = this.#next().catch(error => {
                if (!this.#ticks.length) throw error;
            }); // no answer: the last one, with its own time, so the page can say it's old
            if (age > 3_000) await next; // a slow answer holds nobody up while the last price is still good
        }
        return this.#ticks.at(-1);
    }
    /** The price for a page that's watching, which keeps the live line fine. */
    async live() {
        this.#asked = Date.now();
        return { ...(await this.price()), btc: this.btc() };
    }

    /** What the page opens with: the price, the last minutes as a line, a day of 5 minute bars as
     *  [ms, open, high, low, close], how far XLM tends to go in a day, and the market's rules. */
    async look() {
        if (Date.now() - this.#day.t > 60_000) {
            const day = this.#today().catch(() => {});
            if (!this.#day.bars.length) await day;
        }
        const [now, rules] = await Promise.all([this.live(), this.#zenex.rules()]);
        return {
            ...now,
            rules: rules.test,
            live: this.#ticks.map(k => [k.t, k.price]),
            day: this.#day.bars,
            hours: this.#bars.slice(-168).map(b => [b.t * 1000, b.h, b.l, b.c]),
            btcHours: this.#bars
                .slice(-168)
                .filter(b => b.btc)
                .map(({ t, btc: b }) => [t * 1000, ...[b.h, b.l, b.c].map(Math.round)]),
            swings: this.#swings
        };
    }

    /** Zenex's own candles, the last 300 of one size, oldest first: [ms, open, high, low, close]. */
    async candles(every) {
        if (!Object.hasOwn(SIZES, every))
            throw Object.assign(new Error('Pick 1m, 5m, 15m, 1h, 4h or 1D'), { plain: true, status: 400 });
        const had = this.#candles.get(every),
            [name, seconds] = SIZES[every],
            to = Math.floor(Date.now() / 1000);
        if (had && Date.now() - had.t < 10_000) return had.bars;
        const d = await fetch(`${CANDLES}&resolution=${name}&from=${to - 300 * seconds}&to=${to}`, {
            headers: { 'User-Agent': 'api-check/1.0' },
            signal: AbortSignal.timeout(8_000)
        })
            .then(r => r.json())
            .catch(() => null);
        const bars =
            d?.s === 'ok'
                ? d.t.map((t, i) => [t * 1000, ...[d.o, d.h, d.l, d.c].map(k => Number(k[i]))])
                : await this.#spare(every).catch(() => null);
        if (!bars?.length) {
            if (had) return had.bars;
            throw Object.assign(new Error("Candles didn't load. Trying again."), { plain: true, status: 503 });
        }
        this.#candles.set(every, { t: Date.now(), bars });
        return bars;
    }

    /** The same candles from Coinbase, for when Zenex's don't answer. It has no 4 hour ones, so those are made from the hourly prices. */
    async #spare(every) {
        const seconds = SIZES[every][1];
        if (every === '4h') {
            const four = new Map();
            for (const b of (await this.hours()).slice(-1200)) {
                const t = Math.floor(b.t / seconds) * seconds,
                    had = four.get(t);
                four.set(
                    t,
                    had
                        ? [had[0], had[1], Math.max(had[2], b.h), Math.min(had[3], b.l), b.c]
                        : [t * 1000, b.o, b.h, b.l, b.c]
                );
            }
            return [...four.values()];
        }
        const response = await fetch(FIVE.replace('granularity=300', `granularity=${seconds}`), {
            headers: { 'User-Agent': 'api-check/1.0' },
            signal: AbortSignal.timeout(8_000)
        });
        return response.ok
            ? (await response.json()).map(([t, l, h, o, c]) => [t * 1000, o, h, l, c]).sort((a, b) => a[0] - b[0])
            : null;
    }

    traders() {
        return this.#zenex.traders();
    }
    feed() {
        return this.#zenex.feed();
    }

    async simulate({ strategies, margin = 10 } = {}) {
        if (!(margin >= 1 && margin <= 20)) fail('margin: 1 to 20');
        if (!Array.isArray(strategies) || strategies.length < 1 || strategies.length > 6) fail('strategies: 1 to 6');
        if (this.#bars.length < 500)
            throw Object.assign(new Error('Still reading past prices. Try again in a few seconds.'), {
                plain: true,
                status: 503
            });
        const rules = strategies.map(s => {
                const { rule, error } = readPerp(s);
                return error ? fail(error) : triable(rule) ? rule : fail(UNTRIED);
            }),
            key = JSON.stringify([margin, rules]);
        if (!this.#tests.has(key)) {
            if (this.#tests.size > 200) this.#tests.clear();
            this.#tests.set(
                key,
                simulatePerps(rules, this.#bars, {
                    margin,
                    z: { ...(await this.#zenex.rules()).main, carry: null, slip: ZENEX.slip }
                })
            ); // not this second's gap: it swings from nothing to all of a small edge
        }
        return this.#tests.get(key);
    }

    /** One strategy on the six months, for research: its line, both parts of the past, and what a trader would ask. */
    async tested(plan) {
        const bars = await this.hours(),
            { rule, error } = readPerp(plan);
        if (error) fail(error);
        if (!triable(rule)) fail(UNTRIED);
        if (bars.length < 500)
            throw Object.assign(new Error('Still reading past prices. Try again in a few seconds.'), {
                plain: true,
                status: 503
            });
        const z = { ...(await this.#zenex.rules()).main, carry: null, slip: ZENEX.slip },
            { playbook, last, ...line } = lineOf(rule, bars, 10, z);
        return {
            ...line,
            says: describePerp(rule)
                .map(s => s.text)
                .join(', '),
            stake: 10,
            days: Math.round(bars.length / 24),
            stats: statsOf(
                trades(rule, bars, 10, z).map(t => t.profit),
                10,
                bars.length / 8766
            )
        };
    }
    /** What it made on trades opened after `ms`. */
    async since(plan, ms) {
        const bars = await this.hours(),
            { rule } = readPerp(plan),
            at = bars.findIndex(b => b.t * 1000 >= ms);
        if (at < 0) return { calls: 0, won: 0, profit: 0 };
        const { calls, won, profit } = sums(
            trades(rule, bars.slice(Math.max(0, at - 170)), 10, {
                ...(await this.#zenex.rules()).main,
                carry: null,
                slip: ZENEX.slip
            }).filter(t => t.from * 1000 >= ms)
        );
        return { calls, won, profit };
    }

    /** What an agent's AI is told about XLM: the price, how far it has moved and usually does, how each simple way did on past prices
     *  at $10 a trade after fees, and who's up this week. rule: one to test too. null while prices are still being read. */
    async facts(rule = null) {
        if (!triable(rule)) rule = null;
        const bars = await this.hours(),
            price = this.#ticks.at(-1)?.price ?? bars.at(-1)?.c;
        if (bars.length < 500 || !price) return null;
        const two2 = x => Math.round(x * 100) / 100,
            pct2 = x => two2(x * 100),
            moved = h => pct2(price / bars.at(-h).o - 1),
            daily = Array.from({ length: 90 }, (_, i) =>
                Math.log(bars.at(-1 - 24 * i)?.c / bars.at(-25 - 24 * i)?.c)
            ).filter(Number.isFinite),
            sigma = Math.sqrt(daily.reduce((a, b) => a + b * b, 0) / daily.length),
            { main: z, test } = await this.#zenex.rules(),
            sure = r =>
                statsOf(
                    trades(r, bars, 10, { ...z, carry: null, slip: ZENEX.slip }).map(t => t.profit),
                    10,
                    bars.length / 8760
                ),
            days = Array.from({ length: 90 }, (_, i) =>
                Math.abs(bars.at(-1 - 24 * i)?.c / bars.at(-25 - 24 * i)?.c - 1)
            )
                .filter(Number.isFinite)
                .sort((a, b) => a - b),
            week = bars.slice(-168);
        const weeks = bars.length / 168,
            did = l => ({
                madeDollars: l.profit,
                trades: l.calls,
                tradesAWeek: Math.round((l.calls / weeks) * 10) / 10,
                won: l.won,
                winRatePct: pct2(l.won / l.calls || 0),
                breakEvenWinRatePct: pct2(l.needed / l.calls || 0),
                madeDollarsInTheLatest2Months: l.kept
            }),
            ways = [
                ...WAYS,
                { way: 'Always long', rule: { side: 'up', look: 1, move: 0, boost: 3, win: 6, stop: 3, hold: 48 } },
                { way: 'Always short', rule: { side: 'down', look: 1, move: 0, boost: 3, win: 6, stop: 3, hold: 48 } }
            ],
            [all, own, traders] = await Promise.all([
                this.simulate({ strategies: ways.map(w => w.rule) }),
                rule && this.simulate({ strategies: [rule] }).catch(() => null),
                Promise.race([this.traders().catch(() => null), new Promise(r => setTimeout(r, 2500, null))])
            ]);
        // The best of the ones that wait for something, at a leverage a first timer can live with. Picked on the older months, like the picture does.
        const mild = all.lines.filter(
                l => l.playbook.boost <= 5 && l.calls >= 10 && !['up', 'down'].includes(l.playbook.side)
            ),
            top = mild.reduce((b, l) => (l.found > b.found ? l : b), mild[0] ?? all.lines[0]),
            base = ways.map(w => {
                const l = all.lines.find(l => JSON.stringify(l.playbook) === JSON.stringify(readPerp(w.rule).rule));
                return { way: w.way, rule: w.rule, ...(l && did(l)) };
            });
        return {
            price,
            movedPct: { '1h': moved(1), '6h': moved(6), '24h': moved(24), '7d': moved(168) },
            usualDayMovePct: pct2(days[days.length >> 1]),
            weekHigh: Math.max(...week.map(b => b.h)),
            weekLow: Math.min(...week.map(b => b.l)),
            bitcoinForRulesThatWatchIt: this.#bitcoin(bars),
            testedOnTheLast6MonthsAt10DollarsATradeAfterFees: base,
            bestVersionFound: { rule: top.playbook, ...did(top), ...sure(top.playbook) },
            ...(own && {
                currentRuleOnTheLast6MonthsAt10DollarsATrade: { ...did(own.lines[0]), ...sure(readPerp(rule).rule) }
            }),
            howTested:
                'Hourly prices from Coinbase, Zenex fees and liquidations included. Settings were picked on the older 70% of the time; the latest 2 months are out of sample.',
            costs: {
                openFeePctOfSize: two2(z.trade * 100),
                closeFeePctOfSize: two2(z.trade * 100),
                extraFeePctPer1000DollarsOfSize: two2(z.impact * 1e5),
                orderFeeDollars: z.order,
                assumedSlippagePct: z.slip * 100,
                borrowPctOfSizeADay: Object.fromEntries(
                    [
                        ['long', 'up'],
                        ['short', 'down']
                    ].map(([k, s]) => [k, pct2(test.carry ? test.carry[s] * 24 : test.borrow / 365)])
                )
            },
            breakEvenWinRateOfAnyPlan: `(stop + ${two2(z.trade * 200 + z.slip * 200)}) / (win + stop), with stop and win in percent of the price`,
            dailyVolatilityPct: pct2(sigma),
            liquidation: Object.fromEntries(
                [2, 3, 5, 10, 19].map(b => {
                    const p = position({ way: 1, price, margin: 10, boost: b }, z),
                        away = 1 - p.out / price;
                    return [`${b}x`, { pctAway: pct2(away), daysOfTypicalMoves: Math.round((away / sigma) * 10) / 10 }];
                })
            ),
            paidToHoldNow: (p =>
                p
                    ? {
                          side: sideName(p.way),
                          pctOfTheTradesSizeADay: p.day,
                          hoursUntilItCoversTheFees: p.hours,
                          why: `more money is ${p.way > 0 ? 'short' : 'long'}, so that side pays`,
                          risk: 'a day of XLM moving usually costs or makes several times more than a day of this'
                      }
                    : 'no side is paid enough to cover the fees')(paidOf(test)),
            otherSideOfTheTrade: 'the pool of USDC on Zenex that its lenders put in',
            topTradersThisWeek: (traders?.board ?? [])
                .slice(0, 3)
                .map(({ who, net, won, closed }) => ({ who: who.slice(0, 4), madeUsd: net, won, of: closed }))
        };
    }

    /** How Bitcoin moves, for a rule that watches it: how far it has gone, and how often it moves that far within an hour. */
    #bitcoin(bars) {
        const btc = bars.map(b => b.btc).filter(Boolean),
            price = this.btc() ?? btc.at(-1)?.c;
        if (btc.length < 500) return null;
        const moved = h => Math.round((price / btc.at(-h).o - 1) * 10_000) / 100,
            often = far =>
                Math.round(
                    (btc.filter((b, i) => i && Math.max(b.h / btc[i - 1].c - 1, 1 - b.l / btc[i - 1].c) >= far / 100)
                        .length /
                        (btc.length / 168)) *
                        10
                ) / 10;
        return {
            price: Math.round(price),
            movedPct: { '1h': moved(1), '6h': moved(6), '24h': moved(24), '7d': moved(168) },
            hoursAWeekItMovesThatFar: Object.fromEntries([0.5, 1, 1.5, 2].map(p => [`${p}%`, often(p)]))
        };
    }

    mine(address) {
        return this.#zenex.mine(address);
    }
    /** What someone finished in the last week, newest first: their own trades, and their agents' with whose each was. */
    async past(address) {
        const [own, theirs] = await Promise.all([this.#zenex.past(address), this.copies?.past(address) ?? []]);
        return [...own, ...theirs].sort((a, b) => b.t - a.t);
    }

    /** A transaction for your wallet to sign: open or close. */
    async make(address, { do: what, way, margin, boost, amount, id, stop, win, at } = {}) {
        if (what === 'collect') return this.#zenex.collect(address);
        if (what === 'cancel') {
            if (!Number.isInteger(id)) fail('which order?');
            return this.#zenex.cancel(address, id);
        }
        if (way !== 1 && way !== -1) fail('way is 1 for up or -1 for down');
        if (what === 'close') return this.#zenex.close(address, way);
        const [{ test }, { price }] = await Promise.all([this.#zenex.rules(), this.price()]);
        for (const [name, at, side] of [
            ['stop', stop, -way],
            ['win', win, way]
        ])
            if (
                at != null &&
                !(typeof at === 'number' && at > price * 0.2 && at < price * 5 && (at - price) * side > 0)
            )
                fail(
                    name === 'stop'
                        ? "The stop has to be where you're losing"
                        : "Take profit has to be where you're winning"
                );
        if (what === 'guard') return this.#zenex.guard(address, { way, stop, win });
        if (what !== 'open') fail('do is open, guard, close or cancel');
        if (!(margin >= test.least && margin <= test.biggest)) fail(`put in at least $${test.least}`);
        if (!(boost >= 1 && boost <= test.most)) fail(`boost is 1 to ${test.most}`);
        if (boost > mostBoost(margin, test)) fail(`$${margin} can use up to ${mostBoost(margin, test)}x`);
        if (margin * boost > test.biggest)
            fail(`The biggest trade is $${test.biggest.toLocaleString('en-US')}. Put in less, or use less leverage`);
        // A limit: it gets in once the price is as good as `at`, so it's below the price for a long and above it for a short.
        if (at != null) {
            if (!(typeof at === 'number' && at > price * 0.2 && at < price * 5 && (price - at) * way > 0))
                fail(`Your price has to be ${way > 0 ? 'under' : 'over'} the price now`);
            if (stop != null || win != null) fail('Set take profit and stop loss once it opens');
            if ((await this.#zenex.mine(address)).waiting.filter(w => w.at).length >= 5)
                fail('You have 5 limits waiting. Cancel one first');
        }
        const { out } = position({ way, price: at ?? price, margin, boost }, test);
        if (stop && (stop - out) * way <= 0) fail('That stop is past your liquidation price');
        if (margin * boost > test.room[way > 0 ? 'up' : 'down'])
            fail(
                `There's only room for $${Math.floor(test.room[way > 0 ? 'up' : 'down'])} more ${way > 0 ? 'Long' : 'Short'}`
            );
        return this.#zenex.open(address, { way, margin, boost, stop, win, at });
    }

    async send(address, { xdr } = {}) {
        const done = await this.#zenex.send(address, String(xdr ?? ''));
        return done.ok ? done : fail(done.error);
    }
}
