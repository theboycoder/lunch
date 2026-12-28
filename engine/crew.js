// A crew: three seats and one score, in a lunch run. The engine and the page (app/src/components/agents/Crew.jsx) add it up with these same lines.
// Each seat remembers who had it and from when, so a round counts for whoever sat there as it opened: joining a crew that's
// winning brings nothing with it, and leaving one takes nothing away.
export const SEATS = 3,
    SUBS = ['n', 'h', 'u']; // SUBS: lunch's own agent for each seat nobody plays, the same three for every crew
export const LUNCH = {
    id: 'lunch',
    name: 'lunch',
    letters: ['l', 'n', 'c'],
    seats: [0, 1, 2].map(() => [{ by: null, from: 0 }]),
    at: 0,
    won: 0
}; // so there's always a crew to beat
const cents = n => Math.round(n * 100) / 100;
/** How many calls it takes by now to be in the running, for an agent alone and for a crew: one for every four rounds, so sitting still never
 *  wins, and all of them from the ninth, so nobody looks placed until the last second and then isn't. */
export const needed = rounds => Math.ceil(rounds / 4);

/** The agent playing a seat on the round that opened then: its owner's if it was in the run by then, or lunch's own. Null before there was a crew. */
export function plays(crew, i, run, open) {
    const seat = crew.seats[i].findLast(s => s.from <= open);
    if (!seat) return null;
    return (
        (seat.by && run.entries.find(e => e.by === seat.by && (e.since ?? e.joined) <= open)) ||
        run.entries.find(e => e.letter === (crew.letters ?? SUBS)[i]) ||
        null
    );
}
/** Someone in it has an agent in this run. A crew nobody plays for isn't in the race. */
export const racing = (crew, run) =>
    !!crew.letters || crew.seats.some(seat => run.entries.some(e => e.by && e.by === seat.at(-1).by));

/** A crew in a run at t: what it has made, and for each seat who has it, the agent on it and its calls. short: calls its own people's agents still have to make before it's placed,
 *  so a crew that sat the hour out can't beat ones that played. valueOf(call): what an open one is worth now. */
export function crewIn(crew, run, t, seconds, valueOf = call => call.worth ?? 0) {
    const opens = [];
    for (let open = run.start; open < Math.min(run.end, t); open += seconds) opens.push(open);
    let own = 0;
    const seats = crew.seats.map((stints, i) => {
        const { by, from } = stints.at(-1),
            calls = opens.flatMap(open => {
                const e = plays(crew, i, run, open),
                    call = e?.calls.find(c => c.open === open);
                if (call && e.by) own += 1;
                return call ?? [];
            });
        return {
            by,
            from,
            calls,
            agent: plays(crew, i, run, Math.max(t, from)),
            made: cents(calls.reduce((n, c) => n + (c.won === undefined ? valueOf(c) : (c.profit ?? 0)), 0))
        };
    });
    return {
        ...crew,
        seats,
        short: crew.letters ? 0 : Math.max(0, needed(opens.filter(open => open + seconds <= t).length) - own),
        made: cents(seats.reduce((n, s) => n + s.made, 0))
    };
}
/** Best first, and the ones without a place yet last. Level: whoever has been a crew for longer, and lunch's own last. */
export const byScore = (a, b) => !!a.short - !!b.short || b.made - a.made || !!a.letters - !!b.letters || a.at - b.at;
