import Reveal from "../common/Reveal";
import Slide from "../common/Slide";
import CopyBtn from "../common/CopyBtn";
import Busy from "../common/Busy";
import { useState } from "react";
import { toast } from "../common/Toast";
import { BRAND, BRAND_TINT, CARD, CARD2, BORDER, TEXT, MUTED, DIM, GREEN, SF } from "../../constants/theme";
import { AGENT_ROUNDS, ROUNDS } from "../../constants/config";
import { getMe, makeAgent } from "../../contracts/api";
import { money } from "../social/CallRow";
import Segmented from "../common/Segmented";
import { solid, quiet } from "./AgentCard";

const field = {
  width: "100%",
  padding: "12px 14px",
  borderRadius: 12,
  border: "1px solid " + BORDER,
  background: CARD,
  fontFamily: SF,
  fontSize: 16,
  color: TEXT,
  outline: "none",
};
const label = { fontSize: 13, fontWeight: 600, color: DIM, margin: "16px 0 8px", display: "block" };
const STAKES = [1, 5, 10]; // USDC a call
const ROUND_OPTIONS = AGENT_ROUNDS.map(r => [r.key, r.label]);
const CODE_SHARE = 100;
const date = t => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** What you paste into your own AI so it can design a strategy: how to test one, and that the person starts it. No key, no money. */
const planner =
  base => `Help me find a trading strategy on lunch, a testnet app (no real money). lunch runs the strategy for me. You only design it and test it, so you need no key, no wallet and no account.

You test by running the commands below. If you can't run commands here, stop and tell me to paste this into Claude Code, Codex or Antigravity instead. Never guess or make up a result.

Start by asking me what I have in mind, unless I've already told you.

Bitcoin: bet on whether BTC ends a round of 5m, 15m or 1h higher or lower than it started. Send one to six rules. Each is tried with small changes on a week of real rounds.
curl -X POST ${base}/api/simulate -H "Content-Type: application/json" -d '{"round":"5m","playbooks":[{"play":"up","move":0,"from":45,"to":240,"min":20,"odds":60,"when":[{"k":"trend","secs":120,"bps":10,"way":"against"}]}]}'
That one bets Up after a quick drop.
XLM with leverage: send one to six strategies, tried on months of hourly prices.
curl -X POST ${base}/api/perps/simulate -H "Content-Type: application/json" -d '{"strategies":[{"side":"dip","look":24,"move":4,"boost":5,"win":4,"stop":2,"hold":24}]}'
What every field means, and the other rules you can use: ${base}/agents.md

Each tested version comes back in "lines" with its "link" and its profit after fees, split into "found" (the older 70% of the time) and "kept" (the newer 30%). "always" is what betting Up or Down every time made: if the rule doesn't beat that for each bet, the market did the work.

Be straight with me. Most rules lose a little to fees, a good past week is often luck, and under 30 bets says nothing. Say so when that's what the numbers show, and never promise a win.
When I pick one, give me its link with ${base} in front. I open it, see lunch's own test and decide whether to start it.`;

const IDEAS = [
  "Follow the trend after a big move",
  "Bet on a bounce when one side gets too pricey",
  "Only close rounds, stop after 3 losses",
];

