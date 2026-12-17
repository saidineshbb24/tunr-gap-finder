import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { componentColor } from "@/theme/tokens";
import type { Component } from "@/types/common.type";
import type { Insight } from "@/types/property.type";
import { COMPONENT_LABEL } from "@/utils/format";

const SIZE = 220;
const STROKE = 28;
const R = (SIZE - STROKE) / 2;
const MID = SIZE / 2;

type Slice = { component: Component; days: number };

/** Point on the ring at a fraction of the way round, from 12 o'clock clockwise. */
function at(fraction: number): string {
  const a = fraction * 2 * Math.PI - Math.PI / 2;
  return `${MID + R * Math.cos(a)} ${MID + R * Math.sin(a)}`;
}

/**
 * One open arc per slice. Dashed circles are closed paths, and where the last dash meets the start
 * the browser draws a join across the seam, which shows as a notch at 12 o'clock.
 */
function arcPath(from: number, to: number): string {
  const large = to - from > 0.5 ? 1 : 0;
  return `M ${at(from)} A ${R} ${R} 0 ${large} 1 ${at(to)}`;
}

/** Donut of every own component. Starts at 12 o'clock and runs clockwise, largest first. */
function Donut({ slices, total, onPick }: { slices: Slice[]; total: number; onPick: (c: Component) => void }) {
  let start = 0;
  return (
    <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${Math.round(total)} days lost`}>
        <circle cx={MID} cy={MID} r={R} fill="none" stroke="currentColor" strokeWidth={STROKE} className="text-track" />
        {slices.map((s) => {
          const from = start;
          const to = from + s.days / total;
          start = to;
          const common = {
            fill: "none",
            stroke: componentColor[s.component],
            strokeWidth: STROKE,
            className: "cursor-pointer transition-opacity hover:opacity-80",
            onClick: () => onPick(s.component),
          };
          const title = <title>{`${COMPONENT_LABEL[s.component]}: ${Math.round(s.days)} d`}</title>;
          // A single slice is the whole ring; an arc cannot start and end at the same point.
          return slices.length === 1 ? (
            <circle key={s.component} cx={MID} cy={MID} r={R} {...common}>
              {title}
            </circle>
          ) : (
            <path key={s.component} d={arcPath(from, Math.min(to, 1))} {...common}>
              {title}
            </path>
          );
        })}
      </svg>
      <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[48px] font-semibold leading-[52px] tracking-[-1px] text-ink">{Math.round(total)}</span>
        <span className="text-[13px] text-muted">days lost</span>
      </span>
    </div>
  );
}

/**
 * Days lost by component (TRD 11.2): one rule everywhere, own components only, carried over excluded.
 * Every cause is shown, so all lost days are accounted for. The note is the first insight rule that fired (F25).
 */
export function WhereDaysGo({ items, insight, onPick }: { items: Slice[]; insight?: Insight; onPick: (c: Component) => void }) {
  const ranked = [...items].filter((i) => i.days > 0).sort((a, b) => b.days - a.days);
  const total = ranked.reduce((s, i) => s + i.days, 0);

  return (
    <Card glow className="flex w-full xl:w-[392px] shrink-0 flex-col gap-5 self-stretch px-6 py-[22px]">
      <CardHeader title="Where the days go" subtitle="Own days lost in range" />
      {ranked.length === 0 ? (
        <EmptyState text="No days lost in this range" />
      ) : (
        <>
          <div className="flex flex-1 items-center justify-center">
            <Donut slices={ranked} total={total} onPick={onPick} />
          </div>
          {/* One KPI per cause, in equal columns under the chart. */}
          <ul className="grid gap-2" style={{ gridTemplateColumns: `repeat(${ranked.length}, minmax(0, 1fr))` }}>
            {ranked.map((r) => (
              <li key={r.component}>
                <button
                  type="button"
                  onClick={() => onPick(r.component)}
                  className="flex h-full w-full cursor-pointer flex-col items-center gap-1 rounded-2xl bg-well px-2 py-3 text-center hover:bg-track"
                >
                  <span className="flex max-w-full items-center gap-1.5">
                    <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: componentColor[r.component] }} />
                    <span className="truncate text-xs text-ink-3">{COMPONENT_LABEL[r.component]}</span>
                  </span>
                  <span className="text-xl font-semibold leading-6 text-ink">{Math.round(r.days)} d</span>
                  <span className="text-[11px] text-subtle">{Math.round((r.days / total) * 100)}% of days lost</span>
                </button>
              </li>
            ))}
          </ul>
          {insight && <p className="rounded-2xl border border-line bg-well px-4 py-3 text-[13px] leading-5 text-ink-2">{insight.text}</p>}
        </>
      )}
    </Card>
  );
}
