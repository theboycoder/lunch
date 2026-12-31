// Research. An agent's owner asks a question. A lead splits it into jobs, a helper takes each one and tests rules on real prices,
// and what they find is kept as a note: the answer, the charts behind it and every number, from the engine and never from the AI.
// A note can keep watching for days: the same rules are scored on prices that came after it was written, and a helper goes back in.
// It belongs to whoever asked. They can edit it and share it by link; anyone who opens it can start an agent the same way.
import { randomBytes } from 'node:crypto';
import { A_DAY as MONEY, bill, fail, jsonOf, MARKETS, RULE, settle } from './writer.js';
import { offensive, posing } from './names.js';
import { heldUp } from './stats.js';

const HELPERS = 3,
    TURNS = 6,
    TESTS = 4,
    ALL = 24; // helpers a study, answers and tests each gets, tests a note holds
const A_DAY = 8,
    NEW = 5,
    EVERYONE = 200,
    AT_ONCE = 3; // studies a day for a person, for everybody in one place who never played and for everyone, and how many run together
const HOUR = 3_600_000,
    EVERY = 8 * HOUR,
    WATCHING = 3,
    MINE = 50;
const day = t => Math.floor(t / 86_400_000);
/** Words as they're shown: no dashes or markup, and never cut in the middle of a sentence when there's a whole one to stop at. */
const clean = (text, most) => {
    const all = String(text ?? '')
        .slice(0, most * 3 + 200) /* before the patterns: they take their time on a long run of spaces */
        .replace(/\s*[–—]\s*/g, ', ')
        .replace(/[*_#`]+/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    if (all.length <= most) return all;
    const cut = all.slice(0, most),
        end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'));
    return end > most / 3 ? cut.slice(0, end + 1) : cut;
};
/** Why a note can't be shared as it reads, or null. */
const refused = ({ title, answer, sections, updates, helpers = [] }) => {
    const said = [
        title,
        answer,
        ...sections.flatMap(s => [s.heading, s.text]),
        ...updates.map(u => u.text),
        ...helpers.flatMap(h => [h.name, h.said])
    ].join('\n');
    return offensive(said)
        ? "There's a word in it that can't be shared."
        : posing(said)
          ? "It reads like it's from lunch, or asks for money, so it can't be shared."
          : null;
};
const round2 = x => Math.round(x * 100) / 100,
    mean = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);

/** What XLM did next after moving at least `percent` in `hours`: over the following `next` hours, beside what it does in any stretch
 *  that long. bars: hourly, oldest first. One event at a time, so one big move isn't counted hour after hour. */
export function afterMove(bars, hours, percent, next) {
    const out = { up: [], down: [] },
        any = [],
        change = (a, b) => (b / a - 1) * 100;
    for (let i = hours, free = 0; i + next < bars.length; i++) {
        const then = change(bars[i].c, bars[i + next].c),
            moved = change(bars[i - hours].c, bars[i].c);
        any.push(then);
        if (i < free || Math.abs(moved) < percent) continue;
        out[moved > 0 ? 'up' : 'down'].push(then);
        free = i + next;
    }
    const side = (list, back) => ({
        times: list.length,
        averageMoveAfterPct: round2(mean(list)),
        cameBackPct: Math.round((list.filter(x => x * back > 0).length / (list.length || 1)) * 100)
    });
    return { afterARise: side(out.up, -1), afterADrop: side(out.down, 1), anyStretchThatLongPct: round2(mean(any)) };
}
/** How XLM moves in each hour of the day, UTC: the average size of the move, and the average move. */
export function byHour(bars) {
    const hours = Array.from({ length: 24 }, () => []);
    for (const b of bars) hours[new Date(b.t * 1000).getUTCHours()].push((b.c / b.o - 1) * 100);
    return hours.map((l, hourUtc) => ({
        hourUtc,
        sizePct: round2(mean(l.map(Math.abs))),
        averagePct: round2(mean(l))
    }));
}

const { round: _, xlm, ...BITCOIN } = RULE,
    obj = (properties, required) => ({ type: 'object', additionalProperties: false, properties, required }),
    int = { type: 'integer' },
    str = { type: 'string' };
const XLM = xlm.anyOf[1];
const TOOLS = [
    {
        name: 'test_xlm',
        description:
            'Runs one XLM rule over 6 months of real hourly prices at $10 a trade, after every fee. Gives what it made on older prices and lately (the newest 30%), wins, drawdown and how sure that is.',
        input_schema: XLM
    },
    {
        name: 'test_bitcoin',
        description:
            'Runs one Bitcoin rule over the last 7 days of real rounds of one length at $1 a call, after fees. Gives the same numbers. from is at least 45 for 5m, 75 for 15m and 195 for 1h, and to at most 300, 900, 3600.',
        input_schema: obj({ round: { type: 'string', enum: ['5m', '15m', '1h'] }, ...BITCOIN }, [
            'round',
            'play',
            'move',
            'from',
            'to',
            'min',
            'odds'
        ])
    },
    {
        name: 'after_a_move',
        description:
            'What XLM did in the hours after it moved a lot: how often that happened in 6 months, the average move after, and how often it came back. Use it to see whether an idea is there at all before testing a rule.',
        input_schema: obj(
            {
                hours: { ...int, description: 'the move is measured over this many hours, 1 to 168' },
                percent: { type: 'number', description: 'at least this big, 0.5 to 20' },
                next: { ...int, description: 'look at this many hours after it, 1 to 168' }
            },
            ['hours', 'percent', 'next']
        )
    },
    {
        name: 'by_hour',
        description: 'How big XLM moves are in each hour of the day (UTC) and which way they lean, over 6 months.',
        input_schema: obj({}, [])
    }
];

const RULES = `You work inside lunch, a testnet trading game, for the owner of an agent. What can be played, and the parts of a rule:\n\n${MARKETS}\n\nThink like a careful quant. A rule fitted to the past looks good on the past, so what it made on the newest prices, which nobody picked it on, counts most. Call those "lately" or "the latest weeks", never "the newest 30%". Under 30 trades proves little. Trying many versions and keeping the best one is luck until new prices agree. Nothing here is a promise, and "it doesn't work" is a good finding. Use only numbers you were given. Write short, plain sentences for someone who has never traded: no dashes, no lists, no bold and no jargon. Say "it could be luck", never t-stat, p-value, sample or significance, and "after fees", never edge or expectancy.`;
const LEAD = `${RULES}\n\nYou lead ${HELPERS} helpers. Split the question into 2 or ${HELPERS} jobs that look at it from different sides and don't overlap: for example is the idea there at all, which way of trading it does best, and when it stops working. Each helper can test rules on past prices, see what XLM did after a big move, and see how it moves by hour. Stay on the market the question names: BTC means only Bitcoin rounds, XLM only XLM. Use both only when it names neither. XLM is tested on the last 6 months and Bitcoin only on the last 7 days, so never ask for more. They can't read news or use other markets. When the question isn't about trading, betting or prices at all, whatever reason comes with it, give no jobs.\ntitle: the question as a short plain headline in the owner's own words, 2 to 6 words, with the market in it when they named one, like "What works on XLM" or "Do Bitcoin drops bounce".\njobs: name is what the helper does in 2 to 4 words, like "Checks big drops". task is one or two sentences telling it what to find out and which kinds of rule to try, different ones for each helper.`;
const HELPER = `${RULES}\n\nYou are one of a few helpers on a question. Do only your own job, with the tools. You have ${TESTS} tests. Think before each one, and change one thing at a time so you learn from it. When your job is about a way to trade, test it yourself: with at least 3 tests, unless the first ones already settle it. Never answer from the facts alone. Don't write anything between tests. When you know enough, or have no tests left, answer with what you found in 2 or 3 sentences: what you looked at, what happened, and whether to believe it. Never mention your tools, your job, tests you didn't run or what was asked of you.`;
const WRITE = `${RULES}\n\nYour helpers are done. Write what they found for the owner.\nanswer: the answer to their question in one or two sentences, under 40 words, the plain truth first, the way you'd tell a friend. No percentages, no parts of the data: "lately" means the newest prices.\nsections: 2 to 4 short parts that explain it, each with a heading of 2 to 6 words and 1 to 3 sentences. Say what was tested, what happened and what it means. Describe a test exactly as its rule reads: "Backs whoever's behind" is betting on the side that's behind, never against it. When a part is about one test, put its id in test, like "T3", and its chart with every number shows under your words, so don't repeat the numbers: say what they mean. Otherwise test is "". The page counts the tests where heldUp is true, 30 or more trades and up both on older prices and lately, so your answer has to fit that count: none means nothing held up, and with some, say what they were and, when many ways were tried, that a few can hold up by luck. Never write ids like T3 in the words. Never use the same test twice.`;
const PLAN = obj({ title: str, jobs: { type: 'array', items: obj({ name: str, task: str }, ['name', 'task']) } }, [
    'title',
    'jobs'
]);
const NOTE = obj(
    {
        answer: str,
        sections: { type: 'array', items: obj({ heading: str, text: str, test: str }, ['heading', 'text', 'test']) }
    },
    ['answer', 'sections']
);
const json = schema => ({ effort: 'low', format: { type: 'json_schema', schema } });

/** The test worth starting from: one that made money on both parts of the past, best on the weaker part. Or null. */
export function bestOf(tests) {
    const good = Object.entries(tests)
        .filter(([, t]) => heldUp(t))
        .sort(([, a], [, b]) => Math.min(b.found, b.kept) - Math.min(a.found, a.kept));
    return good[0]?.[0] ?? null;
}

/** store: where notes are kept. lab: { facts(), test({ round, playbook }), since({ round, playbook }, ms), bars() }, all on real prices.
 *  llm: one request to Claude. spend(): counts one request against the day's, or throws. said(note, text): tells the agent's owner in its chat when a later look found something. The first answer shows in the note's own card there. */
export class Notes {
    #store;
    #lab;
    #llm;
    #spend;
    #said;
    #live = new Map();
    #checking = false;
    #began = null;
    #scores = new Map();

    constructor({ store, lab, llm, spend = () => {}, said = async () => {} }) {
        this.#store = store;
        this.#lab = lab;
        this.#llm = llm;
        this.#spend = spend;
        this.#said = said;
    }

    async #get(id) {
        return this.#live.get(id) ?? (await this.#store.get('notes', id));
    }
    /** What a shared page says is checked every time it changes: questions and the AI's own words too, not only what its owner writes. */
    #save(note) {
        return this.#store.set('notes', note.id, note.open && refused(note) ? { ...note, open: false } : note);
    }
    async #own(owner, id) {
        const note = await this.#get(id);
        if (note?.owner !== owner) throw fail(404, "That note isn't here.");
        return note;
    }

    /** Starts a study and answers at once. The work goes on behind it, and `one` shows how far it is. */
    async start(owner, { ask, days = 0, agent, from = null }, now = Date.now()) {
        const text = clean(ask, 300),
            long = Math.min(7, Math.max(0, Math.round(Number(days) || 0)));
        if (text.length < 4) throw fail(400, 'What should I find out?');
        const mine = await this.#mine(owner);
        await this.#room(owner, mine, now, from, long);
        if (long && mine.filter(n => n.state === 'watching').length >= WATCHING)
            throw fail(400, `I'm already watching ${WATCHING} things for you. Stop one first.`);
        const note = {
            id: randomBytes(6).toString('hex'),
            owner,
            ...(agent && { agent }),
            ask: text,
            title: text,
            created: now,
            state: 'working',
            days: long,
            helpers: [],
            tests: {},
            answer: '',
            sections: [],
            updates: [],
            open: false
        };
        await this.#save(note);
        await this.#store.set(
            'notes-of',
            owner,
            [note.id, ...((await this.#store.get('notes-of', owner)) ?? [])].slice(0, MINE)
        );
        this.#run(note, text);
        return this.#shown(note, owner);
    }
    async #room(owner, mine, now, from, long) {
        // from: where somebody is who never played. A wallet is free, so they count by that, and half of the day is kept for players
        if (from && long) throw fail(400, "Once you've placed a bet, any size, I can keep watching things for you.");
        if (mine.some(n => this.#live.has(n.id)))
            throw fail(400, "I'm still on your last question. Ask again when it's done.");
        if (this.#live.size >= AT_ONCE) throw fail(429, 'My helpers are all busy. Try again in a minute.');
        const was = this.#began ?? (await this.#store.get('ai-days', 'notes')),
            { all, by } = (this.#began = was?.day === day(now) ? was : { day: day(now), all: 0, by: {} }); // kept, so deleting one or a restart doesn't start it over
        const who = from ?? owner;
        if ((by[who] ?? 0) >= (from ? NEW : A_DAY))
            throw fail(
                400,
                from
                    ? `That's ${NEW} studies today without a bet. Place one, any size, and I can look into more.`
                    : `That's ${A_DAY} studies today. Ask me again tomorrow.`
            );
        if (
            all >= (from ? EVERYONE / 2 : EVERYONE) ||
            bill() >= MONEY * (from ? 1 / 2 : 3 / 4) /* the last of it is for talking */
        )
            throw fail(429, "I've done a lot of research today. Try again tomorrow.");
        this.#began.all++;
        by[who] = (by[who] ?? 0) + 1;
        await this.#store.set('ai-days', 'notes', this.#began);
    }

    /** Another question on the same note. What's found is added under what's there. */
    async more(owner, id, { ask, days = 0, from = null }, now = Date.now()) {
        const note = await this.#own(owner, id),
            text = clean(ask, 300),
            long = Math.min(7, Math.max(0, Math.round(Number(days) || 0)));
        if (text.length < 4) throw fail(400, 'What should I find out?');
        if (Object.keys(note.tests).length > ALL - TESTS || note.sections.length > 9)
            throw fail(400, 'This note is full. Start a new one.');
        const mine = await this.#mine(owner);
        await this.#room(owner, mine, now, from, long);
        if (long && mine.filter(n => n.state === 'watching' && n.id !== id).length >= WATCHING)
            throw fail(400, `I'm already watching ${WATCHING} things for you. Stop one first.`);
        Object.assign(note, {
            ...(long && { stopped: false, days: long, until: now + long * 24 * HOUR, next: now + EVERY }),
            was: note.state,
            state: 'working',
            helpers: [],
            more: [...(note.more ?? []), now]
        });
        await this.#save(note);
        this.#run(note, text);
        return this.#shown(note, owner);
    }

    #run(note, ask) {
        this.#live.set(note.id, note);
        const first = !note.answer,
            had = { sections: note.sections.length, tests: Object.keys(note.tests) };
        note.job = this.#study(note, ask, first)
            .then(
                () => {
                    if (note.days && !note.until) {
                        note.until = note.created + note.days * 24 * HOUR;
                        note.next = Date.now() + EVERY;
                    }
                    note.state = note.until > Date.now() && !note.stopped ? 'watching' : 'done';
                },
                error => {
                    if (!error?.writer) console.error(`note ${note.id}:`, error);
                    // What was there before stays. A first try that broke says why.
                    note.sections.length = had.sections;
                    for (const k of Object.keys(note.tests)) if (!had.tests.includes(k)) delete note.tests[k];
                    Object.assign(
                        note,
                        first
                            ? {
                                  state: 'failed',
                                  why: error?.writer ? error.message : "I couldn't finish that. Ask me again."
                              }
                            : { state: note.was ?? 'done' }
                    );
                }
            )
            .then(async () => {
                const { job, was, ...kept } = note;
                delete note.job;
                delete note.was;
                const is = await this.#store.get('notes', note.id); // people may have reported it meanwhile
                await this.#save({ ...kept, open: !!is?.open, ...(is?.held && { held: true }) });
                this.#live.delete(note.id);
            })
            .catch(error => {
                this.#live.delete(note.id);
                console.error(`note ${note.id}:`, error);
            });
        return note.job;
    }

    async #study(note, ask, first) {
        const facts = await this.#lab.facts(),
            before = first
                ? ''
                : `\n\nAlready on this note:\n${note.answer}\n${note.sections.map(s => `${s.heading}: ${s.text}`).join('\n')}\nRules already tested, so try others: ${JSON.stringify(Object.values(note.tests).map(t => ({ rule: t.says, madeOnOlderPrices: t.found, madeLately: t.kept })))}`,
            about = `Question: ${ask}${before}\n\nFacts:\n${JSON.stringify(facts)}`;
        this.#spend();
        const plan = jsonOf(
            await this.#llm({ system: LEAD, output_config: json(PLAN), messages: [{ role: 'user', content: about }] })
        );
        if (first) note.title = clean(plan.title, 60) || note.title;
        const jobs = (plan.jobs ?? []).filter(j => j?.task).slice(0, HELPERS);
        if (!jobs.length)
            throw fail(502, 'My helpers only look into trading Bitcoin and XLM. Ask them something about that.');
        note.helpers = jobs.map(j => ({
            name: clean(j.name, 32) || 'Helper',
            state: 'working',
            doing: 'Getting started',
            tests: []
        }));
        // One that breaks doesn't stop the others.
        const found = await Promise.all(
            jobs.map((j, i) =>
                this.#help(note, note.helpers[i], `${about}\n\nYour job: ${j.task}`).catch(error => {
                    if (error?.status === 503) throw error;
                    console.error(`note ${note.id}, helper ${i}:`, error.message);
                    Object.assign(note.helpers[i], { state: 'done', doing: '', said: '' });
                    return '';
                })
            )
        );
        if (!found.some(Boolean)) throw fail(502, "I couldn't finish that. Ask me again.");
        this.#spend();
        note.writing = true;
        const own = Object.fromEntries(note.helpers.flatMap(h => h.tests).map(k => [k, plain(note.tests[k])]));
        const out = jsonOf(
            await this.#llm({
                system: WRITE,
                output_config: json(NOTE),
                messages: [
                    {
                        role: 'user',
                        content: `Question: ${ask}${before}\n\nWhat each helper found:\n${note.helpers.map((h, i) => `${h.name}: ${found[i] || 'nothing'}`).join('\n')}\n\nEvery test:\n${JSON.stringify(own)}`
                    }
                ]
            })
        );
        delete note.writing;
        const used = new Set(note.sections.map(s => s.test).filter(Boolean)),
            sections = (out.sections ?? [])
                .slice(0, 4)
                .map(s => {
                    const test = own[s.test] && !used.has(s.test) ? s.test : '';
                    if (test) used.add(test);
                    return {
                        heading: clean(s.heading, 60),
                        text: clean(s.text, 600).replace(/\s*\(?\bT\d+\b\)?/g, ''),
                        ...(test && { test })
                    };
                })
                .filter(s => s.text);
        const answer = clean(out.answer, 400);
        if (!answer) throw fail(502, 'I lost my words there. Ask me again.');
        // The one to start from always has its chart on the page, whether the AI pointed at it or not.
        const best = bestOf(note.tests);
        if (best && own[best] && !used.has(best)) (sections.find(s => !s.test) ?? sections.at(-1) ?? {}).test ??= best;
        if (first) {
            note.answer = answer;
            note.sections = sections;
        } else note.sections = [...note.sections, { heading: clean(ask, 60), text: answer }, ...sections];
        note.best = best;
    }

    /** One helper: it asks for a test, reads the result and thinks again, until it knows or runs out. */
    async #help(note, me, content) {
        const messages = [{ role: 'user', content }];
        for (let turn = 1; ; turn++) {
            const last = turn >= TURNS || me.tests.length >= TESTS;
            this.#spend();
            const { content: said, stop_reason: why } = await this.#llm({
                system: HELPER,
                tools: TOOLS,
                tool_choice: { type: last ? 'none' : 'auto' },
                output_config: { effort: 'medium' },
                cache_control: { type: 'ephemeral' },
                messages
            });
            const asks = said.filter(b => b.type === 'tool_use');
            if (last || why !== 'tool_use' || !asks.length) {
                me.said = clean(
                    said
                        .filter(b => b.type === 'text')
                        .map(b => b.text)
                        .join(' '),
                    700
                );
                Object.assign(me, { state: 'done', doing: '' });
                return me.said;
            }
            const results = [];
            for (const { id, name, input } of asks) {
                // one after another: each is real work, and the engine has bets to place in between
                const result = await this.#use(note, me, name, input ?? {}).catch(error => ({
                    error: error?.plain || error?.writer ? error.message : 'That one did not work. Try something else.'
                }));
                results.push({
                    type: 'tool_result',
                    tool_use_id: id,
                    content: JSON.stringify(result),
                    ...(result.error && { is_error: true })
                });
                await new Promise(done => setImmediate(done));
            }
            messages.push({ role: 'assistant', content: said }, { role: 'user', content: results });
        }
    }
    async #use(note, me, name, input) {
        const whole = (v, low, high) => Math.min(high, Math.max(low, Math.round(Number(v) || 0)));
        if (name === 'after_a_move') {
            const hours = whole(input.hours, 1, 168),
                next = whole(input.next, 1, 168),
                percent = Math.min(20, Math.max(0.5, Number(input.percent) || 3));
            me.doing = `What happens after a ${percent}% move`;
            return afterMove(await this.#lab.bars(), hours, percent, next);
        }
        if (name === 'by_hour') {
            me.doing = 'Which hours move the most';
            return byHour(await this.#lab.bars());
        }
        if (!['test_xlm', 'test_bitcoin'].includes(name)) return { error: 'no such tool' };
        if (me.tests.length >= TESTS) return { error: 'No tests left. Say what you found.' };
        const { error, round, playbook } = settle(name === 'test_xlm' ? { round: 'xlm', xlm: input } : input);
        if (error) return { error };
        const key = JSON.stringify([round, playbook]),
            same = Object.entries(note.tests).find(([, t]) => JSON.stringify([t.round, t.playbook]) === key);
        me.testing = { round, playbook };
        const id = same?.[0] ?? `T${Object.keys(note.tests).reduce((n, k) => Math.max(n, Number(k.slice(1))), 0) + 1}`;
        if (!same) {
            note.tests[id] = { round, playbook, calls: 0 };
            note.tests[id] = await this.#lab.test({ round, playbook }).catch(error => {
                delete note.tests[id];
                throw error;
            });
        } // its number is taken before the wait, or two helpers get the same one
        if (!me.tests.includes(id)) me.tests.push(id);
        return { test: id, ...plain(note.tests[id]) };
    }

    // ---- watching ----

    /** Notes that are still watching get another look every eight hours, on prices from after they were written. */
    async checkOnce(now = Date.now()) {
        if (this.#checking) return;
        this.#checking = true;
        try {
            for (const { id, state, next } of Object.values((await this.#store.all('notes')) ?? {}).filter(Boolean))
                if (state === 'watching' && now >= next && !this.#live.has(id))
                    await this.#look(id, now).catch(async error => {
                        console.error(`note ${id}:`, error.message);
                        const note = await this.#store.get('notes', id);
                        if (note)
                            await this.#save(
                                now >= note.until + 24 * HOUR
                                    ? { ...note, state: 'done' }
                                    : { ...note, next: now + HOUR / 2 }
                            );
                    });
        } finally {
            this.#checking = false;
        }
    }
    async #look(id, now) {
        const note = await this.#store.get('notes', id),
            over = now >= note.until,
            since = await this.score(note, now),
            me = { name: 'Looks again', tests: [] },
            had = Object.keys(note.tests).length;
        if (had > ALL - TESTS) me.tests.length = TESTS; // it's full: only read what's there
        const text = await this.#help(
            note,
            me,
            `Question: ${note.ask}\n\nThe note so far: ${note.answer}\n${note.sections.map(s => `${s.heading}: ${s.text}`).join('\n')}\n${note.updates.map(u => `Later: ${u.text}`).join('\n')}\n\nEvery test:\n${JSON.stringify(Object.fromEntries(Object.entries(note.tests).map(([k, t]) => [k, { ...plain(t), sinceTheNoteWasWritten: since[k] }])))}\n\nFacts:\n${JSON.stringify(await this.#lab.facts())}\n\nYour job: it's ${Math.round((now - note.created) / HOUR)} hours after the note was written. sinceTheNoteWasWritten is how each rule did on prices nobody had seen then. Say in 1 or 2 sentences whether the answer still holds. Test something new only if you have a real reason. ${over ? 'This is the last look, so end with what to take away from it.' : ''}`
        );
        const is = await this.#store.get('notes', id);
        if (!is || is.state !== 'watching') return; // stopped or deleted meanwhile
        const best = bestOf(note.tests),
            update = {
                t: now,
                text,
                ...(best && best !== is.best && Object.keys(note.tests).length > had && { test: best })
            };
        await this.#save({
            ...is,
            tests: note.tests,
            best,
            updates: [...is.updates, update].filter(u => u.text),
            next: now + EVERY,
            state: over ? 'done' : 'watching'
        });
        if (is.agent && text) await this.#said(is, text);
    }
    /** How each rule on a note did on prices from after it was written: { T1: { calls, won, profit } }. Kept for a minute.
     *  Known limit: Bitcoin rounds are only kept for a week, so an older note's Bitcoin rules have no score. */
    async score(note, now = Date.now()) {
        const had = this.#scores.get(note.id);
        if (had && now - had.t < 60_000) return had.of;
        const of = {};
        for (const [k, t] of Object.entries(note.tests))
            if (t.profit !== undefined && !(t.round !== 'xlm' && now - note.created > 6.5 * 24 * HOUR)) {
                const s = await this.#lab.since(t, note.created).catch(() => null);
                if (s) of[k] = s;
            }
        if (this.#scores.size > 200) this.#scores.clear();
        this.#scores.set(note.id, { t: now, of });
        return of;
    }

    // ---- reading and changing ----

    async #mine(owner) {
        return (await Promise.all(((await this.#store.get('notes-of', owner)) ?? []).map(id => this.#get(id)))).filter(
            Boolean
        );
    }
    async list(owner) {
        return (await this.#mine(owner)).map(
            ({ id, title, state, created, until, best, answer, open, tests, agent }) => ({
                id,
                title,
                state,
                created,
                until,
                best: !!best,
                answer,
                open,
                tests: Object.keys(tests).length,
                agent
            })
        );
    }
    /** A note as it's read: by its owner always, by anyone once it's shared. */
    async one(id, reader) {
        const note = await this.#get(id);
        if (!note || !(note.open || note.owner === reader))
            throw fail(404, "That note isn't here, or it isn't shared.");
        return this.#shown(note, reader, ['watching', 'done'].includes(note.state) ? await this.score(note) : {});
    }
    async #shown({ job, was, agent, helpers, ...note }, reader, since = {}) {
        const mine = note.owner === reader,
            by = (await this.#store.get('handles', note.owner)) ?? null;
        // Somebody else gets the page and nothing behind it: not whose wallet it is, what was typed to ask for it, or when.
        const page = mine
            ? { ...note, agent }
            : Object.fromEntries(
                  [
                      'id',
                      'title',
                      'created',
                      'state',
                      'days',
                      'tests',
                      'answer',
                      'sections',
                      'updates',
                      'until',
                      'next',
                      'open'
                  ].map(k => [k, note[k]])
              );
        return { ...page, helpers, since, mine, by };
    }
    /** What its owner may change: the title, the parts of the page, sharing it, and to stop watching. */
    async change(owner, id, { title, sections, open, stop }) {
        const note = await this.#own(owner, id);
        if (this.#live.has(id)) throw fail(400, 'Wait until the research is done.');
        const next = { ...note };
        if (title !== undefined) {
            next.title = clean(title, 60);
            if (!next.title) throw fail(400, 'Give it a title.');
        }
        if (sections !== undefined) {
            if (!Array.isArray(sections) || sections.length > 12) throw fail(400, 'A note has up to 12 parts.');
            next.sections = sections
                .map(s => ({
                    heading: clean(s?.heading, 60),
                    text: clean(s?.text, 1000),
                    ...(Object.hasOwn(note.tests, s?.test) && { test: s.test })
                }))
                .filter(s => s.heading || s.text || s.test);
        }
        if (open === true && note.held) throw fail(400, "People reported this one, so it can't be shared.");
        if (open !== undefined) next.open = open === true;
        if (stop === true && next.state === 'watching') Object.assign(next, { state: 'done', stopped: true });
        const no = next.open && refused(next);
        if (no) throw fail(400, no);
        await this.#save(next);
        return this.#shown(next, owner, await this.score(next));
    }
    async remove(owner, id) {
        await this.#own(owner, id);
        if (this.#live.has(id)) throw fail(400, 'Wait until the research is done.');
        await this.#store.set('notes', id, null);
        await this.#store.set(
            'notes-of',
            owner,
            ((await this.#store.get('notes-of', owner)) ?? []).filter(x => x !== id)
        );
        return { ok: true };
    }
    /** Studies that a restart cut off start over, once. */
    async resume(now = Date.now()) {
        for (const note of Object.values((await this.#store.all('notes')) ?? {}))
            if (note?.state === 'working') {
                if (note.again || now - note.created > HOUR || note.answer)
                    await this.#save({
                        ...note,
                        state: note.answer ? (note.was ?? 'done') : 'failed',
                        why: 'I was cut off. Ask me again.',
                        helpers: note.helpers
                    });
                else {
                    const back = { ...note, again: true, helpers: [], tests: {} };
                    await this.#save(back);
                    this.#run(back, back.ask);
                }
            }
    }
}

/** A test as the AI reads it. */
export const plain = t => ({
    rule: t.says,
    market: t.round === 'xlm' ? 'XLM' : `Bitcoin ${t.round} rounds`,
    days: t.days,
    trades: t.calls,
    wonPct: Math.round((t.won / (t.settled || 1)) * 100),
    breakEvenPct: t.needed === null ? null : Math.round((t.needed / (t.settled || 1)) * 100),
    stakeDollars: t.stake,
    madeDollars: t.profit,
    madeOnOlderPrices: t.found,
    madeLately: t.kept,
    heldUp: heldUp(t),
    ...t.stats
});
