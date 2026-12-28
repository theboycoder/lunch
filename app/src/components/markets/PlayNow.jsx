import { useEffect, useState } from "react";
import { ROUNDS } from "../../constants/config";
import { box } from "../agents/AgentCard";
import XlmCard from "../perps/XlmCard";
import { liveRound } from "./RoundCard";
import RoundRow from "./RoundRow";

/** What's running this minute, one tap from being in it: stands where your own bets will be. */
export default function PlayNow({ data, price, rounds, mobile, onEnter, onXlm }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div style={{ ...box, overflow: "hidden", marginBottom: 16 }}>
      {ROUNDS.map((r, i) => (
        <RoundRow
          key={r.key}
          r={liveRound(r, data, price, now, rounds?.[r.key])}
          first={!i}
          mobile={mobile}
          onEnter={onEnter}
        />
      ))}
      <XlmCard bare mobile={mobile} onOpen={onXlm} />
    </div>
  );
}
