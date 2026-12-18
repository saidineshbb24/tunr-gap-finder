import { Skeleton } from "antd";
import { useState } from "react";
import editLine from "@/assets/money/edit-line.svg";
import { useRents } from "@/api/rents";
import { Icon } from "@/components/ui/IconCircle";
import { InlineError } from "@/components/ui/States";
import { RentDrawer } from "./RentDrawer";
import { perDay, perMonth } from "./rent";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The rent behind every figure on the page (D47): the default monthly rent and how many types and units have their own.
 * "Edit rent" opens the rent drawer; a save there refreshes every figure.
 */
export function RentSetting({ property }: { property: string }) {
  const [open, setOpen] = useState(false);
  const q = useRents(property);
  const d = q.data;
  const typesSet = d?.types.filter((t) => t.monthly != null).length ?? 0;
  const unitsSet = d?.units.filter((u) => u.source === "unit").length ?? 0;

  return (
    <div className="flex w-full shrink-0 flex-col gap-3 rounded-[22px] bg-well px-[22px] py-5 lg:w-[420px]">
      <div className="flex w-full items-center gap-2">
        <span className="min-w-0 flex-1 text-[15px] font-semibold text-ink">Rent</span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-[#93c5fd] bg-surface dark:border-primary-300/60 py-[7px] pl-3.5 pr-2.5 text-[15px] font-semibold text-ink hover:bg-primary-100/40"
        >
          Edit rent
          <Icon src={editLine} size={14} />
        </button>
      </div>
      {q.error && !d ? (
        <InlineError error={q.error} />
      ) : !d ? (
        <Skeleton active title={false} paragraph={{ rows: 2 }} />
      ) : (
        <>
          <p className="text-[22px] font-semibold text-ink">
            {perMonth(d.default_monthly)} <span className="text-[13px] font-normal text-muted">default · {perDay(d.default_monthly, d.days_per_month)}</span>
          </p>
          <p className="text-[13px] text-muted">
            {typesSet === 0 && unitsSet === 0
              ? "Every unit uses the default rent."
              : [typesSet > 0 && `${plural(typesSet, "unit type", "unit types")} set`, unitsSet > 0 && `${plural(unitsSet, "unit", "units")} with their own rent`]
                  .filter(Boolean)
                  .join(" · ")}
          </p>
        </>
      )}
      <RentDrawer property={property} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
