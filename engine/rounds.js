// Opens the rounds: each is a market on the order book, settled on its coin's price at its first and last second (live.js).
import { FEE } from './book.js';
import { within } from './spot.js';

// What agents play and most rounds are on.
export const ASSET = { symbol: 'BTC' };
// Calls on a round open this many seconds before it starts. A 5 minute round is often half decided once it has
// started: over 5 days of prices half of them began at 80/20 or worse, and none did 5 minutes earlier.
export const EARLY = 300;
const LEAD = 45; // post it this many seconds before that, so it's there when its calls open

export const ROUNDS = [
    // stop: betting closes this many seconds before the round ends, so nobody bets once the price has nearly decided it.
    // coin: Bitcoin unless it says. Agents play Bitcoin's.
    // Every length is a multiple of 5 minutes, the marks prices are kept for. Keep the order: a round's question id is its open * 10 + its place here.
    { key: '5m', seconds: 300, label: '5 min', stop: 30 },
    { key: '15m', seconds: 900, label: '15 min', stop: 60 },
    { key: '1h', seconds: 3600, label: '1 hour', stop: 180 },
    { key: 'hype5m', coin: 'HYPE', seconds: 300, label: '5 min', stop: 30 },
    { key: 'hype15m', coin: 'HYPE', seconds: 900, label: '15 min', stop: 60 },
    { key: 'hype1h', coin: 'HYPE', seconds: 3600, label: '1 hour', stop: 180 }
];
export const AGENT_ROUNDS = ROUNDS.filter(round => !round.coin);
export const coinOf = key => ROUNDS.find(round => round.key === key)?.coin ?? ASSET.symbol;
// Opens the rounds: each is a market on the order book, settled on its coin's price at its first and last second (live.js).
export const pathOf = ({ open, close, round }) =>
    `${open}-${close}${coinOf(round) === ASSET.symbol ? '' : `-${coinOf(round)}`}`;
// Opens the rounds: each is a market on the order book, settled on its coin's price at its first and last second (live.js).
export const nameOf = (tournament, { key, coin = ASSET.symbol }, open) => `${tournament}:${coin}:${key}:${open}`;

const now = () => Math.floor(Date.now() / 1000);

export class Rounds {
    #store;
    #name;
    #timer;
    #book;
    #opening = new Set(); // rounds being opened right now

    // name: what this book's rounds are stored under.
    constructor({ store, name, book }) {
        this.#book = book;
        this.#store = store;
        this.#name = name;
    }

    start(interval = 5000) {
        const run = () =>
            within(60_000, () => this.post())
                .catch(error => console.error(error))
                .finally(() => {
                    this.#timer = setTimeout(run, interval);
                });
        run();
    }

    stop() {
        clearTimeout(this.#timer);
    }

    // Posts the current round if it is missing and still worth trading, and the ones whose calls open soon.
    async post() {
        const t = now();
        for (const round of this.#book ? ROUNDS : AGENT_ROUNDS) {
            const open = Math.floor(t / round.seconds) * round.seconds;
            if (open + round.seconds - round.stop - t > 10) {
                await this.#ensure(round, open);
            }
            for (let next = open + round.seconds; next - t <= EARLY + LEAD; next += round.seconds) {
                await this.#ensure(round, next);
            }
        }
    }

    async #ensure(round, open) {
        const name = nameOf(this.#name, round, open);
        if (this.#opening.has(name)) return;
        this.#opening.add(name);
        try {
            await this.#post(round, open, name);
        } finally {
            this.#opening.delete(name);
        }
    }

    async #post(round, open, name) {
        const { key, seconds, label, stop, coin } = round;
        if (await this.#store.get('rounds', name)) return;
        const close = open + seconds;
        let market;
        try {
            market = await this.#book.openRound({ open, close, stop, coin });
        } catch (error) {
            if (now() < close - stop) throw error;
            return;
        } // betting on it stopped before its turn came
        // A round's number comes from its opening second, so it never repeats, whatever contract it runs on.
        const entry = {
            question: open * 10 + ROUNDS.indexOf(round),
            key,
            open,
            close,
            book: this.#book.id,
            market,
            fee: FEE
        };
        const was = await this.#store.get('round-of', entry.question);
        if (was && was.book !== entry.book) await this.#store.set('round-of', `${entry.question}:${was.book}`, was); // the same round on the book before this one: its bets can still be closed
        await this.#store.set('round-of', entry.question, entry);
        await this.#store.set('rounds', name, entry);
    }
}
