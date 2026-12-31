// Every round with money in it ends: paid on its two prices, or called off after two days. Through the engine's own pay loop, with a made up Coinbase and order book. Run: node tests/unpaid.js
import assert from 'node:assert/strict';
import { Keypair } from '@stellar/stellar-sdk';
import { Hunch } from '../hunch.js';
import { Live } from '../live.js';
import { SqliteStore } from '../store/sqlite.js';

const OPEN = 1_800_000_000,
    CLOSE = OPEN + 300,
    HOUR = 3600,
    iso = s => new Date(s * 1000).toISOString();
let now = CLOSE + 120,
    coinbase = true;
Date.now = () => now * 1000;
// A trade every 20 seconds, but nobody traded HYPE in the last 95 seconds of its round, and lunch was away just then. More than 1,000 trades later the list doesn't reach back.
const trades = coin =>
    Array.from({ length: 300 }, (_, i) => [OPEN - 3000 + i * 20, coin === 'BTC' ? 48_000 + i : 25 + i / 100]).filter(
        ([t]) => coin === 'BTC' || t < CLOSE - 95 || t > CLOSE
    );
globalThis.fetch = async url => {
    if (!coinbase) throw new Error('coinbase is down');
    const { pathname, searchParams: q } = new URL(url),
        coin = /products\/(\w+)-USD/.exec(pathname)[1],
        seen = trades(coin).filter(([t]) => t <= now);
    return {
        ok: true,
        json: async () =>
            pathname.endsWith('/trades')
                ? seen
                      .filter(([t]) => t > CLOSE - 60)
                      .toReversed()
                      .map(([t, price]) => ({ time: iso(t), price: String(price) }))
                : [...new Map(seen.map(([t, price]) => [Math.floor(t / 60) * 60, price]))]
                      .filter(([m]) => m >= Date.parse(q.get('start')) / 1000 && m <= Date.parse(q.get('end')) / 1000)
                      .toReversed()
                      .map(([m, close]) => [m, 0, 0, 0, close, 1])
    };
};
const lunch = async () => {
    const paid = [],
        off = [],
        book = new Proxy(
            { id: 'BOOK', maker: 'GMAKER', limits: true },
            {
                get: (it, name) =>
                    name in it
                        ? it[name]
                        : name === 'then'
                          ? undefined
                          : async market => {
                                if (name === 'settle') {
                                    paid.push(market);
                                    return 1000;
                                }
                                if (name === 'callOff') {
                                    off.push(market);
                                    return 500;
                                }
                                return null;
                            }
            }
        );
    const store = new SqliteStore(':memory:'),
        hunch = new Hunch({
            store,
            tournament: 'BOOK:lunch',
            oracle: new Live(Keypair.random()),
            spot: async () => null,
            coins: { HYPE: { spot: async () => null } },
            book
        });
    for (const [id, round, market, question] of [
        ['1:a', '5m', 7, 1],
        ['2:b', 'hype5m', 8, 2]
    ])
        await store.set('calls', id, {
            id,
            account: 'GPLAYER',
            taker: 1,
            makers: [0],
            market,
            question,
            round,
            open: OPEN,
            close: CLOSE,
            side: 'Up',
            amount: 6,
            shares: 10,
            size: 1e8,
            usdc: true,
            book: 'BOOK',
            time: OPEN * 1000
        });
    return {
        paid,
        off,
        at: async s => {
            now = CLOSE + s;
            await hunch.payOnce();
        }
    };
};

let it = await lunch();
await it.at(120);
assert.deepEqual(
    it.paid,
    [7],
    "Bitcoin's round is paid at once; HYPE's last minute had no trade, which may only be late"
);
await it.at(HOUR);
assert.deepEqual([it.paid, it.off], [[7, 8], []], 'and then it goes by the last trade before it');
await it.at(2 * HOUR);
assert.deepEqual(it.paid, [7, 8], 'once');
it = await lunch();
coinbase = false;
await it.at(120);
await it.at(47 * HOUR);
assert.deepEqual([it.paid, it.off], [[], []], 'no prices at all: it waits');
await it.at(49 * HOUR);
assert.deepEqual([it.paid, it.off], [[], [7, 8]], 'and after two days both are called off, half for each side');
await it.at(50 * HOUR);
assert.equal(it.off.length, 2);
coinbase = false;
now = CLOSE + 49 * HOUR;
it = await lunch();
await it.at(49 * HOUR);
assert.deepEqual([it.paid, it.off], [[], []], 'back after two days, and one question fails: it asks again first');
coinbase = true;
await it.at(49 * HOUR + 10);
assert.deepEqual([it.paid, it.off], [[7, 8], []], 'and pays on the prices');
console.log('unpaid: every round ends');
process.exit(0);
