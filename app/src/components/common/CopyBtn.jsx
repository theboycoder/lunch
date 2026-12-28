import { useEffect, useRef, useState } from "react";
import { DIM, SF } from "../../constants/theme";
import { haptic } from "../../utils";
import { toast } from "./Toast";

/** Copies `text`. The two sheets shrink away and a tick draws itself in their place, then it turns back. With a `label` the word rolls to
 *  `done` at the same time, and the button keeps its width. Every copy button in the app is this one. */
export default function CopyBtn({ text, label, done = "Copied", size = 17, onCopied, style }) {
  const [on, setOn] = useState(false),
    timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async e => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return toast("Your browser blocked copying. Select the text instead");
    }
    haptic.light();
    setOn(true);
    onCopied?.();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOn(false), 1_700);
  };
  const line = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeLinecap: "round",
    strokeLinejoin: "round",
  };
  return (
    <button
      type="button"
      className="cp"
      data-on={on}
      onClick={copy}
      aria-label={label ? undefined : "Copy"}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minWidth: label ? undefined : 36,
        minHeight: 36,
        padding: 0,
        border: "none",
        background: "none",
        color: DIM,
        fontFamily: SF,
        cursor: "pointer",
        ...style,
      }}
    >
      <span className="cp-i" aria-hidden="true">
        <svg {...line} className="cp-a" strokeWidth="2.1">
          <rect x="9" y="9" width="12" height="12" rx="3" />
          <path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5" />
        </svg>
        <svg {...line} className="cp-b" strokeWidth="3">
          <path pathLength="1" d="M4.5 12.8l4.9 4.9L19.5 7.3" />
        </svg>
      </span>
      {label && (
        <span className="cp-w">
          <span>{label}</span>
          <span aria-live="polite">{on || !label ? done : <span aria-hidden="true">{done}</span>}</span>
        </span>
      )}
    </button>
  );
}
