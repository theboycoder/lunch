// Money into and out of an agent's XLM wallet: the real Zenex and Copier on a stand-in ledger. node tests-pay.mjs
import assert from 'node:assert/strict';
import { Account, Asset, Keypair, Networks, TransactionBuilder, rpc, xdr } from '@stellar/stellar-sdk';

const usdc = new Map(),
    landed = new Set(),
    failed = new Set(),
    seq = new Map(),
    net = { silent: false, refuseTo: null },
    TEST = 'CDPGG2OUNFOQGYQWZRNZ45LKNEWFX22NI43UWU64CAB5W63ITZ4VQCNX';
const last = a => seq.get(a) ?? 100n,
    hashOf = tx => tx.hash().toString('hex'),
    pause = ms => new Promise(done => setTimeout(done, ms));
function apply(tx) {
    if (landed.has(hashOf(tx)) || BigInt(tx.sequence) !== last(tx.source) + 1n) return false;
    seq.set(tx.source, BigInt(tx.sequence));
    landed.add(hashOf(tx));
    for (const o of tx.operations)
        if (o.type === 'payment') {
            const n = Number(o.amount),
                has = usdc.get(tx.source) ?? 0;
            if (net.refuseTo === o.destination || has < n) {
                failed.add(hashOf(tx));
                return true;
            } // it's in the ledger, as one that failed
            usdc.set(tx.source, has - n);
            usdc.set(o.destination, (usdc.get(o.destination) ?? 0) + n);
        }
    return true;
}
Object.assign(rpc.Server.prototype, {
    getAccount: async a => new Account(a, String(last(a))),
    sendTransaction: async tx => ({ status: apply(tx) ? 'PENDING' : 'ERROR', hash: hashOf(tx) }),
    getTransaction: async h => ({ status: failed.has(h) ? 'FAILED' : landed.has(h) ? 'SUCCESS' : 'NOT_FOUND' }),
    pollTransaction: async h => ({
        status: failed.has(h) ? 'FAILED' : !net.silent && landed.has(h) ? 'SUCCESS' : 'NOT_FOUND'
    })
});
const online = globalThis.fetch,
    offline = (globalThis.fetch = async url => {
        if (/friendbot/.test(String(url))) return { ok: true, json: async () => ({}) };
        throw new Error('offline: ' + url);
    });
const { Zenex, holds } = await import('../zenex.js'),
    { Copier } = await import('../copy.js');

const heard = console.error;
console.error = () => {}; // refusals on purpose
const rule = { side: 'up' },
    sign = (tx, key) => {
        const t = TransactionBuilder.fromXDR(tx.xdr, Networks.TESTNET);
        t.sign(key);
        return t.toXDR();
    };
