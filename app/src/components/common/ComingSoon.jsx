import { CARD, BORDER, TEXT, MUTED, BRAND, BRAND_TINT, SF } from "../../constants/theme";

/** A page that isn't ready yet: what it will be, and the way back to the rounds. */
export default function ComingSoon({ title, line, mobile, onPlay }) {
  return (
    <div style={{ fontFamily: SF, maxWidth: 560, margin: "0 auto", padding: mobile ? "56px 16px" : "96px 28px" }}>
      <section
        style={{
          background: CARD,
          border: "1px solid " + BORDER,
          borderRadius: 28,
          padding: mobile ? "36px 22px" : "48px 40px",
          textAlign: "center",
          boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
        }}
      >
        <span
          style={{
            padding: "5px 12px",
            borderRadius: 999,
            background: BRAND_TINT,
            color: BRAND,
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          Coming soon
        </span>
        <h1
          style={{
            fontSize: mobile ? 28 : 34,
            fontWeight: 700,
            color: TEXT,
            letterSpacing: "-0.03em",
            margin: "18px 0 8px",
          }}
        >
          {title}
        </h1>
        <p style={{ fontSize: 15, color: MUTED, lineHeight: 1.5 }}>{line}</p>
        <button
          className="nav-item"
          onClick={onPlay}
          style={{
            marginTop: 26,
            padding: "14px 26px",
            borderRadius: 999,
            border: "none",
            background: BRAND,
            color: "#fff",
            fontFamily: SF,
            fontSize: 15,
            fontWeight: 650,
          }}
        >
          Play a BTC round
        </button>
      </section>
    </div>
  );
}
