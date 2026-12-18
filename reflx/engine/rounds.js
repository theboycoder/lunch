/*
    hunch: posts the up-or-down rounds into one tournament. Each round is a question whose market
    closes at the round's end; the Pyth resolver settles it from the price at the round's first and last second.
*/

// The asset every round trades. BTC/USD for now; Pyth's oil index (feed 3063) needs access the key doesn't have yet.
export const ASSET = { symbol: 'BTC', feed: 1 };
const FEED = ASSET.feed;
const CHANNEL = 4;      // fixed_rate@1000ms: one signed price per second
const BUFFER = 60;      // seconds the host waits after the lock before it accepts a result (the seal lands inside it)
const EARLY = 30;       // post the next round this many seconds before it opens

export const ROUNDS = [
    // stop: betting closes this many seconds before the round ends, so nobody bets once the price has nearly decided it
    { key: '2m', seconds: 120, label: '2 min', stop: 20 },
    { key: '15m', seconds: 900, label: '15 min', stop: 60 },
    { key: '1h', seconds: 3600, label: '1 hour', stop: 180 }
];

const now = () => Math.floor(Date.now() / 1000);
const clock = seconds => new Date(seconds * 1000).toISOString().slice(11, 16);

export class Rounds {
    #engine;
    #store;
    #tournament;
    #timer;

    constructor({ engine, store, tournament }) {
        this.#engine = engine;
        this.#store = store;
        this.#tournament = tournament;
    }

    start(interval = 5000) {
        const run = () => this.post().catch(error => console.error(error)).finally(() => {
            this.#timer = setTimeout(run, interval);
        });
        run();
    }

    stop() {
        clearTimeout(this.#timer);
    }

    // Posts the current round if it is missing and still worth trading, and the next one once it is close.
    async post() {
        const t = now();
        for (const round of ROUNDS) {
            const open = Math.floor(t / round.seconds) * round.seconds;
            if (open + round.seconds - round.stop - t > 10) {
                await this.#ensure(round, open);
            }
            if (open + round.seconds - t <= EARLY) {
                await this.#ensure(round, open + round.seconds);
            }
        }
    }

    async #ensure({ key, seconds, label }, open) {
        const name = `${this.#tournament}:${ASSET.symbol}:${key}:${open}`;
        if (await this.#store.get('rounds', name)) {
            return;
        }
        const close = open + seconds;
        const question = await this.#engine.post(this.#tournament, {
            text: `${ASSET.symbol} up or down, ${label}, ${clock(open)} to ${clock(close)} UTC`,
            outcomes: ['Up', 'Down'],
            deadline: close,
            buffer: BUFFER,
            price: { feed: FEED, channel: CHANNEL, horizon: seconds },
            category: key
        });
        await this.#store.set('rounds', name, { question: question.id, key, open, close });
        await this.#store.set('round-of', question.id, { question: question.id, tournament: this.#tournament, key, open, close });
    }
}
