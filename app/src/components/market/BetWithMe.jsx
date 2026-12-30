import { useCallback, useEffect, useRef, useState } from "react";
import { coinOf, ROUNDS } from "../../constants/config";
import { BG, BORDER, BRAND, BRAND_TINT, CARD, CARD2, DIM, GREEN, NIGHT, RED, SF, TEXT } from "../../constants/theme";
import { forCalls, getDuel, getMe, joinDuel, makeDuel } from "../../contracts/api";
import { GUEST_WALLET } from "../../contracts/wallet";
import { chanceOf, quote } from "../../hooks/useLive";
import useWide from "../../hooks/useWide";
import { haptic } from "../../utils";
import { sfxLoss, sfxPick, sfxWin } from "../../utils/sfx";
import share from "../../utils/share";
import { signed, solid } from "../agents/AgentCard";
import LiveChart from "../charts/LiveChart";
import Busy from "../common/Busy";
import Face, { round as soft } from "../common/Face";
import Party from "../common/Party";
import Roll from "../common/Roll";
import Skeleton from "../common/Skeleton";
import { toast } from "../common/Toast";
import { lineOf, roundNow, times } from "../markets/RoundCard";
import { every, Live } from "../perps/live";
import { money } from "../social/CallRow";

const BET = 10,
  UP = { up: "Up", down: "Down" },
  INK = { Up: GREEN, Down: RED },
  cents = n => Math.round(n * 100) / 100;
const pill = {
    ...solid,
    width: "100%",
    minHeight: 58,
    padding: "0 20px",
    borderRadius: 999,
    fontSize: 17,
    fontWeight: 700,
    letterSpacing: "-0.015em",
  },
  calm = { ...pill, background: BRAND_TINT, color: BRAND };
const clock = ms => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  },
  at = s => new Date(s * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "");
const whole = n => "$" + Math.round(n).toLocaleString("en-US");
/** What somebody makes if Up wins this surely, 0 to 1. A tie is a half: each side gets half back. */
const madeOf = (p, up) => cents(p.back + p.pays.Up * up + p.pays.Down * (1 - up) - p.put);
const nameOf = (p, me) => (p.address === me ? "You" : (p.name ?? p.address.slice(0, 4)));

/** Sends the link to a round you're on. */
export const send = (d, me, phone, quiet) => {
  const mine = d.people.find(p => p.address === me),
    side = (mine ?? d.people[0]).side;
  return share(
    {
      title: "Bet with me",
      text: mine ? `Bet you ${whole(mine.put)} ${coinOf(d.round).name} goes ${side}` : undefined,
      url: `${location.origin}/b/${d.code}`,
    },
    phone,
    quiet,
  );
};

/** A place for someone. */
const Place = ({ size, children, ...rest }) => (
  <span
    style={{
      display: "grid",
      placeItems: "center",
      width: size,
      height: size,
      boxSizing: "border-box",
      borderRadius: soft(size),
      background: BRAND_TINT,
      border: "2.5px dashed #9dbfab",
    }}
  >
    <svg width={size * 0.42} height={size * 0.42} viewBox="0 0 20 20" fill="#9dbfab" aria-hidden="true" {...rest}>
      {children}
    </svg>
  </span>
);
/** One person: their picture, name, and the side they took or how it went. dim: they're behind. */
function Who({ seed, name, size, dim, children }) {
  return (
    <span
      style={{
        display: "grid",
        justifyItems: "center",
        gap: 10,
        minWidth: size,
        opacity: dim ? 0.5 : 1,
        transition: "opacity .4s",
        fontFamily: SF,
      }}
    >
      {seed ? (
        <Face seed={seed} size={size} />
      ) : (
        <Place size={size}>
          <circle cx="10" cy="6.4" r="3.6" />
          <path d="M3.2 17.4c.5-3.7 3.3-5.8 6.8-5.8s6.3 2.1 6.8 5.8z" />
        </Place>
      )}
      <span style={{ fontSize: 16.5, fontWeight: 700, letterSpacing: "-0.02em", color: TEXT }}>{name}</span>
      {children}
    </span>
  );
}
const Tag = ({ ink = DIM, solid: on, children }) => (
  <span
    style={{
      marginTop: -2,
      padding: "6px 13px",
      borderRadius: 999,
      background: on ? ink : CARD2,
      color: on ? "#fff" : ink,
      fontSize: 14.5,
      fontWeight: 700,
      whiteSpace: "nowrap",
      fontVariantNumeric: "tabular-nums",
    }}
  >
    {children}
  </span>
);

