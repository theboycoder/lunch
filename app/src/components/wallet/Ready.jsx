import { USDC_LOGO } from "../../constants/config";
import { BORDER, BRAND, CARD2, MUTED, SF, TEXT } from "../../constants/theme";
import { haptic } from "../../utils/haptic";
import CopyBtn from "../common/CopyBtn";
import Face from "../common/Face";
import Sheet from "../layout/Sheet";

const button = {
  display: "grid",
  placeItems: "center",
  boxSizing: "border-box",
  width: "100%",
  minHeight: 54,
  border: "none",
  borderRadius: 999,
  fontFamily: SF,
  fontSize: 16.5,
  fontWeight: 700,
  cursor: "pointer",
  textDecoration: "none",
};

/** What logging in without a wallet just made: a real account on Stellar's testnet with the first 1,000 USDC in it, and the transaction that shows it. */
export default function Ready({ address, amount, tx, passkey, onClose }) {
  const row = (name, value) => (
    <div
      key={name}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 14,
        minHeight: 52,
        borderTop: "1px solid " + BORDER,
        fontSize: 16,
      }}
    >
      <span style={{ color: MUTED, fontWeight: 550 }}>{name}</span>
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 7,
          fontWeight: 700,
          color: TEXT,
          whiteSpace: "nowrap",
        }}
      >
        {value}
      </span>
    </div>
  );
  return (
    <Sheet label="Your Stellar account is ready" onClose={onClose}>
      <div style={{ fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
        <Face seed={address} size={64} />
        <h2
          style={{
            margin: "16px 0 16px",
            fontSize: 25,
            lineHeight: 1.15,
            fontWeight: 760,
            letterSpacing: "-0.035em",
            color: TEXT,
          }}
        >
          Your Stellar account is ready
        </h2>
        {row(
          "Address",
          <>
            {address.slice(0, 4)}…{address.slice(-4)}
            <CopyBtn text={address} style={{ margin: "0 -10px 0 -4px" }} />
          </>,
        )}
        {row(
          "Balance",
          <>
            <img src={USDC_LOGO} alt="" width={20} height={20} style={{ display: "block", borderRadius: "50%" }} />
            {amount.toLocaleString("en-US")} USDC
          </>,
        )}
        {row("Network", "Stellar testnet")}
        {row("Key", passkey ? "Your passkey" : "Only in this browser")}
        {!passkey && (
          <p style={{ margin: "4px 0 0", fontSize: 15, lineHeight: 1.45, color: MUTED }}>
            Clear its data and the account is gone.
          </p>
        )}
        <button
          onClick={() => {
            haptic.light();
            onClose();
          }}
          style={{ ...button, marginTop: 14, background: BRAND, color: "#fff" }}
        >
          Start playing
        </button>
        <a
          href={`https://stellar.expert/explorer/testnet/${tx ? "tx/" + tx : "account/" + address}`}
          target="_blank"
          rel="noreferrer"
          style={{ ...button, marginTop: 10, background: CARD2, color: TEXT }}
        >
          {tx ? "See transaction" : "See it on Stellar"}
        </a>
      </div>
    </Sheet>
  );
}
