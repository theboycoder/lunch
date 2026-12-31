// Money on its way while Stellar is slow, silent or wrong for a moment: nothing is lost, counted twice, or held against somebody who did nothing. Run: node tests/money.js
import assert from 'node:assert/strict';
import { nap, S, UNIT, W, world } from './world.mjs';
console.error = () => {};

let pays = 0,
    seed = 7;
const start = async () => {
    const w = world(seed++);
    w.trouble = 0;
    for (const p of w.people) await w.login(p);
    await w.boot();
    return w;
};
const calm = async f => {
    for (let i = 0; i < 400 && !(await f()); i++) await nap(25);
    assert.ok(await f(), `still not: ${f}`);
};
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 0.011, `${why}: ${a}, not ${b}`);
const pay = n => `pays ${n} up to 100 #${++pays}`,
    cents = n => Math.round(n * 100) / 100;
const rounds = async w =>
    Object.values(await w.ask('GET', '/api/rounds')).filter(
        r => r?.question && r.market && (!r.coin || r.coin === 'BTC')
    );
const make = async (w, p, budget) => {
    const a = await w.ask(
        'POST',
        '/api/me/agents',
        { name: 'Robo', perRound: 5, markets: ['5m', '15m', '1h'], budget, lane: 'bot', xdr: pay(budget) },
        p.a
    );
    assert.ok(a.id, a.error);
    return a;
};
const change = (w, p, id, body, n) =>
    w.ask('PATCH', `/api/me/agents/${id}`, { ...body, ...(n !== undefined && { xdr: pay(n) }) }, p.a);
const its = async (w, id) => w.st.cash[(await w.store.get('agents', id)).account],
    row = async (w, p, id) => (await w.hunch.agents(p.a)).find(a => a.id === id);
const all = async (w, p) => {
    const me = await w.hunch.me(p.a);
    return cents(me.cash + me.agents);
};
const bet = async (w, p, round, amount, side = 0) =>
    w.ask(
        'POST',
        '/api/calls',
        {
            question: round.question,
            side: ['Up', 'Down'][side],
            amount,
            signed: await w.sign(
                p,
                'bet',
                W.betArgs(S, {
                    account: p.id,
                    market: round.market,
                    side,
                    price: 999,
                    size: 1e12,
                    spend: amount * UNIT
                })
            )
        },
        p.a
    );
let n = 5000;
const order = async (w, p, round, amount, max) => {
    const price = max / 10,
        it = { n: ++n, size: W.sizeOf?.(amount, price) ?? Math.floor((amount * UNIT) / price) * 1000 };
    return w.ask(
        'POST',
        '/api/me/orders',
        {
            question: round.question,
            side: 'Up',
            amount,
            maxChance: max,
            signed: await w.sign(
                p,
                'order',
                W.orderArgs(S, { account: p.id, n: it.n, market: round.market, side: 0, price, size: it.size })
            )
        },
        p.a
    );
};

