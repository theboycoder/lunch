// What people wear on lunch: a picture, things on it (a hat, shades, something in the mouth, something in the hand), a line under their name and stickers. They come out of packs. No I/O and
// no clock here: the app reads the same list the engine draws from, so the chances it shows are the real ones. None of it is ever won by betting, or changes a bet.
/** How hard things are to get, from the plain ones up. */
const plain = 0,
    good = 1,
    rare = 2,
    top = 3;
const list = (rows, make = r => r) => rows.map(([id, name, tier, ...rest]) => ({ id, name, tier, ...make(rest) })),
    loops = ([frames, secs]) => ({ frames, secs });
/** Pictures. The plain ones hold still. frames: how long a loop is (art/avatars/build.sh draws them), secs: how long it takes. */
export const PICS = list(
    [
        ['peach', 'Peach', plain, 1],
        ['grape', 'Grape', plain, 1],
        ['cherry', 'Cherry', plain, 1],
        ['lemon', 'Lemon', plain, 1],
        ['lagoon', 'Lagoon', plain, 1],
        ['coal', 'Coal', plain, 1],
        ['snow', 'Snow', plain, 1],
        ['cocoa', 'Cocoa', plain, 1],
        ['bluey', 'Blue smiley', plain, 1],
        ['pinky', 'Pink smiley', plain, 1],
        ['limey', 'Lime smiley', plain, 1],
        ['mint', 'Mint', plain, 1],
        ['blueberry', 'Blueberry', plain, 1],
        ['mango', 'Mango', plain, 1],
        ['pickle', 'Pickle', plain, 1],
        ['butter', 'Butter', plain, 1],
        ['oyster', 'Oyster', plain, 1],
        ['beet', 'Beet', plain, 1],
        ['soda', 'Soda', plain, 1],
        ['violet', 'Sleepy', plain, 1],
        ['tango', 'Gasp', plain, 1],
        ['mad', 'Mad', plain, 1],
        ['flower', 'Tulip', good, 12, 2.4],
        ['party', 'Birthday', good, 16, 2.2],
        ['phones', 'Raver', good, 16, 1.5],
        ['cowboy', 'Cowboy', good, 16, 3.2],
        ['smile', 'Smiley', good, 32, 3.4],
        ['wow', 'Shook', good, 32, 3.4],
        ['bubbles', 'Bubbles', good, 16, 3.6],
        ['dead', 'Cooked', good, 32, 3.4],
        ['cool', 'Cool', good, 32, 3.4],
        ['cloud', 'Rainy day', good, 16, 1.5],
        ['fish', 'Deep end', good, 16, 3.6],
        ['halo', 'Angel', good, 16, 2.6],
        ['fall', 'Fall', good, 16, 4.4],
        ['smoke', 'Smoke break', good, 16, 2.4],
        ['frog', 'Frog', good, 16, 3.6],
        ['love', 'In love', good, 32, 3.4],
        ['payday', 'Payday', good, 32, 3.4],
        ['blendy', 'Blendy', rare, 16, 2.4],
        ['aqua', 'Aqua', rare, 16, 2.4],
        ['long', 'Long koi', rare, 16, 2.8],
        ['short', 'Short koi', rare, 16, 2.8],
        ['fisher', 'Fisherman', rare, 16, 3.4],
        ['loop', 'In the loop', rare, 16, 5],
        ['ufo', 'Abducted', rare, 16, 2.8],
        ['crown', 'King', rare, 12, 2.2],
        ['bolt', 'Power up', rare, 16, 1.9],
        ['bull', 'Bull', rare, 16, 3],
        ['bear', 'Pride bear', rare, 16, 3],
        ['xray', 'X-ray', rare, 16, 3],
        ['wizard', 'Wizard', rare, 16, 3.4],
        ['blendy-ice', 'Frozen Blendy', rare, 16, 2.4],
        ['brazil', 'Brazil', rare, 16, 4],
        ['argentina', 'Argentina', rare, 16, 3],
        ['nigeria', 'Nigeria', rare, 16, 5],
        ['india', 'India', rare, 16, 4.4],
        ['mexico', 'Mexico', rare, 16, 3.2],
        ['usa', 'USA', top, 40, 3.2],
        ['prop', 'Propeller head', top, 12, 0.55],
        ['space', 'Astronaut', top, 16, 4],
        ['ben', 'Ben', top, 16, 4.2],
        ['zen', 'Zen mode', top, 16, 4.4],
        ['satoshi', 'Satoshi', top, 16, 3.6],
        ['stroopy', 'Stroopy', top, 16, 3.8],
        ['blendy-lava', 'Lava Blendy', top, 16, 2.4],
        ['blendy-star', 'Galaxy Blendy', top, 16, 2.4],
        ['blendy-gold', 'Gold Blendy', top, 16, 2.4]
    ],
    loops
);
/** Anyone can wear any of these, one in each place at a time. frames, secs: the ones that move by themselves. */
export const HATS = list(
    [
        ['hat-flower', 'Flower', plain],
        ['hat-beanie', 'Beanie', plain],
        ['hat-phones', 'Headphones', good],
        ['hat-cowboy', 'Cowboy hat', good],
        ['hat-straw', 'Straw hat', good],
        ['hat-pumpkin', 'Pumpkin', good],
        ['hat-santa', 'Santa hat', good],
        ['hat-halo', 'Halo', rare],
        ['hat-crown', 'Crown', rare],
        ['hat-wizard', 'Wizard hat', rare],
        ['hat-party', 'Red party hat', rare],
        ['hat-party-yellow', 'Yellow party hat', rare],
        ['hat-party-green', 'Green party hat', rare],
        ['hat-party-purple', 'Purple party hat', rare],
        ['hat-koi', 'Two koi', rare, 16, 4.4],
        ['hat-prop', 'Propeller hat', top, 12, 0.55],
        ['hat-party-blue', 'Blue party hat', top],
        ['hat-party-white', 'White party hat', top]
    ],
    loops
);
export const SHADES = list([
    ['black', 'Blackout shades', plain],
    ['rose', 'Rose shades', plain],
    ['honey', 'Honey shades', plain],
    ['white', 'White shades', good],
    ['ice', 'Ice shades', good],
    ['jade', 'Jade shades', rare],
    ['fire', 'Fire shades', top]
]);
/** The cigarettes are made up, no such brands. A drink gets drunk. */
export const MOUTHS = list([
    ['cig-bamboo', 'Bamboo cigs', plain],
    ['cig-red', 'Lunch cigs', plain],
    ['cig-koi', 'Good Luck cigs', good],
    ['cig-hills', 'Thousand Hills', good],
    ['juice', 'Blend juice', good],
    ['water', 'Aqua water', good],
    ['cig-moon', 'To The Moon cigs', rare],
    ['cig-rich', 'Get Rich cigs', top]
]);
export const HANDS = list([
    ['tile', 'Lucky tile', plain],
    ['bag', 'Koi to go', good],
    ['bar', 'Gold bar', rare],
    ['bills', 'Stack of Bens', top]
]);
/** Whose shape a picture has: what's worn is drawn once for each shape (art/avatars/wear.sh, on-<id>-<shape>.webp). The rest are n. */
const SHAPES = {
    flower: 't',
    party: 't',
    cloud: 't',
    ufo: 't',
    zen: 't',
    fisher: 't',
    wizard: 't',
    usa: 't',
    smile: 'smile',
    love: 'smile',
    payday: 'smile',
    violet: 'smile',
    tango: 'smile',
    mad: 'smile',
    wow: 'smile',
    dead: 'smile',
    cool: 'smile',
    bluey: 'smile',
    pinky: 'smile',
    limey: 'smile',
    long: 'long',
    short: 'short',
    blendy: 'blendy',
    'blendy-ice': 'blendy',
    'blendy-lava': 'blendy',
    'blendy-star': 'blendy',
    'blendy-gold': 'blendy',
    space: 'space',
    stroopy: 'stroopy'
};
export const shapeOf = pic => SHAPES[pic] ?? 'n';
/** These already have something on their head, and take it off for a hat (<id>-bald.webp). */
export const BALD = [
    'prop',
    'crown',
    'flower',
    'halo',
    'phones',
    'party',
    'cowboy',
    'bolt',
    'cloud',
    'ufo',
    'aqua',
    'fisher',
    'stroopy',
    'fall',
    'wizard',
    'blendy-ice',
    'blendy-lava',
    'usa'
];
/** Whose place moves too. */
export const LIVE = ['usa'];
/** The line under a name. look: how the pill itself is drawn (components/common/Status.jsx). */
export const LINES = list(
    [
        ['gm', 'gm', plain, 'mint'],
        ['gn', 'gn', plain, 'sky'],
        ['grass', 'touch grass', plain, 'plain'],
        ['top', 'bought the top', plain, 'plain'],
        ['sold', 'sold the bottom', plain, 'pink'],
        ['dip', 'bought the dip', plain, 'mint'],
        ['dipped', 'the dip dipped', plain, 'pink'],
        ['out', 'out to lunch', plain, 'mint'],
        ['money', 'lunch money', plain, 'mint'],
        ['nothing', 'probably nothing', plain, 'sky'],
        ['bad', 'down bad', plain, 'pink'],
        ['bro', 'trust me bro', plain, 'plain'],
        ['nap', 'napping', plain, 'sky'],
        ['ser', 'ser this is a lunch', plain, 'mint'],
        ['testnet', 'sir, this is testnet', plain, 'sky'],
        ['few', 'few understand', plain, 'plain'],
        ['cope', 'copium', plain, 'pink'],
        ['paper', 'paper hands', plain, 'plain'],
        ['keys', 'not your keys', plain, 'plain'],
        ['notme', "I'm not Satoshi", plain, 'mint'],
        ['ngmi', 'ngmi', plain, 'pink'],
        ['wagmi', 'wagmi', plain, 'mint'],
        ['nfa', 'not financial advice', plain, 'plain'],
        ['dyor', 'dyor', plain, 'plain'],
        ['zoom', 'zoom out', plain, 'sky'],
        ['fren', 'hello fren', plain, 'mint'],
        ['early', 'still early', plain, 'plain'],
        ['afk', 'afk', plain, 'plain'],
        ['ask', 'ask my agent', plain, 'mint'],
        ['safu', 'funds are safu', plain, 'mint'],
        ['send', 'send it', plain, 'plain'],
        ['thoughts', 'no thoughts', plain, 'sky'],
        ['soup', 'bullish on soup', plain, 'mint'],
        ['more', 'one more trade', plain, 'pink'],
        ['vibes', 'just vibes', plain, 'sky'],
        ['seed', 'forgot my seed phrase', plain, 'pink'],
        ['rugged', 'got rugged', plain, 'pink'],
        ['bald', "i'm bald", plain, 'sky'],
        ['charts', 'staring at charts', plain, 'sky'],
        ['snack', 'snack break', plain, 'mint'],
        ['up4', 'up 4 cents', plain, 'mint'],
        ['down4', 'down 4 cents', plain, 'pink'],
        ['coffee', 'running on coffee', plain, 'plain'],
        ['grandma', 'my grandma is long', plain, 'pink'],
        ['mom', 'mom said no', plain, 'plain'],
        ['candle', 'one more candle', plain, 'sky'],
        ['plan', 'what plan', plain, 'plain'],
        ['math', 'bad at math', plain, 'sky'],
        ['intern', 'just the intern', plain, 'mint'],
        ['hungry', 'hungry', plain, 'mint'],
        ['soon', 'soon', plain, 'sky'],
        ['lost', 'where am I', plain, 'plain'],
        ['fries', 'fries on the side', plain, 'pink'],
        ['dnd', 'do not disturb', plain, 'plain'],
        ['agent', 'my agent did it', good, 'tape'],
        ['exit', 'exit liquidity', good, 'tape'],
        ['low', 'buy high, sell low', good, 'tape'],
        ['running', 'running bitcoin', good, 'tape'],
        ['hands', 'diamond hands', good, 'ice'],
        ['lambo', 'wen lambo', good, 'chrome'],
        ['ngu', 'number go up', good, 'money'],
        ['ben', 'all about the Bens', good, 'money'],
        ['paid', 'paid to wait', good, 'money'],
        ['fine', 'this is fine', good, 'cooked'],
        ['fishing', 'gone fishing', good, 'beach'],
        ['smoke', 'smoke break', good, 'lantern'],
        ['blended', 'freshly blended', good, 'lime'],
        ['drink', 'stay hydrated', good, 'sea'],
        ['back', "we're so back", rare, 'fire'],
        ['up', 'up only', rare, 'gold'],
        ['moon', 'see you on the moon', rare, 'space'],
        ['zen', 'zen mode', rare, 'pond'],
        ['run', 'generational run', rare, 'storm'],
        ['locked', 'locked in', rare, 'aurora'],
        ['orb', 'the orb told me to', top, 'holo'],
        ['main', 'main character', top, 'holo'],
        ['rich', 'get rich', top, 'lucky']
    ],
    ([look]) => ({ look })
).map(x => ({ ...x, text: x.id === 'rich' ? '发财' : x.name }));
/** Stickers that come in packs. The ones agents earn (stickers.js) never do, and can't be bought. The logo only has these letters: abcdeghiklnoprstuw. */
export const FUN = [
    ['soback', 'so back', plain],
    ['touch', 'touch grass', plain],
    ['wen', 'wen lunch', plain],
    ['clue', 'no clue', plain],
    ['luck', 'good luck', plain],
    ['koi', 'koi', plain],
    ['sendit', 'send it', good, 'orange'],
    ['panic', 'no panic', good, 'blue'],
    ['club', 'lunch club', good, 'lime'],
    ['bags', 'bag holder', plain],
    ['okbro', 'ok bro', plain],
    ['gn', 'gn', plain],
    ['nah', 'nah', plain],
    ['chill', 'chill', good, 'blue'],
    ['close', 'so close', plain],
    ['soup', 'cold soup', plain],
    ['soldit', 'sold it', plain],
    ['late', 'too late', good, 'red'],
    ['cooked', 'cooked', good, 'orange'],
    ['rekt', 'rekt', good, 'red'],
    ['rugged', 'rugged', good, 'purple'],
    ['cope', 'cope', good, 'purple'],
    ['hodl', 'hodl', good, 'orange'],
    ['bigbet', 'big bet', good, 'pink'],
    ['hot', 'hot hands', good, 'red'],
    ['degen', 'degen', rare, 'purpleglitter'],
    ['whale', 'whale', rare, 'blueglitter'],
    ['alpha', 'alpha', rare, 'pinkglitter'],
    ['legend', 'legend', top, 'gold'],
    ['lunchgod', 'lunch god', top, 'holo'],
    ['ontop', 'on top', rare, 'party'],
    ['oldschool', 'old school', rare, 'silver'],
    ['diva', 'diva', rare, 'diva'],
    ['goat', 'goat', top, 'gold'],
    // these are never in a pack: a streak of so many days is the only way
    ['roll', 'on a roll', good, 'orange', 3],
    ['week', 'good week', rare, 'blueglitter', 7],
    ['nostop', 'cant stop', rare, 'party', 14],
    ['iron', 'iron hands', top, 'holo', 30]
].map(([id, name, tier, look, days]) => ({
    id,
    name,
    tier,
    look,
    lines: name.match(/^(.+) (\S+)$/)?.slice(1) ?? [name],
    ...(days && { days })
}));
export const KINDS = { pic: PICS, hat: HATS, shades: SHADES, mouth: MOUTHS, hand: HANDS, line: LINES, sticker: FUN };
/** What goes on the figure, in the order it's put on: a hat goes over shades. */
export const ON = ['hand', 'mouth', 'shades', 'hat'];
export const COST = 100,
    PRICE = 2.99; // points to open a pack, and the testnet USDC for one. The small one a day is on lunch
