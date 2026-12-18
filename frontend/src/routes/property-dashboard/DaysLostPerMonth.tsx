import dayjs from "dayjs";
import { useLayoutEffect, useRef, useState } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { EmptyState } from "@/components/ui/States";
import type { PropertySummary } from "@/types/property.type";
import { COMPONENT_LABEL } from "@/utils/format";

type Month = NonNullable<PropertySummary["days_lost_by_month"]>[number];

const AXIS_W = 44;
const MIN_H = 276; // chart height at its smallest
const LABEL_H = 26; // room under the bars for month labels
const TRACK_TOP = 6;

/** Height of the chart box, so the bars grow to fill whatever the row gives the card. */
function useHeight(min: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(min);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setH(Math.max(min, Math.round(e.contentRect.height))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [min]);
  return [ref, h] as const;
}

/**
 * Monthly bars on a recessive grid; the hovered (or largest) month is highlighted with its tooltip.
 * Shows the calendar months the move-out range touches, so it follows the range picker like every other widget.
 */
export function DaysLostPerMonth({ months, rangeLabel }: { months: Month[]; rangeLabel: string }) {
  const peak = months.reduce((best, m, i) => (m.days > months[best].days ? i : best), 0);
  const [active, setActive] = useState<number | null>(null);
  const selected = active ?? peak;
  const max = Math.max(40, Math.ceil(Math.max(0, ...months.map((m) => m.days)) / 10) * 10);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f));
  const [boxRef, boxH] = useHeight(MIN_H);
  const base = boxH - LABEL_H; // y of the bar baseline

  return (
    <Card glow className="flex min-w-px flex-1 flex-col gap-5 px-6 py-[22px]">
      <CardHeader
        title="Days lost per month"
        subtitle="Own days on the critical path, all steps"
        right={
          // Information, not a control: the range is set by the filter row above, so no pill or chevron here.
          <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-muted" title="Set by the move-out range in the filters above">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="3" y="4.5" width="18" height="16" rx="3" />
              <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
            </svg>
            {rangeLabel}
          </span>
        }
      />
      {months.every((m) => m.days <= 0) ? (
        <EmptyState text="No days lost in the last 6 months" />
      ) : (
        <div ref={boxRef} className="relative min-h-[276px] w-full flex-1" onMouseLeave={() => setActive(null)}>
          {ticks.map((t) => {
            const y = base - (t / max) * base;
            return (
              <div key={t} className="absolute inset-x-0" style={{ top: y }}>
                <span className="absolute left-0 -translate-y-1/2 text-xs text-subtle">{t}d</span>
                <div className="absolute right-0 border-t border-dashed border-line" style={{ left: AXIS_W }} />
              </div>
            );
          })}
          <div className="absolute inset-y-0 right-0 flex justify-around" style={{ left: AXIS_W }}>
            {months.map((m, i) => {
              const h = (m.days / max) * base;
              const isSel = i === selected;
              return (
                <button
                  key={m.month}
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  aria-label={`${dayjs(m.month).format("MMMM YYYY")}: ${Math.round(m.days)} days lost, ${m.late} needing attention`}
                  className="relative flex h-full w-[16%] max-w-[78px] cursor-pointer flex-col items-center"
                >
                  <div className="absolute w-full rounded-2xl bg-well" style={{ top: TRACK_TOP, height: base - TRACK_TOP }} />
                  <div
                    className={cx("absolute w-full rounded-[14px] transition-colors", isSel ? "bg-primary" : "bg-[#e6e9ee] hover:bg-primary-200 dark:bg-[#262a38]")}
                    style={{ top: base - h, height: h }}
                  />
                  {isSel && <span className="absolute size-3 rounded-full border-2 border-surface bg-[#7c3aed]" style={{ top: base - h - 6 }} />}
                  <span className="absolute text-[13px] font-medium text-ink-2" style={{ top: base + 8 }}>{dayjs(m.month).format("MMM")}</span>
                </button>
              );
            })}
          </div>
          <MonthTooltip m={months[selected]} index={selected} count={months.length} max={max} base={base} />
        </div>
      )}
      {/* Narrow screens: the bars are too thin for a tooltip beside them, so the picked month shows below the chart. */}
      {months.some((m) => m.days > 0) && months[selected] && <MonthDetails m={months[selected]} className="flex flex-wrap gap-x-5 gap-y-1 rounded-2xl bg-well px-4 py-3 sm:hidden" />}
    </Card>
  );
}

function MonthTooltip({ m, index, count, max, base }: { m: Month; index: number; count: number; max: number; base: number }) {
  // Bar centre as a share of the plot; the tooltip sits beside the bar, on the side with more room.
  const center = `calc(${AXIS_W}px + (100% - ${AXIS_W}px) * ${(index + 0.5) / count})`;
  const leftSide = index >= count / 2;
  const top = Math.max(0, base - (m.days / max) * base - 20);
  return (
    <div
      className="pointer-events-none absolute z-10 hidden flex-col gap-2 whitespace-nowrap rounded-2xl sm:flex border border-line-soft bg-surface px-4 py-3.5 shadow-pop"
      style={{ left: center, top, transform: leftSide ? "translateX(calc(-100% - 46px))" : "translateX(46px)" }}
    >
      <MonthRows m={m} />
    </div>
  );
}

function MonthDetails({ m, className }: { m: Month; className: string }) {
  return (
    <div className={className}>
      <MonthRows m={m} />
    </div>
  );
}

function MonthRows({ m }: { m: Month }) {
  return (
    <>
      <p className="w-full text-sm font-semibold text-ink">{dayjs(m.month).format("MMMM YYYY")}</p>
      <Row dot="bg-primary" label="Days lost" value={`${Math.round(m.days)} d`} />
      <Row dot="bg-[#7c3aed]" label="Needs attention" value={String(m.late)} />
      <Row dot="bg-subtle" label="Top component" value={m.top_component ? COMPONENT_LABEL[m.top_component] : "None"} />
    </>
  );
}

function Row({ dot, label, value }: { dot: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 text-[13px]">
      <span className={cx("size-2 rounded-full", dot)} />
      <span className="text-muted sm:w-[104px]">{label}</span>
      <span className="font-semibold text-ink">{value}</span>
    </div>
  );
}
