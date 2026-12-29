// The tap: a crowd shares one payment, nobody is ever paid twice, and one bad address doesn't hold the others up. node tests/tap.js
import assert from 'node:assert/strict';
import { Account, Asset, Keypair, Networks, Operation, TransactionBuilder } from '@stellar/stellar-sdk';
import { allowed, codeOf, Tap, USDC_ISSUER, usdcOf } from '../usdc.js';
const kv = new Map(),
    store = { get: async (m, k) => kv.get(m + k) ?? null, set: async (m, k, v) => void kv.set(m + k, v) },
    who = n => Array.from({ length: n }, () => Keypair.random().publicKey());
const key = Keypair.random(),
    sent = [];
let answer = async tx => ({ hash: codeOf(tx) }),
    found = false; // false: Stellar says no, true: it's in, null: no answer
const ledger = {
    account: async () => new Account(key.publicKey(), String(sent.length)),
    send: async tx => {
        sent.push(tx.operations.map(o => o.destination));
        await new Promise(r => setTimeout(r, 20));
        return answer(tx);
    },
    landed: async () => found
};
const tap = new Tap(key, store, { ledger, has: async a => (a === 'none' ? null : '0') }),
    error = console.error;
console.error = () => {};
// Twenty at once, one of them asking twice: two payments, twenty people, everyone paid once.
let all = who(20),
    got = await Promise.all([...all, all[3]].map(a => tap.give(a)));
assert.ok(got.every(g => g.success));
assert.ok(sent.length <= 2);
assert.deepEqual(sent.flat().sort(), [...all].sort());
assert.equal((await tap.give(all[0])).reason, 'already_given');
assert.equal((await tap.give('none')).reason, 'trustline_required');
// One that can't be paid: the others go again without it, and it may ask again.
sent.length = 0;
all = who(3);
const bad = all[1];
answer = async tx => {
    const no = tx.operations.map(o => o.destination !== bad);
    return no.includes(false) ? { failed: 'refused', no } : { hash: codeOf(tx) };
};
kv.set('startergate', 0);
got = await Promise.all(all.map(a => tap.give(a)));
assert.deepEqual(
    got.map(g => g.success),
    [true, false, true]
);
assert.equal(await store.get('starter', bad), null);
// No answer at all: it may have gone in, so it isn't sent again until Stellar says it didn't.
answer = async () => ({ failed: 'timeout' });
const [a] = who(1);
assert.equal((await tap.give(a)).success, false);
assert.ok((await store.get('starter', a)).sending);
const n = sent.length;
assert.equal((await tap.give(a)).reason, 'tap_busy');
assert.equal(sent.length, n);
found = true;
assert.equal((await tap.give(a)).success, true, 'it did go in: told once, so it counts as money added');
assert.equal((await tap.give(a)).reason, 'already_given');
console.error = error;
// The first 1,000 comes with the trustline. Told once that it's in, then once a day like anybody, and never handed out that way again.
found = false;
{
    const p = Keypair.random().publicKey(),
        t = new Tap(key, store, { ledger, has: async () => null, open: async a => new Account(a, '1') }),
        tx = TransactionBuilder.fromXDR(await t.first(p), Networks.TESTNET),
        was = sent.length;
    assert.deepEqual(
        tx.operations.map(o => [o.type, o.source ?? null, o.destination ?? null]),
        [
            ['changeTrust', null, null],
            ['payment', key.publicKey(), p]
        ]
    );
    assert.ok(await t.first(p), 'turned down in the wallet: they may ask again');
    const again = TransactionBuilder.fromXDR(await t.first(p), Networks.TESTNET);
    await t.came(p, codeOf(again));
    const g = await t.give(p);
    assert.deepEqual([g.success, g.amount, g.txHash], [true, 1000, codeOf(again)]);
    assert.equal((await t.give(p)).reason, 'already_given');
    assert.equal(await t.first(p), null);
    assert.equal(sent.length, was);
}
{
    const p = Keypair.random().publicKey();
    let holds = null;
    const t = new Tap(key, store, { ledger, has: async () => holds, open: async a => new Account(a, '1') });
    assert.ok(await t.first(p));
    holds = '1000';
    assert.equal(await t.first(p), null, 'it went in without lunch being told: no second gift');
}
// Asked twice before signing: it's the same gift, so the older one can't go in behind the newer one's back. Once their account has moved on, that one is dead: no other until it's sure.
{
    const p = Keypair.random().publicKey();
    let at = '1';
    const t = new Tap(key, store, { ledger, has: async () => null, open: async a => new Account(a, at) }),
        [one, two] = await Promise.all([t.first(p), t.first(p)]);
    await new Promise(done => setTimeout(done, 1100));
    assert.ok(one && one === two && one === (await t.first(p)));
    at = '2';
    assert.equal(await t.first(p), null);
}
// Spent and the trustline taken off again: it looks like a new wallet, and Stellar knows better. When Stellar doesn't say, it isn't a new one either.
{
    const p = Keypair.random().publicKey(),
        t = new Tap(key, store, { ledger, has: async () => null, open: async a => new Account(a, '1') });
    assert.ok(await t.first(p));
    found = true;
    assert.equal(await t.first(p), null, 'it had its 1,000');
    found = null;
    await assert.rejects(t.first(p), /busy/);
}
// What lunch relays: that gift from lunch to them, and nothing dressed up as it.
{
    const me = Keypair.random().publicKey(),
        usdc = new Asset('USDC', USDC_ISSUER),
        build = (...ops) =>
            ops
                .reduce(
                    (b, o) => b.addOperation(o),
                    new TransactionBuilder(new Account(me, '1'), { fee: '100', networkPassphrase: Networks.TESTNET })
                )
                .setTimeout(60)
                .build(),
        trust = Operation.changeTrust({ asset: usdc }),
        pay = o => Operation.payment({ source: USDC_ISSUER, destination: me, asset: usdc, amount: '1000', ...o });
    assert.ok(allowed(me, build(trust), 'x'));
    assert.ok(allowed(me, build(trust, pay()), 'x'));
    for (const bad of [
        [pay()],
        [trust, pay({ source: undefined })],
        [trust, pay({ destination: key.publicKey() })],
        [trust, pay({ asset: Asset.native() })],
        [trust, pay(), pay()],
        [pay(), trust]
    ])
        assert.ok(!allowed(me, build(...bad), 'x'));
}
// A balance: what they hold, null without the trustline, and no answer is an error, never "nothing there".
{
    const me = Keypair.random().publicKey(),
        from = f => ({ getLedgerEntries: async () => ({ entries: f() }) }),
        says = m => () => {
            throw new Error(m);
        };
    assert.equal(
        await usdcOf(
            me,
            from(() => [{ val: { value: { balance: 10_000_000_000n } } }])
        ),
        '1000.0000000'
    );
    assert.equal(
        await usdcOf(
            me,
            from(() => [])
        ),
        null
    );
    for (const down of ['timeout of 15000ms exceeded', 'Trustline for USDC:G not found for a'])
        await assert.rejects(usdcOf(me, from(says(down))), e => e.status === 503); // the SDK says that for a server that's down, too
}
console.log('tap: all checks pass');