// What lunch says an agent has is what its account has, and its owner has all they had: whatever answer came late, or never.
const holds = async (w, p, id, whole, what) => {
    near((await row(w, p, id)).cash, await its(w, id), `${what}: what it says it has`);
    near(await all(w, p), whole, `${what}: all its owner has`);
};
await Promise.all(
    [
        async () => {
            // Stopped with a bet riding, then started again. That payment takes longer than lunch waits, and lands while lunch is paying out another round.
            const w = await start(),
                [p, q] = w.people,
                { id, key } = await make(w, p, 40),
                list = await rounds(w),
                hour = list.filter(r => r.key === '1h').at(-1);
            assert.ok(
                !(await w.ask('POST', '/api/agent/calls', { question: hour.question, side: 'Up', amount: 5 }, key))
                    .error
            );
            const whole = await all(w, p);
            await change(w, p, id, { paused: true });
            await calm(async () => (await w.store.get('agents', id)).away);
            for (const other of list.filter(r => r.key !== '1h').slice(0, 2)) {
                assert.ok(!(await bet(w, q, other, 2)).error);
                const { back } = await row(w, p, id);
                w.force.pay = 'slow';
                assert.match((await change(w, p, id, { paused: false }, back)).error, /did not confirm in time/);
                w.during = async () => w.arrive();
                for (const [k, c] of Object.entries(await w.store.all('calls')))
                    if (c.question === other.question)
                        await w.store.set('calls', k, { ...c, open: c.open - 7200, close: c.close - 7200 });
                await calm(
                    async () => !(await w.store.get('topups', id)) && !(await w.store.get('agents', id)).leaving
                );
            }
            const { back } = await row(w, p, id);
            near(back, 35, 'starting it again asks for');
            assert.equal((await change(w, p, id, { paused: false }, back)).error, undefined);
            await holds(w, p, id, whole, 'late payment');
            w.stop();
        },
        async () => {
            // More money for it, whose answer is lost, then a stop. In the second one the answer to sending that money back is lost too.
            const w = await start(),
                [p, q] = w.people;
            for (const [who, had, add, again] of [
                [p, 11, 8, false],
                [q, 20, 7, true]
            ]) {
                const { id } = await make(w, who, had),
                    whole = await all(w, who);
                w.force.pay = 'lost';
                w.quiet = 1500;
                assert.match((await change(w, who, id, { add }, add)).error, /did not confirm in time/);
                if (again) w.force.home = 'lost';
                await change(w, who, id, { paused: true });
                await calm(async () => (await w.store.get('agents', id)).home && !(await w.store.get('topups', id)));
                await nap(400);
                const { back } = await row(w, who, id);
                near(back, had, 'starting it again asks for');
                near(await all(w, who), whole, 'all its owner has, stopped');
                assert.equal((await change(w, who, id, { paused: false }, back)).error, undefined);
                await holds(w, who, id, whole, 'lost answer');
            }
            w.stop();
        },
        async () => {
            // A stop whose answer is lost, then a start with $10 more: it asks for what isn't there any more. And a budget sent for one that has money changes nothing.
            const w = await start(),
                [p, q] = w.people,
                { id } = await make(w, p, 20),
                whole = await all(w, p);
            w.force.home = 'lost';
            w.quiet = 1500;
            await change(w, p, id, { paused: true });
            await calm(async () => (await w.store.get('agents', id)).leaving && (await its(w, id)) === 0);
            await calm(() => Date.now() > [...w.fate.values()].at(-1).from);
            assert.ok((await change(w, p, id, { paused: false, add: 10 }, 10)).error);
            await calm(async () => (await w.store.get('agents', id)).home);
            near(await all(w, p), whole, 'all its owner has, after a start that was refused');
            const other = await make(w, q, 20);
            assert.match((await change(w, q, other.id, { budget: 30 }, 30)).error, /use add/);
            await holds(w, q, other.id, 700, 'a budget on top');
            w.stop();
        },
        async () => {
            // A stopped agent's last win comes home, also when the first look after the payout is told what was there before it.
            const w = await start(),
                [p] = w.people,
                { id, key } = await make(w, p, 10),
                round = (await rounds(w)).find(r => r.key === '1h'),
                seat = (await w.store.get('agents', id)).account;
            assert.ok(
                !(await w.ask('POST', '/api/agent/calls', { question: round.question, side: 'Up', amount: 5 }, key))
                    .error
            );
            await change(w, p, id, { paused: true });
            await calm(async () => w.st.cash[seat] === 0);
            const { purseOf } = w.book;
            let old = 0;
            w.book.purseOf = async k => {
                const now = await purseOf(k);
                if (k === seat && now.cash && !old++) return { ...now, cash: 0 };
                return now;
            }; // one look is a ledger behind
            w.st.markets[round.market].result = 1000;
            for (const [k, c] of Object.entries(await w.store.all('calls')))
                await w.store.set('calls', k, { ...c, open: c.open - 7200, close: c.close - 7200 });
            await calm(async () => (await w.store.get('agents', id)).home);
            assert.equal(old > 0, true);
            near(w.st.cash[seat], 0, 'left behind in its account');
            near(
                w.st.wallet[p.a],
                495 + Object.values(await w.store.all('calls'))[0].shares,
                'its win is with its owner'
            );
            w.stop();
        },

        async () => {
            // Cash is what's there, to the cent: not one more, or a bet of all of it is refused, and not one less with both sides of a round in hand.
            const w = await start(),
                [p] = w.people,
                [round] = await rounds(w),
                cash = async () => {
                    const me = await w.hunch.me(p.a);
                    return cents(me.cash - me.usdc);
                }; // without the wallet's
            w.st.cash[p.id] = 989.996;
            assert.equal(await cash(), 989.99);
            assert.match((await bet(w, p, round, 990)).error, /you have 989\.99 USDC/);
            w.st.cash[p.id] = 1000;
            assert.equal(await cash(), 1000);
            for (const [amount, side] of [
                [10, 0],
                [20, 1]
            ])
                assert.ok(!(await bet(w, p, round, amount, side)).error);
            const mine = async () => Object.values(await w.store.all('calls')).filter(c => c.account === p.a);
            await calm(async () => (await mine()).every(c => !c.pending));
            const pairs = Math.min(
                ...['Up', 'Down'].map(
                    await mine().then(
                        calls => side => calls.filter(c => c.side === side).reduce((s, c) => s + c.shares, 0)
                    )
                )
            );
            assert.ok(pairs > 5);
            for (const more of [0, 0.0001, 0.003, 0.005, 0.007, 0.0099]) {
                w.st.cash[p.id] = 970 + pairs + more;
                assert.equal(await cash(), 970, `both sides in hand, and ${more} more`);
            }
            w.stop();
        },
        async () => {
            // A round that just ended is too early for Stellar's clock, a few seconds behind. That's no trouble worth a word, and the next pass pays. A minute later it is.
            const w = await start(),
                [p, q] = w.people,
                [one, two] = await rounds(w),
                said = [],
                say = console.error;
            console.error = (...a) => {
                said.push(a.join(' '));
                say(...a);
            };
            for (const [who, round, ago] of [
                [p, one, 2],
                [q, two, 90]
            ]) {
                assert.ok(!(await bet(w, who, round, 5)).error);
                w.during = async () => {
                    throw new Error('HostError: Error(Contract, #9)');
                };
                for (const [k, c] of Object.entries(await w.store.all('calls')))
                    if (c.question === round.question) {
                        const back = Math.ceil(c.close - Date.now() / 1000) + ago;
                        await w.store.set('calls', k, { ...c, open: c.open - back, close: c.close - back });
                    }
                await calm(() => w.store.get('book-paid', round.question));
                assert.equal(
                    said.some(s => s.includes(`${round.question} could not be settled`)),
                    ago === 90,
                    `${ago} seconds after it ended`
                );
            }
            w.stop();
        },
        async () => {
            // Somebody takes a waiting order and lunch hears of it only after the round was paid: its winner is paid all the same. An agent's account nobody can read holds nobody up.
            const w = await start(),
                [p, q] = w.people,
                round = (await rounds(w)).find(r => r.key === '1h');
            w.deaf = true;
            const { purseOf } = w.book;
            w.book.purseOf = async k => {
                if (k === 999) throw new Error('no answer');
                return purseOf(k);
            };
            w.fate.set('lost', { ok: true, from: 0, got: { value: 999n } });
            await w.store.set('openings', 'x', {
                id: 'x',
                agent: { owner: q.a, budget: 10 },
                hash: 'lost',
                at: Date.now(),
                run: 'before'
            });
            assert.ok(!(await bet(w, p, round, 2)).error);
            const o = await order(w, q, round, 5, 5500);
            assert.ok(o.id, o.error);
            const k = `${q.id}:${round.market}`;
            await calm(() => w.st.shares[k] > 0);
            const won = w.st.shares[k] / UNIT,
                had = w.st.cash[q.id];
            await w.store.set('orders', o.id, { ...(await w.store.get('orders', o.id)), stops: Date.now() / 1000 - 7 });
            await calm(async () => (await w.store.get('orders', o.id)).state !== 'open');
            w.st.markets[round.market].result = 1000;
            for (const map of ['calls', 'orders'])
                for (const [id, c] of Object.entries(await w.store.all(map)))
                    if (c.question === round.question)
                        await w.store.set(map, id, { ...c, open: c.open - 7200, close: c.close - 7200 });
            await calm(() => w.st.shares[k] === 0);
            near(w.st.cash[q.id] - had, won, 'what the winner was paid');
            w.stop();
        },
        async () => {
            // Placing an order gets no answer though it went in, somebody takes all of it, and then lunch looks the answer up: it doesn't come back as open.
            const w = await start(),
                [p] = w.people,
                round = (await rounds(w)).find(r => r.key === '1h');
            w.force.order = 'lost';
            w.quiet = 1200;
            await order(w, p, round, 5, 3000);
            const o = Object.values(await w.store.all('orders')).find(o => o.state === 'placing'),
                key = `${p.id}:${o.n}`,
                on = w.st.orders[key];
            assert.ok(on);
            delete w.st.orders[key];
            w.log.push({
                name: 'filled',
                data: { maker: p.id, n: o.n, taker: 77, bid: true, price: on.price, size: on.left, market: on.market },
                t: Date.now(),
                id: 'all'
            });
            await calm(async () => (await w.store.get('orders', o.id)).state === 'filled');
            await calm(async () => !Object.values(await w.store.all('sends')).some(Boolean));
            await nap(400);
            assert.equal((await w.store.get('orders', o.id)).state, 'filled');
            w.stop();
        },
        async () => {
            // Orders that ran out come off one at a time: payouts and new rounds leave through the same line.
            const w = await start(),
                [p] = w.people,
                round = (await rounds(w)).find(r => r.key === '1h'),
                o = await order(w, p, round, 5, 500),
                mine = await w.store.get('orders', o.id),
                on = w.st.orders[`${p.id}:${mine.n}`];
            let now = 0,
                most = 0;
            const { sweep } = w.book;
            w.book.sweep = async (...a) => {
                most = Math.max(most, ++now);
                await nap(5);
                try {
                    return await sweep(...a);
                } finally {
                    now--;
                }
            };
            for (let i = 1; i < 12; i++) {
                w.st.orders[`${p.id}:${i}`] = { ...on, n: i };
                await w.store.set('orders', `x${i}`, { ...mine, id: `x${i}`, n: i });
            }
            for (const [k, r] of Object.entries(await w.store.all('orders')))
                await w.store.set('orders', k, { ...r, stops: Date.now() / 1000 - 10 });
            await calm(async () => Object.values(await w.store.all('orders')).every(r => r.state === 'expired'));
            assert.equal(most, 1);
            assert.deepEqual(Object.keys(w.st.orders), []);
            w.stop();
        },

        async () => {
            // Three pulled bets in an hour and it's a pause. Only what a player can do themselves counts: not a Stellar that's full, silent or late, and not an order somebody else was faster to take.
            const w = await start(),
                [p, q] = w.people,
                round = (await rounds(w)).find(r => r.key === '1h'),
                { bet: real } = w.book,
                strikes = async () => Object.values(await w.store.all('burned')).filter(Boolean).length;
            const fails = async (error, who) => {
                w.book.bet = async () => {
                    throw error;
                };
                for (let i = 0; i < 3; i++) await bet(w, who, round, 1);
                w.book.bet = real;
            };
            for (const e of [
                { code: -32004, message: 'preflight queue full; retry later' },
                new Error('timeout of 15000 ms exceeded'),
                new Error('it waited too long to go out, so nobody sent it'),
                new Error('HostError: Error(Contract, #2)'),
                new Error('HostError: Error(Budget, ExceededLimit)')
            ]) {
                await fails(e, p);
                assert.equal(await strikes(), 0, e.message);
            }
            assert.equal((await bet(w, p, round, 1)).error, undefined);
            await fails(new Error('HostError: Error(Contract, #4)'), q);
            assert.equal(await strikes(), 3);
            assert.match((await bet(w, q, round, 1)).error, /3 of your calls lost their lunch money/);
            w.stop();
        },
        async () => {
            // Taking an order off, straight on the contract, with lunch's price on its way is the same free look, and counts. Taken off at any other time it doesn't.
            const w = await start(),
                [p] = w.people,
                round = (await rounds(w)).find(r => r.key === '1h'),
                strikes = async () => Object.values(await w.store.all('burned')).filter(Boolean).length,
                off = async o =>
                    w.book.relay({ fn: 'cancel', args: [BigInt(p.id), BigInt((await w.store.get('orders', o.id)).n)] }); // straight on the contract
            const calmly = await order(w, p, round, 2, 500);
            await off(calmly);
            await calm(async () => (await w.store.get('orders', calmly.id)).state === 'cancelled');
            assert.equal(await strikes(), 0);
            let go;
            const { take } = w.book;
            w.book.take = async a => {
                go ??= 1;
                await calm(() => go === 2);
                return take(a);
            };
            const o = await order(w, p, round, 5, 5500);
            await calm(() => go === 1);
            await off(o);
            await calm(async () => (await w.store.get('orders', o.id)).state === 'cancelled');
            go = 2;
            await calm(async () => (await strikes()) === 1);
            w.stop();
        },
        async () => {
            // The book's news is read again when what follows from it couldn't be written down, and counted once.
            const { Makers } = await import('../makers.js'),
                m = new Makers('https://127.0.0.1:1', S.StrKey.encodeContract(Buffer.alloc(32, 9))),
                news = (id, name, data) => ({
                    id,
                    topic: [S.nativeToScVal(name, { type: 'symbol' }), S.nativeToScVal(4n)],
                    value: S.nativeToScVal(data),
                    ledgerClosedAt: new Date().toISOString()
                });
            const pages = {
                undefined: [news('01', 'rested', { account: 2n, n: 5n, bid: true, price: 500n, left: 100n })],
                a: [news('02', 'filled', { maker: 2n, n: 5n, taker: 3n, bid: true, price: 500n, size: 30n })]
            };
            m.server = {
                getLatestLedger: async () => ({ sequence: 9000 }),
                getEvents: async ({ cursor }) => ({
                    events: pages[cursor] ?? [],
                    cursor: cursor ? 'b' : 'a',
                    latestLedger: 9000
                })
            };
            Object.assign(S.rpc.Server.prototype, m.server);
            let fails = 2,
                told = 0;
            m.onFill = async () => {
                if (fails-- > 0) throw new Error('the disk is full');
                told++;
            };
            await m.poll();
            for (let i = 0; i < 2; i++) await assert.rejects(m.poll(), /disk/);
            await m.poll();
            assert.equal(m.orders(4)[0].left, 70);
            assert.equal(told, 1);
        }
    ].map(part => part())
);
console.log('money: all checks pass');
process.exit(0);
