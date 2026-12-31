// Every check that needs no network, as many at once as this computer has processors: npm test. The contracts have their own: cargo test.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';

const files = ['engine/tests', 'app/tests', 'zenex/tests'].flatMap(folder =>
        readdirSync(folder)
            .filter(f => f.endsWith('.js'))
            .map(f => `${folder}/${f}`)
    ),
    all = files.length;
let failed = 0;
const run = file =>
    new Promise(done => {
        let out = '';
        const child = spawn(process.execPath, ['--no-warnings', file], { cwd: import.meta.dirname });
        for (const s of [child.stdout, child.stderr])
            s.on('data', d => {
                out += d;
            });
        child.on('close', code => {
            if (code !== 0) failed++;
            console.log(code === 0 ? `ok    ${file}` : `FAILS ${file}\n${out.slice(-1500)}`);
            done();
        });
    });
await Promise.all(
    Array.from({ length: availableParallelism() }, async () => {
        while (files.length) await run(files.shift());
    })
);
console.log(failed ? `${failed} of ${all} fail` : `all ${all} pass`);
process.exit(failed ? 1 : 0);