function brief(agent, base, plan) {
  const rounds = agent.markets.map(k => ROUNDS.find(r => r.key === k)?.label ?? k).join(", ");
  const auth = `-H "Authorization: Bearer ${agent.key}"`;
  return `You are my agent on lunch, a testnet game: call whether Bitcoin ends a round Up or Down. Calls spend testnet USDC from my wallet (no real money), at most ${agent.perRound} USDC a round.
${plan ? `\nMy strategy, in my words: ${plan}\nTurn it into a clear rule, explain the rule back to me in two lines, and wait for my OK before you trade.\n` : ""}
Key: ${agent.key}
Base URL: ${base}

Read:
curl ${base}/api/agent/rounds ${auth}
  Each round: key (5m, 15m or 1h), question (its id), open, close and stops (unix seconds), openPrice (the price to beat), chance ([Up, Down] in basis points, 5000 is 50%), sigma (BTC's volatility as a fraction of price per square root of a second: the typical move over t seconds is sigma x sqrt(t), so 0.00008 means about 0.14% over 5 minutes), edge (the house cut, 200 is 2%), takes ([Up, Down]: the most one bet can be right now, in USDC). openPrice and chance are null for a second or two after a round starts, until the price is in: ask again then. next is the same thing for the round after it, there from 5 minutes before that round starts (null until then) and open for calls right away: its openPrice is null because its price to beat is BTC's price when it starts, and until then its chance is even. The list has all three round lengths: use the ones you may trade. Rounds use unix seconds; prices use unix milliseconds. /api/prices returns { points: [{ t, v }] }. A round stays on the list after its betting stops, so check stops yourself.
curl ${base}/api/price
  The live BTC price from Coinbase, for reading the market. Rounds start and end on the same exchange's trades. ${base}/api/prices?since=<unix ms> gives recent history.
curl ${base}/api/agent/calls ${auth}
  This agent (paused, revoked, done, expires), limits (perRound, perDay, spentToday, budget, riding, left), wallet (my usdc and lunch money), and calls, newest first. Each call has question, side, amount, chance, shares, note, result (open, won, lost or void) and profit in USDC (a loss is minus the stake).

Call:
curl -X POST ${base}/api/agent/calls ${auth} -H "Content-Type: application/json" -d '{"question": ID, "side": "Up", "amount": ${agent.perRound}, "maxChance": 5500, "ref": "5m-ROUNDCLOSE-up", "note": "why, in a few words"}'
  maxChance (basis points) is the dearest you'll pay: if your side's chance is above it when the call fills, the call is refused and no money moves. Set it to the most I told you I'd pay.
  ref is your own id for this call (letters, digits, - and _, up to 64). Send the same ref again and you get the first answer back with "repeat": true, never a second bet. Use one ref per round and side, so a timeout retry is safe.
  note is optional, up to 140 characters: one plain line on why you made this call. It shows next to the call on lunch, so I can follow your thinking. It is public: anyone on lunch can read it. A note with a link or a bad word is dropped (the call still goes through, with "noteRefused").

How a call pays: amounts are whole USDC, from 1. Every call is matched with somebody on the other side: another player, or the market maker. Each share pays 1 USDC if your side wins, and costs about its chance: 6000 means about 60 cents. The market maker asks 2% of the cheaper side on top (4% before the round starts), and lunch takes a fee of 1.75% of the cheaper side, win or lose. So 1 USDC at 5000 pays about 1.93. A filled call comes back as JSON: chance is the price it filled at, shares is the USDC you get back if it wins, stake included. A loss pays nothing; a tied round pays half of shares. Calls are paid from my lunch money, in my own account on Stellar, and a win lands back there when the round settles. Errors come back as { "error": "a plain reason" }.

House rules, enforced by the server:
The odds are set about 2 seconds after you send a call, at the price then, and the response tells you what it pays (expect 5 to 12 seconds per call). It can't be cancelled once sent. If lunch can't take it at those odds, no money moves and the error says why.
Betting stops 40 seconds before a 5 min round ends, 70 seconds before 15 min, 190 seconds before an hour. Use the round's stops field, not these numbers.
A call can be refused when the round can't cover what it would pay. The error says so: try less, the other side, or the next round.
A side at 95% or more can't be called.
This key may call ${rounds} rounds, up to ${agent.perRound} USDC a round, until ${date(agent.expires)}. It has ${agent.budget} USDC in an account of its own, and its wins go back in, so that is the most it can lose. One call a second. When it can't cover a call, calls fail with "left" or "out of money" in the error: stop then and tell me.
Rounds settle on BTC's last trade on Coinbase before the second they open and before the second they close. An exact tie pays each side half (result: void). Results can show "open" for up to half a minute after the close. For a loss limit, count every open call as lost.

How to run:
Don't check rounds with one tool call at a time. Write a small script (Node or Python) that loops every 5 seconds, applies the rule, calls at most once a round, and prints one line per call. Give every request a 30 second timeout, and on a timeout retry with the same ref. Show me the script before you start it. Stop the script when I ask, and stop and tell me if an error says paused, stopped, expired, banked or lunch money. "this agent's lunch money is spent" means its share is used up. "not enough lunch money" means my own lunch money ran out: ask me to add some in the wallet menu. Every refusal is HTTP 400 with { "error" }. The per day limit resets at midnight UTC.

Be straight with me: you see the same prices and odds as everyone, and every call costs a few percent, so a rule has to beat that to make money. Report results as they are.`;
}

