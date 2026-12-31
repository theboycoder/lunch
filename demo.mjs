// The whole thing with one command: npm run demo. The first time it installs, sets up its own Stellar testnet and builds the app, about two
// minutes. After that it starts in seconds. "npm run demo -- --fresh" makes a new testnet setup.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, statSync, readdirSync } from 'node:fs';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
    console.error(`lunch needs Node 22.13 or newer. This is ${process.versions.node}.`);
    process.exit(1);
}
process.chdir(import.meta.dirname);
const run = (command, args, options = {}) =>
    spawnSync(command, args, { stdio: 'inherit', shell: command === 'npm' && process.platform === 'win32', ...options })
        .status === 0;
const must = (ok, what) => {
    if (!ok) {
        console.error(`\n${what} didn't work. Fix what it says above and run "npm run demo" again.`);
        process.exit(1);
    }
};

for (const folder of ['engine', 'zenex', 'app'])
    if (!existsSync(`${folder}/node_modules`)) {
        console.log(`Installing ${folder}`);
        must(
            run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error', '--prefix', folder]),
            `Installing ${folder}`
        );
    }

if (process.argv.includes('--fresh') && existsSync('.lunch')) renameSync('.lunch', `.lunch-${Date.now()}`);
const mine = existsSync('.lunch/ready'); // deployment.json in the repo points at our own testnet deployment; yours replaces it
if (!mine) {
    must(run(process.execPath, ['engine/setup.mjs']), 'Setting up testnet');
    if (!run(process.execPath, ['zenex/setup.mjs']))
        console.log('  No XLM market this time. Bitcoin rounds and agents work without it.');
    must(run(process.execPath, ['-e', "require('fs').writeFileSync('.lunch/ready', '')"]), 'Finishing');
}
const newest = folder =>
    Math.max(
        ...readdirSync(folder, { recursive: true, withFileTypes: true })
            .filter(f => f.isFile())
            .map(f => statSync(`${f.parentPath}/${f.name}`).mtimeMs)
    );
if (
    !existsSync('app/dist/index.html') ||
    statSync('app/dist/index.html').mtimeMs < Math.max(newest('app/src'), statSync('deployment.json').mtimeMs)
) {
    console.log('Building the app');
    must(run('npm', ['run', 'build', '--prefix', 'app', '--silent', '--', '--logLevel', 'warn']), 'Building the app');
}
console.log(`\nBook ${JSON.parse(readFileSync('deployment.json', 'utf8')).book} on Stellar testnet`);
run(process.execPath, ['--no-warnings', 'engine/start.js']);
