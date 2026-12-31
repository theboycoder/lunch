/*
    Copyright (c) 2026 LITEMINT LLC

    This file is part of REFLX project.
    Licensed under the MIT License.
    Author: Fred Kyung-jin Rezeau (오경진 吳景振) <hello@kyungj.in>
*/

import { DatabaseSync } from 'node:sqlite';
import { Store } from '../store.js';

export class SqliteStore extends Store {
    #get;
    #set;
    #all;
    #kept = new Map(); // what all() has read, already parsed: the engine asks for every bet many times a minute

    // path: a file, or ':memory:'.
    constructor(path) {
        super();
        const database = new DatabaseSync(path);
        // Another program copies this file while the engine runs. This way neither stops the other, and a write waits its turn: failing here can forget a bet that's already paid for.
        database.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000');
        database.exec(`CREATE TABLE IF NOT EXISTS entries (
            name TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (name, key)
        ) WITHOUT ROWID`);
        this.#get = database.prepare('SELECT value FROM entries WHERE name = ? AND key = ?');
        this.#set = database.prepare(
            'INSERT INTO entries (name, key, value) VALUES (?, ?, ?) ON CONFLICT (name, key) DO UPDATE SET value = excluded.value'
        );
        this.#all = database.prepare('SELECT key, value FROM entries WHERE name = ?');
    }

    async get(name, key) {
        const row = this.#get.get(name, String(key));
        return row && JSON.parse(row.value);
    }

    async set(name, key, value) {
        const text = JSON.stringify(value);
        this.#set.run(name, String(key), text);
        this.#kept.get(name)?.set(String(key), JSON.parse(text));
    }

    async all(name, keep = () => true) {
        if (!this.#kept.has(name))
            this.#kept.set(name, new Map(this.#all.all(name).map(({ key, value }) => [key, JSON.parse(value)])));
        // A copy of each row, so changing one changes nothing here. What's nested inside is shared: never change that in place.
        const rows = {};
        for (const [key, value] of this.#kept.get(name))
            if (keep(value))
                rows[key] = value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : value;
        return rows;
    }
}
