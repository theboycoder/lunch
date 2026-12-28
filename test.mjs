// Every check that needs no network, all at once: npm test. The contracts have their own: cargo test.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';

const files = ['engine/tests', 'app/tests', 'zenex/tests'].flatMap(folder =>
    readdirSync(folder)
        .filter(f => f.endsWith('.js'))
        .map(f => `${folder}/${f}`)
);
const results = await Promise.all(
    files.map(
        file =>
            new Promise(done => {
                let out = '';
                const child = spawn(process.execPath, ['--no-warnings', file], { cwd: import.meta.dirname });
                for (const s of [child.stdout, child.stderr])
                    s.on('data', d => {
                        out += d;
                    });
                child.on('close', code => done({ file, ok: code === 0, out }));
            })
    )
);
for (const { file, ok, out } of results) console.log(ok ? `ok    ${file}` : `FAILS ${file}\n${out.slice(-1500)}`);
process.exit(results.every(r => r.ok) ? 0 : 1);
