import { InputNumber } from "antd";
import { useState } from "react";
import editLine from "@/assets/money/edit-line.svg";
import { Icon } from "@/components/ui/IconCircle";
import { RENT_INPUT_MAX, RENT_MAX, RENT_MIN, RENT_STEP } from "./rent";

const TICKS = [30, 60, 90, 120];

/** Slider ($30 to $120) plus an editable value pill. Every figure on the page is recomputed from `rent` at once. */
export function RentSetting({ rent, onChange }: { rent: number; onChange: (v: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<number | null>(rent);
  const shown = Math.min(RENT_MAX, Math.max(RENT_MIN, rent));
  const pct = ((shown - RENT_MIN) / (RENT_MAX - RENT_MIN)) * 100;

  const commit = () => {
    if (draft != null && draft > 0) onChange(draft);
    setEditing(false);
  };

  return (
    <div className="flex w-full shrink-0 flex-col gap-4 rounded-[22px] bg-well px-[22px] py-5 lg:w-[420px]">
      <div className="flex w-full items-center gap-2">
        <label htmlFor="rent-slider" className="min-w-0 flex-1 text-[15px] font-semibold text-ink">
          Rent per vacant day
        </label>
        {editing ? (
          <InputNumber
            autoFocus
            aria-label="Rent per vacant day in dollars"
            prefix="$"
            min={1}
            max={RENT_INPUT_MAX}
            precision={0}
            value={draft}
            onChange={(v) => setDraft(typeof v === "number" ? v : null)}
            onPressEnter={commit}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setDraft(rent);
                setEditing(false);
              }
            }}
            className="!w-[96px] !rounded-full"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraft(rent);
              setEditing(true);
            }}
            aria-label={`Rent per vacant day: $${rent}. Edit`}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-[#93c5fd] bg-surface dark:border-primary-300/60 py-[7px] pl-3.5 pr-2.5 text-[15px] font-semibold text-ink hover:bg-primary-100/40"
          >
            ${rent}
            <Icon src={editLine} size={14} />
          </button>
        )}
      </div>

      <div className="relative h-6 w-full">
        <input
          id="rent-slider"
          type="range"
          min={RENT_MIN}
          max={RENT_MAX}
          step={RENT_STEP}
          value={shown}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-valuetext={`$${rent} per day`}
          className="peer absolute inset-0 z-10 h-6 w-full cursor-pointer opacity-0"
        />
        <div className="absolute inset-x-0 top-2 h-2 rounded-full bg-[#e2e8f0] dark:bg-track" />
        <div className="absolute left-0 top-2 h-2 rounded-full bg-gradient-to-r from-primary-300 to-primary" style={{ width: `${pct}%` }} />
        <div
          className="pointer-events-none absolute top-0 size-6 -translate-x-1/2 rounded-full border-[3px] border-primary bg-surface shadow-[0_4px_10px_-2px_#2663eb59] peer-focus-visible:ring-4 peer-focus-visible:ring-primary-200"
          style={{ left: `${pct}%` }}
          aria-hidden
        />
      </div>

      <div className="flex w-full justify-between text-[11px] text-subtle" aria-hidden>
        {TICKS.map((t) => (
          <span key={t}>${t}</span>
        ))}
      </div>
      <p className="text-xs leading-[17px] text-muted">Assumption (A3), not in the KPI report. Every figure on this page moves with it.</p>
    </div>
  );
}
