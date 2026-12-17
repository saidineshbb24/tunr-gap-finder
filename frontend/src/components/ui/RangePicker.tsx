import { Dropdown } from "antd";
import calendarIcon from "@/assets/icons/calendar.svg";
import chevDown from "@/assets/icons/chev-down.svg";
import chevDownSm from "@/assets/icons/chev-down-sm.svg";
import { RANGE_LABEL, RANGE_PRESETS, type RangePreset, useFilters } from "@/hooks/useFilters";
import { Icon, IconCircle } from "./IconCircle";

/**
 * Move-out date range presets (TRD 11.1: last week, 2 weeks, month, 3 months, 6 months). Two looks from the Figma flow:
 * "circle" (S1 header: text then a grey chevron circle) and "calendar" (S2 to S5: calendar icon, text, chevron).
 */
export function RangePicker({ look = "circle" }: { look?: "circle" | "calendar" }) {
  const { filters, update } = useFilters();
  const items = RANGE_PRESETS.map((d) => ({ key: String(d), label: RANGE_LABEL[d].current }));
  return (
    <Dropdown trigger={["click"]} menu={{ items, selectable: true, selectedKeys: [String(filters.range)], onClick: ({ key }) => update({ range: Number(key) as RangePreset }) }}>
      {look === "circle" ? (
        <button type="button" className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-line bg-surface py-1.5 pl-[18px] pr-2 text-sm font-medium text-ink hover:bg-well">
          {RANGE_LABEL[filters.range].current}
          <IconCircle size={32}>
            <Icon src={chevDown} size={16} className="icon-mono" />
          </IconCircle>
        </button>
      ) : (
        <button type="button" className="inline-flex shrink-0 cursor-pointer items-center gap-2.5 rounded-full border border-line bg-surface py-1.5 pl-2 pr-4 text-sm font-medium text-ink hover:bg-well">
          <IconCircle size={32}>
            <Icon src={calendarIcon} size={16} className="icon-mono" />
          </IconCircle>
          {RANGE_LABEL[filters.range].current}
          <Icon src={chevDownSm} size={14} className="icon-mono" />
        </button>
      )}
    </Dropdown>
  );
}
