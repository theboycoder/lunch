/*
    Pyth Pro (Lazer) client for hunch: signed oil prices for the resolver, and the latest price for the chart.
    The API key stays on the server; Pyth's docs say never to ship it to a browser.
    PYTH_KEY_FILE   path to a file holding the key
*/

import { readFileSync } from 'fs';

const ROUTER = 'https://pyth-lazer.dourolabs.app';
const TIMEOUT_MS = 10000;
// Channel ids as the signed payload carries them, and the names the API takes.
export const CHANNELS = { 2: 'fixed_rate@50ms', 3: 'fixed_rate@200ms', 4: 'fixed_rate@1000ms' };

export class Pyth {
    #key;
    #denied = new Map(); // feed -> until when; the key isn't entitled to it, so don't ask again for a while

    constructor(keyFile) {
        this.#key = readFileSync(keyFile, 'utf8').trim();
    }

    async #post(path, body) {
        const response = await fetch(`${ROUTER}${path}`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${this.#key}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(TIMEOUT_MS)
        });
        const json = await response.json().catch(() => null);
        if (!response.ok) {
            throw new Error(`pyth ${path}: ${response.status}`);
        }
        return json;
    }

    denied(feed) {
        return (this.#denied.get(feed) ?? 0) > Date.now();
    }

    // The signed update (leEcdsa, the format Soroban verifies) for one feed at an exact second.
    async signedAt(feed, channel, seconds) {
        const body = await this.#post('/v1/price', {
            priceFeedIds: [feed], properties: ['price', 'exponent'], formats: ['leEcdsa'],
            channel: CHANNELS[channel], jsonBinaryEncoding: 'hex', timestamp: seconds * 1_000_000
        }).catch(error => {
            if (/: 403$/.test(error.message) && !this.denied(feed)) {
                this.#denied.set(feed, Date.now() + 10 * 60_000);
                console.error(`pyth: this key isn't entitled to feed ${feed}; its rounds stay sealed and retry in 10 minutes`);
            }
            throw error;
        });
        const hex = body?.leEcdsa?.data;
        if (!hex) {
            throw new Error('pyth: no leEcdsa payload in the response');
        }
        return Buffer.from(hex, 'hex');
    }

    // The price at an exact second, in dollars: the same number a round settles on.
    async priceAt(feed, channel, seconds) {
        const body = await this.#post('/v1/price', {
            priceFeedIds: [feed], properties: ['price', 'exponent'], formats: [], channel: CHANNELS[channel], timestamp: seconds * 1_000_000
        });
        const entry = body?.parsed?.priceFeeds?.find(({ priceFeedId }) => priceFeedId === feed);
        if (!entry?.price) {
            throw new Error('pyth: no price in the response');
        }
        return Number(entry.price) * 10 ** Number(entry.exponent);
    }

    // Latest price for the chart: { price, timestamp } with price as a number in dollars.
    async latest(feed, channel) {
        const body = await this.#post('/v1/latest_price', {
            priceFeedIds: [feed], properties: ['price', 'exponent'], formats: [], channel: CHANNELS[channel]
        });
        const parsed = body?.parsed;
        const entry = parsed?.priceFeeds?.find(({ priceFeedId }) => priceFeedId === feed);
        if (!entry?.price) {
            throw new Error('pyth: no price in the response');
        }
        return { price: Number(entry.price) * 10 ** Number(entry.exponent), timestamp: Number(parsed.timestampUs) / 1000 };
    }
}
