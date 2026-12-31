// The price a round opens and closes on, with a stand-in for Coinbase. Run: node tests/live.js
import { once, steady } from '../spot.js';
import assert from 'node:assert/strict';
import { Keypair } from '@stellar/stellar-sdk';
import { Coin } from '../coin.js';
import { FEED, Live, priceBefore, Stream } from '../live.js';

const MARK = 1_800_000_000,
    trade = (after, price) => ({
        time: new Date(MARK * 1000 + after).toISOString().replace('Z', '123Z'),
        price: String(price)
    });
let now = 0,
    trades = [],
    candles = [],
    asked = [];
const real = Date.now;
Date.now = () => MARK * 1000 + now;
globalThis.fetch = async url => {
    asked.push(url);
    return { ok: true, json: async () => (url.includes('/trades') ? trades : candles) };
};

now = -1;
assert.equal(await priceBefore(MARK), null, 'the mark is still to come');
assert.equal(asked.length, 0);
// A trade after the mark proves which one was the last before it. One at the mark itself belongs to the round that starts.
now = 300;
trades = [trade(200, 103), trade(0, 102), trade(-1, 101), trade(-50, 100)];
assert.equal(await priceBefore(MARK), 101);
trades = [trade(-900, 99)];
assert.equal(await priceBefore(MARK), null, 'a later one may still show up');
now = 3_100;
assert.equal(await priceBefore(MARK), 99, 'a quiet market');
// So many trades since that the list doesn't reach back: the minute's close, once it's final.
trades = [trade(5_000, 105), trade(4_000, 104)];
now = 6_000;
assert.equal(await priceBefore(MARK), null);
now = 21_000;
candles = [[MARK - 60, 1, 2, 3, 101.5, 9]];
assert.equal(await priceBefore(MARK), 101.5);
now = 3e5;
candles = [[MARK - 120, 1, 2, 3, 88, 9]];
assert.equal(await priceBefore(MARK), null, "another minute's price is no answer yet");
now = 9e6;
candles = [[MARK - 180, 1, 2, 3, 87, 9], ...candles];
assert.equal(
    await priceBefore(MARK),
    88,
    'nobody traded in the last minute, so the last trade was before it: every round gets its price'
);
now = 9e5;
trades = [trade(4_000, 104), trade(-95_000, 86)];
assert.equal(await priceBefore(MARK), 86, 'a quiet coin: the list of trades has it, a quarter of an hour later too');

// The stream: a trade across the mark settles it at once, a heartbeat does in a quiet market, and a missed trade doesn't.
const say = (stream, type, after, id, price) =>
    stream.hear({
        type,
        time: new Date(MARK * 1000 + after).toISOString(),
        ...(type === 'heartbeat' ? { last_trade_id: id } : { trade_id: id, price: String(price) })
    });
