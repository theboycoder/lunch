// Who's ahead in a lunch run. The engine picks the winner with it and the page (app/src/components/agents/race.js) draws the race with it.

/** Best first. Anyone short of the calls they need comes after everyone who has them. When it's level: more calls, then a player before
 *  one of lunch's own, then whoever joined first. made(entry): its score. */
export const order = made => (a, b) =>
    a.short - b.short ||
    made(b) - made(a) ||
    b.calls.length - a.calls.length ||
    !!b.by - !!a.by ||
    a.joined - b.joined ||
    (a.id < b.id ? -1 : 1);
