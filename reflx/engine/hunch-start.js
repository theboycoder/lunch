// Starts the hunch engine on Stellar testnet. Secrets come from the Stellar CLI's key store and private files
// at run time; nothing secret is written here or printed. Run: node hunch-start.js
import { execFileSync } from 'child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { randomBytes } from 'crypto';
import { homedir } from 'os';

const PRIVATE = `${homedir()}/.config/oil-rounds`;
const STELLAR = existsSync('/opt/homebrew/bin/stellar') ? '/opt/homebrew/bin/stellar' : 'stellar';
const cli = (...args) => execFileSync(STELLAR, args, { encoding: 'utf8', cwd: PRIVATE, stdio: ['ignore', 'pipe', 'ignore'] }).trim();

mkdirSync(PRIVATE, { recursive: true, mode: 0o700 });
const apiKey = `${PRIVATE}/engine-api.key`;
if (!existsSync(apiKey)) {
    writeFileSync(apiKey, randomBytes(32).toString('hex'), { mode: 0o600 });
}
if (!cli('keys', 'ls').split('\n').includes('oil-attestor')) {
    cli('keys', 'generate', 'oil-attestor');
}
Object.assign(process.env, {
    RPC: 'https://soroban-testnet.stellar.org', PASSPHRASE: 'Test SDF Network ; September 2015', FEE: '10000',
    HOST: 'CDCBVDDHQSP55Y4PC3PFMMHXY53WZKUK76HIY6YO5YGEOQ2BMTWCMSSI',
    RESOLVER: 'CAIEORDLB4E4DHZL5H6CRFSHXSCAR5TW2XGLGS4UKQXT6S72744D2XFE',
    ORGANIZER_SECRET: cli('keys', 'show', 'oil-deployer'),
    ATTESTOR_SECRET: cli('keys', 'show', 'oil-attestor'),
    KEY: readFileSync(apiKey, 'utf8').trim(),
    PORT: '3010', HUNCH_PORT: '3020', STORE: `${PRIVATE}/engine.sqlite`, PYTH_KEY_FILE: `${PRIVATE}/pyth.key`
});
// Real testnet USDC calls: the lunch book (contracts/lunch-book) and its own house key, when both exist.
const bookFile = `${PRIVATE}/book-usdc.id`;
if (existsSync(bookFile) && cli('keys', 'ls').split('\n').includes('oil-house')) {
    Object.assign(process.env, { BOOK: readFileSync(bookFile, 'utf8').trim(), HOUSE_SECRET: cli('keys', 'show', 'oil-house') });
    // The starter tap's own account (10 test USDC once per new wallet), when its key exists.
    if (cli('keys', 'ls').split('\n').includes('oil-tap')) {
        process.env.TAP_SECRET = cli('keys', 'show', 'oil-tap');
    }
}
await import('./index.js');
