// The live price for the charts and the odds: Coinbase's public ticker, free and without a key. For BTC it's
// what we fall back on: its stream is faster (live.js). Rounds open and close on the same exchange's trades.

/** Everyone who asks while an answer is on its way gets that one, so a crowd costs one request. */
export const once = ask => { let going = null; return () => going ??= ask().finally(() => { going = null; }); };

/** { price, timestamp } with the price in dollars and the time of its last trade in ms. */
export async function spot(coin = 'BTC') {
    const response = await fetch(`https://api.exchange.coinbase.com/products/${coin}-USD/ticker`, { headers: { 'User-Agent': 'api-check/1.0' }, signal: AbortSignal.timeout(5_000) });
    if (!response.ok) {
        throw new Error(`coinbase ticker: ${response.status}`);
    }
    const { price, time } = await response.json();
    const value = Number(price), timestamp = Date.parse(time);
    if (!(value > 0) || !Number.isFinite(timestamp)) {
        throw new Error('coinbase ticker: no price');
    }
    return { price: value, timestamp };
}
