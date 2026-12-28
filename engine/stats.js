const two = n => Math.round(n * 100) / 100;
/** What a trader would ask about a list of results, oldest first, each in dollars on the same stake. years: how long it took.
 *  null under two results, or when they're all the same. */
export function statsOf(list, stake, years) {
    const n = list.length,
        mean = list.reduce((a, b) => a + b, 0) / n,
        sd = Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
    if (n < 2 || !(sd > 0)) return null;
    let sum = 0,
        top = 0,
        drop = 0;
    for (const x of list) {
        sum += x;
        top = Math.max(top, sum);
        drop = Math.max(drop, top - sum);
    }
    const wins = list.filter(x => x > 0),
        losses = list.filter(x => x < 0),
        avg = l => (l.length ? two(l.reduce((a, b) => a + b, 0) / l.length) : 0);
    return {
        expectedPerTrade: two(mean),
        averageWin: avg(wins),
        averageLoss: avg(losses),
        worstDropDollars: two(drop),
        sharpeAYear: two((mean / sd) * Math.sqrt(n / years)),
        tStat: two(mean / (sd / Math.sqrt(n))),
        tradesNeededToBeSureOfThisAverage: Math.min(100_000, Math.ceil(((2 * sd) / mean) ** 2) || 100_000), // t of 2
        kellyPctOfMoney: two(Math.max(0, mean / stake / (sd / stake) ** 2) * 100) // 0: these results say don't bet
    };
}

/** A test worth believing a little: enough trades, and up on both parts of the past, the newest prices too. */
export const heldUp = t => t.calls >= 30 && t.found > 0 && t.kept > 0;

/** Whether an AI says it won what it didn't: "9 wins out of 11", "I banked $12.40". facts: everything it was given. own: the parts that are its own record. */
export function madeUp(reply, facts, own) {
    const counts = [],
        sums = [],
        walk = (x, to) => {
            if (x && typeof x === 'object')
                for (const v of Object.values(x)) typeof v === 'number' ? to(v, x) : walk(v, to);
        };
    walk(facts, (n, at) => Number.isFinite(at.won) && counts.push([at.won, n]));
    walk(own, n => sums.push(Math.abs(n)));
    for (const said of String(reply ?? '')
        .replace(/,(?=\d{3})/g, '')
        .split(/(?<=[.!?])\s+/)) {
        if (/\b(won|wins?|winners?|right|record|streak)\b/i.test(said)) {
            for (const [, a, b] of said.matchAll(
                /\b(\d+)(?: [a-z]+)?(?: out)? of (?:my |the |our |your )?(?:last |past )?(\d+)\b/gi
            ))
                if (!counts.some(([won, n]) => won === +a && n === +b)) return true;
            for (const [, n] of said.matchAll(/\b(\d+(?:\.\d+)?) ?%/g))
                if (
                    /\bwin(ning)? rate\b|% (of|win)/i.test(said) &&
                    !counts.some(([won, all]) => all && Math.abs((won / all) * 100 - n) <= 1) &&
                    !sums.some(x => Math.abs(x - n) <= 1)
                )
                    return true;
        }
        const [, n] =
            /\bI(?:'m|'ve| am| have)?\b[^$]{0,30}\b(?:up|down|made|earned|won|lost|banked)\b[^$\d]{0,14}\$(\d+(?:\.\d+)?)/i.exec(
                said
            ) ?? [];
        if (n && !sums.some(x => Math.abs(x - n) <= 0.06 || Math.round(x) === +n)) return true;
    }
    return false;
}
