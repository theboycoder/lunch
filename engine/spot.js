// The live price for the charts and the odds: Coinbase's public ticker, free and without a key. For BTC it's
// what we fall back on: its stream is faster (live.js). Rounds open and close on the same exchange's trades.

/** What `ask` gives, or an error once `ms` are over, whatever became of it. On 28 Dec 2026 one price request never came back, its own time limit and all, and
 *  everyone after it waited on the same one. */
export const within = (ms, ask) =>
    new Promise((yes, no) => {
        const late = setTimeout(() => no(new Error('no answer in time')), ms);
        ask()
            .then(yes, no)
            .finally(() => clearTimeout(late));
    });
/** Everyone who asks while an answer is on its way gets that one, so a crowd costs one request. */
export const once = (ask, ms = 12_000) => {
    let going = null;
    return () =>
        (going ??= within(ms, ask).finally(() => {
            going = null;
        }));
};
/** The same, and while new answers fail the last good one stands in for up to `ms`, with the time it's really from: one slow request is nobody's error. */
export const steady = (ask, ms = 10_000) => {
    let last = null;
    return once(async () => {
        try {
            const v = await ask();
            last = { ...v, t: v.t ?? Date.now() };
        } catch (e) {
            if (!last || Date.now() - last.t > ms) throw e;
        }
        return last;
    });
};

/** { price, timestamp } with the price in dollars and the time of its last trade in ms. */
export async function spot(coin = 'BTC') {
    const response = await fetch(`https://api.exchange.coinbase.com/products/${coin}-USD/ticker`, {
        headers: { 'User-Agent': 'api-check/1.0' },
        signal: AbortSignal.timeout(5_000)
    });
    if (!response.ok) {
        throw new Error(`coinbase ticker: ${response.status}`);
    }
    const { price, time, bid, ask } = await response.json();
    const value = Number(price),
        timestamp = Date.parse(time);
    if (!(value > 0) || !Number.isFinite(timestamp)) {
        throw new Error('coinbase ticker: no price');
    }
    return { price: value, timestamp, bid: Number(bid), ask: Number(ask) };
}
/** What a coin is bought and sold at right now. XLM can go a minute without a trade, so its last one can be old news. */
export async function sides(coin) {
    const { bid, ask } = await spot(coin);
    if (!(bid > 0 && ask >= bid)) throw new Error('coinbase ticker: no bid and ask');
    return { price: (bid + ask) / 2, bid, ask };
}
