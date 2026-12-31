/*
    Copyright (c) 2026 LITEMINT LLC

    This file is part of REFLX project.
    Licensed under the MIT License.
    Author: Fred Kyung-jin Rezeau (오경진 吳景振) <hello@kyungj.in>
*/

// Every backend passes the same checks.

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SqliteStore } from '../store/sqlite.js';

const stores = { SqliteStore: () => new SqliteStore(':memory:') };

for (const [name, open] of Object.entries(stores)) {
    test(name, async () => {
        const store = await open();
        const map = 'tests';

        assert.equal(await store.get(map, 1), undefined);
        assert.deepEqual(await store.all(map), {});

        await store.set(map, 1, { text: 'one', list: [1, 2] });
        await store.set(map, 'two', 2);
        await store.set(`${map}:other`, 1, 'elsewhere');
        assert.deepEqual(await store.get(map, 1), { text: 'one', list: [1, 2] });
        assert.deepEqual(await store.all(map), { 1: { text: 'one', list: [1, 2] }, two: 2 });

        await store.set(map, 1, 'replaced');
        assert.equal(await store.get(map, '1'), 'replaced');
        assert.equal(await store.get(`${map}:other`, 1), 'elsewhere');

        // What all() remembers is never out of date, and changing what it gave changes nothing.
        await store.set(map, 3, { a: 1 });
        (await store.all(map))[3].a = 9;
        assert.deepEqual((await store.all(map))[3], { a: 1 });
        await store.set(map, 3, { a: 2 });
        assert.deepEqual(await store.all(map, row => row?.a === 2), { 3: { a: 2 } });
        await store.set(map, 3, null);
        assert.equal((await store.all(map))[3], null);
    });
}

// server/run.mjs copies the file while bets are being written. Neither may stop the other.
test('another program copies the file', async () => {
    const at = join(mkdtempSync(join(tmpdir(), 'store-')), 'a.sqlite'),
        store = new SqliteStore(at),
        other = new DatabaseSync(at);
    for (let i = 0; i < 50; i++) await store.set('bets', i, { i });
    other.exec('BEGIN');
    assert.equal(other.prepare('SELECT count(*) n FROM entries').get().n, 50); // halfway through its copy
    await store.set('bets', 50, { i: 50 });
    other.exec('COMMIT');
    assert.equal(other.prepare('SELECT count(*) n FROM entries').get().n, 51);
    other.close();
});
