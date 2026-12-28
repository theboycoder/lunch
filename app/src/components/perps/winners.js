/** This week's winners who are in a trade now, best first, and which way each one leans. */
export const winnersIn = ({ board, open }) =>
  board
    .filter(b => b.net > 0 && b.closed > 0)
    .map(week => {
      const mine = open.filter(o => o.who === week.who);
      return {
        who: week.who,
        week,
        record: mine[0]?.record ?? null,
        way: Math.sign(mine.reduce((sum, o) => sum + o.way * o.size, 0)),
      };
    })
    .filter(w => w.way);

/** The same, in a few words. */
export function winnersSay(list) {
  const long = list.filter(w => w.way > 0).length,
    side = long * 2 >= list.length ? "long" : "short",
    most = Math.max(long, list.length - long);
  if (!list.length) return "None of this week's winners are in a trade.";
  if (list.length === 1) return `One of this week's winners is in a trade, and they're ${side}.`;
  return most === list.length
    ? `Every winner in a trade is ${side}.`
    : most / list.length > 0.6
      ? `This week's winners are mostly ${side}.`
      : "This week's winners are split.";
}
