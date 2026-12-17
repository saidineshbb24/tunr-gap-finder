import checkCircle from "@/assets/money/checkbox-circle.svg";
import { Icon, IconCircle } from "@/components/ui/IconCircle";
import type { MoneyResponse } from "@/types/money.type";

/**
 * How long a home stands empty: the turn (move-out to move-in ready, which we track) and the wait for the next
 * family (not tracked yet). Design extension; numbers come from the KPI report (D3).
 */
export function VacancyTimeline({ vacancy, propertyName }: { vacancy: NonNullable<MoneyResponse["vacancy"]>; propertyName: string }) {
  const turn = Math.max(0, vacancy.turn_days);
  const from = Math.max(turn, vacancy.next_move_in_from_day);
  const to = Math.max(from, vacancy.next_move_in_to_day);
  const wait = Math.max(0, Math.round((from + to) / 2 - turn));
  const share = turn + wait > 0 ? turn / (turn + wait) : 0;
  const headline = share >= 0.4 && share <= 0.6 ? "half" : `${Math.round(share * 100)}%`;

  return (
    <section className="flex min-w-0 flex-1 flex-col gap-5 self-stretch rounded-3xl bg-surface px-6 py-[22px] shadow-card">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold text-ink">The turn is {headline} of the time a home stands empty</h2>
        <p className="text-[13px] text-muted">Average {propertyName} turn, from the KPI report</p>
      </div>

      <div className="flex w-full gap-1">
        <div className="flex h-11 min-w-0 items-center overflow-hidden rounded-[14px] bg-gradient-to-r from-primary to-primary-300 pl-4" style={{ flexGrow: turn || 1, flexBasis: 0 }}>
          <span className="truncate text-[13px] font-semibold text-white">Turn · {turn} d</span>
        </div>
        {wait > 0 && (
          <div className="flex h-11 min-w-0 items-center overflow-hidden rounded-[14px] border-[1.5px] border-dashed border-[#cbd5e1] dark:border-[#323748] bg-well pl-4" style={{ flexGrow: wait, flexBasis: 0 }}>
            <span className="truncate text-[13px] font-semibold text-ink-3">Waiting for the next family · ~{wait} d</span>
          </div>
        )}
      </div>

      <div className="flex w-full gap-1">
        <div className="flex min-w-0 flex-col gap-0.5" style={{ flexGrow: turn || 1, flexBasis: 0 }}>
          <span className="text-[13px] font-semibold text-ink">Move-out</span>
          <span className="text-xs text-muted">Day 0</span>
        </div>
        <div className="flex min-w-0 justify-between gap-3" style={{ flexGrow: wait || 1, flexBasis: 0 }}>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[13px] font-semibold text-ink">Move-in ready</span>
            <span className="text-xs text-muted">Day {turn} · we track this</span>
          </div>
          <div className="flex min-w-0 flex-col items-end gap-0.5 text-right">
            <span className="text-[13px] font-semibold text-ink">Next move-in</span>
            <span className="text-xs text-muted">{from === to ? `Day ${from}` : `Day ${from} to ${to}`}</span>
          </div>
        </div>
      </div>

      <div className="flex w-full items-center gap-3 rounded-2xl bg-[#eff6ff] dark:bg-primary-100 px-3.5 py-3">
        <IconCircle size={32} variant="white">
          <Icon src={checkCircle} size={16} />
        </IconCircle>
        <p className="min-w-0 flex-1 text-[13px] font-medium leading-[18px] text-[#1e3a8a] dark:text-primary-300">Tracking the second half needs the Yardi move-in date. It is on the roadmap (C29).</p>
      </div>
    </section>
  );
}
