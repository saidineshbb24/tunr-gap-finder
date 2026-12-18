// One resource's own metrics, opened from a scorecard row (TRD 11.5). The engine computes every number; this only lays them out.
import { Drawer, Skeleton } from "antd";
import { Link } from "react-router-dom";
import { useResourceDetail } from "@/api/resource";
import { cx } from "@/components/ui/cx";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { StatusChip } from "@/components/ui/StatusChip";
import { RANGE_LABEL, useFilterSearch, useFilters } from "@/hooks/useFilters";
import type { ResourceDetail, ResourceTurn, WorkTypeRow } from "@/types/resource.type";
import { formatPct, formatSlip, initials } from "@/utils/format";
import { formatWork, TYPE_ROLE } from "./scoring";
import { TablePager, usePagedRows } from "@/components/ui/pagination";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function ResourcePanel({ resourceId, onClose }: { resourceId: string | null; onClose: () => void }) {
  const { filters } = useFilters();
  const { data, error, refetch } = useResourceDetail(filters, resourceId);
  const range = RANGE_LABEL[filters.range].current;

  return (
    <Drawer
      open={resourceId != null}
      onClose={onClose}
      width="min(760px, 100vw)"
      title={data ? <PanelTitle d={data} range={range} /> : "Resource"}
      styles={{ body: { padding: 20, background: "var(--color-canvas)" } }}
    >
      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : !data ? (
        <Skeleton active paragraph={{ rows: 12 }} />
      ) : data.metrics.turns === 0 && data.metrics.jobs_completed === 0 ? (
        <EmptyState text={`${data.resource.resource_name} did no work in this range and filter.`} />
      ) : (
        <PanelBody d={data} />
      )}
    </Drawer>
  );
}

function PanelTitle({ d, range }: { d: ResourceDetail; range: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-icon-gradient text-[15px] font-semibold text-white" aria-hidden>
        {initials(d.resource.resource_name)}
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-lg font-semibold text-ink">{d.resource.resource_name}</span>
        <span className="text-[13px] font-normal text-muted">
          {TYPE_ROLE[d.resource.resource_type]} · {range} by move-out
        </span>
      </div>
    </div>
  );
}

