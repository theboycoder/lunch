/*
    Copyright (c) 2026 LITEMINT LLC

    This file is part of REFLX project.
    Licensed under the MIT License.
    Author: Fred Kyung-jin Rezeau (오경진 吳景振) <hello@kyungj.in>
*/

import { createHash } from 'crypto';

// The hash the host records when a question is sealed.
// Layout: [participant:16][action:1][outcome:1][amount:8] per record, in the order they happened.
// hunch: a buy filled at the house's odds adds [chance:2], so the odds are sealed with the tape.
export function tape(records) {
    const hash = createHash('sha256');
    for (const [participant, action, outcome, amount, chance] of records) {
        const record = Buffer.alloc(chance === undefined ? 26 : 28);
        record.write(participant.toString(16).padStart(32, '0'), 'hex');
        record.writeUInt8(action, 16);
        record.writeUInt8(outcome, 17);
        record.writeBigUInt64BE(BigInt(amount), 18);
        if (chance !== undefined) {
            record.writeUInt16BE(chance, 26);
        }
        hash.update(record);
    }
    return hash.digest();
}
