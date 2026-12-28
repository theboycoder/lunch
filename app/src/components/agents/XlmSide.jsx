import { GREEN, RED, TEXT, DIM } from "../../constants/theme";
import { Past } from "../perps/Past";
import { Prices, sideOf } from "../perps/Ticket";
import { box, signed, tone } from "./AgentCard";

const card = { ...box, borderRadius: 22, padding: 18, fontVariantNumeric: "tabular-nums" },
  whole = n => "$" + Math.round(n).toLocaleString("en-US");

/** The XLM trade an agent has open: what it's up or down, and where it gets out. */
export function OpenTrade({ p }) {
  return (
    <div style={card}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 12,
          whiteSpace: "nowrap",
        }}
      >
        <span
          style={{ fontSize: 38, fontWeight: 750, letterSpacing: "-0.04em", lineHeight: 1.05, color: tone(p.profit) }}
        >
          {signed(p.profit)}
        </span>
        <span style={{ fontSize: 15, fontWeight: 650, color: TEXT }}>
          <span style={{ color: p.way > 0 ? GREEN : RED }}>
            {sideOf(p.way)}
            {p.boost ? ` ${Math.round(p.boost)}x` : ""}
          </span>{" "}
          {whole(p.size)} of XLM
        </span>
      </div>
      <div style={{ marginTop: 14 }}>
        <Prices
          rows={[
            ["Entry", "", p.entry],
            p.win && ["Take profit", "", p.win, GREEN],
            p.stop && ["Stop loss", "", p.stop],
            ["Liquidation", "", p.out, RED],
          ]}
        />
      </div>
    </div>
  );
}
/** Its finished XLM trades as one running total. */
export function XlmRecord({ closes }) {
  const net = Math.round(closes.reduce((a, b) => a + b, 0) * 100) / 100;
  return (
    <div style={card}>
      <div style={{ fontSize: 38, fontWeight: 750, letterSpacing: "-0.04em", lineHeight: 1.05, color: tone(net) }}>
        {signed(net)}
      </div>
      <div style={{ fontSize: 14, color: DIM, margin: "4px 0 14px" }}>
        Won {closes.filter(n => n > 0).length} of {closes.length} on XLM
      </div>
      <Past list={closes} net={net} height={130} />
    </div>
  );
}
