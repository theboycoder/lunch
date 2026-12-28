import { BRAND } from "../../constants/theme";

const INKS = {
  good: ["#a6f4c0", "#5fbf83", BRAND],
  bad: ["#ffd3cd", "#e58f84", "#8a1c12"],
  flat: ["#d5e2da", "#a9bdb0", BRAND],
};
/** A number on a small tag: what something made. Goes on brand green. kind: good, bad or flat. big: a clock, raised like the tag on a sticker. */
export default function Tag({ kind = "good", big, className, children }) {
  const [face, low, ink] = INKS[kind];
  return (
    <span
      className={className}
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: big ? "5px 13px" : "3px 10px",
        borderRadius: 11,
        background: face,
        boxShadow: big ? `0 4px 0 ${low}` : "none",
        color: ink,
        fontSize: big ? 16.5 : 15,
        fontWeight: 800,
        letterSpacing: "-0.01em",
        whiteSpace: "nowrap",
        transition: "background .3s, box-shadow .3s, color .3s",
      }}
    >
      {children}
    </span>
  );
}
/** good, bad or flat, for an amount of money. */
export const kindOf = n => (n >= 0.005 ? "good" : n <= -0.005 ? "bad" : "flat");
