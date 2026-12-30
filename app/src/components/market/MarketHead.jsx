import Busy from "../common/Busy";
import { TEXT, MUTED, GREEN, GREENL, RED, REDL, SF } from "../../constants/theme";
import { fmtT, fmtUSD } from "../../utils";
import { coinOf } from "../../constants/config";
import { Dial, times } from "../markets/RoundCard";
import InfoTip from "../common/InfoTip";
import { Live } from "../perps/live";

/** How far above or below the price to beat, as a small green or red pill. */
export function Gap({ diff }) {
  if (diff == null) return null;
  const flat = Math.abs(diff) < 0.005;
  return (
    <span
      style={{
        alignSelf: "center",
        padding: "3px 9px",
        borderRadius: 999,
        fontSize: 12.5,
        fontWeight: 700,
        whiteSpace: "nowrap",
        fontVariantNumeric: "tabular-nums",
        background: flat ? "#f1f1f4" : diff > 0 ? GREENL : REDL,
        color: flat ? TEXT : diff > 0 ? GREEN : RED,
      }}
    >
      {flat ? "on the line" : (diff > 0 ? "\u25B2 " : "\u25BC ") + fmtUSD(Math.abs(diff))}
    </span>
  );
}

const Figure = ({ name, value, mobile, children }) => (
  <span style={{ display: "inline-flex", alignItems: "baseline", gap: 8, whiteSpace: "nowrap" }}>
    <span style={{ fontSize: 14, color: MUTED }}>{name}</span>
    <span style={{ fontSize: mobile ? 17 : 19, fontWeight: 700, color: TEXT }}>
      {value ? <Live value={value} format={fmtUSD} /> : "\u2014"}
    </span>
    {children}
  </span>
);

/**
 * The live round, read as one sentence: what Up needs, where the price is, and its timer. r is a round from roundNow.
 */
export default function MarketHead({ r, price, mobile }) {
  const { logo, name, id } = coinOf(r.key);
  return (
    <div style={{ fontFamily: SF }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <img
          src={logo}
          alt=""
          style={{ width: mobile ? 36 : 40, height: mobile ? 36 : 40, borderRadius: "50%", flexShrink: 0 }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: mobile ? 16 : 17, fontWeight: 750, color: TEXT, letterSpacing: "-0.01em" }}>
            {name}, {r.label} round
          </div>
          <div
            style={{
              fontSize: 13,
              fontWeight: 550,
              color: MUTED,
              marginTop: 1,
              fontVariantNumeric: "tabular-nums",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {r.early ? "Starts at " + fmtT(new Date(r.start)) : times(r)}
          </div>
        </div>
        <Dial r={r} size={mobile ? 60 : 72} />
      </div>
      <h1
        style={{
          margin: mobile ? "12px 0 0" : "20px 0 0",
          fontSize: "clamp(19px, 6.5cqi, 32px)",
          fontWeight: 750,
          color: TEXT,
          letterSpacing: "-0.03em",
          lineHeight: 1.25,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {r.early ? (
          <>
            Will {id} go up from <span style={{ whiteSpace: "nowrap" }}>{times(r)}?</span>
          </>
        ) : r.open ? (
          <>
            Will it end above <span style={{ whiteSpace: "nowrap" }}>{fmtUSD(r.open)}</span>?
          </>
        ) : r.pending ? (
          <Busy dots>Waiting for the price to beat</Busy>
        ) : (
          "Up or down?"
        )}
      </h1>
      <div style={{ display: "flex", alignItems: "baseline", marginTop: 8, fontVariantNumeric: "tabular-nums" }}>
        {/* The price now, the same price the end of the line shows. */}
        <Figure name="Now" value={price} mobile={mobile}>
          <Gap diff={r.open && price ? price - r.open : null} />
          {r.early && (
            <span style={{ alignSelf: "center" }}>
              <InfoTip text={`The price to beat is ${id}'s price at ${fmtT(new Date(r.start))}.`} />
            </span>
          )}
        </Figure>
      </div>
    </div>
  );
}
