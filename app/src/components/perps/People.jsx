import { useEffect, useState } from "react";
import { BSOFT, DIM, GREEN, RED, TEXT } from "../../constants/theme";
import { cache, getFeed, short } from "../../contracts/api";
import { haptic } from "../../utils";
import { signed, tone } from "../agents/AgentCard";
import useWide from "../../hooks/useWide";
import Peek from "../agents/Peek";
import Face from "../common/Face";
import Skeleton from "../common/Skeleton";
import Crowd from "./Crowd";
import { FeedRows } from "./Feed";
import { every } from "./live";
import { at, sideOf } from "./Ticket";

const row = {
  display: "flex",
  alignItems: "center",
  gap: 13,
  width: "100%",
  minHeight: 66,
  padding: "8px 18px",
  border: "none",
  borderBottom: "1px solid " + BSOFT,
  background: "none",
  textAlign: "left",
  fontFamily: "inherit",
  color: TEXT,
  cursor: "pointer",
  whiteSpace: "nowrap",
};
const Right = ({ a, b, ink, wide }) => (
  <span style={{ textAlign: "right", ...(wide && COL) }}>
    <span style={{ display: "block", fontSize: 15.5, fontWeight: 650, letterSpacing: "-0.015em", color: ink }}>
      {a}
    </span>
    <span style={{ display: "block", marginTop: 2, fontSize: 13.5, color: DIM }}>{b}</span>
  </span>
);
const usd = n => "$" + Math.round(n).toLocaleString("en-US"),
  COL = { width: "clamp(96px,13vw,150px)", flexShrink: 0 };
/** One number in its own column. */
const Num = ({ children }) => <span style={{ ...COL, textAlign: "right", fontSize: 15 }}>{children}</span>;
/** A side and its leverage, small, in its own colour. */
export const Side = ({ way, boost }) => (
  <span
    style={{
      padding: "2px 7px",
      borderRadius: 7,
      background: way > 0 ? "#e4f3ea" : "#fdeae8",
      color: way > 0 ? GREEN : RED,
      fontSize: 12.5,
      fontWeight: 650,
    }}
  >
    {Math.round(boost)}x {sideOf(way)}
  </span>
);
/** How far something moved, with its direction. */
export const Move = ({ n, size = 13.5 }) => (
  <span
    style={{
      fontSize: size,
      fontWeight: 600,
      color: Math.abs(n) < 0.005 ? DIM : n > 0 ? GREEN : RED,
      whiteSpace: "nowrap",
    }}
  >
    <span aria-hidden="true" style={{ fontSize: size * 0.66, position: "relative", top: -1.5, marginRight: 3 }}>
      {n < 0 ? "▼" : "▲"}
    </span>
    <span className="sr-only">{n < 0 ? "Down " : "Up "}</span>
    {Math.abs(n) >= 10 ? Math.abs(n).toFixed(1) : Math.abs(n).toFixed(2)}%
  </span>
);

