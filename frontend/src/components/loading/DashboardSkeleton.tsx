// Figma "03 · Dashboard · Loading": the S1 layout as skeleton blocks (TRD 11.7), drawn below the top nav.
import type { ReactNode } from "react";
import gaugeBone from "@/assets/loading/gauge-bone.svg";
import toastSpinner from "@/assets/loading/toast-spinner.svg";
import { Icon } from "@/components/ui/IconCircle";
import { cx } from "@/components/ui/cx";
import { DEMO_MANAGER } from "@/config/demo";
import { useFilters } from "@/hooks/useFilters";

/** One skeleton block. Size and rounding come from the caller, as in the Figma "Bone" layers. */
function Bone({ className, height }: { className: string; height?: number }) {
  return <div aria-hidden style={height ? { height } : undefined} className={cx("shrink-0 animate-pulse bg-linear-to-r from-[#e9edf3] via-[#f4f6fa] to-[#e9edf3] dark:from-[#1a1d28] dark:via-[#232735] dark:to-[#1a1d28]", className)} />;
}

function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("overflow-hidden rounded-3xl bg-surface", className)}>{children}</div>;
}

function KpiBone() {
  return (
    <Panel className="flex min-w-0 flex-1 flex-col gap-3.5 p-[22px]">
      <div className="flex w-full items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <Bone className="h-3 w-[100px] rounded-md" />
          <Bone className="h-[34px] w-[120px] rounded-[10px]" />
        </div>
        <Bone className="h-[44px] w-[112px] rounded-xl" />
      </div>
      <Bone className="h-3 w-40 rounded-md" />
    </Panel>
  );
}

const BAR_HEIGHTS = [120, 170, 210, 190, 160, 100];

function RowBone({ first }: { first?: boolean }) {
  return (
    <div className={cx("flex w-full items-center gap-6 p-3.5", !first && "border-t border-line-soft")}>
      <Bone className="size-[38px] rounded-xl" />
      <div className="flex flex-col gap-2">
        <Bone className="h-3 w-[90px] rounded-md" />
        <Bone className="h-2.5 w-[130px] rounded-[5px]" />
      </div>
      <Bone className="h-6 w-20 rounded-xl" />
      <Bone className="h-2 w-[140px] rounded-sm" />
      <Bone className="h-3 w-[90px] rounded-md" />
      <Bone className="h-3 w-[70px] rounded-md" />
      <Bone className="h-3 min-w-px flex-1 rounded-md" />
    </div>
  );
}

/** S1 while its first data loads. Rendered inside AppShell, so it has no top nav of its own. */
export function DashboardSkeleton() {
  const { filters } = useFilters();
  return (
    <div role="status" aria-busy="true" aria-label="Loading the dashboard" className="flex w-full flex-col gap-5">
      {/* Header: title and subtitle, three action pills */}
      <div className="flex w-full items-end pt-3">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <Bone className="h-9 w-[360px] max-w-full rounded-[10px]" />
          <Bone className="h-3.5 w-[520px] max-w-full rounded-[7px]" />
        </div>
        <div className="flex gap-2.5">
          <Bone className="h-11 w-[150px] rounded-full" />
        </div>
      </div>

      {/* Filter row */}
      <div className="flex w-full gap-2.5">
        <Bone className="h-10 w-[90px] rounded-full" />
        <Bone className="h-10 w-[170px] rounded-full" />
        <Bone className="h-10 w-[200px] rounded-full" />
        <Bone className="h-10 w-[120px] rounded-full" />
        <div className="flex-1" />
        <Bone className="h-10 w-[280px] rounded-full" />
      </div>

      {/* KPI tiles */}
      <div className="flex w-full gap-4">
        <KpiBone />
        <KpiBone />
        <KpiBone />
        <KpiBone />
      </div>

      {/* Chart row: days-lost chart and gauge card */}
      <div className="flex w-full items-stretch gap-4">
        <Panel className="flex w-[880px] max-w-[64%] shrink-0 flex-col gap-[18px] p-6">
          <div className="flex w-full items-start">
            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              <Bone className="h-[18px] w-[200px] rounded-lg" />
              <Bone className="h-3 w-[260px] rounded-md" />
            </div>
            <Bone className="h-9 w-[130px] rounded-full" />
          </div>
          <div className="flex h-[250px] w-full items-end gap-7 pl-10">
            {BAR_HEIGHTS.map((h, i) => (
              <Bone key={i} height={h} className="min-w-px flex-1 shrink rounded-[14px]" />
            ))}
          </div>
        </Panel>
        <Panel className="flex min-w-0 flex-1 flex-col items-center gap-[18px] p-6">
          <div className="flex w-full flex-col gap-2.5">
            <Bone className="h-[18px] w-[180px] rounded-lg" />
            <Bone className="h-3 w-[140px] rounded-md" />
          </div>
          <img src={gaugeBone} alt="" aria-hidden width={280} height={150} className="block shrink-0 animate-pulse" />
          <div className="flex w-full gap-3">
            <Bone className="h-[90px] min-w-px flex-1 rounded-[18px]" />
            <Bone className="h-[90px] min-w-px flex-1 rounded-[18px]" />
          </div>
        </Panel>
      </div>

      {/* Turn table */}
      <Panel className="flex w-full flex-col p-[22px]">
        <div className="flex flex-col gap-2.5 pb-[18px]">
          <Bone className="h-[18px] w-60 rounded-lg" />
          <Bone className="h-3 w-[200px] rounded-md" />
        </div>
        <div className="h-11 w-full rounded-[14px] bg-well" />
        <RowBone first />
        <RowBone />
        <RowBone />
        <RowBone />
      </Panel>

      {/* Loading toast */}
      <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full bg-solid py-3 pl-3.5 pr-5 shadow-[0_14px_30px_-8px_#0f172940]">
        <Icon src={toastSpinner} size={20} className="animate-spin" />
        <span className="whitespace-nowrap text-[13px] font-medium text-white">
          Updating {DEMO_MANAGER.propertyName} for Last {filters.range} days…
        </span>
      </div>
    </div>
  );
}
