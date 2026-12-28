import { useEffect, useState } from "react";
import { DIM, GREEN, SF, TEXT } from "../../constants/theme";
import { box, solid } from "../agents/AgentCard";
import Busy, { Usdc } from "../common/Busy";
import Reveal from "../common/Reveal";
import { money } from "../social/CallRow";
import { Live } from "./live";

/** What holding has earned you, waiting to be collected. Tapped, the money counts out of it and the row folds away. busy: the step it's on. off: something else is being signed. */
export default function Owed({ credit = 0, busy, off, onCollect }) {
  const due = credit >= 0.01,
    [here, setHere] = useState(due);
  useEffect(() => {
    if (due) return setHere(true);
    const id = setTimeout(() => setHere(false), 1700);
    return () => clearTimeout(id);
  }, [due]);
  return (
    <Reveal show={due || here}>
      <div
        style={{
          ...box,
          borderRadius: 24,
          display: "flex",
          alignItems: "center",
          gap: 13,
          padding: "14px 14px 14px 18px",
          fontFamily: SF,
          fontVariantNumeric: "tabular-nums",
          color: TEXT,
        }}
      >
        <Usdc size={34} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <b
            style={{
              display: "block",
              fontSize: 22,
              fontWeight: 750,
              letterSpacing: "-0.035em",
              lineHeight: 1.15,
              color: GREEN,
            }}
          >
            <Live value={due ? credit : 0} format={money} />
          </b>
          <span style={{ display: "block", fontSize: 14, color: DIM, marginTop: 2 }}>Paid to you for holding</span>
        </span>
        <button
          disabled={off || !due}
          onClick={onCollect}
          style={{ ...solid, minHeight: 48, minWidth: 128, padding: "0 20px", borderRadius: 999 }}
        >
          {busy ? (
            <Busy dots>{busy}</Busy>
          ) : (
            <span key={String(due)} className="step">
              {due ? "Collect" : "Collected"}
            </span>
          )}
        </button>
      </div>
    </Reveal>
  );
}
