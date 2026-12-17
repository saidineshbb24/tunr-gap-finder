import { Checkbox, Dropdown } from "antd";
import chevDownSm from "@/assets/icons/chev-down-sm.svg";
import home4Line from "@/assets/neighborhoods/home-4-line.svg";
import { Icon, IconCircle } from "@/components/ui/IconCircle";
import { useFilters } from "@/hooks/useFilters";
import { STEPS, type Step } from "@/types/common.type";

/** "All steps" pill from the S2 header: a circle icon, the current pick and a chevron. Writes the `step` filter. */
export function StepPicker() {
  const { filters, update } = useFilters();
  const value = filters.steps;
  const summary = value.length === 0 || value.length === STEPS.length ? "All steps" : value.length === 1 ? value[0] : `${value.length} steps`;
  const toggle = (s: Step) => update({ steps: value.includes(s) ? value.filter((x) => x !== s) : [...value, s] });
  return (
    <Dropdown
      trigger={["click"]}
      popupRender={() => (
        <div className="flex min-w-48 flex-col gap-1 rounded-2xl border border-line-soft bg-surface p-2 shadow-pop">
          {STEPS.map((s) => (
            <label key={s} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-ink-2 hover:bg-well">
              <Checkbox checked={value.includes(s)} onChange={() => toggle(s)} />
              {s}
            </label>
          ))}
          {value.length > 0 && (
            <button type="button" onClick={() => update({ steps: [] })} className="mt-1 cursor-pointer rounded-lg px-2 py-1.5 text-left text-[13px] font-medium text-primary hover:bg-well">
              Show all steps
            </button>
          )}
        </div>
      )}
    >
      <button type="button" className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-line bg-surface py-1.5 pl-2 pr-4 text-sm font-medium text-ink hover:bg-well">
        <IconCircle size={32}>
          <Icon src={home4Line} size={16} />
        </IconCircle>
        {summary}
        <Icon src={chevDownSm} size={14} className="icon-mono" />
      </button>
    </Dropdown>
  );
}
