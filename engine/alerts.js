// "Tell me when XLM drops 5%." One price to wait for, told once.
import { span } from './perps.js';

const COINS = { xlm: 'XLM', btc: 'Bitcoin' },
    LIVE = 10,
    DAY = 86_400_000,
    KEEP = 30 * DAY,
    SHOWN = 3 * DAY; // how many at once, how long one waits, and how long one that went off is listed
const refuse = message => {
    throw Object.assign(new Error(message), { status: 400, writer: true });
};
const usd = (coin, n) => '$' + (coin === 'btc' ? Math.round(n).toLocaleString('en-US') : +n.toFixed(5)),
    trim = n => +n.toFixed(2);

const ASKS =
    /\b(?:tell|alert|notify|ping|warn|text|message|remind|buzz) me\b.*\b(?:when|whenever|if|once|at)\b|\blet me know\b.*\b(?:when|if|once)\b|\balert\b.*\b(?:when|if|once|at|for)\b/;
const OTHER =
    /\b(?:buy|sell|long|short|open|close|bet|call|trade|trades|start|stop|you|your|agents?|and|or|did|has|have|was|were|dropped|fell|rose|jumped|yesterday|today|ago|usually|often|how|why|what|min|mins|minutes?)\b/; // more than an alert, or a question
const DOWN = /\b(?:drops?|falls?|dips?|down|crash(?:es)?|dumps?|tanks?|loses?)\b/,
    UP = /\b(?:jumps?|rises?|up|pumps?|spikes?|gains?|climbs?)\b/;
const PRICE =
    /(?:\$ ?|\b(?:hits?|reach(?:es)?|to|at|above|over|below|under|past|pass(?:es)?|cross(?:es)?|touch(?:es)?) (?:\$ ?)?)(\d[\d,]*(?:\.\d+)?|\.\d+) ?(k|cents?)?\b(?! ?(?:%|percent|x|am|pm|hours?|days?)\b)/;
/** Reads one out of a message: { coin, price } or { coin, way: 'up' | 'down' | 'both', pct, hours }, or null when it isn't one, or is more than one. coin: the one this chat is about, when they don't say. */
export function hearAlert(text, coin = null) {
    const t = String(text)
        .toLowerCase()
        .replace(/[‘’]/g, "'")
        .replace(/^\W*(?:(?:hey|yo|ok|okay|pls|please|just|can|could|will|would|you|u)\W+)+/, '')
        .replace(/ up or down\b| either way\b/, ' moves');
    if (!ASKS.test(t) || OTHER.test(t)) return null;
    const said = Object.entries({ xlm: /\b(?:xlm|stellar|lumens?)\b/, btc: /\b(?:btc|bitcoin)\b/ })
        .filter(([, re]) => re.test(t))
        .map(([c]) => c);
    if (said.length > 1) return null;
    const pcts = [...t.matchAll(/(\d+(?:\.\d+)?) ?(?:%|percent\b)/g)].map(m => Number(m[1])),
        time = t.match(/\b(?:in|within|over)(?: (?:the|a|an|one))?(?: last| past)? ?(\d+)? ?(hour|day|week)s?\b/),
        at = !pcts.length && t.match(PRICE),
        down = DOWN.test(t),
        up = UP.test(t);
    if (at)
        return time
            ? null
            : readAlert({
                  coin: said[0] ?? coin,
                  price: Number(at[1].replaceAll(',', '')) * (at[2] === 'k' ? 1000 : at[2] ? 0.01 : 1)
              });
    return pcts.length === 1 && (down !== up || /\b(?:moves?|swings?|changes?)\b/.test(t))
        ? readAlert({
              coin: said[0] ?? coin,
              way: down === up ? 'both' : down ? 'down' : 'up',
              pct: pcts[0],
              hours: time ? Number(time[1] ?? 1) * { hour: 1, day: 24, week: 168 }[time[2]] : 0
          })
        : null;
}
/** One from anywhere, checked, or null. */
export function readAlert({ coin, price, way, pct, hours } = {}) {
    if (!Object.hasOwn(COINS, coin ?? '')) return null;
    if (price > 0 && Number.isFinite(price)) return { coin, price };
    return ['up', 'down', 'both'].includes(way) && pct >= 0.1 && pct <= 90
        ? { coin, way, pct: trim(pct), ...(hours >= 1 && { hours: Math.min(168, Math.round(hours)) }) }
        : null;
}

// What a move is counted from: the price as it was asked for, or the one so many hours ago.
const baseOf = (a, bars) => {
    const bar = a.hours && bars.at(-a.hours);
    return a.hours ? (a.coin === 'btc' ? bar?.btc : bar)?.c : a.from;
};
/** Whether it got there: 'up', 'down' or null. */
function hitOf(a, now, bars) {
    const base = a.price ? 1 : baseOf(a, bars);
    if (!base) return null;
    return a.way !== 'down' && now >= (a.price ?? base * (1 + a.pct / 100))
        ? 'up'
        : a.way !== 'up' && now <= (a.price ?? base * (1 - a.pct / 100))
          ? 'down'
          : null;
}
/** In a few words, before and after: "XLM drops 5% in a day", "XLM dropped 5% in a day". */
const wordsOf = (a, hit) =>
    `${COINS[a.coin]} ${a.price ? `${hit ? 'is ' : ''}${a.way === 'up' ? 'over' : 'under'} ${usd(a.coin, a.price)}` : `${hit ? { up: 'rose', down: 'dropped' }[hit] : { up: 'rises', down: 'drops', both: 'moves' }[a.way]} ${a.pct}%${a.hours ? ` in ${span(a.hours)}` : ''}`}`;
