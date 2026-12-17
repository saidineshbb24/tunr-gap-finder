import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { componentColor } from "@/theme/tokens";
import type { Component } from "@/types/common.type";
import type { Insight } from "@/types/property.type";
import { COMPONENT_LABEL } from "@/utils/format";

const SIZE = 220;
const STROKE = 28;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

type Slice = { component: Component; days: number };

/** Donut of every own component. Starts at 12 o'clock and runs clockwise, largest first. */
function Donut({ slices, total, onPick }: { slices: Slice[]; total: number; onPick: (c: Component) => void }) {
  let offset = 0;
  return (
    <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${Math.round(total)} days lost`} className="-rotate-90">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="currentColor" strokeWidth={STROKE} className="text-track" />
        {slices.map((s) => {
          const len = (s.days / total) * C;
          const dash = (
            <circle
              key={s.component}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke={componentColor[s.component]}
              strokeWidth={STROKE}
              strokeDasharray={`${len} ${C - len}`}
              strokeDashoffset={-offset}
              className="cursor-pointer transition-opacity hover:opacity-80"
              onClick={() => onPick(s.component)}
            >
              <title>{`${COMPONENT_LABEL[s.component]}: ${Math.round(s.days)} d`}</title>
            </circle>
          );
          offset += len;
          return dash;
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
    <Card className="flex w-full xl:w-[392px] shrink-0 flex-col gap-5 self-stretch px-6 py-[22px]">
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
