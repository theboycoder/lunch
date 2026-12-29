import { CARD2, DIM } from "../../constants/theme";

/** The X on every pop-up and drawer. */
export default function CloseBtn({ onClose, label = "Close", style }) {
  return (
    <button
      className="nav-item"
      onClick={onClose}
      aria-label={label}
      style={{
        width: 40,
        height: 40,
        padding: 0,
        border: "none",
        borderRadius: "50%",
        background: CARD2,
        color: DIM,
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        cursor: "pointer",
        ...style,
      }}
    >
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </button>
  );
}
