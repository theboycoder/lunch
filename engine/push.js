// A message from lunch to a browser that asked for one, also when lunch is closed. It goes through the browser maker's own push service,
// sealed so that only that browser can read it (RFC 8291), and signed so the service knows who sent it (RFC 8292).
import { createCipheriv, createECDH, createHash, createHmac, createPrivateKey, randomBytes, sign } from 'node:crypto';
import { fail } from './writer.js';

const un = s => Buffer.from(s, 'base64url'),
    b64 = b => Buffer.from(b).toString('base64url'),
    hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const EACH = 5,
    HOURS = 4; // devices a wallet can have, and how long a message waits for one that's off
/** The only addresses lunch ever sends to: Google's, Mozilla's, Apple's and Microsoft's. A browser hands us its address, so anything else could point our server anywhere. */
const HOSTS =
    /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)+notify\.windows\.com)$/;

/** A browser's subscription, checked: { endpoint, p256dh, auth }, or null. */
export function readSub({ endpoint, keys } = {}) {
    try {
        const { protocol, hostname, port, username, href } = new URL(endpoint),
            { p256dh, auth } = keys,
            key = un(p256dh);
        return protocol === 'https:' &&
            !port &&
            !username &&
            HOSTS.test(hostname) &&
            href.length < 1000 &&
            key.length === 65 &&
            key[0] === 4 &&
            un(auth).length === 16
            ? { endpoint: href, p256dh, auth }
            : null;
    } catch {
        return null;
    }
}

/** The words, sealed for one browser. salt and own: only a test gives them. */
export function seal(text, { p256dh, auth }, salt = randomBytes(16), own = null) {
    const me = createECDH('prime256v1');
    if (own) me.setPrivateKey(own);
    else me.generateKeys();
    const them = un(p256dh),
        mine = me.getPublicKey(),
        secret = hmac(un(auth), me.computeSecret(them)),
        prk = hmac(salt, hmac(secret, Buffer.concat([Buffer.from('WebPush: info\0'), them, mine, Buffer.from([1])])));
    const c = createCipheriv(
        'aes-128-gcm',
        hmac(prk, 'Content-Encoding: aes128gcm\0\x01').subarray(0, 16),
        hmac(prk, 'Content-Encoding: nonce\0\x01').subarray(0, 12)
    );
    return Buffer.concat([
        salt,
        Buffer.from([0, 0, 16, 0, 65]),
        mine,
        c.update(text),
        c.update(Buffer.from([2])),
        c.final(),
        c.getAuthTag()
    ]);
}

export class Pusher {
    #store;
    #fetch;
    #contact;
    #keys = null;
    constructor({ store, fetch: send = fetch, contact = 'mailto:alerts@example.com' }) {
        this.#store = store;
        this.#fetch = send;
        this.#contact = contact;
    }

    // lunch's own pair, made once. A browser only takes messages from the one it was given.
    #pair() {
        return (this.#keys ??= (async () => {
            const had = await this.#store.get('push-keys', 'lunch');
            if (had) return had;
            const e = createECDH('prime256v1');
            e.generateKeys();
            const pair = { pub: b64(e.getPublicKey()), key: b64(e.getPrivateKey()) };
            await this.#store.set('push-keys', 'lunch', pair);
            return pair;
        })());
    }
    async key() {
        return { key: (await this.#pair()).pub };
    }

    async #of(owner) {
        return Object.entries((await this.#store.all('pushes')) ?? {})
            .filter(([, p]) => p?.owner === owner)
            .sort(([, a], [, b]) => a.made - b.made);
    }
    async add(owner, body) {
        const sub = readSub(body ?? {});
        if (!sub) throw fail(400, "This browser can't get messages from lunch");
        const id = createHash('sha256').update(sub.endpoint).digest('hex').slice(0, 24); // one browser is one device, whoever is logged in on it now
        await this.#store.set('pushes', id, { ...sub, owner, made: Date.now() });
        for (const [old] of (await this.#of(owner)).slice(0, -EACH)) await this.#store.set('pushes', old, null);
        return { on: true };
    }

    /** Sends { title, body, url } to every device of theirs. How many took it. One that's gone is forgotten. */
    async tell(owner, note) {
        const { pub, key } = await this.#pair(),
            point = un(pub),
            jwk = createPrivateKey({
                format: 'jwk',
                key: { kty: 'EC', crv: 'P-256', d: key, x: b64(point.subarray(1, 33)), y: b64(point.subarray(33)) }
            });
        const took = await Promise.all(
            (await this.#of(owner)).map(async ([id, sub]) => {
                const words = [
                    { typ: 'JWT', alg: 'ES256' },
                    {
                        aud: new URL(sub.endpoint).origin,
                        exp: Math.floor(Date.now() / 1000) + 43_200,
                        sub: this.#contact
                    }
                ]
                    .map(x => b64(JSON.stringify(x)))
                    .join('.');
                const r = await this.#fetch(sub.endpoint, {
                    method: 'POST',
                    redirect: 'error',
                    signal: AbortSignal.timeout(10_000),
                    body: seal(JSON.stringify(note), sub),
                    headers: {
                        Authorization: `vapid t=${words}.${b64(sign('sha256', Buffer.from(words), { key: jwk, dsaEncoding: 'ieee-p1363' }))}, k=${pub}`,
                        'Content-Encoding': 'aes128gcm',
                        'Content-Type': 'application/octet-stream',
                        TTL: String(HOURS * 3600),
                        Urgency: 'high'
                    }
                }).catch(error => ({ status: error.message }));
                if (r.status === 404 || r.status === 410) await this.#store.set('pushes', id, null);
                else if (!r.ok) console.error('push:', r.status);
                return !!r.ok;
            })
        );
        return took.filter(Boolean).length;
    }
}
