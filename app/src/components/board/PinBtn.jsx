import { BRAND, BRAND_TINT, CARD2, SF, TEXT } from "../../constants/theme";
import { keyOf, pin, useBoard } from "./pins";

export const Pin = ({ size = 18, on }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={on ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{ flexShrink: 0 }}
  >
    <path d="M9 3.5h6l-.8 6 3.3 3.2V15h-11v-2.3l3.3-3.2z" />
    <path d="M12 15v5.5" />
  </svg>
);
/** Puts something on your board, or takes it off. words: says so beside the pin, where there's room for it. */
export default function PinBtn({ k, id, words, style }) {
  const on = !!useBoard()?.pins.some(p => keyOf(p) === `${k}:${id}`);
  return (
    <button
      className="soft"
      aria-pressed={on}
      aria-label={on ? "Take it off your board" : "Put it on your board"}
      onClick={e => {
        e.stopPropagation();
        pin(k, id);
      }}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 7,
        minWidth: 40,
        minHeight: 40,
        padding: words ? "0 15px 0 12px" : 0,
        border: "none",
        borderRadius: 999,
        background: on ? BRAND_TINT : CARD2,
        color: on ? BRAND : TEXT,
        fontFamily: SF,
        fontSize: 14,
        fontWeight: 650,
        cursor: "pointer",
        flexShrink: 0,
        whiteSpace: "nowrap",
        transition: "background .2s, color .2s",
        ...style,
      }}
    >
      <Pin on={on} />
      {words && (on ? "Pinned" : "Pin")}
    </button>
  );
}
