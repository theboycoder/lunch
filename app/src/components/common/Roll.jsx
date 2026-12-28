import { useState } from "react";

/** One digit. When it changes, the new one and the old one roll down a line together on one strip, so they never overlap. */
export function Digit({ ch }) {
  const [now, setNow] = useState({ ch, was: null });
  if (now.ch !== ch) setNow({ ch, was: now.ch });
  return (
    <span className="tick-slot">
      <span key={now.ch} className={now.was === null ? undefined : "tick"}>
        {now.ch}
        {now.was !== null && <span>{now.was}</span>}
      </span>
    </span>
  );
}

/** A number inside a button or a line, like 94%: only the digits that changed roll. */
export default function Roll({ text }) {
  const all = [...String(text)];
  return (
    <span
      role="img"
      aria-label={text}
      style={{ display: "inline-flex", lineHeight: 1.4, fontVariantNumeric: "tabular-nums" }}
    >
      {all.map((ch, i) =>
        /\d/.test(ch) ? <Digit key={all.length - i} ch={ch} /> : <span key={"c" + (all.length - i)}>{ch}</span>,
      )}
    </span>
  );
}
