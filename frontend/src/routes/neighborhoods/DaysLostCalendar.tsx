import { Table, Tooltip } from "antd";
import dayjs from "dayjs";
import { useMemo, useState } from "react";
import { cx } from "@/components/ui/cx";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { EmptyState } from "@/components/ui/States";
import type { DaysLostCalendar as Calendar } from "@/types/neighborhood.type";
import { formatDay } from "@/utils/format";
import { tablePagination } from "@/components/ui/pagination";

/** One sequential blue ramp (TRD 11.3): light = few days, dark = many. Index 0 is "no days lost". */
// CSS variables (index.css) so the dark theme can re-tint the ramp. Light: #f3f5f8, #dbeafe, #bfdbfe, #93c5fd, #60a5fa, #3b82f6, #2563eb.
const RAMP = ["var(--ramp-0)", "var(--ramp-1)", "var(--ramp-2)", "var(--ramp-3)", "var(--ramp-4)", "var(--ramp-5)", "var(--ramp-6)"] as const;

function bucket(v: number, max: number): number {
  if (!(v > 0) || !(max > 0)) return 0;
  return Math.min(RAMP.length - 1, Math.max(1, Math.ceil((v / max) * (RAMP.length - 1))));
}

const dayWord = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

type View = "chart" | "table";

export function DaysLostCalendar({ calendar, focus, onFocus }: { calendar: Calendar; focus: string | undefined; onFocus: (name: string) => void }) {
  const [view, setView] = useState<View>("chart");
  const { weeks, rows } = calendar;

  const peak = useMemo(() => {
    let best: { name: string; week: string; days: number } | null = null;
    for (const r of rows) {
      for (let i = 0; i < weeks.length; i++) {
        const d = r.days[i] ?? 0;
        if (d > (best?.days ?? 0)) best = { name: r.name, week: weeks[i], days: d };
      }
    }
    return best;
  }, [rows, weeks]);
  const max = peak?.days ?? 0;
  const labelEvery = Math.max(1, Math.ceil(weeks.length / 7));
  const cols = `100px repeat(${weeks.length}, minmax(0, 1fr))`;

  return (
    <section className="glow flex w-full flex-col gap-4 rounded-3xl bg-surface px-6 py-[22px] shadow-card">
      <div className="flex w-full items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <h2 className="text-lg font-semibold text-ink">Days-lost calendar</h2>
          <p className="text-[13px] text-muted">Own days lost per neighborhood per week of move-out</p>
        </div>
        <SegmentedTabs<View>
          ariaLabel="View as chart or table"
          options={[
            { key: "chart", label: "Chart" },
            { key: "table", label: "Table" },
          ]}
          value={view}
          onChange={setView}
        />
      </div>

      {weeks.length === 0 || rows.length === 0 ? (
        <EmptyState text="No days lost in this range." />
      ) : view === "chart" ? (
        <>
          <div className="grid w-full gap-1.5" style={{ gridTemplateColumns: cols }} role="grid" aria-label="Days lost per neighborhood per week">
            {rows.map((r) => (
              <div key={r.name} role="row" className="contents">
                <span role="rowheader" className={cx("self-center truncate text-xs", r.name === focus ? "font-semibold text-ink" : "font-medium text-muted")}>
                  {r.name}
                </span>
                {weeks.map((w, i) => {
                  const v = r.days[i] ?? 0;
                  const isPeak = peak != null && peak.name === r.name && peak.week === w;
                  return (
                    <Tooltip key={w} title={`${r.name} · week of ${formatDay(w)}: ${dayWord(v)} lost`}>
                      <button
                        type="button"
                        role="gridcell"
                        aria-label={`${r.name}, week of ${formatDay(w)}, ${dayWord(v)} lost`}
                        onClick={() => onFocus(r.name)}
                        className={cx("h-[30px] min-w-0 cursor-pointer rounded-lg transition hover:brightness-95", isPeak && "border-2 border-ink")}
                        style={{ background: RAMP[bucket(v, max)] }}
                      />
                    </Tooltip>
                  );
                })}
              </div>
            ))}
            <span />
            {weeks.map((w, i) =>
              i % labelEvery === 0 ? (
                <span key={w} className="truncate text-[11px] text-subtle" style={{ gridColumn: `span ${Math.min(labelEvery, weeks.length - i)}` }}>
                  {dayjs(w).isValid() ? dayjs(w).format("D MMM") : "-"}
                </span>
              ) : null,
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-subtle">
            <span>Fewer</span>
            {RAMP.map((c) => (
              <span key={c} className="h-2.5 w-4 rounded-[3px]" style={{ background: c }} aria-hidden />
            ))}
            <span>
              More days lost
              {peak && ` · outlined: ${peak.name}, week of ${formatDay(peak.week)}, ${dayWord(peak.days)}`}
            </span>
          </div>
        </>
      ) : (
        <Table
          size="small"
          pagination={tablePagination()}
          scroll={{ x: "max-content" }}
          rowKey="name"
          dataSource={rows.map((r) => ({ name: r.name, days: r.days, total: r.days.reduce((s, d) => s + (d || 0), 0) }))}
          columns={[
            { title: "Neighborhood", dataIndex: "name", fixed: "left", render: (v: string) => <span className="font-medium text-ink">{v}</span> },
            ...weeks.map((w, i) => ({
              title: formatDay(w),
              key: w,
              align: "right" as const,
              render: (_: unknown, r: { days: number[] }) => r.days[i] ?? 0,
            })),
            { title: "Total", dataIndex: "total", align: "right" as const, render: (v: number) => <span className="font-semibold text-ink">{v}</span> },
          ]}
        />
      )}
    </section>
  );
}
