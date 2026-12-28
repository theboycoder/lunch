import { useEffect, useMemo, useState } from "react";
import { BRAND, BRAND_TINT, DIM, SF, TEXT } from "../../constants/theme";
import { cache, getFeed, getTraders, short } from "../../contracts/api";
import useWide from "../../hooks/useWide";
import { box, signed, tone } from "../agents/AgentCard";
import Skeleton from "../common/Skeleton";
import { useCopying } from "../perps/Feed";
import { every } from "../perps/live";
import { Of } from "./Leaders";
import { leadersOf, proven } from "./signals";

/** The three who made the most this week, each with a button to copy them. Nothing at all when three haven't made money. */
export default function TopWeek({ me, onMe, login, onAll, onOpen, onChat }) {
  const [market, setMarket] = useState(cache.traders),
    [lost, setLost] = useState(false),
    [feed, setFeed] = useState(cache.feed),
    wide = useWide(760),
    copying = useCopying({ me, onMe, login, onChat });
  useEffect(() => {
    const stops = [
      every(15_000, () => getTraders().then(setMarket, () => setLost(true))),
      every(30_000, () => getFeed().then(setFeed, () => {})),
    ];
    return () => stops.forEach(s => s());
  }, []);
  const top = useMemo(
    () =>
      market &&
      proven(leadersOf({ market }, "board", "perps"))
        .filter(e => e.net > 0)
        .slice(0, 3),
    [market],
  );
  if (top ? top.length < 3 : lost) return null;
  const record = who => market.open.find(o => o.who === who)?.record ?? feed?.find(f => f.who === who)?.record ?? null;
  return (
    <section style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
      <div
        style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "34px 2px 12px" }}
      >
        <h2 style={{ fontSize: 20, fontWeight: 650, color: TEXT, letterSpacing: "-0.02em" }}>Top this week</h2>
        <button
          className="nav-item"
          onClick={onAll}
          style={{
            border: "none",
            background: "none",
            padding: "13px 8px",
            margin: "-13px -8px",
            fontFamily: SF,
            fontSize: 14,
            fontWeight: 600,
            color: DIM,
            cursor: "pointer",
          }}
        >
          See all →
        </button>
      </div>
      {!top ? (
        <Skeleton h={wide ? 84 : 228} r={24} />
      ) : (
        <div
          className={wide ? undefined : "rows"}
          style={
            wide
              ? { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 14 }
              : { ...box, borderRadius: 24, overflow: "hidden" }
          }
        >
          {top.map(e => (
            <div
              key={e.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                minHeight: wide ? 84 : 76,
                padding: "0 14px 0 0",
                ...(wide && { ...box, borderRadius: 24, overflow: "hidden" }),
              }}
            >
              <button
                className="arow"
                onClick={() => onOpen({ trader: e.who })}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  flex: 1,
                  minWidth: 0,
                  alignSelf: "stretch",
                  padding: "0 0 0 16px",
                  border: "none",
                  background: "none",
                  fontFamily: SF,
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <Of e={e} size={44} />
                <span style={{ minWidth: 0 }}>
                  <span
                    style={{
                      display: "block",
                      fontSize: 18,
                      fontWeight: 740,
                      letterSpacing: "-0.03em",
                      color: tone(e.net),
                    }}
                  >
                    {signed(e.net)}
                  </span>
                  <span
                    style={{
                      display: "block",
                      fontSize: 14,
                      color: DIM,
                      marginTop: 1,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {e.name ? "@" + e.name : short(e.who)}
                  </span>
                </span>
              </button>
              {copying.on.has(e.who) ? (
                <span style={{ fontSize: 14, fontWeight: 600, color: DIM }}>Copying</span>
              ) : (
                <button
                  onClick={() => copying.look({ who: e.who, record: record(e.who) })}
                  style={{
                    flexShrink: 0,
                    minHeight: 44,
                    padding: "0 20px",
                    border: "none",
                    borderRadius: 999,
                    background: BRAND_TINT,
                    color: BRAND,
                    fontFamily: SF,
                    fontSize: 15,
                    fontWeight: 680,
                    cursor: "pointer",
                  }}
                >
                  Copy
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {copying.sheet()}
    </section>
  );
}
