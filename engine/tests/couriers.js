// Deliveries go side by side, each carried by its own account, and lunch's key still signs for every one. node tests/couriers.js
import assert from 'node:assert/strict';
import {
    Account,
    Keypair,
    nativeToScVal,
    Networks,
    scValToNative,
    SorobanDataBuilder,
    StrKey
} from '@stellar/stellar-sdk';
import { Contract } from '../contract.js';
const lunch = Keypair.random(),
    id = StrKey.encodeContract(Buffer.alloc(32, 7)),
    nap = ms => new Promise(r => setTimeout(r, ms)),
    gone = new Map();
let on = 0,
    most = 0;
const server = {
    getAccount: async a => new Account(a, '1'),
    getLatestLedger: async () => ({ sequence: 100 }),
    simulateTransaction: async () => ({
        _parsed: true,
        id: '1',
        latestLedger: 100,
        minResourceFee: '100',
        transactionData: new SorobanDataBuilder(),
        events: [],
        result: { auth: [], retval: nativeToScVal(null) }
    }),
    sendTransaction: async tx => {
        most = Math.max(most, ++on);
        gone.set(Buffer.from(tx.hash()).toString('hex'), { tx, at: Date.now() });
        return { status: 'PENDING' };
    },
    getTransaction: async hash => {
        const g = gone.get(hash);
        if (Date.now() - g.at < 300) return { status: 'NOT_FOUND' };
        if (!g.done) {
            g.done = true;
            on--;
        }
        return { status: 'SUCCESS', returnValue: nativeToScVal(1) };
    }
};
const book = new Contract(
        id,
        lunch.publicKey(),
        { options: { server, networkPassphrase: Networks.TESTNET } },
        '100',
        lunch
    ),
    bet = n => book.deliver('bet', [nativeToScVal(n)], []);
// With nobody hired, one at a time, from lunch's own account.
await Promise.all([bet(1), bet(2), bet(3)]);
assert.equal(most, 1);
assert.ok([...gone.values()].every(({ tx }) => tx.source === lunch.publicKey()));
// With four, eight at once go four by four. The carrier's account sends it, lunch's signature is inside, and it names exactly this call.
gone.clear();
most = 0;
const four = Array.from({ length: 4 }, () => Keypair.random());
book.hire(four);
const got = await Promise.all(Array.from({ length: 8 }, (_, i) => bet(i)));
assert.ok(
    got.every(g => Number(g.result) === 1),
    String(got[0].result)
);
assert.equal(most, 4);
const by = [...gone.values()].map(({ tx }) => tx.source);
assert.deepEqual([...new Set(by)].sort(), four.map(k => k.publicKey()).sort());
for (const { tx } of gone.values()) {
    const [a, ...rest] = tx.operations[0].auth,
        x = a.toXdrObject();
    assert.equal(rest.length, 0);
    assert.match(
        JSON.stringify(x.credentials, (k, v) => (typeof v === 'bigint' ? String(v) : v)),
        /address/i
    );
    assert.equal(tx.operations[0].source, undefined);
}
// One that fails holds nobody else up.
const real = server.sendTransaction;
server.sendTransaction = async tx =>
    scValToNative(tx.operations[0].func.invokeContract.args[0]) === 99n ||
    scValToNative(tx.operations[0].func.invokeContract.args[0]) === 99
        ? { status: 'ERROR' }
        : real(tx);
const mixed = await Promise.allSettled([bet(99), bet(1), bet(2), bet(3), bet(4)]);
assert.deepEqual(
    mixed.map(m => m.status),
    ['rejected', 'fulfilled', 'fulfilled', 'fulfilled', 'fulfilled']
);
// A bet carries more room than its rehearsal used, and pays for it: somebody else's can land in between (27 Dec: 1,160 bytes written, 1,032 allowed).
server.sendTransaction = real;
const plain = server.simulateTransaction;
server.simulateTransaction = async () => ({
    ...(await plain()),
    transactionData: new SorobanDataBuilder().setResources(4_000_000, 500, 1032)
});
gone.clear();
await bet(5);
const [{ tx: sent }] = gone.values(),
    { resources, resourceFee } = sent.toEnvelope().value.tx.ext.value;
assert.deepEqual([resources.instructions, resources.diskReadBytes, resources.writeBytes], [5_000_000, 2548, 3080]);
assert.equal(resourceFee, 100_100n);
assert.equal(BigInt(sent.fee), 100_200n);
await nap(1);
console.log('couriers: all checks pass');