function PanelBody({ d }: { d: ResourceDetail }) {
  const m = d.metrics;
  const good = d.work_types.filter((w) => w.verdict === "specialised");
  const slow = d.work_types.filter((w) => w.verdict === "slower").sort((a, b) => b.diff_days - a.diff_days);
  const work = (v: number) => formatWork(v, d.working_day_hours);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label="Jobs completed" value={m.jobs_completed} note={`assigned on ${plural(m.turns, "turn")}`} />
        <Metric label="Completed on time" value={m.jobs_on_time} note={`${formatPct(m.on_time_pct)} of their jobs`} />
        <Metric label="Needs attention" value={m.late_turns} tone={m.late_turns ? "text-late" : undefined} note={m.late_turns ? `${m.late_turns_open} still open` : "none in this range"} />
        <Metric label="At-risk turns" value={m.at_risk_turns} tone={m.at_risk_turns ? "text-risk" : undefined} note={m.at_risk_turns ? "all still open" : "none right now"} />
      </div>
      {m.late_turns > 0 && (
        <p className="rounded-2xl bg-surface px-4 py-3 text-[13px] text-ink-2 shadow-card">
          {m.late_turns_root_step === 0
            ? `They worked on ${plural(m.late_turns, "turn that needed attention", "turns that needed attention")}, but their own step was never where the most days were lost.`
            : `Their own step lost the most days in ${m.late_turns_root_step} of these ${plural(m.late_turns, "turn that needed attention", "turns that needed attention")}.`}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Highlight title="Specialised in" tone="ok" rows={good} empty="No work type with 3 or more jobs is at or under its ideal time." text={(w) => `${work(w.p50_days)}, ideal ${work(w.ideal_days)}`} />
        <Highlight title="Usually takes longer on" tone="late" rows={slow} empty="No work type with 3 or more jobs runs well over its ideal time." text={(w) => `+${work(w.diff_days)} over ideal`} />
      </div>

      <Turns d={d} />
      <WorkTypes d={d} />
    </div>
  );
}

function Metric({ label, value, note, tone }: { label: string; value: number; note: string; tone?: string }) {
  return (
    <div className="glow flex min-w-0 flex-col gap-1 rounded-2xl bg-surface px-4 py-3.5 shadow-card">
      <p className="text-xs text-muted">{label}</p>
      <p className={cx("text-[26px] font-semibold leading-8", tone ?? "text-ink")}>{value}</p>
      <p className="text-xs text-muted">{note}</p>
    </div>
  );
}

function Highlight({ title, tone, rows, text, empty }: { title: string; tone: "ok" | "late"; rows: WorkTypeRow[]; text: (w: WorkTypeRow) => string; empty: string }) {
  return (
    <section className="glow flex flex-col gap-2.5 rounded-2xl bg-surface px-4 py-3.5 shadow-card">
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-[13px] text-muted">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((w) => (
            <li key={w.step} className="flex items-center justify-between gap-3">
              <span className={cx("rounded-full px-2.5 py-1 text-xs font-semibold", tone === "ok" ? "bg-ok-bg text-ok" : "bg-late-bg text-late")}>{w.step}</span>
              <span className="text-[13px] text-ink-2">{text(w)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Their usual time as a bar and the ideal time as a tick, on one shared scale. */
function WorkTypes({ d }: { d: ResourceDetail }) {
  const max = Math.max(...d.work_types.flatMap((w) => [w.p50_days, w.ideal_days]), 0);
  const pct = (v: number) => `${max > 0 ? (Math.max(v, 0) / max) * 100 : 0}%`;
  const work = (v: number) => formatWork(v, d.working_day_hours);
  const cell = "py-2.5 pr-3 text-[13px]";
  const { pageRows, ...pager } = usePagedRows(d.work_types);
  return (
    <section className="glow rounded-2xl bg-surface px-4 py-4 shadow-card">
      <h3 className="text-sm font-semibold text-ink">Time per work type</h3>
      <p className="pb-2 text-xs text-muted">
        Bar: their usual time. Line: the ideal time, which is what similar homes usually take. 1 working day is {d.working_day_hours} hours. On time also
        counts delays passed on by earlier steps, so it can be low even when the work itself is quick.
      </p>
      {d.work_types.length === 0 ? (
        <p className="py-3 text-[13px] text-muted">No finished jobs in this range yet.</p>
      ) : (
        <>
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-line text-xs text-muted">
              <th className="py-2 pr-3 font-medium">Work type</th>
              <th className="py-2 pr-3 font-medium">On time</th>
              <th className="hidden w-[34%] py-2 pr-3 font-medium sm:table-cell" aria-hidden />
              <th className="py-2 pr-3 text-right font-medium">Usual</th>
              <th className="py-2 text-right font-medium">Ideal</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((w) => (
              <tr key={w.step} className="border-b border-line-soft">
                <td className={cx(cell, "font-medium text-ink")}>
                  {w.step}
                  {w.verdict === "too_few_jobs" && <span className="block text-[11px] font-normal text-muted">Too few jobs to judge</span>}
                </td>
                <td className={cx(cell, "whitespace-nowrap text-ink-2")}>
                  {w.jobs_on_time} of {w.jobs}
                </td>
                <td className={cx(cell, "hidden sm:table-cell")} aria-hidden>
                  <div className="relative h-2.5 rounded-full bg-track">
                    <div className={cx("absolute inset-y-0 left-0 rounded-full", w.verdict === "slower" ? "bg-warning" : "bg-primary-300")} style={{ width: pct(w.p50_days) }} />
                    <div className="absolute -inset-y-1 w-0.5 rounded bg-ink" style={{ left: `min(${pct(w.ideal_days)}, calc(100% - 2px))` }} />
                  </div>
                </td>
                <td className={cx(cell, "whitespace-nowrap text-right font-semibold", w.verdict === "slower" ? "text-late" : "text-ink")}>
                  {w.verdict === "slower" && <span aria-hidden>▲ </span>}
                  {work(w.p50_days)}
                </td>
                <td className="whitespace-nowrap py-2.5 text-right text-[13px] text-ink-2">{work(w.ideal_days)}</td>
              </tr>
            ))}
            {d.overall && d.work_types.length > 1 && (
              <tr>
                <td className={cx(cell, "font-semibold text-ink")}>All work types</td>
                <td className={cx(cell, "whitespace-nowrap text-ink-2")}>
                  {d.metrics.jobs_on_time} of {d.metrics.jobs_completed}
                </td>
                <td className="hidden sm:table-cell" aria-hidden />
                <td className={cx(cell, "whitespace-nowrap text-right font-semibold text-ink")}>{work(d.overall.p50_days)}</td>
                <td className="whitespace-nowrap py-2.5 text-right text-[13px] font-semibold text-ink">{work(d.overall.ideal_days)}</td>
              </tr>
            )}
          </tbody>
        </table>
        <TablePager {...pager} />
        </>
      )}
    </section>
  );
}

function Turns({ d }: { d: ResourceDetail }) {
  const keep = useFilterSearch();
  if (d.turns.length === 0) return <p className="rounded-2xl bg-surface px-4 py-4 text-[13px] text-muted shadow-card">None of their turns need attention or are at risk.</p>;
  return (
    <section className="glow rounded-2xl bg-surface px-4 py-4 shadow-card">
      <h3 className="text-sm font-semibold text-ink">Needs attention and at-risk turns</h3>
      <p className="pb-2 text-xs text-muted">Open turns first. Click one to see where its days went.</p>
      <ul>
        {d.turns.map((t) => (
          <li key={t.turn_id} className="border-t border-line-soft">
            <Link to={`/turns/${encodeURIComponent(t.turn_id)}${keep}`} className="flex items-center gap-3 rounded-lg px-1 py-2.5 hover:bg-well">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-semibold text-ink">{t.unit_code}</span>
                <span className="truncate text-xs text-muted">{turnNote(t)}</span>
              </span>
              <span className="text-xs text-muted">{t.is_open ? "Open" : "Finished"}</span>
              <StatusChip status={t.status} />
              <span className="w-16 text-right text-[13px] font-semibold text-ink">{formatSlip(t.slip_days)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function turnNote(t: ResourceTurn): string {
  const did = `${t.neighborhood_name} · did ${t.resource_steps.join(", ")}`;
  if (!t.root_step) return did;
  return `${did} · most days lost on ${t.root_step}${t.root_step_is_theirs ? " (their step)" : ""}`;
}
