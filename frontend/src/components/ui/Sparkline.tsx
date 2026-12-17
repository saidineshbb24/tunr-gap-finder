import { useId } from "react";

/**
 * Small trend line for a KPI tile: soft area, line, and a dot on the latest point.
 * Gaps (null) are skipped. Renders nothing with fewer than two points, so a tile never shows a fake flat line.
 */
export function Sparkline({ values, width = 112, height = 44, label }: { values: (number | null)[]; width?: number; height?: number; label: string }) {
  const gradId = useId();
  const pts = values.map((v, i) => (v == null || !Number.isFinite(v) ? null : { i, v })).filter((p): p is { i: number; v: number } => p != null);
  if (pts.length < 2) return null;

  const pad = 4; // room for the end dot and stroke
  const min = Math.min(...pts.map((p) => p.v));
  const max = Math.max(...pts.map((p) => p.v));
  const span = max - min || 1;
  const x = (i: number) => pad + (i / Math.max(1, values.length - 1)) * (width - pad * 2);
  const y = (v: number) => (max === min ? height / 2 : pad + (1 - (v - min) / span) * (height - pad * 2));

  const line = pts.map((p, k) => `${k === 0 ? "M" : "L"}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const first = pts[0];
  const last = pts[pts.length - 1];
  const area = `${line} L${x(last.i).toFixed(1)},${height} L${x(first.i).toFixed(1)},${height} Z`;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="block shrink-0 overflow-visible">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.18} />
          <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradId})`} />
      <path d={line} fill="none" stroke="var(--color-primary)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(last.i)} cy={y(last.v)} r={3.5} fill="white" stroke="var(--color-primary)" strokeWidth={2} />
    </svg>
  );
}
