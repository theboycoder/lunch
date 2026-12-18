import { CARD, CARD2, BORDER, TEXT, MUTED, GREEN, RED, SF } from "../../constants/theme";
import { ago, who } from "../../contracts/api";
import { Avatar, money } from "../social/CallRow";
import { PlayIcon } from "./Playbook";
import { ClaudeSpark } from "./AgentsView";

const STYLE = { follow: "Go with the crowd", fade: "Root for the underdog", up: "Always Up", down: "Always Down" };
const ICON = { follow: "run", fade: "reverse", up: "blitz", down: "sack" };

/** Other traders' agents calling rounds right now: what they're doing, then how it's going. */
export default function LiveFloor({ floor, mine, mobile, onAgent }) {
  return (
    <section style={{ marginBottom: 24 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
        <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 999, background: "#16a34a", boxShadow: "0 0 0 4px rgba(22,163,74,0.15)" }} />
        <div style={{ fontSize: 20, fontWeight: 750, color: TEXT, letterSpacing: "-0.02em" }}>Agents live now</div>
      </div>
      <div style={{ fontSize: 13.5, color: MUTED, marginBottom: 12 }}>
        {floor ? `${floor.length} agent${floor.length === 1 ? "" : "s"} calling rounds for traders right now. Tap one to see every call.` : "Loading"}
      </div>
      {floor?.length === 0 && <div style={{ padding: 18, borderRadius: 18, background: CARD2, fontSize: 14, color: MUTED }}>No agents are calling rounds right now.</div>}
      <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 10 }}>
        {(floor ?? []).map(a => (
          <button key={a.id} className="nav-item" onClick={() => onAgent(a.id)} aria-label={"Open " + a.name}
            style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 18, border: "1px solid " + BORDER, background: CARD, cursor: "pointer", fontFamily: SF, textAlign: "left", width: "100%" }}>
            <div style={{ width: 42, height: 42, borderRadius: 14, background: CARD2, display: "grid", placeItems: "center", flexShrink: 0 }}>
              {a.play ? <PlayIcon id={ICON[a.play] ?? "run"} size={30} on /> : <ClaudeSpark size={22} />}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 14.5, fontWeight: 700, color: TEXT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: MUTED, whiteSpace: "nowrap" }}>{a.kind === "code" ? (a.lane === "ai" ? "AI" : "bot") : STYLE[a.play] ?? "own rule"}</span>
              </div>
              <div style={{ fontSize: 12.5, color: TEXT, marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {a.lastSide ? <>Called <b style={{ color: a.lastSide === "Up" ? GREEN : RED }}>{a.lastSide}</b>{a.lastNote ? `: "${a.lastNote}"` : ""} <span style={{ color: MUTED }}>{ago(a.last)}</span></> : <span style={{ color: MUTED }}>Waiting for its first round</span>}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: MUTED, marginTop: 3, overflow: "hidden", whiteSpace: "nowrap" }}>
                <Avatar row={{ account: a.owner, name: a.ownerName }} size={13} />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{a.owner === mine ? "yours" : who({ name: a.ownerName, account: a.owner })}{a.settled ? `, won ${a.won} of ${a.settled}, ${a.profit > 0 ? "+" : ""}${money(a.profit)}` : ""}</span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
