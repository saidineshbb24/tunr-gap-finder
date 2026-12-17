import { Modal, Skeleton } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { usePropertyTurns } from "@/api/property";
import { Card } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { InlineError } from "@/components/ui/States";
import { type Filters, useFilterSearch } from "@/hooks/useFilters";
import type { TurnStatus } from "@/types/common.type";
import type { TurnListItem } from "@/types/property.type";
import { formatDay } from "@/utils/format";
import { turnReason } from "@/utils/turnReason";
import { EnterItem } from "@/components/ui/EnterItem";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

/** Worst first: a day with one late turn shows a late dot. */
const RANK: Record<TurnStatus, number> = {
  late: 0,
  at_risk: 1,
  on_track: 2,
  completed: 3,
};
const DOT: Record<TurnStatus, string> = {
  late: "bg-late",
  at_risk: "bg-amber",
  on_track: "bg-ok",
  completed: "bg-ok",
};
const DAY_TEXT: Record<TurnStatus, string> = {
  late: "text-late",
  at_risk: "text-risk",
  on_track: "text-ok",
  completed: "text-ok",
};

/** One home in the clicked-day panel and the pop-up: status dot, unit, neighborhood, prediction and reason. */
function TurnRow({ t, onOpen }: { t: TurnListItem; onOpen: (t: TurnListItem) => void }) {
  return (
    <button type="button" onClick={() => onOpen(t)} className="flex w-full cursor-pointer items-start gap-3 rounded-xl px-1 py-1.5 text-left hover:bg-ink/[0.04]">
      <span className={cx("mt-1.5 size-2 shrink-0 rounded-full", DOT[t.status])} aria-hidden />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-semibold text-ink">
          {t.unit_code}
          <span className="font-normal text-muted"> · {t.neighborhood_name}</span>
        </span>
        <span className="text-xs text-ink-3">
          {t.status === "completed" ? `Move-in ready ${formatDay(t.predicted_move_in_ready)}` : `Predicted ${formatDay(t.predicted_move_in_ready)}`} · {turnReason(t)}
        </span>
      </span>
    </button>
  );
}

/** "+2 move-in ready": opens the pop-up with every home that day. */
function MoreButton({ count, onClick, className }: { count: number; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx("inline-flex w-fit cursor-pointer items-center rounded-full border border-primary-200 bg-surface px-3 py-1 text-xs font-semibold text-primary hover:bg-primary-100", className)}
    >
      +{count} move-in ready
    </button>
  );
}

const dayKey = (v: string) => v.slice(0, 10); // read the calendar date from the string, never shift time zones

/** Monday-first grid of 6 weeks around the month. */
function monthGrid(month: Dayjs): Dayjs[] {
  const first = month.startOf("month");
  const lead = (first.day() + 6) % 7;
  const start = first.subtract(lead, "day");
  const weeks = Math.ceil((lead + month.daysInMonth()) / 7);
  return Array.from({ length: weeks * 7 }, (_, i) => start.add(i, "day"));
}

/**
 * Planned move-in ready dates on a month calendar, one dot per day coloured by the worst status that day.
 * Groups the turns list (TRD 10 `sort=predicted_asc`) by date; it computes nothing else.
 */
