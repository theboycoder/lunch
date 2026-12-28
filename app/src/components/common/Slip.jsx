import { useState } from "react";
import { BRAND, CARD, SF } from "../../constants/theme";
import { haptic } from "../../utils";
import { signed } from "../agents/AgentCard";
import Art, { GREY, PAPER } from "../agents/Art";
import Reveal from "./Reveal";

/** One thing that ended, as a small card: the price as a sticker, what it was, and what it made. Green for a win, grey for a loss, the same size for both.
 *  real: its price line, [[t, price], ...]; without one, kind says which picture (Art). children: more about it, a tap away. onOpen: or somewhere to go. */
export default function Slip({ profit, kind, real, xlm, title, sub, draws, onOpen, children }) {
  const [open, setOpen] = useState(false),
    up = profit > 0,
    can = !!(children || onOpen);
  return (
    <div
      style={{
        ...(up ? PAPER : GREY),
        borderRadius: 24,
        overflow: "hidden",
        fontFamily: SF,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <button
        disabled={!can}
        aria-expanded={children ? open : undefined}
        onClick={() => {
          haptic.light();
          if (children) setOpen(o => !o);
          else onOpen();
        }}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 13,
          width: "100%",
          minHeight: 74,
          padding: "8px 18px 8px 10px",
          border: "none",
          background: "none",
          color: "inherit",
          textAlign: "left",
          fontFamily: SF,
          cursor: can ? "pointer" : "default",
        }}
      >
        <span style={{ width: 88, flexShrink: 0 }}>
          <Art
            kind={kind}
            real={real}
            xlm={xlm}
            line={up || profit === null ? "#5fbf83" : "#d98a84"}
            rim={up ? BRAND : "#4a4a52"}
            draws={draws}
          />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <b
            style={{
              display: "block",
              fontSize: 15.5,
              fontWeight: 720,
              letterSpacing: "-0.015em",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {title}
          </b>
          <span
            style={{
              display: "block",
              marginTop: 2,
              fontSize: 13.5,
              opacity: 0.78,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {sub}
          </span>
        </span>
        {profit !== null && profit !== 0 && (
          <b style={{ flexShrink: 0, fontSize: 20, fontWeight: 800, letterSpacing: "-0.035em" }}>{signed(profit)}</b>
        )}
      </button>
      {children && (
        <Reveal show={open}>
          <div style={{ "--edge": "14px", margin: "0 8px 8px", borderRadius: 18, background: CARD }}>{children}</div>
        </Reveal>
      )}
    </div>
  );
}
