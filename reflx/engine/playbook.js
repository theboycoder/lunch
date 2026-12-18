// hunch: a playbook is a strategy with no code. The owner's agent runs it on the house's side, so its calls go through
// the same door as everyone's: the fill delay, the cutoff, the house odds, the 95% no-fill rule and the agent's limits.
// A playbook only chooses when to call and which side; it never sets odds, prices or rules.

export const PLAYS = ['follow', 'fade', 'up', 'down'];
const ok = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;

// The playbook as stored, or a reason it can't be.
export function readPlaybook(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) {
        return { error: 'a playbook is { play, move, from, to, odds, amount }' };
    }
    const { play, move, from, to, odds, amount, min = 0 } = p;
    if (!PLAYS.includes(play)) return { error: 'play is follow, fade, up or down' };
    if (!ok(move, 0, 500)) return { error: 'move is how far BTC has moved since the open, in hundredths of a percent, 0 to 500' };
    if (!ok(from, 0, 3600) || !ok(to, 0, 3600) || from >= to) return { error: 'from and to are seconds left in the round, from below to' };
    if (!ok(odds, 5, 95)) return { error: 'odds is the most the side may cost, 5 to 95 percent' };
    if (!ok(min, 0, odds)) return { error: 'min is the least the side may cost, 0 up to odds' };
    if (!ok(amount, 1, 1_000_000)) return { error: 'amount is whole points per call' };
    return { playbook: { play, move, from, to, odds, min, amount } };
}

// 0 for Up, 1 for Down, or null to sit this one out.
// moved: BTC's move since the round opened in hundredths of a percent; left: seconds left; chance: the house's [up, down] in bps.
export function decide({ play, move, from, to, odds, min = 0 }, { moved, left, chance }) {
    if (Math.abs(moved) < move || left < from || left > to) {
        return null;
    }
    const lead = moved > 0 ? 0 : moved < 0 ? 1 : null;
    const side = play === 'up' ? 0 : play === 'down' ? 1 : lead === null ? null : play === 'follow' ? lead : 1 - lead;
    return side !== null && chance[side] <= odds * 100 && chance[side] >= min * 100 ? side : null;
}
