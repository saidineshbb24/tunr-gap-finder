import moneyWhite from "@/assets/money/money-circle-white.svg";
import { Icon, IconCircle } from "@/components/ui/IconCircle";
import { RANGE_LABEL, type RangePreset } from "@/hooks/useFilters";
import { formatMoney } from "@/utils/format";
import { RentSetting } from "./RentSetting";

function Pill({ value, label }: { value: string; label: string }) {
  return (
    <span className="inline-flex items-baseline gap-[5px] rounded-full bg-canvas px-3 py-1.5">
      <span className="text-[15px] font-semibold text-ink">{value}</span>
      <span className="text-[13px] text-muted">{label}</span>
    </span>
  );
}

const fmtDays = (d: number) => (Number.isInteger(d) ? String(d) : d.toFixed(1));

/** "Money now" (TRD 11.5): slip days of late turns in range x rent per day. */
export function MoneyHero({
  range,
  lateSlipDays,
  lateTurns,
  rent,
  onRent,
}: {
  range: RangePreset;
  lateSlipDays: number;
  lateTurns: number | null;
  rent: number;
  onRent: (v: number) => void;
}) {
  return (
    <section className="flex w-full flex-col gap-6 rounded-[28px] bg-surface pb-6 pl-8 pr-6 pt-7 shadow-card lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center gap-2.5">
          <IconCircle size={36} variant="gradient">
            <Icon src={moneyWhite} size={18} />
          </IconCircle>
          <span className="text-[15px] font-medium text-muted">Rent lost to slip · {RANGE_LABEL[range].current.toLowerCase()}</span>
        </div>
        <p className="bg-gradient-to-r from-primary-700 to-primary-300 bg-clip-text text-[80px] font-semibold leading-[88px] tracking-[-2px] text-transparent" aria-live="polite">
          {formatMoney(lateSlipDays * rent)}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Pill value={fmtDays(lateSlipDays)} label="slip days" />
          <span className="text-base font-medium text-subtle" aria-label="times">
            ×
          </span>
          <Pill value={`$${rent}`} label="per day" />
          {lateTurns != null && (
            <span className="text-[13px] text-muted">
              across {lateTurns} {lateTurns === 1 ? "turn" : "turns"} that needed attention
            </span>
          )}
        </div>
      </div>
      <RentSetting rent={rent} onChange={onRent} />
    </section>
  );
}
