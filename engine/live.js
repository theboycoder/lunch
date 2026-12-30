// The price a round opens and closes on: its coin's last trade on Coinbase before that second. Anyone can check one: it's the
// close of Coinbase's one minute candle that ends there. lunch signs it, and contracts/price-rounds settles on the two.
// A signed report has Chainlink's crypto layout (v3), so moving to Chainlink's own prices swaps this file and an address.

export const MARK = 300; // seconds between the marks rounds open and close on
/** The feed's id in Chainlink's form, the layout's number and then a name. A round's rule carries its first 16 bytes. */
export const feedOf = coin => Buffer.concat([Buffer.from([0, 3]), Buffer.from(`${coin}/USD lunch`)], 32);
export const FEED = feedOf('BTC');

const COINBASE = 'https://api.exchange.coinbase.com/products/';
const ask = async (coin, path) => {
    const response = await fetch(`${COINBASE}${coin}-USD${path}`, {
        headers: { 'User-Agent': 'api-check/1.0' },
        signal: AbortSignal.timeout(5_000)
    });
    if (!response.ok) {
        throw new Error(`coinbase: ${response.status}`);
    }
    return response.json();
};

/** A coin's last trade before a mark, in dollars, or null while that isn't certain yet. */
export async function priceBefore(seconds, coin = 'BTC') {
    const at = seconds * 1000;
    if (Date.now() < at) {
        return null;
    }
    if (Date.now() - at < 60_000) {
        const trades = await ask(coin, '/trades?limit=1000'),
            last = trades.find(({ time }) => Date.parse(time) < at);
        // The newest trade we know of may not be the last one before the mark. A trade after it settles that, or 3 quiet seconds.
        if (last) {
            return last !== trades[0] || Date.now() - at > 3_000 ? Number(last.price) : null;
        }
    }
    if (Date.now() - at < 20_000) {
        return null; // more than 1,000 trades since the mark: the candle has it once it's done
    }
    // Coinbase keeps an answer for minutes, so someone who asked for this one minute early would leave us its unfinished candle. A range nobody can guess is always a fresh answer.
    const back = n => new Date(at - 60_000 * n).toISOString();
    return (
        (
            await ask(coin, `/candles?granularity=60&start=${back(2 + Math.floor(Math.random() * 280))}&end=${back(1)}`)
        ).find(([from]) => from === seconds - 60)?.[4] ?? null
    );
}

/** A coin's trades as they happen, from Coinbase's public stream: about 13 ms behind, where asking for the price is a second
 *  behind or more. Trades are numbered, so it knows when it missed one. */
export class Stream {
    #last = null; // the newest trade: { id, t, price }
    #heard = 0;
    #sure = 0; // the last moment that trade is known to have been the newest
    #marks = new Map(); // a minute's second -> the last price before it, for the last hour
    #socket;

    constructor(coin = 'BTC', url = 'wss://ws-feed.exchange.coinbase.com') {
        Object.assign(this, { coin, url });
    }

    start() {
        const socket = (this.#socket = new WebSocket(this.url));
        socket.onopen = () =>
            socket.send(
                JSON.stringify({
                    type: 'subscribe',
                    product_ids: [`${this.coin}-USD`],
                    channels: ['matches', 'heartbeat']
                })
            );
        socket.onmessage = ({ data }) => this.hear(JSON.parse(data));
        socket.onerror = () => {}; // closes too
        const quiet = setInterval(() => Date.now() - this.#heard > 10_000 && socket.close(), 10_000);
        this.#heard = Date.now();
        socket.onclose = () => {
            clearInterval(quiet);
            if (this.#socket === socket) setTimeout(() => this.#socket === socket && this.start(), 1_000);
        };
        return this;
    }

    stop() {
        const socket = this.#socket;
        this.#socket = null;
        socket?.close();
    }

    hear({ type, time, trade_id: id, last_trade_id: newest, price }) {
        if (type !== 'match' && type !== 'last_match' && type !== 'heartbeat') return;
        this.#heard = Date.now();
        const t = Date.parse(time),
            was = this.#last,
            mark = Math.floor(t / 60_000) * 60;
        // Nothing between that trade and this moment, so across a minute it was the last one before it.
        if (was && was.t < mark * 1000 && (type === 'heartbeat' ? newest === was.id : id === was.id + 1)) {
            this.#marks.set(mark, was.price);
            this.#marks.delete(mark - 3600);
        }
        if (type !== 'heartbeat' && !(id <= was?.id)) this.#last = { id, t, price: Number(price) };
        if (type !== 'heartbeat' || newest === was?.id) this.#sure = Math.max(this.#sure, t);
    }

    /** The newest trade as { price, timestamp }, or null while the stream is down. The time is when it was last known to be the newest: HYPE can go
     *  ten seconds without a trade, and Coinbase says every second that nothing happened. */
    now() {
        return this.#last && Date.now() - this.#heard < 3_000
            ? { price: this.#last.price, timestamp: this.#sure }
            : null;
    }

    /** The last price before a minute's second, or null when it didn't see the trades either side of it. */
    before(seconds) {
        return this.#marks.get(seconds) ?? null;
    }
}

const word = n => Buffer.from(BigInt(n).toString(16).padStart(64, '0'), 'hex');
/** A price at a second, signed: feed, valid from, observed at, two fees, expiry, price, bid and ask, then the signature. */
export function report(keypair, seconds, price, feed = FEED) {
    const p = BigInt(Math.round(price * 1e6)) * 10n ** 12n; // 18 decimals
    const body = Buffer.concat([feed, ...[seconds, seconds, 0, 0, seconds + 30 * 86_400, p, p, p].map(word)]);
    return Buffer.concat([body, keypair.sign(body)]);
}

export class Live {
    #keypair;
    #streams;

    constructor(keypair, ...streams) {
        // one for each coin
        this.#keypair = keypair;
        this.#streams = streams;
    }

    async priceAt(seconds, coin = 'BTC') {
        return this.#streams.find(stream => stream.coin === coin)?.before(seconds) ?? priceBefore(seconds, coin);
    }

    report(seconds, price, coin = 'BTC') {
        return report(this.#keypair, seconds, price, feedOf(coin));
    }
}