const levels = a =>
    [a.way !== 'up' && a.from * (1 - a.pct / 100), a.way !== 'down' && a.from * (1 + a.pct / 100)]
        .filter(Boolean)
        .map(n => usd(a.coin, n))
        .join(' or ');

/** store: where they're kept. price(coin): what it goes for, or null when that isn't fresh. bars(): the hourly prices. tell(owner, note): sends it to their devices. */
export class Alerts {
    #store;
    #price;
    #bars;
    #tell;
    #kept = null;
    #looking = false;
    constructor({ store, price, bars, tell }) {
        this.#store = store;
        this.#price = price;
        this.#bars = bars;
        this.#tell = tell;
    }

    #all() {
        return (this.#kept ??= this.#store
            .all('alerts')
            .then(all => new Map(Object.entries(all ?? {}).filter(([, a]) => a))));
    }
    async #drop(id) {
        (await this.#all()).delete(id);
        await this.#store.set('alerts', id, null);
    }

    /** Sets one. Its id, and what to answer. Refuses in words when it can't. */
    async add(owner, want) {
        const all = await this.#all(),
            now = await this.#price(want.coin);
        if (!now) refuse("I can't see the price right now. Try again in a minute.");
        const { price } = want,
            name = COINS[want.coin],
            goes = `It's ${usd(want.coin, now)} now.`;
        if (price && (price < now / 5 || price > now * 5))
            refuse(`${name} at ${usd(want.coin, price)} is a long way off. ${goes}`);
        const a = { ...want, ...(price && { way: price > now ? 'up' : 'down' }), owner, from: now, made: Date.now() },
            says = wordsOf(a),
            mine = [...all.values()].filter(x => x.owner === owner && !x.fired),
            same = mine.find(x => wordsOf(x) === says && (x.price || x.hours));
        if (same) return { id: same.id, text: `I'm on that one already. ${goes}` };
        if (mine.length >= LIVE) refuse(`You have ${LIVE} alerts. Remove one first.`);
        if (a.hours && hitOf(a, now, await this.#bars())) refuse(`It already has. ${goes}`);
        a.id = crypto.randomUUID().replaceAll('-', '').slice(0, 12);
        all.set(a.id, a);
        await this.#store.set('alerts', a.id, a);
        return {
            id: a.id,
            text: `I'll tell you when ${says.replace(/ (over|under) /, ' is $1 ')}${a.price || a.hours ? `. ${goes}` : `, to ${levels(a)}.`}`
        };
    }
    async remove(owner, id) {
        if ((await this.#all()).get(id)?.owner !== owner) refuse('That alert is gone already');
        await this.#drop(id);
        return { ok: true };
    }
    async list(owner) {
        const mine = [...(await this.#all()).values()]
                .filter(a => a.owner === owner)
                .sort((a, b) => (b.fired ?? b.made) - (a.fired ?? a.made)),
            now = {},
            bars = mine.some(a => a.hours && !a.fired) ? await this.#bars() : [];
        for (const coin of new Set(mine.filter(a => !a.fired).map(a => a.coin))) now[coin] = await this.#price(coin);
        const one = a => a.pct && !a.hours && a.way !== 'both' && !a.fired,
            sub = a => {
                const n = now[a.coin],
                    base = a.hours && baseOf(a, bars),
                    far = base && n ? trim((n / base - 1) * 100) : 0;
                return a.fired
                    ? a.price
                        ? ''
                        : `${usd(a.coin, a.was)} then`
                    : !n
                      ? ''
                      : a.hours
                        ? `${far > 0 ? '+' : ''}${far}% so far`
                        : a.way === 'both'
                          ? `To ${levels(a)}`
                          : `${usd(a.coin, n)} now`;
            };
        return mine.map(a => ({
            id: a.id,
            coin: a.coin,
            title: one(a)
                ? `${COINS[a.coin]} ${a.way === 'up' ? 'rises' : 'drops'} to ${levels(a)}`
                : wordsOf(a, a.hit),
            sub: sub(a),
            made: a.made,
            fired: a.fired ?? null
        }));
    }

    /** Looks at every one that's waiting. Kept as told before it's sent, so a restart never tells anyone twice. */
    async look(t = Date.now()) {
        if (this.#looking) return;
        this.#looking = true;
        try {
            const all = [...(await this.#all()).values()],
                now = {};
            for (const a of all) if (a.fired ? t - a.fired > SHOWN : t - a.made > KEEP) await this.#drop(a.id);
            const live = all.filter(a => !a.fired && t - a.made <= KEEP);
            if (!live.length) return;
            for (const coin of new Set(live.map(a => a.coin))) now[coin] = await this.#price(coin);
            let bars = live.some(a => a.hours) ? await this.#bars() : [];
            if (bars.at(-1)?.t * 1000 < t - 3 * 3_600_000) bars = []; // prices that stopped say nothing about the last hour
            for (const a of live) {
                const hit = now[a.coin] && hitOf(a, now[a.coin], bars);
                if (!hit || !(await this.#all()).has(a.id)) continue;
                Object.assign(a, { fired: t, hit, was: now[a.coin] });
                await this.#store.set('alerts', a.id, a);
                this.#tell(a.owner, {
                    title: wordsOf(a, hit),
                    body: `${usd(a.coin, a.was)} now`,
                    url: a.coin === 'btc' ? '/#/market' : '/#/xlm'
                }).catch(error => console.error('push:', error.message));
            }
        } finally {
            this.#looking = false;
        }
    }
}