/** Who's trading XLM on Zenex, straight on the page. me: your address, so you aren't in your own list. wide: there's room for the orb's card beside the list, and once that's put away, for a column for each number. */
const SHUT = "lunch.orb-card";
export default function People({ data, me, onWho, feed, look, onAgent, wide }) {
  const [show, setShow] = useState("in"),
    [list, setList] = useState(cache.feed),
    [orb, setOrb] = useState(() => {
      try {
        return localStorage.getItem(SHUT) !== "off";
      } catch {
        return true;
      }
    });
  const hide = () => {
      setOrb(false);
      try {
        localStorage.setItem(SHUT, "off");
      } catch {
        /* private window: until you leave */
      }
    },
    beside = wide && look && orb,
    room = useWide(1080);
  useEffect(() => {
    if (show === "new") return every(5_000, () => getFeed().then(setList, () => {}));
  }, [show]);
  if (!data)
    return (
      <div style={{ padding: "0 18px" }}>
        <Skeleton h={320} />
      </div>
    );
  const others = data.open.filter(o => o.who !== me),
    open = others.slice(0, 8);
  const heads =
    !wide || show === "new" || (beside && !room)
      ? []
      : show === "in"
        ? beside
          ? ["Liquidation", "Profit"]
          : ["Size", "Entry", "Liquidation", "Profit"]
        : ["Won", "Made this week"];
  const people = (
    <section style={{ fontVariantNumeric: "tabular-nums" }}>
      <div style={{ padding: wide ? "0 18px 14px" : "14px 18px 0" }}>
        <Crowd data={data} />
      </div>
      {!wide && look && (
        <div style={{ padding: "22px 18px 16px" }}>
          <Peek market={data} look={look} copying={feed} onAgent={onAgent} onWho={onWho} />
        </div>
      )}
      <div
        role="tablist"
        aria-label="XLM traders"
        style={{ display: "flex", gap: 22, padding: "0 18px", borderBottom: "1px solid " + BSOFT }}
      >
        {[
          ["in", "Trading now"],
          ["new", "Latest"],
          ["top", "Top traders"],
        ].map(([k, name]) => (
          <button
            key={k}
            role="tab"
            aria-selected={show === k}
            onClick={() => {
              haptic.light();
              setShow(k);
            }}
            style={{
              minHeight: 46,
              padding: 0,
              marginBottom: -1,
              border: "none",
              borderBottom: "2px solid " + (show === k ? TEXT : "transparent"),
              background: "none",
              color: show === k ? TEXT : DIM,
              fontFamily: "inherit",
              fontSize: 15.5,
              fontWeight: 650,
              letterSpacing: "-0.015em",
              whiteSpace: "nowrap",
              cursor: "pointer",
            }}
          >
            {name}
          </button>
        ))}
        {heads.length > 0 && (
          <span
            aria-hidden="true"
            style={{ display: "flex", alignItems: "center", gap: 13, marginLeft: "auto", fontSize: 13.5, color: DIM }}
          >
            {heads.map(h => (
              <Num key={h}>{h}</Num>
            ))}
          </span>
        )}
      </div>
      {show === "in" ? (
        open.map(t => (
          <button key={t.who + t.way} className="arow" onClick={() => onWho({ trader: t.who })} style={row}>
            <Face seed={t.who} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 15.5, fontWeight: 650 }}>
                {t.who.slice(0, 4)}
                <Side way={t.way} boost={t.boost} />
              </span>
              {(!wide || beside) && (
                <span style={{ display: "block", marginTop: 2, fontSize: 13.5, color: DIM }}>
                  {usd(t.size)} at {at(t.entry)}
                </span>
              )}
            </span>
            {wide && (room || !beside) && (
              <>
                {!beside && (
                  <>
                    <Num>{usd(t.size)}</Num>
                    <Num>{at(t.entry)}</Num>
                  </>
                )}
                <Num>{t.out ? at(t.out) : ""}</Num>
              </>
            )}
            <Right
              wide={wide}
              a={signed(t.profit)}
              b={t.margin > 0 ? <Move n={(t.profit / t.margin) * 100} /> : ""}
              ink={tone(t.profit)}
            />
          </button>
        ))
      ) : show === "top" ? (
        data.board.slice(0, 8).map((t, i) => (
          <button key={t.who} className="arow" onClick={() => onWho({ trader: t.who })} style={row}>
            <span style={{ width: 14, fontSize: 14.5, fontWeight: 650, color: DIM }}>{i + 1}</span>
            <Face seed={t.who} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 15.5, fontWeight: 650 }}>{short(t.who)}</span>
              {!wide && (
                <span style={{ display: "block", marginTop: 2, fontSize: 13.5, color: DIM }}>
                  Won {t.won} of {t.closed}
                </span>
              )}
            </span>
            {wide && (
              <Num>
                {t.won} of {t.closed}
              </Num>
            )}
            <Right wide={wide} a={signed(t.net)} b={wide ? "" : "This week"} ink={tone(t.net)} />
          </button>
        ))
      ) : list ? (
        <FeedRows list={list.slice(0, 8)} copying={feed} onOpen={onWho} />
      ) : (
        <div style={{ padding: 18 }}>
          <Skeleton h={300} />
        </div>
      )}
    </section>
  );
  if (!wide) return people;
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `minmax(0,1fr) ${beside ? "clamp(332px,36%,372px)" : "0px"}`,
        columnGap: beside ? "clamp(16px,2.5vw,28px)" : 0,
      }}
    >
      {people}
      <div>
        {beside && <Peek market={data} look={look} copying={feed} onAgent={onAgent} onWho={onWho} onHide={hide} />}
      </div>
    </div>
  );
}
