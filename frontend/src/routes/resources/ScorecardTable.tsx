import { Dropdown, Table, type TableColumnsType } from "antd";
import type { SortOrder } from "antd/es/table/interface";
import { type ReactNode, useMemo } from "react";
import chevDown from "@/assets/resources/chev-down.svg";
import { Card, CardHeader } from "@/components/ui/Card";
import { Icon } from "@/components/ui/IconCircle";
import { cx } from "@/components/ui/cx";
import type { ResourceScore } from "@/types/resource.type";
import { formatPct, initials } from "@/utils/format";
import { AVATAR_TONES, flags, formatDays, ownDaysPerJob, TYPE_LABEL } from "./scoring";
import { tablePagination } from "@/components/ui/pagination";

export type SortKey = "own_days" | "assign_to_start" | "start_to_finish" | "on_time" | "jobs" | "name";
export interface SortState {
  key: SortKey;
  order: "ascend" | "descend";
}

const SORT_LABEL: Record<SortKey, string> = {
  own_days: "own days lost",
  assign_to_start: "assign to start",
  start_to_finish: "start to finish",
  on_time: "on time",
  jobs: "jobs",
  name: "name",
};
/** Default direction puts the largest lag first; for on time the lowest share comes first. */
const DEFAULT_ORDER: Record<SortKey, SortState["order"]> = {
  own_days: "descend",
  assign_to_start: "descend",
  start_to_finish: "descend",
  on_time: "ascend",
  jobs: "descend",
  name: "ascend",
};

/** Missing values always sort last, whatever the direction. */
const num = (v: number | null | undefined, order: SortOrder | undefined) => (v == null ? (order === "ascend" ? Infinity : -Infinity) : v);

/** Largest own-days bar width in px (Figma: 2.3 d = 120 px). */
const BAR_MAX = 120;

interface Props {
  rows: ResourceScore[];
  toneOf: (id: string) => number;
  sort: SortState;
  onSort: (s: SortState) => void;
  onOpen: (r: ResourceScore) => void;
  loading: boolean;
  empty: ReactNode;
}