function world() {
    const data = {},
        open = new Map(),
        store = {
            get: async (n, k) => structuredClone(data[n + k]),
            set: async (n, k, v) => {
                data[n + k] = structuredClone(v);
            }
        };
    const start = () => {
        const zenex = new Zenex({
            price: async () => ({ price: 0.12, bid: 0.12, ask: 0.12 }),
            market: TEST,
            issuer: Keypair.random().publicKey(),
            store
        });
        zenex.mine = async a => ({ usdc: usdc.get(a) ?? 0, open: open.get(a) ?? [] });
        zenex.past = async () => [];
        const copier = new Copier({ zenex, store, secret: 'S', price: async () => ({ price: 0.12 }) });
        copier.hours = async () => [];
        return { zenex, copier };
    };
    const key = Keypair.random(),
        id = key.publicKey();
    usdc.set(id, 1000);
    const w = {
        ...start(),
        key,
        id,
        open,
        data,
        all: () => data['perp-copiesall'] ?? {},
        restart: () => Object.assign(w, start()),
        later: ms => {
            for (const c of Object.values(w.all())) {
                c.made -= ms;
                c.next = 0;
                for (const p of c.pays ?? []) p.until -= ms;
            }
        }
    };
    w.on = async (budget, agent = 'its') => {
        const made = await w.copier.make(w.id, { rule, budget, agent });
        await w.copier.fund(w.id, made.id, sign(made, key));
        return made.id;
    };
    return w;
}
{
    // Switched off: nothing opens, whoever asks.
    const z = new Zenex({
        price: async () => {
            throw new Error('never asked');
        },
        market: TEST,
        issuer: Keypair.random().publicKey(),
        store: {},
        held: () => 'no new bets right now'
    });
    await assert.rejects(z.open('G', { way: 1, margin: 10, boost: 2 }), /no new bets/);
}
{
    // One payment starts one agent, once, and can't stand in for another.
    const w = world(),
        a = await w.copier.make(w.id, { rule, budget: 20 }),
        b = await w.copier.make(w.id, { rule, budget: 1000 }),
        paid = sign(a, w.key);
    await w.copier.fund(w.id, a.id, paid);
    await assert.rejects(w.copier.fund(w.id, b.id, paid), /not the payment/);
    await assert.rejects(w.copier.fund(w.id, a.id, paid), /already running/);
    await w.copier.more(w.id, a.id, 1000);
    await assert.rejects(w.copier.fund(w.id, a.id, paid), /not the payment/);
    assert.deepEqual([w.all()[a.id].budget, w.all()[b.id].state, usdc.get(w.id)], [20, 'new', 980]);
    const more = await w.copier.more(w.id, a.id, 30);
    assert.equal((await w.zenex.send(w.id, sign(more, w.key))).ok, false); // not through the ordinary way in, where nothing counts it
    assert.equal((await w.copier.fund(w.id, a.id, sign(more, w.key))).budget, 50);
}
{
    // The payment lands but the answer never comes, or lunch stops right then: the money goes back by itself.
    const w = world(),
        a = await w.copier.make(w.id, { rule, budget: 500 });
    net.silent = true;
    await assert.rejects(w.copier.fund(w.id, a.id, sign(a, w.key)), /comes back/);
    net.silent = false;
    assert.equal(usdc.get(w.id), 500);
    w.restart();
    await w.copier.tick();
    assert.deepEqual([usdc.get(w.id), w.all()[a.id].state], [1000, 'done']);
    await w.copier.tick();
    assert.equal(usdc.get(w.id), 1000);
}
{
    // The same for more money: it's added. One nobody ever paid for comes off the list, and one that was paid some other way pays back.
    const w = world(),
        id = await w.on(100),
        more = await w.copier.more(w.id, id, 50);
    net.silent = true;
    await assert.rejects(w.copier.fund(w.id, id, sign(more, w.key)), /added by itself/);
    net.silent = false;
    await w.copier.tick();
    assert.deepEqual([w.all()[id].budget, w.all()[id].worth, w.all()[id].pays], [150, 150, []]);
    const none = await w.copier.make(w.id, { rule, budget: 20 }),
        side = await w.copier.make(w.id, { rule, budget: 40 });
    await new rpc.Server('https://x.y').sendTransaction(
        TransactionBuilder.fromXDR(sign(side, w.key), Networks.TESTNET)
    );
    await w.copier.tick();
    assert.ok(w.all()[none.id]);
    w.later(400_000);
    await w.copier.tick();
    assert.ok(!w.all()[none.id]);
    assert.deepEqual([w.all()[side.id].state, usdc.get(w.id)], ['done', 850]);
}
{
    // Stop pressed while money is on its way in, behind its own slow turn: nothing is left behind.
    const w = world(),
        id = await w.on(20),
        signed = sign(await w.copier.more(w.id, id, 300), w.key),
        real = w.zenex.mine;
    let go;
    const hold = new Promise(done => {
        go = done;
    });
    w.zenex.mine = async a => {
        if (a === w.all()[id].wallet) await hold;
        return real(a);
    };
    const pass = w.copier.tick();
    await pause(20);
    const adding = assert.rejects(w.copier.fund(w.id, id, signed), /nothing was sent/);
    await w.copier.stop(w.id, id);
    go();
    await pass;
    await adding;
    await w.copier.tick();
    assert.deepEqual([w.all()[id].state, usdc.get(w.all()[id].wallet), usdc.get(w.id)], ['done', 0, 1000]);
}
{
    // Another agent's slow turn holds up nobody else.
    const w = world(),
        busy = await w.on(20),
        id = await w.on(20),
        signed = sign(await w.copier.more(w.id, id, 300), w.key),
        real = w.zenex.mine;
    let go;
    const hold = new Promise(done => {
        go = done;
    });
    w.zenex.mine = async a => {
        if (a === w.all()[busy].wallet) await hold;
        return real(a);
    };
    const pass = w.copier.tick();
    await pause(20);
    await w.copier.fund(w.id, id, signed);
    assert.equal(w.all()[id].worth, 320);
    go();
    await pass;
}
{
    // One look at a wallet that gets no answer: it isn't empty, so what's in it still goes home.
    const w = world(),
        id = await w.on(20),
        real = w.zenex.mine;
    let blind = true;
    w.zenex.mine = async a => ({ ...(await real(a)), ...(blind && a === w.all()[id].wallet && { usdc: null }) });
    await w.copier.stop(w.id, id);
    await w.copier.tick();
    assert.equal(w.all()[id].state, 'stopping');
    blind = false;
    w.later(60_000);
    await w.copier.tick();
    assert.deepEqual([w.all()[id].state, usdc.get(w.all()[id].wallet)], ['done', 0]);
}
{
    // Stop pressed while money is being taken out: it still stops.
    const w = world(),
        id = await w.on(100),
        real = w.zenex.mine;
    let go;
    const hold = new Promise(done => {
        go = done;
    });
    w.zenex.mine = async a => {
        await hold;
        return real(a);
    };
    const taking = w.copier.take(w.id, id, 10);
    await pause(20);
    await w.copier.stop(w.id, id);
    go();
    await taking;
    await w.copier.tick();
    assert.deepEqual([w.all()[id].state, usdc.get(w.id)], ['done', 1000]);
    const b = await w.on(25);
    await assert.rejects(w.copier.take(w.id, b, 16), /at least \$10/);
    await assert.rejects(w.copier.make(w.id, { rule, budget: 9 }), /\$10/);
}
{
    // One that can't be paid back is tried less and less often. One lunch never finished making gives its money back.
    const w = world(),
        id = await w.on(20),
        lost = await w.on(20, null);
    await w.copier.stop(w.id, id);
    net.refuseTo = w.id;
    let tries = 0;
    const sweep = w.zenex.sweep.bind(w.zenex);
    w.zenex.sweep = (...x) => {
        tries++;
        return sweep(...x);
    };
    for (let i = 0; i < 5; i++) await w.copier.tick();
    assert.deepEqual([tries, w.all()[id].state], [1, 'stopping']);
    net.refuseTo = null;
    w.later(700_000);
    await w.copier.tick();
    assert.deepEqual([w.all()[id].state, w.all()[lost].state, usdc.get(w.id)], ['done', 'done', 1000]);
}
{
    // What a trade made is what the chain says, not what the wallet holds: money sent in during one is never a win.
    const w = world(),
        id = await w.on(20),
        c = w.all()[id];
    c.trade = { way: 1, at: Date.now() - 1000, before: 20 };
    usdc.set(c.wallet, 920);
    w.zenex.past = async () => [{ t: Date.now(), profit: -0.1 }];
    await w.copier.tick();
    assert.equal(w.all()[id].log.at(-1).profit, -0.1);
}
console.error = heard;
{
    // Profile lists what your agents finished on XLM, each with whose it was, and never anyone else's.
    const w = world(),
        id = await w.on(20),
        c = w.all()[id];
    w.zenex.past = async a => (a === c.wallet ? [{ t: 5, way: 1, kind: 'close', profit: 1.5 }] : []);
    assert.deepEqual(await w.copier.past(c.owner), [
        { t: 5, way: 1, kind: 'close', profit: 1.5, agent: c.agent ?? id }
    ]);
    assert.deepEqual(await w.copier.past('someone else'), []);
}
{
    // A balance, read off the very thing this SDK hands back. On 12-28 it came out as NaN, and every XLM agent looked broke.
    const me = Keypair.random(),
        usd = new Asset('USDC', Keypair.random().publicKey()),
        entry = balance =>
            new xdr.TrustLineEntry({
                accountId: me.xdrAccountId(),
                asset: usd.toTrustLineXDRObject(),
                balance: xdr.Int64.fromString(balance),
                limit: xdr.Int64.fromString('9'),
                flags: 1,
                ext: new xdr.TrustLineEntryExt(0)
            }),
        from = get => ({
            getLedgerEntries: async () => ({
                entries: [].concat(get() ?? []).map(line => ({ val: { trustLine: () => line } }))
            })
        });
    assert.equal(
        await holds(
            from(() => entry('399500000')),
            me.publicKey(),
            usd
        ),
        39.95
    );
    assert.equal(
        await holds(
            from(() => entry('0')),
            me.publicKey(),
            usd
        ),
        0
    );
    assert.equal(
        await holds(
            from(() => []),
            me.publicKey(),
            usd
        ),
        null
    );
    for (const bad of [
        () => {
            throw new Error('504');
        },
        () => {
            throw new Error('Trustline for USDC not found');
        },
        () => ({ balance: () => undefined }),
        () => ({ balance: 5n })
    ])
        await assert.rejects(holds(from(bad), me.publicKey(), usd), /didn't answer/);
}
{
    // Money out whose answer never came isn't a loss: Stellar knows it left, and until then nothing trades and no more can be taken.
    const made = c => c.worth + (c.taken ?? 0) - c.budget;
    {
        const w = world(),
            id = await w.on(200);
        net.silent = true;
        await assert.rejects(w.copier.take(w.id, id, 100));
        await assert.rejects(w.copier.take(w.id, id, 50), /still on its way/);
        net.silent = false;
        await w.copier.tick();
        const c = w.all()[id];
        assert.deepEqual([c.state, c.worth, c.taken, made(c), c.going, usdc.get(w.id)], ['on', 100, 100, 0, null, 900]);
    }
    {
        const w = world(),
            id = await w.on(200);
        await w.copier.stop(w.id, id);
        net.silent = true;
        await w.copier.tick();
        net.silent = false;
        w.later(3_600_000);
        await w.copier.tick();
        const c = w.all()[id];
        assert.deepEqual([c.state, made(c), usdc.get(w.id)], ['done', 0, 1000]);
    }
}
{
    // Several things asked at once: each payment counts once, none is forgotten, and only one agent is set up at a time.
    const w = world(),
        a = await w.copier.make(w.id, { rule, budget: 100 }),
        paid = sign(a, w.key),
        told = [];
    w.copier.paid = (_, by) => told.push(by);
    await Promise.allSettled([w.copier.fund(w.id, a.id, paid), w.copier.fund(w.id, a.id, paid)]);
    assert.deepEqual([told, usdc.get(w.id)], [[-100], 900]);
    const more = sign(await w.copier.more(w.id, a.id, 20), w.key);
    await Promise.all([w.copier.take(w.id, a.id, 50), w.copier.fund(w.id, a.id, more)]);
    const c = w.all()[a.id];
    assert.deepEqual([c.budget, c.taken, c.worth, usdc.get(c.wallet)], [120, 50, 70, 70]);
    const v = world(),
        got = await Promise.allSettled(Array.from({ length: 12 }, () => v.copier.make(v.id, { rule, budget: 20 })));
    assert.equal(got.filter(g => g.status === 'fulfilled').length, 1);
}
{
    // A server that takes the request and never answers: every request gives up by itself, or one would hold up every stop loss behind it.
    globalThis.fetch = online;
    const { createServer } = await import('node:http'),
        quiet = createServer(() => {}).listen(0, '127.0.0.1');
    await new Promise(done => quiet.once('listening', done));
    const s = new rpc.Server(`http://127.0.0.1:${quiet.address().port}`, { allowHttp: true });
    await Promise.race([s.getLatestLedger().catch(() => {}), pause(50)]);
    assert.equal(s.httpClient.defaults.timeout, 15_000);
    s.httpClient.defaults.timeout = 200;
    await assert.rejects(s.getLatestLedger(), /timeout/);
    quiet.closeAllConnections();
    quiet.close();
    globalThis.fetch = offline;
}
{
    // An agent whose balance reads as nonsense does nothing with it, and one that ended like that pays back after all.
    const w = world(),
        id = await w.on(40),
        real = w.zenex.mine;
    w.zenex.mine = async a => ({ ...(await real(a)), ...(a === w.all()[id].wallet && { usdc: NaN }) });
    await w.copier.tick();
    assert.equal(w.all()[id].worth, 40);
    await assert.rejects(w.copier.now(w.id, id, { way: 1 }), /didn't answer/);
    await w.copier.stop(w.id, id);
    await w.copier.tick();
    assert.equal(w.all()[id].state, 'stopping');
    w.zenex.mine = real;
    w.all()[id].state = 'done';
    w.all()[id].worth = null;
    let back = 0;
    w.copier.paid = async (owner, by) => {
        back += by;
    };
    await w.copier.tick();
    await w.copier.tick();
    assert.deepEqual([w.all()[id].state, w.all()[id].worth, usdc.get(w.id), back], ['done', 40, 1000, 40]);
}
console.log('pay: all checks pass');
process.exit(0);
