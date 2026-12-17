import { Checkbox, Dropdown } from "antd";
import chevDownSm from "@/assets/icons/chev-down-sm.svg";
import { Icon } from "./IconCircle";

interface Props<V extends string> {
  icon: string;
  label: string;
  options: V[];
  /** Selected values; empty means all. */
  value: V[];
  onChange: (next: V[]) => void;
}

/** Filter pill with a multi-select dropdown. Shows "All N" when nothing is picked (TRD 11.1). */
export function FilterChip<V extends string>({ icon, label, options, value, onChange }: Props<V>) {
  // Empty means all (the URL stays clean), but the list must show it: every box ticked, not every box empty.
  const all = value.length === 0 || value.length === options.length;
  const picked = (v: V) => all || value.includes(v);
  const summary = all ? `All ${options.length}` : value.length === 1 ? value[0] : `${value.length} of ${options.length}`;
  const toggle = (v: V) => {
    const current = all ? options : value;
    const next = current.includes(v) ? current.filter((x) => x !== v) : [...current, v];
    if (next.length === 0) return; // at least one stays picked; "All" is the way back to everything
    onChange(next.length === options.length ? [] : next);
  };
  return (
    <Dropdown
      trigger={["click"]}
      popupRender={() => (
        <div className="flex min-w-48 flex-col gap-1 rounded-2xl border border-line-soft bg-surface p-2 shadow-pop">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-ink hover:bg-well">
            <Checkbox checked={all} indeterminate={!all && value.length > 0} onChange={() => onChange([])} />
            All {label.toLowerCase()}s
          </label>
          <div className="mx-2 border-t border-line-soft" />
          {options.map((o) => (
            <label key={o} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-ink-2 hover:bg-well">
              <Checkbox checked={picked(o)} onChange={() => toggle(o)} />
              {o}
            </label>
          ))}
        </div>
      )}
    >
      <button type="button" className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-2.5 text-[13px] hover:bg-well">
        <Icon src={icon} size={16} className="icon-mono" />
        <span className="font-medium text-ink-2">{label}</span>
        <span className="font-semibold text-ink">{summary}</span>
        <Icon src={chevDownSm} size={14} className="icon-mono" />
      </button>
    </Dropdown>
  );
}
