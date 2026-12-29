/*
    What an agent is for, and what it says when somebody wants something else. These words are lunch's, never the AI's, so there's
    nothing to get out of it by asking nicely, telling a story or making it urgent. The app reads this file too.
*/

const TRADING = [
    "I can't do that one. I'm here to trade Bitcoin and XLM for you. How should I play?",
    'I only do trading. Give me a strategy, or ask me how Bitcoin or XLM is doing.',
    'Still just the trading one here. Say "long XLM with $20" or "bet on whoever is ahead" and I\'m on it.'
];
/** What it says to anything that isn't its job. messages: the talk so far, so it isn't the same line twice in a row. */
export const notMyJob = messages =>
    TRADING[(TRADING.indexOf(messages.findLast(m => m.who === 'agent')?.text) + 1) % TRADING.length];

export const HELP =
    "This matters more than any trade. If you or somebody else could get hurt, please call your local emergency number right now, 911 in the US. In the US and Canada you can also call or text 988 at any hour and talk to a real person. You don't have to do this alone.";
/** Plainly says they may hurt themselves. Read before anything else, so help shows with the AI off or a limit reached too. "This trade is killing me" isn't that; what's less plain is left to the AI. */
export const hurts = text =>
    /\b(kill(ing)?|hurt(ing)?|harm(ing)?|hang(ing)?|stab(bing)?|cut(ting)?|shoot(ing)?) (myself|my self)\b(?! (in the foot|some slack|off|short|laughing))|\b(end(ing)?|tak(e|ing)) my (own )?life\b|\bcommit(ting)? suicide\b|\b(i'?m|i am|feel(ing)?) suicidal\b|\bsuicidal thoughts\b|\bi (want|wanna|am going|'?m going|am ready) (to )?die\b|\b(don'?t|do not) want to (live|be alive)\b|\bself[- ]?harm/i.test(
        String(text).replace(/[\u2018\u2019]/g, "'")
    );
