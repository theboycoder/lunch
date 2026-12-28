import { BRAND, CARD3 } from "../../constants/theme";

/** The switch every on and off in the app uses. It goes inside the button that flips it. */
export default function Knob({ on }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: "block",
        width: 46,
        height: 28,
        flexShrink: 0,
        borderRadius: 14,
        background: on ? BRAND : CARD3,
        position: "relative",
        transition: "background .3s cubic-bezier(.32,.72,0,1)",
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 3,
          left: 3,
          width: 22,
          height: 22,
          borderRadius: 11,
          background: "#fff",
          boxShadow: "0 1px 3px rgba(0,0,0,.2)",
          transform: on ? "translateX(18px)" : "none",
          transition: "transform .3s cubic-bezier(.32,.72,0,1)",
        }}
      />
    </span>
  );
}
