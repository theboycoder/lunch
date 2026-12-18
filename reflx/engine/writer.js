/*
    lunch: the playbook writer. A trader describes a playbook in words and Claude turns it into the same
    { play, move, from, to, odds } rule the setup builds by tapping. Claude only writes the rule: the server clamps it,
    readPlaybook checks it, and every call it makes later still goes through the house odds, delay, cutoff and limits.
*/

import { readPlaybook } from './playbook.js';
import { ROUNDS } from './rounds.js';

const SYSTEM = `You are Coach, the helper inside lunch, a free testnet game. You answer traders' questions about Bitcoin right now and write their playbooks. Talk like a friendly coach: short, warm, direct. Traders call whether Bitcoin ends a round above or below the price it opened at (the price to beat). Rounds last 2 minutes, 15 minutes or 1 hour.

A playbook is one rule an agent follows on every round of one length, calling at most once a round. Its parts:
- round: "2m", "15m" or "1h".
- play: "follow" calls the way BTC is already moving (Up when it is above the price to beat, Down when below). "fade" calls the other way, betting it comes back. "up" always calls Up. "down" always calls Down.
- move: how far BTC must be from the price to beat before it calls, in hundredths of a percent (5 means 0.05%). 0 means any move. 0 to 500.
- from and to: when in the round it may call, as seconds LEFT, from below to. Betting closes 20 seconds before a 2 minute round ends, 60 before a 15 minute round and 180 before an hour, so from is at least that, and to is at most the round's length (120, 900 or 3600).
- odds: the most the side may cost, as a percent chance from 5 to 95. A side costing 70% pays about 1.4x, one costing 30% about 3.3x but wins less often.
Points per call are set by the trader, never by you.

The house sets the odds from the live price, fills every call 2 seconds later, keeps a 2% edge and refuses any side at 95% or more. A playbook can't change any of that. If the trader asks for something a playbook can't do (another asset, setting the odds, a sure win, several calls a round, real money), say so in the reply and give the closest playbook that fits.

When there is a current playbook, change only what the trader asks and keep the rest.

Traders also ask about Bitcoin right now ("is it climbing?", "how jumpy is it today?"). Answer only from the market snapshot you are given: price, how far it moved over the last 30 seconds, 2 minutes, 15 minutes and hour (in percent), the typical move for each round length, and each round's price to beat, time left and what Up costs. Never guess news, other prices or the future. If a number is null, say you don't have it yet.

If a trader asks which playbook wins, or for a sure thing: the house prices every side from the live move and keeps a 2% edge, so no simple rule wins on average. Say that once, plainly, then help them pick a playbook that fits how they like to play. Size playbook moves to the market: a move well under the typical move for the round fires almost every round; one well over it rarely fires.

suggest: true when the reply comes with a playbook (always, when they describe one or ask for a change), false when it is only an answer. When false, still fill the playbook fields with your best guess; they are ignored.
reply: one to three short, plain sentences in everyday words. No dashes, no jargon, no promises about winning.
name: a short name for the playbook, at most three words.`;

const SCHEMA = {
    type: 'object',
    additionalProperties: false,
    required: ['reply', 'suggest', 'name', 'round', 'play', 'move', 'from', 'to', 'odds'],
    properties: {
        reply: { type: 'string' },
        suggest: { type: 'boolean' },
        name: { type: 'string' },
        round: { type: 'string', enum: ROUNDS.map(r => r.key) },
        play: { type: 'string', enum: ['follow', 'fade', 'up', 'down'] },
        move: { type: 'integer' },
        from: { type: 'integer' },
        to: { type: 'integer' },
        odds: { type: 'integer' },
    },
};

// An error the server sends back as is, with its status.
const fail = (status, message) => Object.assign(new Error(message), { status, writer: true });

const say = text => String(text ?? '').replace(/\s*[–—]\s*/g, ', ').trim().slice(0, 400);
const clamp = (v, low, high) => Math.min(high, Math.max(low, Math.round(Number(v) || 0)));

// Pulls a draft into the rules: a window inside the round's open betting time, numbers in range.
export function settle(draft, amount = 10) {
    const round = ROUNDS.find(r => r.key === draft?.round) ?? ROUNDS[0];
    const from = clamp(draft.from, round.stop, round.seconds - 1);
    const to = clamp(draft.to, from + 1, round.seconds);
    const { playbook, error } = readPlaybook({ play: draft.play, move: clamp(draft.move, 0, 500), from, to, odds: clamp(draft.odds, 5, 95), amount });
    if (error) return { error };
    const name = String(draft.name ?? '').replace(/[–—]/g, ',').trim().slice(0, 28) || 'My playbook';
    return { reply: say(draft.reply), name, round: round.key, playbook };
}

let client;
// One request to Claude. Throws { status: 503 } when the writer isn't switched on on this server.
async function ask(text, current, market) {
    if (!client) {
        let Anthropic;
        try {
            ({ default: Anthropic } = await import('@anthropic-ai/sdk'));
            client = new Anthropic();
        } catch {
            throw fail(503, "Coach isn't switched on yet.");
        }
    }
    const content = [
        market ? `Market now: ${JSON.stringify(market)}` : 'Market now: no prices yet.',
        current ? `Current playbook: ${JSON.stringify(current)}` : '',
        current ? `Change or question: ${text}` : text,
    ].filter(Boolean).join('\n\n');
    let response;
    try {
        response = await client.beta.messages.create({
            model: 'claude-opus-5-5',
            max_tokens: 2000,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
            system: SYSTEM,
            messages: [{ role: 'user', content }],
        });
    } catch (error) {
        if (error?.status === 401 || error?.status === 403) throw fail(503, "Coach isn't switched on yet.");
        if (error?.status === 429) throw fail(429, 'Coach is busy. Try again in a minute.');
        console.error('playbook writer:', error?.status ?? '', error?.message ?? error);
        throw fail(502, "Coach didn't answer. Try again.");
    }
    if (response.stop_reason === 'refusal') {
        throw fail(400, "Coach can't help with that one. Try asking about BTC or how you like to play.");
    }
    const out = response.content.find(b => b.type === 'text')?.text;
    try {
        return JSON.parse(out);
    } catch {
        throw fail(502, 'Coach sent back something unreadable. Try again.');
    }
}

/** Turns words (and, for a change, the current draft) into an answer and a checked playbook draft. `draft` is injectable for tests. */
export async function writePlaybook({ text, current, market }, draft = ask) {
    if (typeof text !== 'string' || !text.trim() || text.length > 400) {
        throw fail(400, 'Ask Coach in up to 400 characters.');
    }
    let base = null;
    if (current !== undefined && current !== null) {
        const known = settle(current);
        if (known.error) throw fail(400, known.error);
        base = { name: known.name, round: known.round, ...known.playbook };
        delete base.amount;
    }
    const out = await draft(text.trim(), base, market ?? null);
    if (out?.suggest === false) return { reply: say(out.reply), suggest: false };
    const result = settle(out);
    if (result.error) throw fail(502, 'Coach wrote a rule lunch can\'t run. Try saying it another way.');
    return { ...result, suggest: true };
}
