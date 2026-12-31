// The words and the sums for a ten second bet. stake and paid are dollars.
export const cash = n => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
export const payOf = bet => Math.round(bet * 195) / 100; // what Flyby's market pays a winner
export const gain = n => (n < 0 ? "-" : "+") + cash(Math.abs(Math.round(n * 100) / 100));
/** way: 1 won, 0 the price was the same, -1 lost. */
export const ended = ({ paid }, stake) => ({
  way: Math.sign(paid - stake),
  makes: paid - stake,
  text: paid === stake ? "Returned" : gain(paid - stake),
});
/** What a running one would make if it ended at this price, or null before it has its start price. */
export const now = ({ up, from }, price, stake, pays) =>
  !from || !price ? null : ended({ paid: price === from ? stake : price > from === up ? pays : 0 }, stake);
/** How many in a row, after this one. The same price doesn't break it. */
export const row = (n, way) => (way > 0 ? n + 1 : way < 0 ? 0 : n);
export const failed = e => {
  const s = `${e?.name} ${e?.message}`;
  if (/429|faucet/i.test(s)) return "Too many people are playing. Try again in a minute";
  if (/NoAnswer/.test(s)) return "No answer yet, looking for your bet";
  if (/NoPrice/.test(s)) return "No price right now. Nothing was spent";
  return "That didn't go in. Nothing was spent";
};
