// Small charts for the banner's metric strip, in the KPI tile sparkline style (components/ui/Sparkline.tsx): primary colour,
// a soft fill and a highlighted latest point. Each one returns null with fewer than two points, so it never draws a fake shape.
import { componentColor } from "@/theme/tokens";
import type { Component } from "@/types/common.type";

const W = 150;
const H = 64;

/** Columns, oldest first, with the latest one in full colour and the rest faded. */
export function MiniBars({ values, label }: { values: number[]; label: string }) {
  const vals = values.filter((v) => Number.isFinite(v));
  if (vals.length < 2) return null;
  const max = Math.max(...vals, 0) || 1;
  const gap = 6;
  const bw = (W - gap * (vals.length - 1)) / vals.length;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block shrink-0">
      {vals.map((v, i) => {
        const h = Math.max(3, (v / max) * (H - 6));
        const last = i === vals.length - 1;
        return (
          <rect
            key={i}
            x={i * (bw + gap)}
            y={H - h}
            width={bw}
            height={h}
            rx={Math.min(4, bw / 2)}
            fill="var(--color-primary)"
            fillOpacity={last ? 1 : 0.28}
          />
        );
      })}
    </svg>
  );
}

/** Ring of the own-time causes, largest first, with the biggest one in its legend colour and the rest muted. */
export function MiniDonut({ parts, label }: { parts: { component: Component; days: number }[]; label: string }) {
  const slices = parts.filter((p) => p.days > 0).sort((a, b) => b.days - a.days);
  if (slices.length < 1) return null;
  const total = slices.reduce((s, p) => s + p.days, 0);
  const r = 24;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg width={H} height={H} viewBox={`0 0 ${H} ${H}`} role="img" aria-label={label} className="block shrink-0 -rotate-90">
      <circle cx={H / 2} cy={H / 2} r={r} fill="none" stroke="var(--color-track)" strokeWidth={9} />
      {slices.map((p, i) => {
        const len = (p.days / total) * c;
        const el = (
          <circle
            key={p.component}
            cx={H / 2}
            cy={H / 2}
            r={r}
            fill="none"
            stroke={componentColor[p.component]}
            strokeOpacity={i === 0 ? 1 : 0.35}
            strokeWidth={9}
            strokeDasharray={`${Math.max(0, len - 2)} ${c}`}
            strokeDashoffset={-offset}
            strokeLinecap="round"
          />
        );
        offset += len;
        return el;
      })}
    </svg>
  );
}

export const ICON_W = W;
export const ICON_H = H;
