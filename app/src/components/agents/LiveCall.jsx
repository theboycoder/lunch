import Busy from "../common/Busy";
import { useEffect, useRef, useState } from "react";
import { DIM, NIGHT, RED, SF, TEXT } from "../../constants/theme";
import { chanceOf } from "../../hooks/useLive";
import { pathOf } from "../../utils/quote.js";
import { haptic } from "../../utils/haptic";
import { sfxLoss, sfxWin } from "../../utils/sfx";
import Track from "../common/Track";
import { money } from "../social/CallRow";
import Reveal from "../common/Reveal";
import Roll from "../common/Roll";
import { box, riding } from "./AgentCard";

const left = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const usd = v => "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** The call an agent has open, as it happens: winning or losing, the price that decides it, and how it ended.
 *  live: { rounds, price, data }, what the rest of the app already follows. watching: it's someone else's, so it makes no noise.
 *  night: it sits on a green card. bare: on a light one. name and onOpen: whose it is, and going there. */
export default function LiveCall({ c, live, mobile, watching, night, bare, name, onOpen }) {
  const [good, bad, text, soft] = night ? [NIGHT.number, NIGHT.bad, "#fff", NIGHT.soft] : ["#15803d", RED, TEXT, DIM];
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const all = Object.values(live.rounds)
      .flatMap(r => [r, r.next])
      .filter(Boolean),
    round = all.find(r => r.question === c.question),
    way = c.side === "Up" ? 1 : -1,
    over = !riding(c);
  // Its prices are in a little before it's paid, and until then the engine says it made nothing.
  const made =
      !over || c.result !== "open"
        ? c.profit
        : c.closePrice === c.openPrice
          ? c.shares / 2 - c.amount
          : c.closePrice > c.openPrice === way > 0
            ? c.shares - c.amount
            : -c.amount,
    won = made > 0;
  const beat = useRef({});
  if (beat.current.c !== c.question) beat.current = { c: c.question }; // its round is gone from the feed before its prices are in: keep the price to beat we had
  const at = (beat.current.at = round?.openPrice ?? c.openPrice ?? beat.current.at),
    start = c.open * 1000,
    end = c.close * 1000,
    early = now < start,
    waiting = !over && now >= end;
  const chance = !over && !waiting ? chanceOf(round, live.price, now)?.[way > 0 ? 0 : 1] : null,
    ahead = chance > 5000;
  const line = at && !early ? pathOf(live.data, start, Math.min(end, now)) : [];
  if (c.closePrice) line.push([end, c.closePrice]);
  // The end is an event, but only if you were here for it.
  const seen = useRef(!over && !watching);
  useEffect(() => {
    if (over && seen.current) {
      seen.current = false;
      if (won) {
        sfxWin();
        haptic.success();
      } else if (made < 0) sfxLoss();
    }
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  const head = over ? (
    won ? (
      `Won ${money(made)}`
    ) : made < 0 ? (
      `Lost ${money(-made)}`
    ) : (
      "Tied"
    )
  ) : waiting ? (
    <Busy dots>Getting the result</Busy>
  ) : early || !at ? (
    `${c.side} at ${Math.round(c.chance / 100)}%`
  ) : chance == null ? (
    c.side
  ) : ahead ? (
    "Winning"
  ) : (
    "Losing"
  );
  const ink = over
    ? won
      ? good
      : made < 0
        ? bad
        : text
    : waiting || early || !at || chance == null
      ? text
      : ahead
        ? good
        : bad;
  const under = over
    ? `${c.side} at ${Math.round(c.chance / 100)}%. ${c.openPrice && c.closePrice ? `BTC ended ${usd(Math.abs(c.closePrice - c.openPrice))} ${c.closePrice >= c.openPrice ? "above" : "below"}.` : ""}`
    : `${early || !at ? "" : c.side + ". "}${chance != null ? Math.round(chance / 100) + "% to win " : "Pays "}${money(c.shares - c.amount)} on ${money(c.amount)}`;
  return (
    <section
      aria-label="Its call right now"
      style={{
        ...(!night && !bare && { ...box, borderRadius: 22, padding: mobile ? "16px 16px 12px" : "20px 22px 14px" }),
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {name && (
        <button
          onClick={onOpen}
          disabled={!onOpen}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            minHeight: 32,
            margin: "-6px 0 0",
            padding: 0,
            border: "none",
            background: "none",
            color: soft,
            fontFamily: SF,
            fontSize: 14.5,
            fontWeight: 600,
            cursor: onOpen ? "pointer" : "default",
            whiteSpace: "nowrap",
          }}
        >
          {name}
          {onOpen && (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 6l6 6-6 6" />
            </svg>
          )}
        </button>
      )}
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <span
          style={{
            fontSize: 30,
            fontWeight: 750,
            letterSpacing: "-0.035em",
            lineHeight: 1.1,
            color: ink,
            transition: "color .35s",
            whiteSpace: "nowrap",
          }}
        >
          {head}
        </span>
        {!over && !waiting && (
          <span style={{ fontSize: 17, fontWeight: 650, color: soft, whiteSpace: "nowrap" }}>
            {early && "Starts in "}
            <Roll text={left((early ? start - now : end - now) / 1000)} />
          </span>
        )}
      </div>
      <div style={{ fontSize: 14.5, color: soft, marginTop: 5 }}>{under}</div>
      <Reveal show={!!at && !early}>
        <Track
          line={line}
          start={start}
          end={end}
          at={at}
          way={way}
          height={mobile ? 158 : 190}
          inks={night ? { good: NIGHT.good, bad: NIGHT.bad, rule: NIGHT.rule } : undefined}
          label={`Where BTC is on track to end${at ? ` against ${usd(at)}` : ""}`}
        />
        <div style={{ fontSize: 13.5, color: soft, marginTop: 4 }}>Price to beat {at && usd(at)}</div>
      </Reveal>
    </section>
  );
}
