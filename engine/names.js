/*
    hunch: @usernames. Optional, unique, 3 to 20 characters of a-z, 0-9 and _.
    Blocks reserved names (anything that could pass for staff or the app) and offensive words,
    including spellings that dodge a plain match: leetspeak, repeated letters, underscores.
*/

// Known limit: a starter list. Swap for a maintained dataset (e.g. the obscenity package) before a public launch.
const OFFENSIVE = [
    'fuck',
    'shit',
    'cunt',
    'bitch',
    'whore',
    'slut',
    'dick',
    'cock',
    'pussy',
    'penis',
    'vagina',
    'porn',
    'rape',
    'nigg',
    'nigga',
    'fag',
    'faggot',
    'retard',
    'spic',
    'chink',
    'kike',
    'tranny',
    'nazi',
    'hitler',
    'kkk',
    'molest',
    'pedo',
    'incest',
    'cum',
    'jizz',
    'anal',
    'nude',
    'sex',
    'bastard',
    'wank',
    'twat',
    'skank',
    'dyke',
    'killyourself',
    'kys',
    'suicide',
    'terror',
    'isis',
    // spellings that dodge the list above
    'fvck',
    'phuck',
    'fcuk',
    'fuk',
    'shyt',
    'biatch',
    'kunt',
    'nlgg',
    'coon',
    'gook',
    'nonce'
];
// Short stems that hide inside ordinary words ("class", "cocktail", "scunthorpe") only count as a whole part.
const WHOLE_ONLY = new Set([
    'kkk',
    'ass',
    'cum',
    'fag',
    'spic',
    'sex',
    'anal',
    'kys',
    'tit',
    'tits',
    'nude',
    'dick',
    'cock',
    'fuk',
    'coon',
    'gook',
    'nonce'
]);
// Ordinary words that hold a listed stem; they are taken out before the check.
const ALLOW = [
    'scunthorpe',
    'grape',
    'scrape',
    'drape',
    'therapist',
    'crisis',
    'retardant',
    'swank',
    'cocktail',
    'cockpit',
    'peacock',
    'dickens',
    'shitake',
    'shiitake',
    'trapeze',
    'parapet',
    'matsushita',
    'torpedo',
    'pedometer',
    'skyscraper',
    'night',
    'nigeria',
    'enigma',
    'benign'
];
['ass', 'tit', 'tits'].forEach(word => OFFENSIVE.push(word));

const RESERVED = [
    'admin',
    'administrator',
    'mod',
    'moderator',
    'hunch',
    'lunch',
    'official',
    'support',
    'help',
    'team',
    'staff',
    'root',
    'system',
    'stellar',
    'sdf',
    'pyth',
    'reflx',
    'litemint',
    'null',
    'undefined',
    'api',
    'www',
    'me',
    'explore',
    'agents',
    'agent',
    'markets',
    'trade',
    'profile',
    'settings',
    'wallet',
    'security',
    'bot',
    // names that pass for staff, a verified account or another market
    'verified',
    'helpdesk',
    'house',
    'polymarket',
    'kalshi',
    'predictit',
    'manifold',
    'robinhood',
    'hyperliquid',
    'chainlink',
    'freighter',
    'lobstr',
    'tiny'
];

// Names that could pass for staff, the app or a well-known brand count anywhere inside a name, not just as a whole part.
const BRAND = [
    'hunch',
    'lunch',
    'admin',
    'moderator',
    'official',
    'support',
    'staff',
    'stellar',
    'reflx',
    'litemint',
    'verified',
    'helpdesk',
    'polymarket',
    'kalshi',
    'predictit',
    'robinhood',
    'hyperliquid',
    'chainlink',
    'freighter',
    'lobstr',
    'usdc',
    'pythnetwork',
    'stellarfoundation'
];

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's' };
const squash = text =>
    text
        .replace(/[0-9@$]/g, c => LEET[c] ?? c)
        .replace(/_/g, '')
        .replace(/(.)\1+/g, '$1');
// rn and vv read as m and w at a glance
const lookalike = text => squash(text).replace(/rn/g, 'm').replace(/vv/g, 'w');
const unallowed = text => ALLOW.reduce((rest, word) => rest.split(squash(word)).join('_'), text);

