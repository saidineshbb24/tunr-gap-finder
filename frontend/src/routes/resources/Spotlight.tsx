import { Link } from "react-router-dom";
import arrowUpRight from "@/assets/resources/arrow-up-right-blue.svg";
import warningFill from "@/assets/resources/warning-fill.svg";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/IconCircle";
import { cx } from "@/components/ui/cx";
import type { ResourceScore } from "@/types/resource.type";
import { formatPct, initials } from "@/utils/format";
import { flags, formatDays, ownDaysPerJob, startLagRatio, TYPE_ROLE } from "./scoring";

/** One of the two resources with the longest start lag: dot-on-track chart against the step median, three stats. */
export function Spotlight({ r, index, turnsHref }: { r: ResourceScore; index: number; turnsHref: string }) {
  const ratio = startLagRatio(r);
  const own = ownDaysPerJob(r);
  const sentence = [ratio != null ? `${ratio.toFixed(1)}x the step median.` : null, r.note].filter(Boolean).join(" ");
  return (
    <Card glow className="flex min-w-0 flex-col gap-5 px-6 py-[22px]">
      <div className="flex items-center gap-3.5">
        <span
          className={cx("flex size-[52px] shrink-0 items-center justify-center rounded-full text-lg font-semibold text-white", index === 0 ? "bg-icon-gradient" : "bg-solid")}
          aria-hidden
        >
          {initials(r.resource_name)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <h3 className="truncate text-xl font-semibold text-ink">{r.resource_name}</h3>
          <p className="truncate text-[13px] text-muted">
            {TYPE_ROLE[r.resource_type]} · {r.step}
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-late-bg py-1.5 pl-2.5 pr-3 text-xs font-semibold text-late">
          <Icon src={warningFill} size={14} />
          Slowest on {r.step}
        </span>
      </div>

      <LagTrack name={r.resource_name.split(" ")[0]} value={r.p50_assign_to_start} median={r.step_p50_assign_to_start ?? null} />

      <div className="flex gap-3">
        <Stat label="Jobs" value={String(r.jobs)} />
        <Stat label="On time" value={formatPct(r.on_time_pct)} marked={flags.onTime(r)} />
        <Stat label="Own days lost per job" value={formatDays(own)} marked={flags.ownDays(r)} />
      </div>

      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 text-[13px] leading-[18px] text-ink-2">{sentence}</p>
        <Link
          to={turnsHref}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary-200 py-[7px] pl-3.5 pr-3 text-xs font-semibold text-primary hover:bg-primary-100/40"
        >
          View turns
          <Icon src={arrowUpRight} size={13} />
        </Link>
      </div>
    </Card>
  );
}

function Stat({ label, value, marked }: { label: string; value: string; marked?: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1 rounded-2xl bg-well px-3.5 py-3">
      <p className="truncate text-xs text-muted">{label}</p>
      <p className={cx("text-xl font-semibold", marked ? "text-late" : "text-ink")}>{value}</p>
    </div>
  );
}

/** Assignment to start: the step median and this resource as dots on one track, the excess shaded between them. */
function LagTrack({ name, value, median }: { name: string; value: number | null; median: number | null }) {
  const max = Math.max(4, Math.ceil(Math.max(value ?? 0, median ?? 0)));
  const pct = (v: number) => `${(Math.min(Math.max(v, 0), max) / max) * 100}%`;
  const ticks = Array.from({ length: max + 1 }, (_, i) => i);
  const over = value != null && median != null && value > median;
  return (
    <div className="flex flex-col gap-2.5">
      <p className="flex items-baseline gap-2">
        <span className="text-[13px] font-medium text-ink-2">Assignment to start</span>
        <span className="text-xs text-subtle">median days</span>
      </p>
      <div
        className="relative h-16"
        role="img"
        aria-label={`Assignment to start: ${name} ${value == null ? "no data" : `${value.toFixed(1)} days`}, step median ${median == null ? "no data" : `${median.toFixed(1)} days`}`}
      >
        <div className="absolute inset-x-0 top-[26px] h-2.5 rounded-[5px] bg-[#f1f4f8] dark:bg-track" />
        {over && (
          <div
            className="absolute top-[26px] h-2.5 rounded-[5px] bg-linear-to-r from-[#fecaca] to-[#ef4444d9]"
            style={{ left: pct(median), width: `calc(${pct(value)} - ${pct(median)})` }}
          />
        )}
        {median != null && (
          <>
            <Dot left={pct(median)} className="bg-subtle" />
            <span className="absolute top-[46px] -translate-x-1/2 whitespace-nowrap text-xs font-semibold text-muted" style={{ left: pct(median) }}>
              Step median {median.toFixed(1)} d
            </span>
          </>
        )}
        {value != null && (
          <>
            <Dot left={pct(value)} className={over ? "bg-late" : "bg-primary"} />
            <span className={cx("absolute top-0 -translate-x-1/2 whitespace-nowrap text-xs font-semibold", over ? "text-late" : "text-ink-2")} style={{ left: pct(value) }}>
              {name} {value.toFixed(1)} d
            </span>
          </>
        )}
      </div>
      <div className="flex justify-between text-[11px] text-subtle" aria-hidden>
        {ticks.map((t) => (
          <span key={t}>{t} d</span>
        ))}
      </div>
    </div>
  );
}

function Dot({ left, className }: { left: string; className: string }) {
  return (
    <span
      className={cx("absolute top-[22px] size-[18px] -translate-x-1/2 rounded-full border-[3px] border-surface shadow-[0_2px_6px_0_#0f172933]", className)}
      style={{ left }}
    />
  );
}