export function ScorecardTable({ rows, toneOf, sort, onSort, onOpen, loading, empty }: Props) {
  const maxOwn = useMemo(() => Math.max(0, ...rows.map((r) => ownDaysPerJob(r) ?? 0)), [rows]);

  const columns = useMemo<TableColumnsType<ResourceScore>>(() => {
    const so = (key: SortKey): SortOrder => (sort.key === key ? sort.order : null);
    return [
      {
        key: "name",
        title: "Resource",
        // Percent widths share any spare width across every column, so no single column soaks it up.
        width: "20%",
        sorter: (a, b) => a.resource_name.localeCompare(b.resource_name),
        sortOrder: so("name"),
        render: (_, r) => {
          const tone = AVATAR_TONES[toneOf(r.resource_id) % AVATAR_TONES.length];
          return (
            <div className="flex items-center gap-2.5">
              <span className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-full text-[13px] font-semibold", tone.bg, tone.text)} aria-hidden>
                {initials(r.resource_name)}
              </span>
              <div className="flex min-w-0 flex-col gap-px">
                <span className="truncate text-sm font-semibold text-ink">{r.resource_name}</span>
                <span className="text-xs text-muted">{TYPE_LABEL[r.resource_type]}</span>
              </div>
            </div>
          );
        },
      },
      {
        key: "step",
        title: "Work types",
        width: "13%",
        render: (_, r) => {
          const all = r.work_types ?? [{ step: r.step, jobs: r.jobs }];
          return (
            <span className="text-[13px] text-ink-2" title={all.map((w) => `${w.step}: ${w.jobs}`).join(", ")}>
              {r.step}
              {all.length > 1 && <span className="text-muted"> +{all.length - 1} more</span>}
            </span>
          );
        },
      },
      {
        key: "jobs",
        title: "Jobs",
        width: "8%",
        sorter: (a, b) => a.jobs - b.jobs,
        sortOrder: so("jobs"),
        render: (_, r) => <span className="text-[13px] text-ink-2">{r.jobs}</span>,
      },
      {
        key: "assign_to_start",
        title: "Assign → start",
        width: "12%",
        sorter: (a, b, o) => num(a.p50_assign_to_start, o) - num(b.p50_assign_to_start, o),
        sortOrder: so("assign_to_start"),
        render: (_, r) => <Marked on={flags.startLag(r)} text={formatDays(r.p50_assign_to_start)} hint="Long start lag" />,
      },
      {
        key: "start_to_finish",
        title: "Start → finish",
        width: "12%",
        sorter: (a, b, o) => num(a.p50_start_to_finish, o) - num(b.p50_start_to_finish, o),
        sortOrder: so("start_to_finish"),
        render: (_, r) => (
          <span className="text-[13px] text-ink-2" title={r.peer_p50_start_to_finish != null ? `Peer median ${formatDays(r.peer_p50_start_to_finish)}` : undefined}>
            {formatDays(r.p50_start_to_finish)}
          </span>
        ),
      },
      {
        key: "on_time",
        title: "On time",
        width: "17%",
        sorter: (a, b, o) => num(a.on_time_pct, o) - num(b.on_time_pct, o),
        sortOrder: so("on_time"),
        render: (_, r) => {
          const low = flags.onTime(r);
          const w = r.on_time_pct == null ? 0 : Math.min(Math.max(r.on_time_pct, 0), 1) * 100;
          return (
            <div className="flex items-center gap-2.5">
              <div className="relative h-1.5 w-[100px] shrink-0 overflow-hidden rounded-[3px] bg-track" aria-hidden>
                <div className={cx("absolute inset-y-0 left-0 rounded-[3px]", low ? "bg-[#ef4444]" : "bg-linear-to-r from-primary to-primary-300")} style={{ width: w }} />
              </div>
              <Marked on={low} text={formatPct(r.on_time_pct)} hint="Low on-time share" />
            </div>
          );
        },
      },
      {
        key: "own_days",
        title: "Own days lost / job",
        width: "18%",
        sorter: (a, b, o) => num(ownDaysPerJob(a), o) - num(ownDaysPerJob(b), o),
        sortOrder: so("own_days"),
        render: (_, r) => {
          const own = ownDaysPerJob(r);
          const high = flags.ownDays(r);
          const w = own == null || maxOwn <= 0 ? 0 : (Math.max(own, 0) / maxOwn) * BAR_MAX;
          return (
            <div
              className="flex items-center gap-2.5"
              title={`Late start ${formatDays(r.avg_late_start)}, overrun ${formatDays(r.avg_overrun)}. Manager-owned ${formatDays(r.avg_manager_owned_days)} (not counted)`}
            >
              {w > 0 && <div className={cx("h-2.5 shrink-0 rounded-[5px]", high ? "bg-solid" : "bg-[#cbd5e1] dark:bg-[#323748]")} style={{ width: Math.max(w, 4) }} aria-hidden />}
              <span className={cx("text-[13px] text-ink", high && "font-semibold")}>{formatDays(own)}</span>
            </div>
          );
        },
      },
    ];
  }, [sort, toneOf, maxOwn]);

  const sortMenu = (Object.keys(SORT_LABEL) as SortKey[]).map((k) => ({ key: k, label: `Sort: ${SORT_LABEL[k]}` }));

  return (
    <Card className="px-3 pb-3 pt-[22px]">
      <CardHeader
        className="pb-4 pl-3 pr-1"
        title="All resources"
        subtitle="Click a resource to see their jobs, turns that needed attention and how long each work type takes them."
        right={
          <Dropdown
            trigger={["click"]}
            menu={{ items: sortMenu, selectable: true, selectedKeys: [sort.key], onClick: ({ key }) => onSort({ key: key as SortKey, order: DEFAULT_ORDER[key as SortKey] }) }}
          >
            <button type="button" className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-canvas py-2 pl-3.5 pr-2.5 text-[13px] font-medium text-ink hover:bg-line">
              Sort: {SORT_LABEL[sort.key]}
              <Icon src={chevDown} size={14} className="icon-mono" />
            </button>
          </Dropdown>
        }
      />
      <Table<ResourceScore>
        rowKey="resource_id"
        columns={columns}
        dataSource={rows}
        loading={loading}
        pagination={tablePagination()}
        size="middle"
        scroll={{ x: 1180 }}
        locale={{ emptyText: empty }}
        showSorterTooltip={false}
        onChange={(_p, _f, sorter) => {
          const s = Array.isArray(sorter) ? sorter[0] : sorter;
          const key = (s?.columnKey as SortKey | undefined) ?? "own_days";
          onSort(s?.order ? { key, order: s.order } : { key: "own_days", order: "descend" });
        }}
        onRow={(r) => ({
          onClick: () => onOpen(r),
          onKeyDown: (e) => {
            if (e.key === "Enter") onOpen(r);
          },
          tabIndex: 0,
          className: "cursor-pointer",
          "aria-label": `Show ${r.resource_name}'s metrics`,
        })}
      />
    </Card>
  );
}

/** Marked values are bold and carry a ▲, so they never rely on colour alone (TRD 11.6). */
function Marked({ on, text, hint }: { on: boolean; text: string; hint: string }) {
  if (!on) return <span className="text-[13px] text-ink-2">{text}</span>;
  return (
    <span className="whitespace-nowrap text-[13px] font-semibold text-late" title={hint}>
      <span aria-hidden>▲ </span>
      <span className="sr-only">{hint}: </span>
      {text}
    </span>
  );
}