export const NAME = /^[a-z0-9_]{3,20}$/;
/** How a name reads at a glance: two people whose names give the same can't both have one ("mila" and "rnila", "lola" and "1o_la"). */
export const lookOf = name =>
    name
        .replace(/_/g, '')
        .replace(/rn/g, 'm')
        .replace(/vv/g, 'w')
        .replace(/[il1j!]/g, 'i')
        .replace(/0/g, 'o')
        .replace(/5/g, 's')
        .replace(/[9q]/g, 'g')
        .replace(/v/g, 'u')
        .replace(/(.)\1+/g, '$1');

// True when free text (an agent's name) holds an offensive word.
export const offensive = text => {
    // Word by word, so two clean words ("this is") never join into a listed one. Runs of single letters
    // ("f u c k") are joined first, so spacing a word out doesn't get it through.
    const words = [];
    let spelled = false;
    for (const word of String(text)
        .toLowerCase()
        .split(/[^a-z0-9@$]+/)
        .filter(Boolean)) {
        if (word.length === 1 && spelled) {
            words[words.length - 1] += word;
        } else {
            words.push(word);
        }
        spelled = word.length === 1;
    }
    const parts = words.map(word => unallowed(squash(word)));
    // Short stems match a whole word only, and without collapsing repeats, so "as if" isn't read as "ass".
    const decoded = words.map(word => word.replace(/[0-9@$]/g, c => LEET[c] ?? c));
    const whole = word =>
        decoded.some(part => part === word || (squash(part) === squash(word) && part.length > word.length));
    return OFFENSIVE.some(word =>
        WHOLE_ONLY.has(word) ? whole(word) : parts.some(part => part.includes(squash(word)))
    );
};

/** Reads like it comes from lunch itself: its name or a helper's, beside an account, a payment or an address. For pages people share. */
export const posing = text =>
    /\b([l1]unch)\b[^.!?\n]{0,40}\b(official|support|admin|staff|team|moderator|helpdesk|security)\b|\b(official|support|admin|staff|moderator|helpdesk)\b[^.!?\n]{0,40}\b([l1]unch|account|wallet)\b/i.test(
        text
    ) ||
    /\b(account|wallet)\b[^.!?\n]{0,40}\b(locked|suspended|frozen|restricted)\b/i.test(text) ||
    /\b[GCM][A-Z2-7]{55}\b/.test(text) ||
    /\b(send|pay|transfer|deposit)\b[^.!?\n]{0,40}\bto\b[^.!?\n]{0,20}\b(address|wallet|account)\b/i.test(text);

// null when the name can be taken, otherwise a short reason to show.
export function refuse(name) {
    if (typeof name !== 'string' || !NAME.test(name)) {
        return '3 to 20 characters: lowercase letters, numbers and _';
    }
    if (/^_|_$|__/.test(name)) {
        return 'No _ at the start, the end or twice in a row';
    }
    const flat = squash(name);
    const parts = name.split('_').map(squash);
    // Whole parts compare without collapsing repeats, so "as_if" isn't read as "ass".
    const exact = name.split('_').map(part => part.replace(/[0-9@$]/g, c => LEET[c] ?? c));
    const doubled = word => /(.)\1/.test(word);
    const whole = word =>
        exact.includes(word) || (!doubled(word) && parts.includes(squash(word))) || flat === squash(word);
    if (
        RESERVED.some(word => whole(word)) ||
        BRAND.some(
            word => lookalike(name).includes(squash(word)) || lookalike(name.replace(/1/g, 'l')).includes(squash(word))
        )
    ) {
        return 'That name is reserved';
    }
    const free = unallowed(flat);
    const hit = OFFENSIVE.some(word => (WHOLE_ONLY.has(word) ? whole(word) : free.includes(squash(word))));
    return hit ? 'That name is not available' : null;
}

// Agent names are free text: the same reserved and brand rules as @names, so no agent passes for staff.
export const reservedText = text => {
    const flat = lookalike(
        String(text)
            .toLowerCase()
            .replace(/[^a-z0-9@$]+/g, '_')
    );
    const parts = String(text)
        .toLowerCase()
        .split(/[^a-z0-9@$]+/)
        .map(squash);
    return (
        BRAND.some(word => flat.includes(squash(word))) ||
        ['sdf', 'pyth', 'team', 'mod'].some(word => parts.includes(word))
    );
};
