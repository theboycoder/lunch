import { USDC_LOGO } from "../../constants/config";

/** Anything that's waiting, anywhere. Something you asked for turns a ring beside the step it's on. `dots`: it goes on by itself (a result, an agent thinking), so three dots take turns after it. A new step slides in; a countdown just counts. */
export default function Busy({ children, dots }) {
  return (
    <span
      role="status"
      style={{
        verticalAlign: "top" /* on its baseline it sat 2px high in a button */,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 9,
        whiteSpace: "nowrap",
      }}
    >
      {!dots && <Ring />}
      {children && (
        <span key={String(children).replace(/\d+/g, "")} className="step">
          {children}
        </span>
      )}
      {dots && <Dots />}
    </span>
  );
}

/** As big as the words beside it. Not called "ring": Tailwind has one of those and draws a box round it. */
export const Ring = () => (
  <svg className="waiting" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="12" r="10" strokeDasharray="17 46" />
  </svg>
);

/** Three dots taking turns: something is still going on by itself. */
export const Dots = ({ color }) => (
  <span className="dots" aria-hidden="true" style={{ color }}>
    <i />
    <i />
    <i />
  </span>
);

export const Usdc = ({ size = 18 }) => (
  <img
    src={USDC_LOGO}
    alt=""
    width={size}
    height={size}
    style={{ width: size, height: size, flexShrink: 0, display: "inline-block", verticalAlign: "-0.18em" }}
  />
);
