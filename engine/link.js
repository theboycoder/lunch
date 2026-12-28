// A strategy as a link. The code in it holds the rule and nothing else, so whoever made the link can't add a claim to it: lunch says what
// the rule does and tests it itself, and it only starts when the person who opened it taps Start.
import { BET_LEAST, readPlaybook } from './playbook.js';
import { readPerp } from './perps.js';

const LENGTHS = { '5m': 300, '15m': 900, '1h': 3600 };

export const linkOf = (round, { amount, ...rule }) =>
    `/#/agents/try/${btoa(JSON.stringify([round, rule]))
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replaceAll('=', '')}`;

/** { round, playbook } from a link's code, or null when it isn't a rule lunch can play. round is 'xlm' for perps. */
export function readLink(code) {
    try {
        if (code.length > 1200) return null;
        const [round, plan] = JSON.parse(atob(code.replaceAll('-', '+').replaceAll('_', '/')));
        if (round === 'xlm') {
            const { rule } = readPerp(plan);
            return rule ? { round, playbook: rule } : null;
        }
        const { playbook } = Object.hasOwn(LENGTHS, round) ? readPlaybook({ ...plan, amount: BET_LEAST }) : {};
        return playbook && playbook.to <= LENGTHS[round] ? { round, playbook } : null;
    } catch {
        return null;
    }
}
