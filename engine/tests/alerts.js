// Alerts: what counts as one, when it goes off, that it goes off once, and that what's sent to a browser is sealed the way browsers read it.
import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { Alerts, hearAlert, readAlert } from '../alerts.js';
import { Pusher, readSub, seal } from '../push.js';
const memory = () => {
    const m = new Map(),
        at = n => m.get(n) ?? m.set(n, new Map()).get(n);
    return {
        get: async (n, k) => structuredClone(at(n).get(k)),
        set: async (n, k, v) => {
            at(n).set(k, structuredClone(v));
        },
        all: async n => Object.fromEntries(at(n))
    };
};

for (const [text, want, coin] of [
    ['tell me when XLM drops 5%', { coin: 'xlm', way: 'down', pct: 5 }],
    ['Can you let me know if bitcoin falls 2 percent in an hour?', { coin: 'btc', way: 'down', pct: 2, hours: 1 }],
    ['hey please alert me when btc jumps 3% in a day', { coin: 'btc', way: 'up', pct: 3, hours: 24 }],
    ['notify me when bitcoin hits $120,000', { coin: 'btc', price: 120_000 }],
    ['ping me if btc goes below 100k', { coin: 'btc', price: 100_000 }],
    ['tell me when XLM is over $0.12', { coin: 'xlm', price: 0.12 }],
    ['let me know when lumens reach 12 cents', { coin: 'xlm', price: 0.12 }],
    ['buzz me once lumens climb to 13 cents', { coin: 'xlm', price: 0.13 }],
    ['tell me if XLM moves 4% either way', { coin: 'xlm', way: 'both', pct: 4 }],
    ['alert me when xlm goes up or down 3%', { coin: 'xlm', way: 'both', pct: 3 }],
    ['tell me when it drops 5%', { coin: 'xlm', way: 'down', pct: 5 }, 'xlm'],
    ['text me when XLM drops 6% in 3 days', { coin: 'xlm', way: 'down', pct: 6, hours: 72 }],
    // Not one: a rule, an order, a question, or not clear enough to be sure.
    ...[
        'go long when XLM drops 5%',
        'tell me when XLM drops 5% and buy it',
        'tell me when you open a trade',
        'tell me how often XLM drops 5%',
        'let me know when it drops 5%',
        'tell me when XLM drops',
        'tell me when the round ends',
        'short xlm if bitcoin drops 1%',
        'tell me when to buy',
        'tell me when XLM dropped 5%',
        'what if XLM drops 5%',
        'tell me when XLM or bitcoin drops 5%',
        'stop if I lose 5%',
        'tell me if I should short at 0.12',
        'tell me when XLM drops 500%'
    ].map(t => [t, null])
])
    assert.deepEqual(hearAlert(text, coin), want, text);
assert.equal(readAlert({ coin: 'constructor', price: 1 }), null);
assert.equal(readAlert({ coin: 'xlm', price: Infinity }), null);
assert.equal(readAlert({ coin: 'xlm', way: 'down', pct: '5; x' }), null);

const store = memory(),
    now = { xlm: 0.1, btc: 100_000 },
    bars = Array.from({ length: 200 }, () => ({ c: 0.1, btc: { c: 100_000 } })),
    sent = [];
const make = () =>
    new Alerts({
        store,
        price: async c => now[c],
        bars: async () => bars,
        tell: async (who, note) => {
            sent.push([who, note]);
        }
    });
