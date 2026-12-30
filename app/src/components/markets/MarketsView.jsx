import { useEffect, useState } from "react";
import useWide from "../../hooks/useWide";
import { BORDER, CARD, TEXT, SF } from "../../constants/theme";
import { ROUNDS } from "../../constants/config";
import XlmCard from "../perps/XlmCard";
import RoundCard, { liveRound } from "./RoundCard";
import RoundRow from "./RoundRow";
import { BerserkCard, useBerserk } from "./Berserk";

const head = { fontSize: 26, fontWeight: 750, color: TEXT, letterSpacing: "-0.03em", margin: "0 2px 14px" };

export default function MarketsView({ coins, rounds, mobile, feed, onEnter, onXlm, onBerserk }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const three = useWide(920),
    two = useWide(600); // a row for each coin, or two by two. A phone gets Home's list
  const berserk = useBerserk(),
    live = ROUNDS.map(r => liveRound(r, coins, now, rounds?.[r.key]));

  return (
    <div
      style={{
        fontFamily: SF,
        maxWidth: 1120,
        margin: "0 auto",
        padding: mobile ? "16px 16px 48px" : "28px 28px 72px",
      }}
    >
      <h1 style={head}>Perps</h1>
      <XlmCard mobile={mobile} onOpen={onXlm} />

      <h2 style={{ ...head, marginTop: 34 }}>Prediction Markets</h2>
      {berserk && <BerserkCard mobile={mobile} onOpen={onBerserk} />}
      {!two ? (
        <div
          style={{
            background: CARD,
            border: "1px solid " + BORDER,
            borderRadius: 24,
            overflow: "hidden",
            boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
          }}
        >
          {live.map((r, i) => (
            <RoundRow key={r.key} r={r} first={!i} mobile onEnter={onEnter} />
          ))}
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${three ? 3 : 2}, minmax(0, 1fr))`,
            gap: three ? 14 : 16,
          }}
        >
          {live.map(r => (
            <RoundCard key={r.key} r={r} onClick={() => onEnter(r)} />
          ))}
        </div>
      )}
      {!mobile && <div style={{ marginTop: 34 }}>{feed}</div>}
    </div>
  );
}
