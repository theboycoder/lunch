// hunch: what a playbook takes from its own rounds, with no AI. After each round it says in one line what happened, and
// it only ever gets more careful than its owner set it:
//  - Easing off: a losing run that should happen less than 1 time in 10 at the odds it paid means smaller calls, or at its
//    smallest call it sits the next round out. A win steps the size back up, never past the owner's.
//  - Learned: calls above or below some price win far less often than that price needs, too rarely to be luck. It stops
//    paying those prices. The bar is 1 in 200 because it looks again after every round: at 1 in 20 it found a lesson in
//    31% of fair 100-round runs, at 1 in 200 in 3 to 5% (simulated 24 Dec 2026).
// It can't turn a losing rule into a winning one: the odds are fair less what a call costs. It loses less while it's wrong.
// Nothing is stored: the same calls always give the same rule, so a restart changes nothing.

import { BET_LEAST } from './playbook.js';

const RUN = 0.1,
    LUCK = 0.005,
    ENOUGH = 8;
const usd = n => '$' + Math.abs(n).toFixed(Number.isInteger(n) ? 0 : 2);

/** The chance of `wins` or fewer, when each call had its own chance to win. */
export function atMost(wins, chances) {
    let odds = [1];
    for (const p of chances) {
        odds = [...odds, 0].map((x, n) => x * (1 - p) + (n ? odds[n - 1] * p : 0));
    }
    return odds.slice(0, wins + 1).reduce((sum, x) => sum + x, 0);
}

// The price, in steps of 10%, past which calls have lost too often to be luck: { odds } or { min } to set, or null.
function badPrice({ min = 0, odds }, calls) {
    let worst = null;
    for (let at = 10; at < 100; at += 10) {
        for (const dear of [true, false]) {
            if (dear ? at - min < 10 || at > odds : odds - at < 10 || at <= min) {
                continue; // nothing to cut, or it would leave less than 10 points of prices to play
            }
            const cut = calls.filter(call => call.chance >= at * 100 === dear);
            if (cut.length < ENOUGH || cut.length === calls.length) {
                continue;
            }
            const won = cut.filter(call => call.profit > 0).length,
                chances = cut.map(call => call.chance / 10_000),
                luck = atMost(won, chances);
            if (luck < LUCK && luck < (worst?.luck ?? 1)) {
                worst = {
                    luck,
                    at,
                    dear,
                    won,
                    of: cut.length,
                    need: Math.ceil(chances.reduce((sum, p) => sum + p, 0))
                };
            }
        }
    }
    return worst;
}

/**
 * calls: its finished calls since the owner last set the rule, any order: { chance (bps), amount, profit, tied, side, round, open, close,
 * openPrice, closePrice }. learns: false gives the lines and leaves the rule alone.
 * Returns { rule, rest: { [round]: the time before which it sits rounds out }, log: [{ close, round, result, text, tag, change }] }, newest first.
 */
export function study(playbook, calls, learns = true) {
    const rule = { min: 0, ...playbook },
        rest = {},
        log = [];
    let run = [],
        seen = [];
    for (const call of [...calls].sort((a, b) => a.close - b.close)) {
        const result = call.tied ? 'tied' : call.profit > 0 ? 'won' : 'lost';
        const gap = call.closePrice && call.openPrice ? call.closePrice - call.openPrice : null;
        const text =
            `${result === 'tied' ? 'Tied' : (result === 'won' ? 'Won ' : 'Lost ') + usd(call.profit)} on ${call.side} at ${Math.round(call.chance / 100)}%.` +
            (gap
                ? ` BTC ended ${usd(Math.round(gap * 100) / 100)} ${gap > 0 ? 'above' : 'below'} the price to beat.`
                : '');
        let tag = null,
            change = null;
        if (learns && result !== 'tied') {
            seen.push(call);
            const bad = badPrice(
                rule,
                seen.filter(({ chance }) => chance <= rule.odds * 100 && chance >= rule.min * 100)
            );
            run = result === 'lost' ? [...run, call] : [];
            const luck = run.reduce((product, { chance }) => product * (1 - chance / 10_000), 1);
            const streak = `${run.length} losses in a row, about 1 in ${Math.round(1 / luck)} at these odds.`;
            if (bad) {
                if (bad.dear) rule.odds = bad.at - 1;
                else rule.min = bad.at;
                tag = 'Learned';
                change = `Calls ${bad.dear ? `at ${bad.at}% or more` : `under ${bad.at}%`} won ${bad.won} of ${bad.of} and needed ${bad.need}. Now it only pays ${bad.dear ? `under ${bad.at}%` : `${bad.at}% or more`}.`;
            } else if (run.length > 1 && luck <= RUN && rule.amount >= 2 * BET_LEAST) {
                const was = rule.amount;
                rule.amount = Math.floor(was / 2);
                tag = 'Easing off';
                change = `${streak} Now ${usd(rule.amount)} a call, not ${usd(was)}, until it wins.`;
            } else if (run.length > 1 && luck <= RUN) {
                rest[call.round] = 2 * call.close - call.open; // the end of the next one
                tag = 'Easing off';
                change = `${streak} It sits the next round out.`;
            } else if (result === 'won' && rule.amount < playbook.amount) {
                rule.amount = Math.min(playbook.amount, rule.amount * 2);
                tag = 'Back up';
                change = `A win, so ${usd(rule.amount)} a call again.`;
            }
        }
        log.unshift({ close: call.close, round: call.round, result, text, tag, change });
    }
    return { rule, rest, log };
}
