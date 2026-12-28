import { useLayoutEffect, useRef } from "react";

/** Something whose words change in place, like a line that sometimes needs two: its height glides instead of snapping. */
export default function Fit({ children }) {
  const box = useRef(null),
    inner = useRef(null);
  useLayoutEffect(() => {
    const o = new ResizeObserver(() => {
      box.current.style.height = inner.current.offsetHeight + "px";
    });
    o.observe(inner.current);
    return () => o.disconnect();
  }, []);
  return (
    <div ref={box} style={{ overflow: "clip", transition: "height .42s cubic-bezier(.32,.72,0,1)" }}>
      <div ref={inner}>{children}</div>
    </div>
  );
}
