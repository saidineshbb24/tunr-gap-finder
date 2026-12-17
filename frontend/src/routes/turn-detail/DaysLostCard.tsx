import { Tooltip } from "antd";
import type { CSSProperties } from "react";
import { useState } from "react";
import { Link } from "react-router-dom";
import arrowRightUpBlue from "@/assets/turn-detail/arrow-right-up-blue.svg";
import { Card, CardHeader } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { Icon, IconCircle } from "@/components/ui/IconCircle";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { useFilterSearch } from "@/hooks/useFilters";
import { componentColor } from "@/theme/tokens";
import type { Component, Step } from "@/types/common.type";
import type { TurnDetail } from "@/types/turn.type";
import { COMPONENT_LABEL, formatSlip } from "@/utils/format";
import { onPath, ownDays, rootDays, rootStepOf, waterfall, type WaterfallItem } from "./model";
import { StepIcon } from "./stepIcons";
import { TablePager, usePagedRows } from "@/components/ui/pagination";

const HATCH = "repeating-linear-gradient(135deg, rgb(255 255 255 / 0.35) 0 3px, transparent 3px 7px)";

/** Fill for one component. Overrun keeps the design's hatched blue; recovered days use the recovered colour. */
function fill(component: Component, days: number): CSSProperties {
  if (days < 0) return { backgroundColor: "var(--color-ok)", backgroundImage: HATCH };
  if (component === "overrun") return { backgroundImage: `${HATCH}, linear-gradient(90deg, var(--color-primary-300), ${componentColor.overrun})` };
  return { backgroundColor: componentColor[component] };
}

const estimateLabel = (e: string | null) => (e ? e.replace(/_/g, " ") : "not given");

type View = "chart" | "table";

interface Props {
  turn: TurnDetail;
  onSelectStep: (step: Step) => void;
}