let alerts = make();
const drop = await alerts.add('ann', { coin: 'xlm', way: 'down', pct: 5 });
assert.equal(drop.text, "I'll tell you when XLM drops 5%, to $0.095.");
assert.equal(
    (await alerts.add('ann', { coin: 'btc', price: 120_000 })).text,
    "I'll tell you when Bitcoin is over $120,000. It's $100,000 now."
);
assert.match((await alerts.add('ann', { coin: 'btc', price: 120_000 })).text, /already/);
assert.equal(
    (await alerts.add('bob', { coin: 'btc', way: 'both', pct: 2, hours: 1 })).text,
    "I'll tell you when Bitcoin moves 2% in an hour. It's $100,000 now."
);
await assert.rejects(alerts.add('ann', { coin: 'xlm', price: 12 }), /long way off/);
assert.deepEqual((await alerts.list('ann')).map(a => [a.title, a.sub]).toSorted(), [
    ['Bitcoin over $120,000', '$100,000 now'],
    ['XLM drops to $0.095', '$0.1 now']
]);
await alerts.look();
assert.equal(sent.length, 0);
now.xlm = 0.0951;
await alerts.look();
assert.equal(sent.length, 0, 'not there yet');
alerts = make();
now.xlm = 0.0949;
await Promise.all([alerts.look(), alerts.look()]);
await alerts.look(); // a restart in between, and two looks at once
assert.deepEqual(sent, [['ann', { title: 'XLM dropped 5%', body: '$0.0949 now', url: '/#/xlm' }]]);
alerts = make();
await alerts.look();
assert.equal(sent.length, 1, 'told once, also after a restart');
now.btc = 97_900;
await alerts.look();
assert.deepEqual(sent[1], ['bob', { title: 'Bitcoin dropped 2% in an hour', body: '$97,900 now', url: '/#/market' }]);
now.btc = null;
await alerts.look();
await assert.rejects(alerts.add('ann', { coin: 'btc', way: 'up', pct: 1 }), /can't see the price/);
now.btc = 100_000; // no price is not a price of zero
const list = await alerts.list('ann');
assert.deepEqual(
    list.map(a => [a.title, a.sub, !!a.fired]),
    [
        ['XLM dropped 5%', '$0.0949 then', true],
        ['Bitcoin over $120,000', '$100,000 now', false]
    ].toSorted((a, b) => list.findIndex(x => x.title === a[0]) - list.findIndex(x => x.title === b[0]))
);
await assert.rejects(alerts.remove('bob', drop.id), /gone/, "nobody else's");
await alerts.remove('ann', drop.id);
assert.equal((await alerts.list('ann')).length, 1);
for (let i = 1; i < 10; i++) await alerts.add('ann', { coin: 'xlm', price: 0.1 + i / 100 });
await assert.rejects(alerts.add('ann', { coin: 'xlm', price: 0.3 }), /10 alerts/);
await assert.rejects(alerts.add('cat', { coin: 'xlm', way: 'down', pct: 5, hours: 24 }), /already has/);
await alerts.look(Date.now() + 31 * 86_400_000);
assert.equal((await alerts.list('ann')).length, 0, 'they stop after a month');

// The example in RFC 8291, appendix A, to the byte.
const theirs = {
    p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    auth: ['BTBZMqHH6r4', 'Tts7J_aSIgg'].join('')
};
assert.equal(
    seal(
        'When I grow up, I want to be a watermelon',
        theirs,
        Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url'),
        Buffer.from(['yfWPiYE-n46HLnH0', 'KqZOF1fJJU3MYrct3AELtAQ-oRw'].join(''), 'base64url')
    ).toString('base64url'),
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'
);
const sub = (endpoint, keys = theirs) => ({ endpoint, keys }),
    good = 'https://fcm.googleapis.com/fcm/send/abc';
assert.ok(readSub(sub(good)));
assert.ok(readSub(sub('https://web.push.apple.com/x')));
assert.ok(readSub(sub('https://wns2-by3p.notify.windows.com/w/?token=x')));
for (const bad of [
    'http://fcm.googleapis.com/x',
    'https://localhost/x',
    'https://169.254.169.254/x',
    'https://fcm.googleapis.com.evil.test/x',
    'https://evil.test/fcm.googleapis.com',
    'https://fcm.googleapis.com:8443/x',
    'https://a@fcm.googleapis.com/x',
    'file:///etc/passwd',
    ''
])
    assert.equal(readSub(sub(bad)), null, bad);
assert.equal(readSub(sub(good, { p256dh: 'x', auth: 'y' })), null);
assert.equal(readSub({}), null);
let status = 201;
const calls = [],
    pusher = new Pusher({
        store: memory(),
        fetch: async (url, init) => {
            calls.push([url, init]);
            return { status, ok: status < 300 };
        }
    }),
    { key } = await pusher.key();
await pusher.add('ann', sub(good));
assert.equal(await pusher.tell('ann', { title: 'hi' }), 1);
assert.equal(await pusher.tell('bob', { title: 'hi' }), 0);
const [, t, k] = calls[0][1].headers.Authorization.match(/^vapid t=(.+), k=(.+)$/),
    [h, p, s] = t.split('.'),
    point = Buffer.from(key, 'base64url');
assert.equal(k, key);
assert.ok(
    verify(
        'sha256',
        Buffer.from(`${h}.${p}`),
        {
            key: createPublicKey({
                format: 'jwk',
                key: {
                    kty: 'EC',
                    crv: 'P-256',
                    x: point.subarray(1, 33).toString('base64url'),
                    y: point.subarray(33).toString('base64url')
                }
            }),
            dsaEncoding: 'ieee-p1363'
        },
        Buffer.from(s, 'base64url')
    )
);
assert.equal(JSON.parse(Buffer.from(p, 'base64url')).aud, 'https://fcm.googleapis.com');
await pusher.add('bob', sub(good));
assert.equal(
    await pusher.tell('ann', { title: 'hi' }),
    0,
    'one browser gets what whoever is logged in on it asked for'
);
assert.equal(await pusher.tell('bob', { title: 'hi' }), 1);
status = 410;
assert.equal(await pusher.tell('bob', { title: 'hi' }), 0);
const n = calls.length;
await pusher.tell('bob', { title: 'hi' });
assert.equal(calls.length, n, 'one that is gone is forgotten');
await assert.rejects(pusher.add('ann', sub('https://evil.test/x')), /can't get messages/);
console.log('alerts: all checks pass');
