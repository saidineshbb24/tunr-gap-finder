import { Tooltip } from "antd";
import { Link } from "react-router-dom";
import calendarIcon from "@/assets/turn-detail/calendar.svg";
import chevBack from "@/assets/turn-detail/chev-back.svg";
import sparkleWhite from "@/assets/turn-detail/sparkle-white.svg";
import timeAmber from "@/assets/turn-detail/time-amber.svg";
import { PageHeader } from "@/components/layout/PageHeader";
import { Icon, IconCircle } from "@/components/ui/IconCircle";
import { PillButton } from "@/components/ui/PillButton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFilterSearch } from "@/hooks/useFilters";
import type { TurnDetail } from "@/types/turn.type";
import { DataIncompleteChip } from "./chips";
import { stepsDone, weekdayOf } from "./model";

interface Props {
  turn: TurnDetail;
  onSetPlanDate?: () => void;
  onWhy: () => void;
}

/** Status chip as drawn in the design: the at-risk chip carries a clock icon; the others use the shared chip. */
function HeaderStatus({ turn }: { turn: TurnDetail }) {
  if (turn.status !== "at_risk") return <StatusChip status={turn.status} className="py-1.5 text-[13px] leading-normal tracking-normal" />;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-risk-bg py-1.5 pl-2.5 pr-3 text-[13px] font-semibold leading-normal tracking-normal text-risk">
      <Icon src={timeAmber} size={14} />
      At risk
    </span>
  );
}

export function TurnHeader({ turn, onSetPlanDate, onWhy }: Props) {
  const search = useFilterSearch();
  const done = stepsDone(turn);
  const neighborhoodSearch = new URLSearchParams(search);
  neighborhoodSearch.set("neighborhood", turn.neighborhood_name);

  const subtitle = [
    turn.neighborhood_name,
    turn.bedrooms != null ? `${turn.bedrooms} bed` : null,
    turn.move_out_date ? `moved out ${weekdayOf(turn.move_out_date)}` : "move-out date missing",
    `${done} of ${turn.steps.length} steps done`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <PageHeader
      above={
        <nav aria-label="Breadcrumb" className="mb-1 flex items-center gap-2 text-[13px]">
          <Link to={`/turns${search}`} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white py-1.5 pl-2 pr-3 font-medium text-ink-2 hover:bg-well">
            <Icon src={chevBack} size={14} className="rotate-90" />
            Turns
          </Link>
          <span className="text-subtle">/</span>
          <Link to={`/neighborhoods?${neighborhoodSearch.toString()}`} className="text-subtle hover:text-ink-2">
            {turn.neighborhood_name}
          </Link>
          <span className="text-subtle">/</span>
          <span className="font-semibold text-ink" aria-current="page">
            {turn.unit_code}
          </span>
        </nav>
      }
      title={
        <span className="flex flex-wrap items-center gap-3">
          <span>
            Turn <span className="text-gradient">{turn.unit_code}</span>
          </span>
          <HeaderStatus turn={turn} />
          {turn.data_issues.length > 0 && (
            <Tooltip title={turn.data_issues.join(". ")}>
              <span>
                <DataIncompleteChip />
              </span>
            </Tooltip>
          )}
        </span>
      }
      subtitle={subtitle}
      actions={
        <>
          <PillButton
            variant="outline"
            onClick={onSetPlanDate}
            disabled={!onSetPlanDate}
            title={onSetPlanDate ? undefined : "Every step has finished, so there is no plan date to set"}
            leading={
              <IconCircle size={32}>
                <Icon src={calendarIcon} size={16} />
              </IconCircle>
            }
            className="pr-[18px]"
          >
            Set a plan date
          </PillButton>
          <PillButton
            variant="primary"
            onClick={onWhy}
            leading={
              <IconCircle size={32} variant="glass">
                <Icon src={sparkleWhite} size={16} />
              </IconCircle>
            }
          >
            Why is this late?
          </PillButton>
        </>
      }
    />
  );
}