/** Points you can buy, and for how much: more at once costs less each. */
export const BUNDLES = [
    [COST, PRICE],
    [500, 8.99],
    [1000, 12.99]
];
/** What earns points, and how many times a day. The same for any amount, won or lost, so there's nothing to gain by betting more, and nothing after the fourth trade. */
export const EARN = 5,
    EARNS = [
        ['visit', 'Open lunch', 1],
        ['trade', 'Make a trade', 4],
        ['run', 'Enter the Lunch run', 1]
    ];
/** Putting money in gives a pack's worth of points, once in this many days. */
export const GIFT_DAYS = 7;
/** A streak: days in a row you opened lunch. At each step: the points, twice that if you also trade that day, and a sticker that comes no other way. After 30 it starts over. */
export const STREAK = [
    [3, 15],
    [7, 100],
    [14, 150],
    [30, 500]
].map(([days, points]) => ({ days, points, sticker: FUN.find(f => f.days === days).id }));
export const rung = n => (n ? ((n - 1) % 30) + 1 : 0);
/** What's in a pack: for each thing, the kinds it can be and how often it comes from each tier, out of 1,000. The day's is small. A bought one has a picture, something to wear, a status or a sticker, and one thing that isn't plain. */
const FREE = [860, 120, 18, 2],
    PAID = [780, 180, 36, 4],
    BEST = [0, 780, 200, 20],
    ANY = Object.keys(KINDS),
    WORN = ['pic', ...ON, 'sticker'];
