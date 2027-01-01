import { GREEN, RED, TEXT } from "../../constants/theme";
import { money } from "../social/CallRow";

/** Whether there's enough liquidity for what you're about to do, like a phone's signal: bars and a word. At the most it takes it says what that is.
 *  d: { level, max }, level being 3 good, 2 OK, 1 low and 0 the most. */
export default function Signal({ d }) {
  const [says, ink] = d.level
    ? [
        ["Low", RED],
        ["OK", TEXT],
        ["Good", GREEN],
      ][d.level - 1]
    : [d.max < 1 ? "None" : `Max ${money(Math.floor(d.max)).replace(".00", "")}`, RED];
  return (
    <b style={{ fontWeight: 650, color: ink }}>
      <svg
        width="15"
        height="12"
        viewBox="0 0 15 12"
        aria-hidden="true"
        style={{ display: "inline-block", verticalAlign: "-1px", marginRight: 5 }}
      >
        {[5, 8.5, 12].map((h, i) => (
          <rect
            key={h}
            x={i * 5.5}
            y={12 - h}
            width="4"
            height={h}
            rx="1.2"
            fill={i < Math.max(1, d.level) ? ink : "#dcdce1"}
          />
        ))}
      </svg>
      {says}
    </b>
  );
}
