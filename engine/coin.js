// One coin's price as lunch follows it: the last two hours of its trades, what it was at each second a round opened or
// closed on, how much it's moving, and so the odds of a round on it. There's one for each coin with rounds (rounds.js).
import { EVEN, fairChance, opening, sigmaOf } from './fair.js';
import { MARK } from './live.js';

const MINUTE = 60_000,
    POINTS = 14_400; // two hours at two prices a second

export class Coin {
    prices = [];
    middle = null; // of what it's bought and sold at right now, for a coin whose last trade can be old news (live.js)
    sigma = 8e-5; // about BTC's usual move, for the second it takes to read the last hour
    #store;
    #oracle;
    #spot;
    #minutes;
    #liveFrom;
    #opens = new Map();
    #ticks = 0;
    #saving = null;
    #watching = null;
    #error = 0;

    // spot: () => its last trade. oracle: its price at a second (live.js). minutes: reads its one minute prices.
    constructor({ name, store, oracle = null, spot = null, minutes = null, liveFrom = 0 }) {
        Object.assign(this, { name });
        this.#store = store;
        this.#oracle = oracle;
        this.#spot = spot;
        this.#minutes = minutes;
        this.#liveFrom = liveFrom;
    }

    last() {
        return this.prices.at(-1);
    }

    // Its price at a mark: a round's price to beat at its open, and the one it settles on at its close. Once known it's
    // kept, in the store too. Asked again until it is: often in the first seconds, then every 5. round: when its round
    // opened, because those from before liveFrom go by the prices they were sold on.
    priceAt(seconds, round = seconds) {
        const kept = this.name !== 'BTC' ? `marks:${this.name}` : round < this.#liveFrom ? 'prices' : 'marks',
            key = `${kept}:${seconds}`,
            hit = this.#opens.get(key);
        if (hit && Date.now() < hit.until) {
            return hit.price;
        }
        if (this.#opens.size > 2000) {
            this.#opens.clear();
        }
        const entry = { until: Date.now() + (Date.now() / 1000 - seconds < 20 ? 400 : 5_000) };
        entry.price = (async () => {
            const known = await this.#store.get(kept, seconds);
            if (known) {
                return known;
            }
            const price =
                kept !== 'prices' && seconds <= Date.now() / 1000
                    ? ((await this.#oracle?.priceAt(seconds, this.name)) ?? null)
                    : null;
            if (price !== null) {
                await this.#store.set(kept, seconds, price);
            }
            return price;
        })().catch(() => null);
        entry.price.then(price => {
            if (price !== null) entry.until = Infinity;
        });
        this.#opens.set(key, entry);
        return entry.price;
    }

    // [up, down] in bps for a round right now, or null without a fresh price or, once it has started, its price to beat.
    async chance({ open, close }, maxAge = 5000, exact = false) {
        const last = this.last(),
            now = Date.now();
        if (!last || now - last.t > maxAge) {
            return null;
        }
        if (now < open * 1000) {
            return EVEN;
        }
        const openPrice = await this.priceAt(open);
        if (!openPrice) {
            return null;
        }
        return fairChance(
            openPrice,
            this.middle ?? last.v,
            close - Date.now() / 1000,
            this.sigma * opening(Date.now() / 1000, close),
            close - open,
            exact
        );
    }

    // How much the price moves, per square root of a second, from its last ten minutes and its last hour in one minute steps.
    #measure() {
        // The same over the last `window` ms, from steps of `step` ms.
        const realized = (step, window) => {
            const since = Date.now() - window;
            let squares = 0,
                seconds = 0,
                last = null;
            for (const point of this.prices) {
                if (point.t < since || (last && point.t - last.t < step)) {
                    continue;
                }
                if (last) {
                    squares += Math.log(point.v / last.v) ** 2;
                    seconds += (point.t - last.t) / 1000;
                }
                last = point;
            }
            return seconds >= 300 ? Math.sqrt(squares / seconds) : null;
        };
        const [short, long] = [realized(MINUTE, 11 * MINUTE), realized(MINUTE, 61 * MINUTE)];
        if (long) {
            this.sigma = Math.min(2e-3, Math.max(2e-5, sigmaOf(short, long)));
        }
    }

    // The chart's price: the engine reads a public exchange ticker twice a second and keeps two hours, so every browser
    // shares one feed and the key never leaves the server. ready: called once the saved prices are back.
    watch(ready) {
        if (!this.#spot || this.#watching) {
            return;
        }
        // The history survives a restart: saved once a minute, reloaded here, so the odds' volatility reading and
        // the playbook replays don't start from nothing every time the engine comes back up.
        // Known limit: one ~400 KB blob rewritten a minute; append-only rows if the history grows past a few hours.
        this.#store
            .get('price-history', this.name)
            .then(saved => {
                const keep = (saved ?? []).filter(
                    point => point.t > Date.now() - 2 * 3600_000 && point.t < (this.prices[0]?.t ?? Infinity)
                );
                this.prices.unshift(...keep);
                this.#measure();
                // Started fresh: the last hour comes from Coinbase's own minutes, so the first odds anyone sees aren't a guess.
                if (this.#minutes && !(this.prices[0]?.t < Date.now() - 11 * MINUTE))
                    this.#minutes(Date.now() / 1000 - 3600)
                        .then(past => {
                            this.prices.unshift(...past.filter(point => point.t < (this.prices[0]?.t ?? Infinity)));
                            this.#measure();
                        })
                        .catch(error => console.error(`${this.name}'s last hour: ${error.message}`));
                ready?.();
            })
            .catch(() => {});
        this.#saving = setInterval(() => this.save().catch(() => {}), 60_000);
        const tick = async () => {
            try {
                // Each mark a round of its own may end or start on, in as soon as it exists.
                {
                    const mark = Math.floor(Date.now() / 1000 / MARK) * MARK;
                    if (Date.now() / 1000 - mark < 30) this.priceAt(mark);
                }
                const { price, timestamp, middle = null } = await this.#spot();
                this.middle = middle;
                if (timestamp > (this.last()?.t ?? 0)) {
                    this.prices.push({ t: timestamp, v: price });
                    if (this.prices.length > POINTS) {
                        this.prices.splice(0, this.prices.length - POINTS);
                    }
                    // Every 10th new price, on a counter: the buffer's length sticks at its cap, so it can't drive this.
                    if (++this.#ticks % 10 === 0) {
                        this.#measure();
                    }
                }
            } catch (error) {
                if (Date.now() - this.#error > 60_000) {
                    this.#error = Date.now();
                    console.error(`${this.name} price feed: ${error.message}`);
                }
            }
        };
        this.#watching = setInterval(tick, 500);
        tick();
    }

    /** Writes the price history now (on shutdown too), so a restart keeps the volatility and the replays. */
    save() {
        return this.#store.set('price-history', this.name, this.prices);
    }
    stop() {
        clearInterval(this.#saving);
        clearInterval(this.#watching);
    }
}
