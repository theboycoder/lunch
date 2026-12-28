import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { BORDER, BSOFT, CARD, CARD2, DIM, SF, TEXT } from "../../constants/theme";
import { Usdc } from "../common/Busy";
import CopyBtn from "../common/CopyBtn";
import Face from "../common/Face";
import Orb from "../common/Orb";
import Sheet from "../layout/Sheet";
import { Today, useWorth } from "../open/Open";
import { Live } from "../perps/live";
import { money } from "../social/CallRow";
import UsdcPanel from "./UsdcPanel";

/** One place your money is. onOpen: a tap goes to it. */
function Row({ icon, name, value, onOpen }) {
  const Tag = onOpen ? "button" : "div";
  return (
    <Tag
      className={onOpen && "soft"}
      onClick={onOpen}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        width: "100%",
        minHeight: 54,
        padding: 0,
        border: "none",
        borderTop: "1px solid " + BSOFT,
        background: "none",
        fontFamily: SF,
        fontSize: 15.5,
        color: TEXT,
        textAlign: "left",
        cursor: onOpen ? "pointer" : undefined,
      }}
    >
      <span style={{ display: "flex", justifyContent: "center", width: 32 }}>{icon}</span>
      <span style={{ flex: 1, fontWeight: 600 }}>{name}</span>
      <b style={{ fontWeight: 700 }}>
        <Live value={value} format={money} />
      </b>
    </Tag>
  );
}

/** What it's all worth, and where it is. */
function Money({ onAgents, onMove, onMe, ...of }) {
  const { all, cash, agents, today } = useWorth(of);
  return (
    <div style={{ fontVariantNumeric: "tabular-nums" }}>
      <div style={{ padding: "14px 0 16px" }}>
        <div style={{ fontSize: 14, color: DIM }}>Account value</div>
        <div style={{ fontSize: 38, fontWeight: 760, letterSpacing: "-0.045em", lineHeight: 1.15, color: TEXT }}>
          <Live value={all} format={money} />
        </div>
        <Today n={today} />
      </div>
      <Row icon={<Usdc size={28} />} name="Cash" value={cash} />
      <Row icon={<Orb size={28} />} name="Agents wallet" value={agents} onOpen={onAgents} />
      <button
        className="soft"
        onClick={onMove}
        style={{
          width: "100%",
          minHeight: 48,
          marginTop: 6,
          border: "none",
          borderRadius: 999,
          background: CARD2,
          color: TEXT,
          fontFamily: SF,
          fontSize: 15,
          fontWeight: 650,
          cursor: "pointer",
        }}
      >
        Move money
      </button>
      <UsdcPanel me={of.me} onMe={onMe} button />
    </div>
  );
}

/** Your money, and logging out: a drawer on a phone, and on a desktop a card that slides out from under the top bar, the bet drawer the other way up. Mount it inside AnimatePresence. */
export default function WalletMenu({
  wallet,
  me,
  onMe,
  open,
  feed,
  closed,
  onDisconnect,
  onAgents,
  onMove,
  onSettings,
  onClose,
}) {
  const [phone] = useState(() => window.innerWidth < 600),
    still = useReducedMotion(),
    ref = useRef(null),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (phone) return;
    // The balance itself opens and closes this, so a press on it isn't a press outside.
    const out = e => ref.current && !ref.current.parentElement.contains(e.target) && close.current(),
      key = e => e.key === "Escape" && close.current();
    document.addEventListener("mousedown", out);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", out);
      window.removeEventListener("keydown", key);
    };
  }, [phone]);
  const foot = {
    flex: 1,
    minHeight: 50,
    border: "none",
    background: "none",
    color: TEXT,
    fontFamily: SF,
    fontSize: 15,
    fontWeight: 600,
    cursor: "pointer",
  };
  const inside = (
    <div style={{ fontFamily: SF }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 36 }}>
        <Face seed={me?.address ?? wallet} size={34} />
        <span
          style={{
            fontSize: 15.5,
            fontWeight: 650,
            color: TEXT,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {me?.name ? "@" + me.name : wallet}
        </span>
        {me && <CopyBtn text={me.address} size={16} style={{ marginLeft: -8, color: DIM }} />}
      </div>
      {me && <Money me={me} open={open} feed={feed} calls={closed} onAgents={onAgents} onMove={onMove} onMe={onMe} />}
      <div style={{ display: "flex", marginTop: 14, borderTop: "1px solid " + BSOFT }}>
        <button className="soft" style={foot} onClick={onSettings}>
          Settings
        </button>
        <button className="soft" style={{ ...foot, borderLeft: "1px solid " + BSOFT }} onClick={onDisconnect}>
          Log out
        </button>
      </div>
    </div>
  );
  if (phone)
    return (
      <Sheet label="Your money" onClose={onClose}>
        {inside}
      </Sheet>
    );
  const away = { transform: "translateY(calc(-100% - 60px))" }; // its shadow too
  return (
    // Cut off at the bar's lower edge, so the card is behind it until it has slid out. The other sides leave room for the shadow.
    <div
      ref={ref}
      style={{
        position: "absolute",
        top: "calc(100% + 9px)",
        right: 0,
        zIndex: 400,
        clipPath: "inset(0 -60px -70px -60px)",
        pointerEvents: "none",
      }}
    >
      <motion.div
        role="dialog"
        aria-label="Your money"
        {...(still
          ? {}
          : {
              initial: away,
              animate: { transform: "translateY(0px)", transition: { duration: 0.38, ease: [0.32, 0.72, 0, 1] } },
              exit: { ...away, transition: { duration: 0.34, ease: [0.65, 0, 0.35, 1] } },
            })}
        style={{
          pointerEvents: "auto",
          marginTop: 6,
          width: 330,
          padding: "18px 20px 0",
          background: CARD,
          border: "1px solid " + BORDER,
          borderRadius: 24,
          boxShadow: "0 12px 36px rgba(0,0,0,.12)",
        }}
      >
        {inside}
      </motion.div>
    </div>
  );
}
