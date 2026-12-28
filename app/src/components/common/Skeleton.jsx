/** Shimmer placeholder block — pass w/h as numbers (px) or strings ("100%") */
export default function Skeleton({ w = "100%", h = 16, r = 6, style = {} }) {
  return (
    <div
      className="skel"
      style={{
        width: typeof w === "number" ? w : w,
        height: typeof h === "number" ? h : h,
        borderRadius: r,
        flexShrink: 0,
        ...style,
      }}
    />
  );
}