/** "Bet with me": the round a friend bet on, with a side to pick for $10. Then the two of you side by side until it ends, who won, and the rematch. Somebody without an account gets one with the same tap,
 *  and the bet goes in by itself once their money is there. code: the link. onGo(code): another one. doTrade, positions: from useTrading. onRound: the plain round's page. */
export default function BetWithMe({
  code,
  walletState,
  live,
  coins,
  positions,
  doTrade,
  mobile,
  phone,
  onGo,
  onRound,
}) {
  const { me, setMe, signingIn, pick } = walletState,
    [d, setD] = useState(null),
    [gone, setGone] = useState(false),
    [again, setAgain] = useState(false),
    [busy, setBusy] = useState(null),
    want = useRef(null),
    sent = useRef(false),
    wide = useWide(1000);
  const load = useCallback(
    () =>
      getDuel(code).then(setD, e => {
        if (e.status === 400) setGone(true);
      }),
    [code],
  );
  useEffect(() => every(2500, load), [load]);
  const { result, closeResult } = live;
  useEffect(() => {
    if (result) closeResult();
  }, [result]); // eslint-disable-line react-hooks/exhaustive-deps -- how it ended is this page

  const now = Date.now(),
    len = ROUNDS.find(r => r.key === d?.round),
    { id, name: coin, logo } = coinOf(d?.round),
    { data, price } = coins[id],
    running = live.rounds[d?.round],
    both = [running, running?.next].filter(r => r?.question),
    theirs = both.find(r => r.question === d?.question);
  // The round to bet on: the one on the link while it takes bets, else the first that does.
  const takes = r => now < r.stops * 1000 && !roundNow(len, price, now, r).shut,
    offer =
      theirs && takes(theirs)
        ? theirs
        : both.find(r => r.question !== d?.question && r.open * 1000 >= (d?.open ?? 0) * 1000 && takes(r)),
    same = !!offer && offer === theirs;
  const mine = d?.people.find(p => p.address === me?.address),
    had = positions.find(p => p.question === offer?.question && !p.placing && !p.agent && !p.ended),
    over = !!d && now >= d.close * 1000,
    known = over && d.openPrice && d.closePrice,
    up = !known ? null : d.closePrice > d.openPrice ? 1 : d.closePrice < d.openPrice ? 0 : 0.5;

  // Your bet is in: beside your friend's, or on a link of its own that this one now leads to.
  const link = async q => {
    setBusy("Joining");
    try {
      if (q === d.question) {
        setD(await joinDuel(code));
        setBusy(null);
      } else onGo((await makeDuel(q, code)).code);
    } catch (e) {
      toast.error(e.message);
      setBusy(null);
    }
  };
  const landed =
    want.current && positions.find(p => p.question === want.current.round.question && !p.placing && !p.agent);
  useEffect(() => {
    if (!landed) return;
    const { question } = want.current.round;
    want.current = null;
    link(question);
  }, [landed?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const chanceNow = (r, side) => chanceOf(r, price)?.[side === "up" ? 0 : 1];
  // Somebody new gets an account and testnet USDC first, and it takes a few more seconds to reach the book. The bet goes in the moment it has, at the odds of that moment, unless they got
  // more than 15 points worse than what they tapped: then the usual message asks. sent: one of the two is on its way.
  const place = async () => {
    if ((me.lunch ?? 0) < BET) {
      const then = await forCalls(me, BET).catch(async () => forCalls(await getMe(true), BET));
      /* Stellar was slow to answer: look again, and only move what's still missing */ if ((then.lunch ?? 0) < BET)
        throw new Error(`You have less than $${BET} in cash`);
      sent.current = false;
      return setMe(then);
    }
    setBusy("Placing it");
    const { side, round, saw } = want.current,
      chance = chanceNow(round, side);
    await doTrade(null, {
      take: {
        round,
        side,
        amount: BET,
        ...(saw &&
          chance && {
            chance: Math.min(Math.max(chance, saw), saw + 700) /* up to 8 more are allowed from there (slip) */,
          }),
      },
    });
    sent.current = false;
    setTimeout(() => want.current && setBusy(null), 500);
  };
  useEffect(() => {
    if (!busy || !want.current || sent.current || !me || signingIn) return;
    sent.current = true;
    place().catch(e => {
      toast.error(e.message);
      want.current = null;
      sent.current = false;
      setBusy(null);
    });
  }, [busy, me, signingIn]); // eslint-disable-line react-hooks/exhaustive-deps
  const tap = async side => {
    if (busy) return;
    if (me && me.cash < BET) return toast.error(`You have less than $${BET} in cash`);
    haptic.light();
    sfxPick(side);
    want.current = { side, round: offer, saw: chanceNow(offer, side) };
    setBusy(me ? "Placing it" : "Adding $1,000");
    if (!me && !signingIn) {
      await pick({ ...GUEST_WALLET, ready: true });
      setTimeout(() => {
        if (want.current && !sent.current && !localStorage.getItem("hunch.session")) {
          want.current = null;
          setBusy(null);
        }
      }, 300);
    }
  };

  const won = known && mine ? madeOf(mine, up) : null,
    rung = useRef(false);
  useEffect(() => {
    if (won === null || rung.current) return;
    rung.current = true;
    if (now - d.close * 1000 > 20_000) return;
    if (won > 0) {
      sfxWin();
      haptic.success();
    } else {
      sfxLoss();
      haptic.light();
    }
  }, [won]); // eslint-disable-line react-hooks/exhaustive-deps -- once, and not for one that was over when you came

  const page = {
      fontFamily: SF,
      color: TEXT,
      fontVariantNumeric: "tabular-nums",
      maxWidth: 1120,
      margin: "0 auto",
      boxSizing: "border-box",
      padding: mobile ? "22px 16px 116px" : "24px 28px 80px",
    },
    title = {
      margin: 0,
      fontSize: wide ? 34 : 27,
      fontWeight: 750,
      letterSpacing: "-0.04em",
      lineHeight: 1.16,
      textWrap: "balance",
    };
  if (gone)
    return (
      <div style={{ ...page, paddingTop: 90, textAlign: "center" }}>
        <h1 style={title}>This link no longer works</h1>
        <button onClick={onRound} style={{ ...pill, maxWidth: 340, marginTop: 26 }}>
          Bet on Bitcoin
        </button>
      </div>
    );
  if (!d || !running)
    return (
      <div style={page}>
        <Skeleton h={460} r={28} />
      </div>
    );

  const others = d.people.filter(p => p !== mine),
    [first] = others,
    friend = first && nameOf(first),
    next = d.next && (
      <button
        onClick={() => {
          haptic.light();
          onGo(d.next.code);
        }}
        style={pill}
      >
        {d.next.address === me?.address ? "See your rematch" : `Take ${nameOf(d.next)}'s rematch`}
      </button>
    );

  // How it went, for whoever was in it. A win gets the green and the coins; a loss stays calm.
  if (known && mine && !again) {
    const good = won > 0,
      sums = others.map(p => madeOf(p, up)),
      beat = sums.filter(n => n > 0).length;
    const says =
      up === 0.5
        ? "A tie"
        : !first
          ? good
            ? "You won"
            : "You lost"
          : others.length > 1
            ? good
              ? "You won"
              : "You lost"
            : good
              ? sums[0] > 0
                ? `You and ${friend} both won`
                : `You beat ${friend}`
              : sums[0] > 0
                ? `${friend} beat you`
                : "You both lost";
    const sub =
        others.length > 1
          ? `${beat} of the other ${others.length} won`
          : first && `${friend} ${sums[0] < 0 ? "lost" : "made"} ${money(Math.abs(sums[0]))}`,
      ink = good ? "#fff" : TEXT,
      size = wide ? 176 : 150;
    const tile = (p, big) => (
      <span
        key={p.address}
        style={{
          display: "block",
          padding: 5,
          borderRadius: soft(big) + 5,
          background: good ? "#fff" : CARD,
          boxShadow: good ? "none" : "0 0 0 1px " + BORDER,
        }}
      >
        <Face seed={p.address} size={big} />
      </span>
    );
    return (
      <section
        aria-label={`${says}. ${signed(won)}`}
        style={{
          position: "relative",
          isolation: "isolate",
          overflow: "hidden",
          display: "grid",
          justifyItems: "center",
          alignContent: "center",
          boxSizing: "border-box",
          fontFamily: SF,
          textAlign: "center",
          fontVariantNumeric: "tabular-nums",
          background: good ? BRAND : BG,
          color: ink,
          ...(mobile
            ? { minHeight: "calc(100dvh - 53px)", marginBottom: -20, padding: "30px 18px 120px" }
            : {
                maxWidth: 1064,
                minHeight: 560,
                margin: "28px auto 60px",
                padding: "52px 28px 48px",
                borderRadius: 28,
                ...(!good && { border: "1px solid " + BORDER, background: CARD }),
              }),
        }}
      >
        {mobile && <style>{".tabs-fade{display:none}"}</style>}
        {good && <Party top={mobile ? 210 : 200} wide={mobile ? 1100 : 1700} foot={40} />}
        <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {first && (
            <span style={{ transform: "rotate(-8deg)", marginRight: -26, opacity: good ? 0.6 : 1 }}>
              {tile(first, Math.round(size * (good ? 0.7 : 1)))}
            </span>
          )}
          <span style={{ position: "relative", zIndex: good ? 1 : -1, transform: "rotate(4deg)" }}>
            {tile(mine, Math.round(size * (good || !first ? 1 : 0.7)))}
          </span>
        </div>
        <h1 style={{ ...title, position: "relative", marginTop: 34, fontSize: wide ? 30 : 25 }}>{says}</h1>
        <div
          style={{
            position: "relative",
            marginTop: 6,
            fontSize: !good ? 44 : wide ? 84 : 64,
            fontWeight: 760,
            letterSpacing: "-0.055em",
            lineHeight: 1.05,
            color: good ? NIGHT.number : TEXT,
          }}
        >
          {signed(won)}
        </div>
        {sub && (
          <div
            style={{
              position: "relative",
              marginTop: 12,
              fontSize: 16,
              fontWeight: 600,
              color: good ? NIGHT.soft : DIM,
            }}
          >
            {sub}
          </div>
        )}
        <div style={{ position: "relative", display: "grid", gap: 10, width: "100%", maxWidth: 380, marginTop: 38 }}>
          <button
            onClick={() => {
              haptic.light();
              if (d.next) onGo(d.next.code);
              else setAgain(true);
            }}
            style={{ ...pill, ...(good && { background: "#fff", color: BRAND }) }}
          >
            {d.next && d.next.address !== me.address ? `Take ${nameOf(d.next)}'s rematch` : "Rematch"}
          </button>
          {good && (
            <button
              onClick={() => send(d, me.address, phone)}
              style={{ ...pill, background: "rgba(255,255,255,.16)", color: "#fff" }}
            >
              Share
            </button>
          )}
        </div>
      </section>
    );
  }

  const inside = mine && !over,
    shows = inside || !offer ? theirs : offer,
    view = shows && roundNow(len, price, now, shows),
    seats = others.length + (mine || others.length < 6 ? 1 : 0),
    size = seats > 2 ? 84 : wide ? 112 : 104;
  const chance = inside && theirs ? chanceOf(theirs, price, now) : null,
    made = chance ? Math.max(mine.back - mine.put, madeOf(mine, chance[0] / 10_000)) : null,
    early = inside && d.open * 1000 > now,
    left = clock((early ? d.open * 1000 : d.close * 1000) - now);
  const lead = chance && !early && (chance[0] > 5000 ? "Up" : "Down"),
    split = first && others.some(p => p.side !== mine?.side);
  const word = early
    ? `Starts in `
    : !inside
      ? ""
      : !first
        ? ""
        : !split
          ? `You ${others.length > 1 ? "all" : "both"} said ${mine.side}, `
          : lead === mine.side
            ? made > 0
              ? "You're ahead, "
              : `${lead} is ahead, `
            : `${others.length > 1 ? lead : friend + "'s"} ${others.length > 1 ? "is " : ""}ahead, `;
  const line = view && lineOf(data, view.early ? now - 60_000 : view.start),
    chart = (
      <div
        className="chart-wrap"
        style={{
          position: "relative",
          height: wide ? "clamp(340px, calc(100vh - 430px), 560px)" : 190,
          margin: mobile ? "0 -16px" : 0,
        }}
      >
        {view && (
          <LiveChart data={line.length > 1 ? line : data.slice(-30)} openPrice={view.open} now={price} logoB64={logo} />
        )}
      </div>
    );
  const ask = view && (
    <h1 style={{ ...title, textAlign: wide ? "left" : "center" }}>
      {view.early ? (
        <>
          Will {coin} go up from <span style={{ whiteSpace: "nowrap" }}>{times(view)}?</span>
        </>
      ) : view.open ? (
        <>
          Will {coin} be above{" "}
          <span style={{ whiteSpace: "nowrap" }}>{id === "BTC" ? whole(view.open) : money(view.open)}</span>{" "}
          <span style={{ whiteSpace: "nowrap" }}>at {at(shows.close)}?</span>
        </>
      ) : (
        <Busy dots>Waiting for the price to beat</Busy>
      )}
    </h1>
  );

  const faces = (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "flex-start",
        gap: seats > 2 ? 14 : 40,
        rowGap: 22,
      }}
    >
      {others.map(p => (
        <Who
          key={p.address}
          seed={p.address}
          name={nameOf(p)}
          size={size}
          dim={inside && split && lead && p.side !== lead}
        >
          {known ? (
            (n => (
              <Tag ink={n > 0 ? GREEN : DIM}>
                {n > 0 ? "Won" : n < 0 ? "Lost" : "Tied"} {n ? money(Math.abs(n)).replace(".00", "") : ""}
              </Tag>
            ))(madeOf(p, up))
          ) : (
            <Tag solid ink={INK[p.side]}>
              {p.side}
            </Tag>
          )}
        </Who>
      ))}
      {(mine || others.length < 6) && (
        <Who seed={me?.address} name="You" size={size} dim={inside && split && lead && mine.side !== lead}>
          {inside ? (
            <Tag solid ink={INK[mine.side]}>
              {mine.side}
            </Tag>
          ) : busy && want.current ? (
            <Tag solid ink={INK[UP[want.current.side]]}>
              {UP[want.current.side]}
            </Tag>
          ) : had ? (
            <Tag solid ink={INK[UP[had.side]]}>
              {UP[had.side]}
            </Tag>
          ) : (
            <Tag>Pick a side</Tag>
          )}
        </Who>
      )}
      {inside && !first && (
        <button
          onClick={() => send(d, me.address, phone)}
          aria-label="Send the link"
          style={{ padding: 0, border: "none", background: "none", cursor: "pointer" }}
        >
          <Place size={size} stroke={BRAND} strokeWidth="2.4" strokeLinecap="round">
            <path d="M10 3v14M3 10h14" />
          </Place>
        </button>
      )}
    </div>
  );
  const score = inside && (
    <div style={{ textAlign: "center" }}>
      <div
        style={{
          fontSize: wide ? 64 : 56,
          fontWeight: 760,
          letterSpacing: "-0.055em",
          lineHeight: 1.05,
          color: !early && made > 0 ? GREEN : TEXT,
          transition: "color .6s",
        }}
      >
        {early || made === null ? money(mine.put).replace(".00", "") : <Live value={made} format={signed} />}
      </div>
      <div style={{ marginTop: 6, fontSize: 16, fontWeight: 650 }}>
        {word}
        <Roll text={left} />
        {early ? "" : " left"}
      </div>
    </div>
  );
  const late = !inside && !same && !over && (
    <p style={{ margin: 0, textAlign: "center", fontSize: 16, fontWeight: 600, color: DIM }}>
      {first ? friend + "'s" : "That"} round just closed
    </p>
  );
  const acts = inside ? (
    now < d.stops * 1000 && (
      <button onClick={() => send(d, me.address, phone)} style={first ? calm : pill}>
        {first ? "Invite more friends" : "Send the link"}
      </button>
    )
  ) : over && !known ? (
    <button disabled style={calm}>
      <Busy dots>Getting the result</Busy>
    </button>
  ) : busy ? (
    <button
      disabled
      style={{
        ...pill,
        minHeight: want.current ? 74 : 58,
        background: want.current ? INK[UP[want.current.side]] : BRAND,
      }}
    >
      <Busy>{busy}</Busy>
    </button>
  ) : d.next ? (
    next
  ) : !offer ? (
    <button disabled style={calm}>
      Opens in a moment
    </button>
  ) : had ? (
    <button onClick={() => link(offer.question)} style={pill}>
      {same ? "Join" : "Rematch"} with your {UP[had.side]}, {money(had.amt).replace(".00", "")}
    </button>
  ) : (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
      {["up", "down"].map(side => {
        const pays = quote(offer, side, BET, chanceOf(offer, price));
        return (
          <button
            key={side}
            onClick={() => tap(side)}
            style={{ ...pill, minHeight: 74, padding: "0 8px", background: INK[UP[side]], lineHeight: 1.25 }}
          >
            {UP[side]} with ${BET}
            <span style={{ display: "block", marginTop: 2, fontSize: 14.5, fontWeight: 600, opacity: 0.86 }}>
              {pays ? `Pays ${money(pays)}` : "…"}
            </span>
          </button>
        );
      })}
    </div>
  );
  const time = !inside && view && !(over && !known) && (
    <div style={{ textAlign: wide ? "left" : "center", fontSize: 16, fontWeight: 600, color: DIM }}>
      <b style={{ fontWeight: 700, color: TEXT }}>
        <Roll text={clock(view.early ? view.start - now : view.left)} />
      </b>{" "}
      {view.early ? "until it starts" : "left"}
    </div>
  );

  if (wide)
    return (
      <div
        style={{ ...page, display: "grid", gridTemplateColumns: "minmax(0,1fr) 372px", gap: 28, alignItems: "stretch" }}
      >
        <section
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            padding: "28px 0 0",
            border: "1px solid " + BORDER,
            borderRadius: 24,
            background: CARD,
            overflow: "hidden",
          }}
        >
          <div style={{ display: "grid", gap: 8, padding: "0 30px" }}>
            {ask}
            {time}
          </div>
          <div style={{ flex: 1 }} />
          {chart}
        </section>
        <section
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 28,
            padding: "34px 22px 22px",
            border: "1px solid " + BORDER,
            borderRadius: 24,
            background: CARD,
          }}
        >
          <div style={{ flex: 1, display: "grid", alignContent: "center", gap: 28 }}>
            {faces}
            {score}
            {late}
          </div>
          {acts}
        </section>
      </div>
    );
  return (
    <div style={{ ...page, maxWidth: 560, display: "grid", gap: 22 }}>
      {faces}
      {late}
      {inside ? (
        score
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {ask}
          {time}
        </div>
      )}
      {chart}
      {acts}
    </div>
  );
}