const fresh = (...said) => {
    const stream = new Stream();
    said.forEach(s => say(stream, ...s));
    return stream;
};
assert.equal(
    fresh(['last_match', -400, 7, 100], ['match', -1, 8, 101]).before(MARK),
    null,
    'nothing past the mark yet'
);
assert.equal(
    fresh(['last_match', -400, 7, 100], ['match', -1, 8, 101], ['match', 5, 9, 102], ['match', 9, 10, 103]).before(
        MARK
    ),
    101
);
assert.equal(fresh(['match', -400, 7, 100], ['heartbeat', 200, 7]).before(MARK), 100);
assert.equal(
    fresh(['match', -400, 7, 100], ['heartbeat', 200, 8], ['match', 300, 9, 102]).before(MARK),
    null,
    'it missed number 8'
);
assert.equal(await new Live(null, fresh(['match', -1, 8, 101], ['match', 0, 9, 102])).priceAt(MARK), 101);
assert.deepEqual(fresh(['match', -1, 8, 101], ['match', 0, 9, 102]).now(), { price: 102, timestamp: MARK * 1000 });
assert.equal(new Stream().now(), null);
// A line that dies without a goodbye: ten quiet seconds later there's another one, and what the old one still says doesn't count.
{
    const lines = [],
        ticks = new Map(),
        was = { setInterval, clearInterval, setTimeout, WebSocket: globalThis.WebSocket },
        tick = at => {
            now = at;
            [...ticks.values()].forEach(f => f());
        };
    let n = 0;
    Object.assign(globalThis, {
        setInterval: f => (ticks.set(++n, f), n),
        clearInterval: k => ticks.delete(k),
        setTimeout: f => f(),
        WebSocket: class {
            constructor() {
                lines.push(this);
            }
            send() {}
            close() {}
        }
    });
    now = 0;
    const stream = new Stream().start(),
        hears = (line, id, price) =>
            line.onmessage({
                data: JSON.stringify({ type: 'match', time: new Date(Date.now()).toISOString(), trade_id: id, price })
            });
    hears(lines[0], 1, '100');
    tick(9_000);
    assert.equal(lines.length, 1, 'nine quiet seconds are nothing');
    tick(11_000);
    assert.equal(lines.length, 2);
    hears(lines[0], 2, '90');
    assert.equal(stream.now().price, 100);
    hears(lines[1], 3, '101');
    assert.equal(stream.now().price, 101);
    lines[0].onclose();
    assert.equal(lines.length, 2, 'its goodbye came late');
    tick(30_000);
    assert.equal(lines.length, 3);
    lines[2].onclose();
    assert.equal(lines.length, 4, 'one that says goodbye');
    stream.stop();
    tick(60_000);
    assert.equal(lines.length, 4);
    assert.equal(ticks.size, 0);
    Object.assign(globalThis, was);
}
// A quiet coin: ten seconds without a trade, and each second Coinbase says so. One it missed isn't vouched for.
assert.deepEqual(fresh(['match', 0, 9, 102], ['heartbeat', 9_000, 9]).now(), {
    price: 102,
    timestamp: MARK * 1000 + 9_000
});
assert.equal(fresh(['match', 0, 9, 102], ['heartbeat', 9_000, 10]).now().timestamp, MARK * 1000);
// But the market moves while nobody trades, so a trade alone is good for ten seconds, and with what it's bought and sold at, odds go by the middle of those.
{
    const quiet = fresh(['match', 0, 9, 102], ['heartbeat', 30_000, 9]),
        at = MARK * 1000;
    now = 30_000;
    assert.deepEqual(quiet.now(), { price: 102, timestamp: at + 10_000 }, 'half a minute without a trade');
    quiet.hear({
        type: 'snapshot',
        bids: [
            ['101', '5'],
            ['100', '1']
        ],
        asks: [
            ['104', '1'],
            ['103', '2']
        ]
    });
    assert.deepEqual(quiet.now(), { price: 102, timestamp: at + 30_000, middle: 102 });
    quiet.hear({
        type: 'l2update',
        changes: [
            ['buy', '101', '0'],
            ['sell', '103', '0.00'],
            ['sell', '104', '0'],
            ['sell', '105.5', '3'],
            ['buy', '102.5', '1']
        ]
    });
    assert.equal(quiet.now().middle, 104, 'what it is now, not what it was');
    quiet.hear({ type: 'l2update', changes: [['buy', '106', '1']] });
    assert.equal(quiet.now().middle, undefined, 'no sense in it: as if there were none');
    const coin = new Coin({
            name: 'HYPE',
            store: { get: async () => null, set: async () => {} },
            oracle: { priceAt: async () => 100 }
        }),
        round = { open: MARK, close: MARK + 300 };
    coin.prices = [{ t: Date.now(), v: 100 }];
    const [even] = await coin.chance(round);
    coin.middle = 100.5;
    const [moved] = await coin.chance(round);
    assert.ok(even === 5000 && moved > 9000, `nobody traded, everybody bids more: ${even} then ${moved}`);
    coin.prices = [{ t: Date.now() - 6_000, v: 100 }];
    assert.equal(await coin.chance(round), null, 'and never on old news');
}
Date.now = real;

// Chainlink's layout: nine words, then the signature over them.
const key = Keypair.random(),
    signed = new Live(key).report(MARK, 49_786.97),
    word = n => signed.subarray(n * 32, n * 32 + 32),
    number = n => BigInt(`0x${word(n).toString('hex')}`);
assert.equal(signed.length, 9 * 32 + 64);
assert.ok(word(0).equals(FEED));
assert.deepEqual([number(1), number(2)], [BigInt(MARK), BigInt(MARK)]);
assert.equal(number(6), 49_786_970_000_000_000_000_000n, 'the price, with 18 decimals');
assert.ok(key.verify(signed.subarray(0, 288), signed.subarray(288)));
// A price that's late: the last good one stands in for a while, with its own time, and then it's an error again.
let up = true,
    n = 0;
const calm = steady(async () => {
        if (!up) throw new Error('late');
        return { price: ++n };
    }, 60),
    good = await calm();
up = false;
assert.deepEqual(await calm(), good);
assert.ok(good.t <= Date.now());
await new Promise(done => setTimeout(done, 80));
await assert.rejects(calm(), /late/);
up = true;
assert.equal((await calm()).price, 2);
await assert.rejects(
    steady(async () => {
        throw new Error('never had one');
    })(),
    /never/
);
// One that never comes back is given up on, and whoever asks next gets a new one.
let asks = 0;
const stuck = once(() => (++asks === 1 ? new Promise(() => {}) : Promise.resolve('fine')), 40),
    both = [stuck(), stuck()];
await assert.rejects(both[0], /in time/);
await assert.rejects(both[1], /in time/);
assert.equal(await stuck(), 'fine');
assert.equal(asks, 2);
console.log('live: all checks pass');