export function DaysLostCard({ turn, onSelectStep }: Props) {
  const [view, setView] = useState<View>("chart");
  const search = useFilterSearch();
  const items = waterfall(turn);
  const slip = turn.slip_days;
  const lastStep = turn.steps[turn.steps.length - 1]?.step ?? "Final QA";

  // One axis for every bar: from the lowest to the highest running total, and never shorter than the slip.
  let run = 0;
  let lo = 0;
  let hi = Math.max(0, slip);
  const placed = items.map((w) => {
    const from = run;
    run += w.days;
    lo = Math.min(lo, run);
    hi = Math.max(hi, run);
    return { ...w, from: Math.min(from, run), to: Math.max(from, run) };
  });
  const span = hi - lo || 1;
  const pct = (v: number) => `${((v - lo) / span) * 100}%`;
  const width = (a: number, b: number) => `${((b - a) / span) * 100}%`;

  const root = rootStepOf(turn);
  const rd = rootDays(turn);
  const carriers = turn.steps.filter((s) => onPath(s) && s.step !== turn.root_step && ownDays(s) === 0 && (s.components?.carried_over ?? 0) > 0).map((s) => s.step);
  const scorecardSearch = new URLSearchParams(search);
  if (root) scorecardSearch.set("step", root.step);

  const empty = items.length === 0 && slip <= 0;

  return (
    <Card className="flex min-w-0 flex-[820_1_0] flex-col gap-[18px] px-6 py-[22px]">
      <CardHeader
        title={`Where the ${Math.max(0, slip).toFixed(1)} days went`}
        subtitle="Own days on the critical path, in time order. They add up to the slip."
        right={
          !empty && (
            <SegmentedTabs<View>
              ariaLabel="Waterfall view"
              options={[
                { key: "chart", label: "Chart" },
                { key: "table", label: "View as table" },
              ]}
              value={view}
              onChange={setView}
            />
          )
        }
      />

      {empty ? (
        <p className="rounded-2xl bg-well px-4 py-6 text-center text-sm text-muted">No days lost. This turn is on plan.</p>
      ) : view === "table" ? (
        <WaterfallTable items={items} slip={slip} lastStep={lastStep} />
      ) : (
        <>
          {placed.map((w) => (
            <div key={w.key} className="flex items-center gap-4">
              <RowLabel title={w.title ?? (w.days < 0 ? "Recovered days" : COMPONENT_LABEL[w.component])} sub={w.note ?? `${w.step}${w.resource ? ` · ${w.resource}` : ""}`} />
              <div className="relative h-[34px] min-w-0 flex-1 overflow-hidden rounded-[17px] bg-well">
                <Tooltip title={`${w.step} · ${w.resource ?? "No resource"}. Baseline used: ${estimateLabel(w.estimate)}. Click to find the step below.`}>
                  <button
                    type="button"
                    aria-label={`${COMPONENT_LABEL[w.component]} on ${w.step}: ${formatSlip(w.days)}`}
                    onClick={() => onSelectStep(w.step)}
                    className="absolute top-0 h-[34px] min-w-[10px] cursor-pointer rounded-[17px] transition hover:brightness-110"
                    style={{ left: pct(w.from), width: width(w.from, w.to), ...fill(w.component, w.days) }}
                  />
                </Tooltip>
              </div>
              <ValuePill>{formatSlip(w.days)}</ValuePill>
            </div>
          ))}
          <div className="h-px w-full bg-line-soft" />
          <div className="flex items-center gap-4">
            <RowLabel title="Total slip" sub={`Equals the ${lastStep} gap`} big />
            <div className="relative h-[34px] min-w-0 flex-1 overflow-hidden rounded-[17px]" role="img" aria-label={`Total slip ${formatSlip(slip)}`}>
              {placed
                .filter((w) => w.days > 0)
                .map((w) => (
                  <span key={w.key} className="absolute top-0 h-[34px]" style={{ left: pct(w.from), width: width(w.from, w.to), ...fill(w.component, w.days) }} />
                ))}
            </div>
            <span className="shrink-0 rounded-full bg-primary px-3 py-[5px] text-sm font-semibold text-white">{slip.toFixed(1)} d</span>
          </div>
        </>
      )}

      {root && slip > 0 && (
        <div className="flex items-center gap-3 rounded-[18px] bg-well py-3 pl-3.5 pr-4">
          <IconCircle size={38} variant="dark">
            <StepIcon step={root.step} tone="white" size={17} />
          </IconCircle>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="text-sm font-semibold text-ink">
              Root step: {root.step}
              {root.resource_name ? ` · ${root.resource_name}` : ""}
            </p>
            <p className="text-xs text-muted">
              {rd.toFixed(1)} of the {slip.toFixed(1)} days started here.
              {carriers.length > 0 && ` ${joinSteps(carriers)} only carried them.`}
            </p>
          </div>
          <Link
            to={`/resources?${scorecardSearch.toString()}`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary-200 bg-surface py-[7px] pl-3.5 pr-3 text-xs font-semibold text-primary hover:bg-primary-100/40"
          >
            Scorecard
            <Icon src={arrowRightUpBlue} size={13} />
          </Link>
        </div>
      )}
    </Card>
  );
}

function joinSteps(xs: string[]) {
  return xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

function RowLabel({ title, sub, big }: { title: string; sub: string; big?: boolean }) {
  return (
    <div className="flex w-[190px] shrink-0 flex-col gap-0.5">
      <span className={cx("font-semibold text-ink", big ? "text-[15px]" : "text-sm")}>{title}</span>
      <span className="truncate text-xs text-muted">{sub}</span>
    </div>
  );
}

function ValuePill({ children }: { children: string }) {
  return <span className="shrink-0 rounded-full bg-canvas px-2.5 py-1 text-[13px] font-semibold text-ink">{children}</span>;
}

function WaterfallTable({ items, slip, lastStep }: { items: WaterfallItem[]; slip: number; lastStep: string }) {
  const { pageRows, ...pager } = usePagedRows(items);
  return (
    <>
    <table className="w-full text-left text-[13px]">
      <thead>
        <tr className="bg-well text-ink-3">
          <th className="rounded-l-[14px] px-3.5 py-2.5 font-medium">Component</th>
          <th className="px-3.5 py-2.5 font-medium">Step</th>
          <th className="px-3.5 py-2.5 font-medium">Resource</th>
          <th className="px-3.5 py-2.5 font-medium">Baseline used</th>
          <th className="rounded-r-[14px] px-3.5 py-2.5 text-right font-medium">Days</th>
        </tr>
      </thead>
      <tbody>
        {pageRows.map((w) => (
          <tr key={w.key} className="border-b border-line-soft">
            <td className="px-3.5 py-2.5 font-semibold text-ink">{w.title ?? (w.days < 0 ? "Recovered days" : COMPONENT_LABEL[w.component])}</td>
            <td className="px-3.5 py-2.5 text-ink-2">{w.note ?? w.step}</td>
            <td className="px-3.5 py-2.5 text-ink-2">{w.resource ?? "-"}</td>
            <td className="px-3.5 py-2.5 text-muted">{estimateLabel(w.estimate)}</td>
            <td className="px-3.5 py-2.5 text-right font-semibold text-ink">{formatSlip(w.days)}</td>
          </tr>
        ))}
        <tr>
          <td className="px-3.5 py-2.5 font-semibold text-ink" colSpan={4}>
            Total slip <span className="font-normal text-muted">(equals the {lastStep} gap)</span>
          </td>
          <td className="px-3.5 py-2.5 text-right font-semibold text-primary">{formatSlip(slip)}</td>
        </tr>
      </tbody>
    </table>
    <TablePager {...pager} />
    </>
  );
}