export const PACKS = {
    free: [
        [ON, FREE],
        [['line', 'sticker'], FREE],
        [['line', 'sticker'], FREE],
        [ANY, FREE]
    ],
    paid: [
        [['pic'], PAID],
        [ON, PAID],
        [['line', 'sticker'], PAID],
        [WORN, BEST]
    ]
};
export const thing = (kind, id) => (Object.hasOwn(KINDS, kind) ? (KINDS[kind].find(x => x.id === id) ?? null) : null);
const missing = (kinds, own) => {
    const has = new Set(own);
    return kinds.flatMap(kind =>
        KINDS[kind].filter(x => !x.days && !has.has(`${kind}:${x.id}`)).map(x => ({ kind, id: x.id, tier: x.tier }))
    );
};
/** What's left for one of a pack's things, by tier, and how many of 1,000 go to each. A tier with nothing left passes its share to the next one down, or up when there's none: so having all the plain ones never makes the top ones easy. */
function shares([kinds, odds], own) {
    const some = missing(kinds, own),
        left = some.length ? some : missing(ANY, own),
        tiers = odds.map((_, t) => left.filter(x => x.tier === t)),
        out = [0, 0, 0, 0];
    odds.forEach((n, t) => {
        let to = t;
        while (to >= 0 && !tiers[to].length) to--;
        if (to < 0) {
            to = t;
            while (to < 4 && !tiers[to].length) to++;
        }
        if (to < 4) out[to] += n;
    });
    return { tiers, out };
}
const chance = (slot, kind, id, own) => {
    const { tiers, out } = shares(slot, own),
        t = thing(kind, id).tier;
    return tiers[t].some(x => x.kind === kind && x.id === id) ? out[t] / 1000 / tiers[t].length : 0;
};
/** How many packs it takes to see this once, for someone who has `own`: "1 in 80" is 80. The day's pack has longer odds than a bought one. */
export const oneIn = (kind, id, own = [], pack = 'paid') => {
    const never = PACKS[pack].reduce((p, slot) => p * (1 - chance(slot, kind, id, own)), 1);
    return never < 1 ? Math.max(1, Math.round(1 / (1 - never))) : null;
};
/** Everything there is, minus what they have. */
export const leftOf = own => missing(ANY, own).length;
/** Opens a pack, never the same thing twice. pick(n): a fair whole number from 0 to n - 1. Gives [{ kind, id, tier, in }], `in` being the 1-in-how-many it was. */
export function draw(own, pick, paid = false) {
    const have = [...own],
        got = [];
    for (const slot of PACKS[paid ? 'paid' : 'free']) {
        const { tiers, out } = shares(slot, have);
        if (!out.some(n => n)) break;
        let at = pick(1000),
            t = 0;
        while (at >= out[t]) at -= out[t++];
        const { kind, id, tier } = tiers[t][pick(tiers[t].length)];
        got.push({ kind, id, tier, in: Math.max(1, Math.round(1 / chance(slot, kind, id, have))) });
        have.push(`${kind}:${id}`);
    }
    return got;
}
