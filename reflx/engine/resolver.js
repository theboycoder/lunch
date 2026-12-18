/*
    Copyright (c) 2026 LITEMINT LLC

    This file is part of REFLX project.
    Licensed under the MIT License.
    Author: Fred Kyung-jin Rezeau (오경진 吳景振) <hello@kyungj.in>
*/

import { Contract } from './contract.js';

export class Resolver extends Contract {
    // hunch: the Pyth resolver binds a feed, a channel and the round length in seconds.
    set(question, { feed, channel, horizon }) {
        return this.send('set', { question, feed, channel, horizon: BigInt(horizon) });
    }

    // open and close are Pyth's signed updates for the round's first and last second.
    run(question, open, close) {
        return this.send('run', { question, open, close });
    }

    // Rule the resolver holds for a question, if any.
    rule(question) {
        return this.read('Rule', question).catch(() => null);
    }
}