export function MoveInCalendar({ filters }: { filters: Filters }) {
  const navigate = useNavigate();
  const keep = useFilterSearch();
  const q = usePropertyTurns(filters, { sort: "predicted_asc", size: 200 });
  const dataDate = dayjs(filters.dataDate);
  const [month, setMonth] = useState(() => dataDate.startOf("month"));
  const [picked, setPicked] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const byDay = useMemo(() => {
    const m = new Map<string, TurnListItem[]>();
    for (const t of q.data?.data.turns ?? []) {
      if (!t.planned_move_in_ready) continue; // messy data: skip turns with no planned date
      const k = dayKey(t.planned_move_in_ready);

      m.set(k, [...(m.get(k) ?? []), t]);
    }
    for (const list of m.values()) list.sort((a, b) => RANK[a.status] - RANK[b.status] || b.slip_days - a.slip_days);
    return m;
  }, [q.data]);

  const days = monthGrid(month);
  const inMonth = (d: Dayjs) => d.month() === month.month();
  const isPast = (d: Dayjs) => d.format("YYYY-MM-DD") < filters.dataDate;
  // Default: the first day with turns on or after the data date in this month, else the first day with turns.
  const monthKeys = days
    .filter(inMonth)
    .map((d) => d.format("YYYY-MM-DD"))
    .filter((k) => byDay.has(k));
  const defaultDay = monthKeys.find((k) => k >= filters.dataDate) ?? monthKeys[0] ?? null;
  // A clicked day in this month wins; otherwise the default view above.
  const pickedDay = picked && dayjs(picked).isSame(month, "month") ? picked : null;
  const selected = pickedDay ?? defaultDay;
  const selectedTurns = selected ? (byDay.get(selected) ?? []) : [];
  const openTurn = (t: TurnListItem) => navigate(`/turns/${encodeURIComponent(t.turn_id)}${keep}`);
  // Clicking the picked day again goes back to the default view.
  const pick = (k: string) => {
    setPicked((p) => (p === k ? null : k));
    setShowAll(false);
  };

  const go = (delta: number) => {
    setMonth((m) => m.add(delta, "month"));
    setPicked(null);
    setShowAll(false);
  };

  return (
    <Card glow className="flex w-full xl:w-[420px] shrink-0 flex-col gap-4 self-stretch px-6 py-[22px]">
      <div className="flex items-center">
        <div className="flex flex-1 flex-col gap-1">
          <h2 className="text-xl font-semibold text-ink">Move-in ready</h2>
          <p className="text-[13px] text-muted">{month.format("MMMM YYYY")}</p>
        </div>
        <div className="flex gap-2">
          {[
            { d: -1, label: "Previous month", glyph: "‹" },
            { d: 1, label: "Next month", glyph: "›" },
          ].map((b) => (
            <button
              key={b.d}
              type="button"
              aria-label={b.label}
              onClick={() => go(b.d)}
              className="flex size-9 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-lg leading-none text-ink-2 hover:bg-well"
            >
              {b.glyph}
            </button>
          ))}
        </div>
      </div>

      {q.error ? (
        <InlineError error={q.error} />
      ) : q.isLoading ? (
        <Skeleton active paragraph={{ rows: 7 }} title={false} />
      ) : (
        <>
          <div className="grid grid-cols-7 gap-y-1 text-center" role="grid" aria-label={`Planned move-in ready, ${month.format("MMMM YYYY")}`}>
            {WEEKDAYS.map((w) => (
              <span key={w} className="pb-1 text-xs font-medium text-subtle">
                {w}
              </span>
            ))}
            {days.map((d) => {
              const k = d.format("YYYY-MM-DD");
              const list = inMonth(d) ? (byDay.get(k) ?? []) : [];
              const worst = list[0]?.status;
              const isDataDate = d.isSame(dataDate, "day");
              const isSel = k === selected;
              return (
                <button
                  key={k}
                  type="button"
                  disabled={!inMonth(d)}
                  onClick={() => pick(k)}
                  aria-label={`${d.format("D MMMM")}${list.length ? `, ${list.length} planned move-in ready` : ""}${isDataDate ? ", data date" : ""}`}
                  aria-pressed={isSel}
                  className={cx("group flex h-12 flex-col items-center justify-start gap-1 pt-1", inMonth(d) ? "cursor-pointer" : "cursor-default")}
                >
                  <span
                    className={cx(
                      "flex size-8 items-center justify-center rounded-full text-sm transition",
                      !inMonth(d) && "text-line",
                      inMonth(d) && !isDataDate && "text-ink",
                      isDataDate && "bg-primary-gradient font-semibold text-white shadow-primary",
                      isSel && !isDataDate && "bg-well font-semibold ring-1 ring-line",
                      isSel && isDataDate && pickedDay && "ring-2 ring-primary ring-offset-2",
                      inMonth(d) && !isDataDate && !isSel && "group-hover:bg-well",
                    )}
                  >
                    {d.date()}
                  </span>
                  {/* Past days fade their dot so the many late days before the data date do not crowd the calendar. */}
                  <span className={cx("rounded-full", worst ? DOT[worst] : "bg-transparent", worst && isPast(d) ? "size-1 opacity-35" : "size-1.5")} />
                </button>
              );
            })}
          </div>

          {pickedDay ? (
            <div className="flex flex-col gap-2 rounded-2xl border border-line-soft bg-well px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="flex-1 text-sm font-semibold text-ink">
                  {dayjs(pickedDay).format("ddd D MMMM")}
                  <span className="font-normal text-muted">
                    {" · "}
                    {selectedTurns.length} planned move-in ready
                  </span>
                </span>
                <button type="button" onClick={() => setPicked(null)} className="cursor-pointer text-xs font-medium text-ink-3 hover:text-ink hover:underline">
                  Clear
                </button>
              </div>
              {selectedTurns.length ? (
                <div className="-mx-1 flex flex-col gap-1">
                  <EnterItem key={selectedTurns[0].turn_id}>
                    <TurnRow t={selectedTurns[0]} onOpen={openTurn} />
                  </EnterItem>
                  {selectedTurns.length > 1 && <MoreButton count={selectedTurns.length - 1} onClick={() => setShowAll(true)} className="ml-1" />}
                </div>
              ) : (
                <p className="text-[13px] text-muted">No planned move-in ready dates on this day.</p>
              )}
            </div>
          ) : selected && selectedTurns.length > 0 ? (
            <div className="flex flex-col gap-2">
              <span className="text-[13px] text-muted">Upcoming move-in ready turns</span>
              <div className="flex flex-col gap-2 rounded-2xl border border-line-soft bg-well px-4 py-3">
                {selectedTurns.slice(0, 1).map((t, i) => (
                  <button key={t.turn_id} type="button" onClick={() => openTurn(t)} className="flex cursor-pointer items-start gap-3.5 text-left">
                    <span className={cx("flex w-8 shrink-0 flex-col items-center leading-tight", i > 0 && "invisible")}>
                      <span className={cx("text-[11px] font-semibold uppercase", DAY_TEXT[selectedTurns[0].status])}>{dayjs(selected).format("ddd")}</span>
                      <span className="text-xl font-semibold text-ink">{dayjs(selected).date()}</span>
                    </span>
                    <span className={cx("mt-1.5 size-2 shrink-0 rounded-full", DOT[t.status])} aria-hidden />
                    <span className="-ml-1.5 flex min-w-0 flex-col gap-0.5">
                      <span className="text-sm font-semibold text-ink hover:underline">{t.unit_code} planned move-in ready</span>
                      <span className="text-xs text-ink-3">
                        {t.status === "completed" ? `Move-in ready ${formatDay(t.predicted_move_in_ready)}` : `Predicted ${formatDay(t.predicted_move_in_ready)}`} · {turnReason(t)}
                      </span>
                    </span>
                  </button>
                ))}
                {selectedTurns.length > 1 && <MoreButton count={selectedTurns.length - 1} onClick={() => setShowAll(true)} />}
              </div>
            </div>
          ) : (
            <p className="rounded-2xl border border-line-soft bg-well px-4 py-3 text-[13px] text-muted">No planned move-in ready dates this month.</p>
          )}

          <div className="flex gap-5 text-[13px] text-ink-3">
            {(
              [
                ["Needs attention", "bg-late"],
                ["At risk", "bg-amber"],
                ["On track", "bg-ok"],
              ] as const
            ).map(([label, dot]) => (
              <span key={label} className="inline-flex items-center gap-2">
                <span className={cx("size-2 rounded-full", dot)} />
                {label}
              </span>
            ))}
          </div>

          <Modal
            open={showAll && selectedTurns.length > 1}
            onCancel={() => setShowAll(false)}
            footer={null}
            centered
            width={460}
            title={
              selected ? (
                <span>
                  {dayjs(selected).format("ddd D MMMM")}
                  <span className="font-normal text-muted"> · {selectedTurns.length} planned move-in ready</span>
                </span>
              ) : null
            }
          >
            <ul className="-mx-1 flex max-h-[60vh] flex-col gap-1 overflow-y-auto">
              {selectedTurns.map((t, i) => (
                <li key={t.turn_id}>
                  <EnterItem index={i}>
                    <TurnRow t={t} onOpen={openTurn} />
                  </EnterItem>
                </li>
              ))}
            </ul>
          </Modal>
        </>
      )}
    </Card>
  );
}
