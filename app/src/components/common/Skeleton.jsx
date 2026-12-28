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

/** Row of skeletons mimicking a table row */
export function SkeletonRow({ cols = 4, h = 14 }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "12px 16px" }}>
      {Array.from({ length: cols }, (_, i) => (
        <Skeleton key={i} w={i === 0 ? "45%" : "15%"} h={h} />
      ))}
    </div>
  );
}

/** Card-shaped skeleton */
export function SkeletonCard({ h = 120 }) {
  return <Skeleton w="100%" h={h} r={16} />;
}
