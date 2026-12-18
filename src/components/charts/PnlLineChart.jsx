import { useMemo, useCallback, useState } from "react";
import { TEXT, MUTED, GREEN, RED, BSOFT, SF } from '../../constants/theme';
import { fmtUSD } from '../../utils';
import { LineChart, Line } from './line-chart';
import { Grid } from './grid';
import { useChart } from './chart-context';

/* Lightweight tooltip – reads from chart context, renders inside SVG */
function PnlTooltip({ fmt = fmtUSD }) {
  const { tooltipData, innerWidth, innerHeight, lines } = useChart();
  if (!tooltipData) return null;

  const pnl = tooltipData.point.pnl;
  const color = pnl >= 0 ? GREEN : RED;
  const dotY = tooltipData.yPositions[lines[0]?.dataKey] ?? 0;

  // Position pill above dot, but flip below if near top
  const pillAbove = dotY > 28;
  const pillY = pillAbove ? dotY - 28 : dotY + 10;
  // Keep pill from going off left/right edges
  const pillX = Math.max(4, Math.min(tooltipData.x - 38, innerWidth - 76));

  return (
    <>
      {/* Vertical crosshair */}
      <line
        x1={tooltipData.x} y1={0}
        x2={tooltipData.x} y2={innerHeight}
        stroke={BSOFT} strokeWidth={1} strokeDasharray="3,3"
        style={{ pointerEvents: "none" }}
      />
      {/* Dot on line */}
      <circle
        cx={tooltipData.x} cy={dotY} r={4}
        fill={color} stroke="#fff" strokeWidth={2}
        style={{ pointerEvents: "none" }}
      />
      {/* Value label */}
      <foreignObject
        x={pillX} y={pillY}
        width={76} height={24}
        style={{ pointerEvents: "none", overflow: "visible" }}
      >
        <div style={{ display: "flex", justifyContent: "center" }}>
          <div style={{
            background: TEXT, color: "#fff",
            padding: "3px 10px", borderRadius: 8,
            fontSize: 11, fontWeight: 700, fontFamily: SF,
            whiteSpace: "nowrap",
          }}>
            {pnl >= 0 && fmt === fmtUSD ? "+" : ""}{fmt(pnl)}
          </div>
        </div>
      </foreignObject>
    </>
  );
}
PnlTooltip.displayName = "PnlTooltip";

export default function PnlLineChart({ closedPositions, period, fmt }) {
  const [dims, setDims] = useState({ width: 0, height: 0 });

  const measureRef = useCallback(node => {
    if (node) {
      setDims({ width: node.offsetWidth, height: node.offsetHeight });
    }
  }, []);

  const now = Date.now();
  const periodMs = { "1d": 86400000, "1w": 604800000, "1m": 2592000000, "all": Infinity };
  const sorted = [...closedPositions].reverse();
  const filtered = period === "all"
    ? sorted
    : sorted.filter(p => p.closedAt && (now - p.closedAt) <= periodMs[period]);

  const pts = useMemo(() => {
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    return filtered.reduce((acc, p, i) => {
      const prev = acc.length ? acc[acc.length - 1].pnl : 0;
      const date = new Date(base.getTime() + i * 3600000);
      acc.push({ date, pnl: +(prev + p.pnl).toFixed(4), won: p.won });
      return acc;
    }, []);
  }, [filtered]);

  if (pts.length < 2) {
    return (
      <div>
        <div style={{ width: "100%", height: 90, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width="100%" height="2" style={{ opacity: 0.3 }}>
            <line x1="0" y1="1" x2="100%" y2="1" stroke={BSOFT} strokeWidth="1.5" />
          </svg>
        </div>
        <div style={{ textAlign: "center", fontSize: 11, color: MUTED, marginTop: 6, fontFamily: SF }}>
          No {period === "all" ? "" : "recent "}trade history
        </div>
      </div>
    );
  }

  const lastPnl = pts[pts.length - 1].pnl;
  const color = lastPnl >= 0 ? GREEN : RED;
  const { width, height } = dims;

  return (
    <div ref={measureRef} style={{ width: "100%", height: 120 }}>
      {width > 0 && height > 0 && (
        <LineChart
          data={pts}
          xDataKey="date"
          width={width}
          height={height}
          margin={{ top: 6, right: 10, bottom: 6, left: 10 }}
          animationDuration={800}
        >
          <Grid horizontal stroke={BSOFT} strokeDasharray="3,3" numTicksRows={3} fadeHorizontal={false} />
          <Line dataKey="pnl" stroke={color} strokeWidth={2} fadeEdges={false} showHighlight={false} />
          <PnlTooltip fmt={fmt} />
        </LineChart>
      )}
    </div>
  );
}
