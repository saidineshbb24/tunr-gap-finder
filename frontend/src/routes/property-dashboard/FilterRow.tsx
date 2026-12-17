import { Checkbox, Dropdown } from "antd";
import type { ReactNode } from "react";
import dayjs from "dayjs";
import calendarIcon from "@/assets/icons/calendar.svg";
import chevDownSm from "@/assets/icons/chev-down-sm.svg";
import filterIcon from "@/assets/icons/filter.svg";
import homeOutline from "@/assets/icons/home-outline.svg";
import pinIcon from "@/assets/icons/pin.svg";
import searchIcon from "@/assets/icons/search.svg";
import { cx } from "@/components/ui/cx";
import { FilterChip } from "@/components/ui/FilterChip";
import { Icon } from "@/components/ui/IconCircle";
import { RANGE_PRESETS, type RangePreset, useFilters } from "@/hooks/useFilters";
import { STEPS } from "@/types/common.type";

export function FilterRow({ neighborhoodNames, search, onSearch }: { neighborhoodNames: string[]; search: string; onSearch: (s: string) => void }) {
  const { filters, update, reset, activeCount } = useFilters();
  // A 365-day range starts and ends on the same day of the year, so show years whenever the range crosses one.
  const from = dayjs(filters.from);
  const to = dayjs(filters.to);
  const crossesYear = from.year() !== to.year();
  const rangeLabel = `${from.format(crossesYear ? "D MMM YYYY" : "D MMM")} – ${to.format(crossesYear ? "D MMM YYYY" : "D MMM")}`;
  return (
    <div className="flex w-full flex-wrap items-center gap-2.5">
      <Dropdown
        trigger={["click"]}
        popupRender={() => (
          <div className="flex w-max flex-col gap-4 rounded-2xl border border-line-soft bg-surface p-4 shadow-pop">
            <Section title="Move-out">
              <div className="flex gap-1.5">
                {RANGE_PRESETS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => update({ range: d })}
                    aria-pressed={filters.range === d}
                    className={cx(
                      "cursor-pointer whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-medium",
                      filters.range === d ? "border-primary bg-primary-100 text-primary" : "border-line text-ink-2 hover:bg-well",
                    )}
                  >
                    Last {d} days
                  </button>
                ))}
              </div>
            </Section>
            <Section title="Neighborhood">
              <CheckList options={neighborhoodNames} value={filters.neighborhoods} onChange={(neighborhoods) => update({ neighborhoods })} />
            </Section>
            <Section title="Step">
              <CheckList options={STEPS} value={filters.steps} onChange={(steps) => update({ steps })} />
            </Section>
            <div className="flex items-center justify-between border-t border-line-soft pt-3">
              <span className="text-[12px] text-muted">{activeCount === 0 ? "Showing all turns" : `${activeCount} filter${activeCount === 1 ? "" : "s"} on`}</span>
              <button
                type="button"
                onClick={reset}
                disabled={activeCount === 0}
                className="cursor-pointer rounded-lg px-2 py-1 text-[13px] font-medium text-primary hover:bg-well disabled:cursor-default disabled:text-subtle disabled:hover:bg-transparent"
              >
                Clear all
              </button>
            </div>
          </div>
        )}
      >
        <button type="button" className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-2.5 text-[13px] font-medium text-ink-2 hover:bg-well">
          <Icon src={filterIcon} size={16} className="icon-mono" />
          Filter
          {activeCount > 0 && <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-late px-1 text-[10px] font-semibold leading-4 text-white">{activeCount}</span>}
        </button>
      </Dropdown>
      <FilterChip icon={pinIcon} label="Neighborhood" options={neighborhoodNames} value={filters.neighborhoods} onChange={(neighborhoods) => update({ neighborhoods })} />
      <Dropdown
        trigger={["click"]}
        menu={{
          items: RANGE_PRESETS.map((d) => ({ key: String(d), label: `Last ${d} days` })),
          selectable: true,
          selectedKeys: [String(filters.range)],
          onClick: ({ key }) => update({ range: Number(key) as RangePreset }),
        }}
      >
        <button type="button" className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-2.5 text-[13px] hover:bg-well">
          <Icon src={calendarIcon} size={16} className="icon-mono" />
          <span className="font-medium text-ink-2">Move-out</span>
          <span className="font-semibold text-ink">{rangeLabel}</span>
          <Icon src={chevDownSm} size={14} className="icon-mono" />
        </button>
      </Dropdown>
      <FilterChip icon={homeOutline} label="Step" options={STEPS} value={filters.steps} onChange={(steps) => update({ steps })} />
      <div className="min-w-px flex-1" />
      <label className="flex h-10 w-[280px] shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-3.5 focus-within:border-primary-300">
        <Icon src={searchIcon} size={16} className="icon-mono" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search unit, turn or resource"
          aria-label="Search unit, turn or resource"
          className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-subtle"
        />
      </label>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[11px] font-semibold uppercase tracking-[0.4px] text-muted">{title}</span>
      {children}
    </div>
  );
}

/** Two-column checkbox list; nothing picked means all. */
function CheckList<V extends string>({ options, value, onChange }: { options: V[]; value: V[]; onChange: (next: V[]) => void }) {
  if (options.length === 0) return <span className="text-[12px] text-subtle">None in this property</span>;
  // Same rule as FilterChip: empty means all, and the boxes show it.
  const all = value.length === 0 || value.length === options.length;
  const toggle = (v: V) => {
    const current = all ? options : value;
    const next = current.includes(v) ? current.filter((x) => x !== v) : [...current, v];
    if (next.length === 0) return; // at least one stays picked
    onChange(next.length === options.length ? [] : next);
  };
  return (
    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
      {options.map((o) => (
        <label key={o} className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-[13px] text-ink-2 hover:bg-well">
          <Checkbox checked={all || value.includes(o)} onChange={() => toggle(o)} />
          <span className="truncate">{o}</span>
        </label>
      ))}
    </div>
  );
}
