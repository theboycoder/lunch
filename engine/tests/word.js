// What a key signs, against the contract's own idea of the same call, and read back. Run: node tests/word.js
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import * as S from '@stellar/stellar-sdk';
import { betArgs, cancelArgs, LUNCH, meetArgs, orderArgs, readWord, word } from '../word.js';

const spec = await S.contract.Spec.fromWasm(
        readFileSync(new URL('../../contracts/built/signed.wasm', import.meta.url))
    ),
    same = (mine, fn, args) =>
        assert.deepEqual(
            mine.map(v => v.toXDR('base64')),
            spec.funcArgsToScVals(fn, args).map(v => v.toXDR('base64')),
            fn
        );
const BOOK = S.StrKey.encodeContract(Buffer.alloc(32, 7)),
    key = S.Keypair.random();
const down = { account: 12, market: 345, side: 1, price: 480, size: 19_607_000, spend: 100_000_000 };
const bet = { account: 12n, by: LUNCH, market: 345n, bid: false, price: 520, size: 19_607_000n, spend: 100_000_000n },
    quote = { maker: 0n, price: 520, size: 7000n };
same(
    [
        ...betArgs(S, down),
        ...meetArgs(
            S,
            [
                [3, 1_798_000_000_123, 5000],
                [4, 1, 7000]
            ],
            quote
        )
    ],
    'bet',
    {
        bet,
        against: [
            [3n, 1_798_000_000_123n, 5000n],
            [4n, 1n, 7000n]
        ],
        quote
    }
);
same([...betArgs(S, { ...down, side: 0 }), ...meetArgs(S, [], null)], 'bet', {
    bet: { ...bet, bid: true, price: 480 },
    against: [],
    quote: undefined
});
same(orderArgs(S, { account: 12, n: 99, market: 345, side: 1, price: 400, size: 5000 }), 'order', {
    by: LUNCH,
    account: 12n,
    n: 99n,
    market: 345n,
    bid: false,
    price: 600,
    size: 5000n,
    against: [],
    rest: true
});
same(cancelArgs(S, { account: 12, n: 99 }), 'cancel', { account: 12n, n: 99n });

const signed = await word(S, { key, contract: BOOK, fn: 'bet', args: betArgs(S, down), until: 77 }),
    text = signed.toXDR('base64'),
    back = readWord(S, text, BOOK);
assert.deepEqual([back.fn, back.until, back.args], ['bet', 77, [bet]]);
assert.equal(back.words[0].toXDR('base64'), betArgs(S, down)[0].toXDR('base64'));
for (const bad of ['', 'AAAA', 7, null, undefined, text.slice(0, -8)])
    assert.equal(readWord(S, bad, BOOK), null, 'nonsense is nothing');
assert.equal(readWord(S, text, S.StrKey.encodeContract(Buffer.alloc(32, 8))), null, 'nor is one for another contract');
// A browser's own key, that nobody can copy out, signs the same way.
const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify']),
    id = S.StrKey.encodeEd25519PublicKey(Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)));
const device = {
    publicKey: () => id,
    browser: async bytes => ({
        signature: new Uint8Array(await crypto.subtle.sign('Ed25519', pair.privateKey, bytes)),
        publicKey: id
    })
};
assert.equal(
    readWord(
        S,
        (
            await word(S, {
                key: device,
                contract: BOOK,
                fn: 'cancel',
                args: cancelArgs(S, { account: 1, n: 2 }),
                until: 9
            })
        ).toXDR('base64'),
        BOOK
    ).fn,
    'cancel'
);
console.log('word: all checks pass');