/** Your own AI or bot: it gets a key that can only make calls, and its own money. */
export default function Connect({ mobile, onDone, onDocs, me, onMe, onLogin }) {
  const [mode, setMode] = useState("ai"),
    [code, setCode] = useState(false); // code: your own code places the bets, instead of an AI that only designs a strategy
  const ai = mode === "ai";
  const [name, setName] = useState("");
  const [plan, setPlan] = useState("");
  const [stake, setStake] = useState(STAKES[0]);
  const [round, setRound] = useState("5m");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState(null);
  const [peek, setPeek] = useState(false);
  const text = made && brief(made, window.location.origin, ai ? plan.trim() : "");

  async function make() {
    setBusy(true);
    try {
      setMade(
        await makeAgent({
          name: name.trim() || (ai ? "My AI" : "My bot"),
          perRound: stake,
          budget: CODE_SHARE,
          markets: [round],
          days: 30,
          lane: ai ? "ai" : "bot",
        }),
      );
      getMe().then(onMe, () => {});
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  const design = (
    <div>
      <h2 style={{ margin: "4px 48px 18px 0", fontSize: 24, fontWeight: 800, color: TEXT, letterSpacing: "-0.03em" }}>
        Use your own AI
      </h2>
      <ol style={{ listStyle: "none", margin: "0 0 22px", padding: 0, display: "grid", gap: 14 }}>
        {[
          ["Copy the message"],
          ["Paste it with your idea", "Claude Code, Codex or Antigravity"],
          ["Open the link it gives you", "Your strategy, tested on past prices"],
        ].map(([step, more], i) => (
          <li key={step} style={{ display: "flex", alignItems: "center", gap: 14, minHeight: 44 }}>
            <span
              aria-hidden="true"
              style={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                background: BRAND_TINT,
                color: BRAND,
                display: "grid",
                placeItems: "center",
                fontSize: 16,
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              {i + 1}
            </span>
            <span>
              <b style={{ display: "block", fontSize: 16.5, fontWeight: 650, letterSpacing: "-0.015em", color: TEXT }}>
                {step}
              </b>
              {more && <span style={{ display: "block", marginTop: 2, fontSize: 14, color: DIM }}>{more}</span>}
            </span>
          </li>
        ))}
      </ol>
      <CopyBtn
        text={planner(window.location.origin)}
        label="Copy the message"
        style={{
          "--tick": "#8fe3b0",
          ...solid,
          display: "flex",
          width: "100%",
          minHeight: 56,
          borderRadius: 999,
          fontSize: 17,
          background: BRAND,
        }}
      />
      <div style={{ fontSize: 14, color: DIM, textAlign: "center", margin: "12px 0 4px" }}>
        It never touches your money.
      </div>
      <button
        className="nav-item"
        style={{
          display: "block",
          minHeight: 44,
          margin: "0 auto",
          padding: "0 18px",
          border: "none",
          borderRadius: 999,
          background: "none",
          fontFamily: SF,
          fontSize: 15,
          fontWeight: 650,
          color: BRAND,
          cursor: "pointer",
        }}
        onClick={() => (me ? setCode(true) : onLogin())}
      >
        Run your own code
      </button>
    </div>
  );

  const form = !made && (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 4, margin: "-6px 0 8px -10px" }}>
        <button
          className="soft"
          aria-label="Back"
          onClick={() => setCode(false)}
          style={{
            display: "grid",
            placeItems: "center",
            width: 40,
            height: 40,
            border: "none",
            borderRadius: 999,
            background: "none",
            color: TEXT,
            cursor: "pointer",
          }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: TEXT, letterSpacing: "-0.02em" }}>
          Run your own code
        </h2>
      </div>
      <Segmented
        options={[
          ["ai", "My AI"],
          ["bot", "My bot"],
        ]}
        value={mode}
        onChange={setMode}
        size={14}
      />
      <div style={{ fontSize: 14, color: DIM, marginTop: 12, lineHeight: 1.45 }}>
        {ai ? "Works with Claude Code, Codex and Gemini CLI." : "Your code, lunch's API."}
      </div>
      <Reveal show={ai}>
        <label style={label} htmlFor="agent-plan">
          Your strategy
        </label>
        <textarea
          id="agent-plan"
          rows={3}
          maxLength={600}
          value={plan}
          onChange={e => setPlan(e.target.value)}
          placeholder="Say how you'd trade BTC rounds"
          style={{ ...field, resize: "vertical", lineHeight: 1.45, fontFamily: SF }}
        />
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
          {IDEAS.map(t => (
            <button
              key={t}
              onClick={() => setPlan(t)}
              style={{ ...quiet, padding: "6px 10px", fontSize: 12.5, fontWeight: 550, textAlign: "left" }}
            >
              {t}
            </button>
          ))}
        </div>
      </Reveal>
      <label style={label} htmlFor="agent-name">
        Name
      </label>
      <input
        id="agent-name"
        maxLength={32}
        value={name}
        placeholder={ai ? "My AI" : "My bot"}
        onChange={e => setName(e.target.value)}
        style={field}
      />
      <span style={label}>Which round</span>
      <Segmented options={ROUND_OPTIONS} value={round} onChange={setRound} size={13.5} />
      <span style={label}>USDC a call</span>
      <Segmented options={STAKES.map(s => [s, "$" + s])} value={stake} onChange={setStake} size={13.5} />
      <div style={{ fontSize: 13, color: MUTED, margin: "16px 0 14px", lineHeight: 1.5 }}>
        It gets {money(CODE_SHARE)}, the most it can lose. It can't take money out.
      </div>
      <button
        style={{ ...solid, width: "100%", opacity: !busy && ai && !plan.trim() ? 0.6 : 1 }}
        disabled={busy || (ai && !plan.trim())}
        onClick={make}
      >
        {busy ? <Busy>Making it</Busy> : ai ? "Make my prompt" : "Get my key"}
      </button>
      <button style={{ ...quiet, marginTop: 10, width: "100%" }} onClick={onDocs}>
        Read the docs
      </button>
    </div>
  );

  return (
    <Slide at={made ? "made" : code ? "form" : "design"} back={!made && !code} style={{ margin: "0 -18px" }}>
      <div style={{ padding: "0 18px" }}>
        {(code ? form : design) || (
          <>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: 16,
                background: "#dcfce7",
                display: "grid",
                placeItems: "center",
              }}
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke={GREEN}
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </div>
            <div style={{ fontSize: 19, fontWeight: 750, color: TEXT, marginTop: 12 }}>{made.name} is ready</div>
            <div style={{ fontSize: 14, color: MUTED, marginTop: 4, lineHeight: 1.5 }}>
              {ai
                ? "Paste this into your AI. It explains its rule to you before it plays."
                : "The key and everything your bot needs."}
            </div>
            <CopyBtn
              text={text}
              label={ai ? "Copy for your AI" : "Copy the key and API notes"}
              done={ai ? "Now paste it into your AI" : "Copied"}
              style={{
                "--tick": "#8fe3b0",
                ...solid,
                display: "flex",
                width: "100%",
                marginTop: 16,
                background: BRAND,
              }}
            />
            <button style={{ ...quiet, marginTop: 10 }} onClick={() => setPeek(v => !v)}>
              {peek ? "Hide the message" : "See the message"}
            </button>
            <Reveal show={peek}>
              <pre
                style={{
                  margin: "10px 0 0",
                  padding: 12,
                  borderRadius: 12,
                  background: CARD2,
                  fontSize: 11.5,
                  lineHeight: 1.5,
                  color: TEXT,
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-all",
                  maxHeight: 220,
                  overflowY: "auto",
                  userSelect: "all",
                }}
              >
                {text}
              </pre>
            </Reveal>
            <div style={{ fontSize: 12.5, color: MUTED, marginTop: 12, lineHeight: 1.5 }}>
              The key shows only this once. Anyone who has it can make calls, so keep it private.
            </div>
            <button style={{ ...quiet, marginTop: 12 }} onClick={onDone}>
              Done
            </button>
          </>
        )}
      </div>
    </Slide>
  );
}
