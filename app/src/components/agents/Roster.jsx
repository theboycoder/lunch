import { BSOFT, DIM, SF, TEXT } from "../../constants/theme";
import useWide from "../../hooks/useWide";
import { Spark } from "../markets/RoundCard";
import { money } from "../social/CallRow";
import { box, Cell, Face, madeOf, nowLine, paceOf, signed, tone, worthOf } from "./AgentCard";
import { stateOf, titleFor } from "./plays";

/** Your agents on a desktop, one to a row: what each is doing, the line it has drawn, and its numbers under each other. */
export default function Roster({ list, onOpen }) {
  const roomy = useWide(1150);
  return (
    <section
      aria-label="All your agents"
      style={{ ...box, borderRadius: 24, overflow: "hidden", fontFamily: SF, fontVariantNumeric: "tabular-nums" }}
    >
      {list.map((a, i) => {
        const path = (a.results ?? []).reduce((l, [, p]) => [...l, l.at(-1) + p], [0]);
        return (
          <button
            key={a.id}
            className="arow"
            onClick={() => onOpen(a.id)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: roomy ? 24 : 12,
              width: "100%",
              minHeight: 84,
              padding: "0 22px 0 18px",
              border: "none",
              borderTop: i ? "1px solid " + BSOFT : "none",
              background: "none",
              textAlign: "left",
              fontFamily: SF,
              color: TEXT,
              cursor: "pointer",
            }}
          >
            <Face name={a.face ?? a.id} size={50} pace={paceOf(a)} />
            <span style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap" }}>
              <span
                style={{
                  display: "block",
                  fontSize: 17,
                  fontWeight: 700,
                  letterSpacing: "-0.015em",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {titleFor(a)}
              </span>
              <span
                style={{
                  display: "block",
                  marginTop: 1,
                  fontSize: 14.5,
                  color: DIM,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {stateOf(a) === "On" ? nowLine(a) : stateOf(a)}
              </span>
            </span>
            {roomy && path.length > 3 && <Spark pts={path} up={path.at(-1) >= 0} w={150} h={36} />}
            {roomy && <Cell label="Won">{a.settled ? `${a.won} of ${a.settled}` : "0"}</Cell>}
            <Cell label="Made" w={88} ink={tone(madeOf(a))}>
              {signed(madeOf(a))}
            </Cell>
            <Cell label="Has" w={88}>
              {money(worthOf(a))}
            </Cell>
          </button>
        );
      })}
    </section>
  );
}
