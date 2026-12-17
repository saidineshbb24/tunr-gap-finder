import { ConfigProvider, Dropdown, Table, type TableColumnsType } from "antd";
import { type Ref, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import searchIcon from "@/assets/icons/search.svg";
import { usePropertyTurns } from "@/api/property";
import { useAsk } from "@/components/assistant/AskContext";
import { Card, CardHeader } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { Icon } from "@/components/ui/IconCircle";
import { DASHBOARD_PAGE_SIZE, TABLE_PAGE_SIZE, tablePagination } from "@/components/ui/pagination";
import { EmptyState, InlineError } from "@/components/ui/States";
import { StatusChip } from "@/components/ui/StatusChip";
import { type Filters, useFilterSearch, useFilters } from "@/hooks/useFilters";
import type { Component, TurnStatus } from "@/types/common.type";
import type { TurnListItem } from "@/types/property.type";
import { COMPONENT_LABEL, STATUS_LABEL, formatDay, formatSlip, initials } from "@/utils/format";
import { turnReason } from "@/utils/turnReason";
import { neighborhoodStyle } from "./neighborhoodStyle";

/** Tabs by status; "late" is shown as "Needs attention". "attention" is not a tab: it is the banner's view of every turn that needs
 * action (needs attention or at risk), shown on the Turns screen as a removable chip. */
export type ActionTab = "all" | "attention" | "late" | "at_risk" | "on_track";
/** "action": the S1 action table (late and at risk only, F5). "active": every open turn, on the Turns screen. */
export type TableScope = "action" | "active";
/** Turns that need action: past plan or predicted to be. The banner counts these. */
export const NEED_ACTION: TurnStatus[] = ["late", "at_risk"];
/** Both tables now list every open turn under "All", on-track ones included. */
const ALL_STATUS: Record<TableScope, TurnStatus[]> = { action: ["late", "at_risk", "on_track"], active: ["late", "at_risk", "on_track"] };
const tabStatus = (tab: ActionTab, scope: TableScope): TurnStatus[] => (tab === "all" ? ALL_STATUS[scope] : tab === "attention" ? NEED_ACTION : [tab]);
/** Page size of the count-only queries (banner and Turns tab counts) that share a cache entry; they read the total only. */
export const PAGE_SIZE = 20;
/** While searching, the table loads every open turn (up to the API's 200-row cap) and pages the matches itself,
 *  because the API has no search parameter. */
const SEARCH_ROWS = 200;

/** Avatar tints, fixed per resource so a person keeps one colour on every row. */
const AVATAR = [
  "bg-[#dbeafe] text-primary dark:bg-[#1f2a52] dark:text-[#93a8ff]",
  "bg-[#ede9fe] text-[#6d28d9] dark:bg-[#2b2552] dark:text-[#b9adff]",
  "bg-[#fef3c7] text-risk dark:bg-[#3a2c12]",
  "bg-[#ccfbf1] text-[#0f766e] dark:bg-[#123330] dark:text-[#5eead4]",
  "bg-[#fce7f3] text-[#be185d] dark:bg-[#3a1830] dark:text-[#f9a8d4]",
  "bg-[#e2e8f0] text-ink-2 dark:bg-[#2a2e3d]",
];
function avatarTone(id: string) {
  return AVATAR[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR.length];
}

function ResourceStack({ resources }: { resources?: TurnListItem["resources"] }) {
  if (!resources?.length) return <span className="text-[13px] text-subtle">-</span>;
  const shown = resources.slice(0, 3);
  const more = resources.length - shown.length;
  return (
    <span className="flex items-center" aria-label={resources.map((r) => r.resource_name).join(", ")}>
      {shown.map((r, i) => (
        <span
          key={r.resource_id}
          title={r.resource_name}
          className={cx("flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ring-2 ring-surface", avatarTone(r.resource_id), i > 0 && "-ml-1.5")}
        >
          {initials(r.resource_name)}
        </span>
      ))}
      {more > 0 && <span className="-ml-1.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-well text-[11px] font-semibold text-ink-3 ring-2 ring-surface">+{more}</span>}
    </span>
  );
}

function StepsMeter({ done, total }: { done?: number; total?: number }) {
  if (done == null || !total) return <span className="text-[13px] text-subtle">-</span>;
  return (
    <span className="flex items-center gap-3">
      <span className="w-7 text-[13px] font-semibold text-ink">
        {done}/{total}
      </span>
      <span className="relative h-1.5 w-[90px] overflow-hidden rounded-full bg-track">
        <span className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(90deg,#3b82f6,#8b5cf6)]" style={{ width: `${(done / total) * 100}%` }} />
      </span>
    </span>
  );
}

function FilterTag({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-100 py-0.5 pl-2.5 pr-1 text-xs font-semibold text-primary">
      {label}
      <button type="button" onClick={onClear} aria-label={`Clear ${label}`} className="cursor-pointer rounded-full px-1.5 hover:bg-primary-200">
        ×
      </button>
    </span>
  );
}

interface Props {
  filters: Filters;
  /** Status picked on a KPI tile. */
  tab: ActionTab;
  onTab: (t: ActionTab) => void;
  /** Fallback total before the list loads. */
  counts?: { late: number; at_risk: number };
  /** Primary cause picked on "Where the days go" (TRD 11.2: click a bar filters by that component). */
  component: Component | null;
  onClearComponent: () => void;
  /** From S4 "View turns" and row clicks: `?resource_id=V02`. */
  resourceId: string | null;
  onClearResource: () => void;
  /** Defaults to "action". */
  scope?: TableScope;
  className?: string;
}

/** Open turns that are late or at risk (TRD 11.2 action table, F5). Row click opens the turn detail. */
export function ActionTable({ filters, tab, onTab, counts, component, onClearComponent, resourceId, onClearResource, scope = "action", className, ref }: Props & { ref?: Ref<HTMLElement> }) {
  // Search narrows only this table, so it lives in the table header.
  const [search, setSearch] = useState("");
  const pageSize = scope === "action" ? DASHBOARD_PAGE_SIZE : TABLE_PAGE_SIZE;
  const searching = search.trim() !== "";
  // The page belongs to one view: a new tab, cause, resource, filter or search starts again at page 1 in the same
  // render, so no request is ever made for page 3 of a view that may have one page.
  const viewKey = JSON.stringify([tab, component, resourceId, filters.from, filters.to, filters.neighborhoods, filters.steps, search.trim().toLowerCase()]);
  const [paging, setPaging] = useState({ key: viewKey, page: 1 });
  const page = paging.key === viewKey ? paging.page : 1;
  const setPage = (p: number) => setPaging({ key: viewKey, page: p });
  const navigate = useNavigate();
  const keep = useFilterSearch();
  const { reset } = useFilters();
  const { ask } = useAsk();
  const q = usePropertyTurns(filters, { status: tabStatus(tab, scope), component: component ?? undefined, resourceId: resourceId ?? undefined, openOnly: true, sort: "slip_desc", page: searching ? 1 : page, size: searching ? SEARCH_ROWS : pageSize });

  const open = (t: TurnListItem) => navigate(`/turns/${encodeURIComponent(t.turn_id)}${keep}`);
  const active = scope === "active";
  // Search matches across every open turn; without a search the server already returned just this page.
  const hits = useMemo(() => {
    const all = q.data?.data.turns ?? [];
    const s = search.trim().toLowerCase();
    return s ? all.filter((t) => [t.unit_code, t.turn_id, t.neighborhood_name, t.root_step, t.open_step, turnReason(t), ...(t.resources ?? []).map((r) => r.resource_name)].some((v) => v?.toLowerCase().includes(s))) : all;
  }, [q.data, search]);
  const rows = searching ? hits.slice((page - 1) * pageSize, page * pageSize) : hits;
  const rowTotal = searching ? hits.length : (q.data?.pagination.total ?? 0);

  // "View all" opens the Turns screen on the same status, keeping the global filters, cause and resource.
  const viewAll = () => {
    const params = new URLSearchParams(keep.replace(/^\?/, ""));
    if (tab !== "late") params.set("status", tab);
    if (component) params.set("component", component);
    if (resourceId) params.set("resource_id", resourceId);
    const qs = params.toString();
    navigate(`/turns${qs ? `?${qs}` : ""}`);
  };

  const total = q.data?.pagination.total ?? (counts ? counts.late + counts.at_risk : 0);

  const columns: TableColumnsType<TurnListItem> = [
    {
      title: "Unit",
      key: "unit",
      // Percent widths share any spare width across every column, so no single column soaks it up.
      width: "19%",
      render: (_, t) => {
        const s = neighborhoodStyle(t.neighborhood_name);
        return (
          <span className="flex items-center gap-3">
            <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-xl", s.tile)}>
              <Icon src={s.icon} size={18} />
            </span>
            <span className="flex flex-col gap-0.5 whitespace-nowrap">
              <span className="text-sm font-semibold text-ink">{t.unit_code}</span>
              <span className="text-xs text-muted">
                {t.neighborhood_name}
                {t.bedrooms != null && (t.bedrooms === 0 ? " · Studio" : ` · ${t.bedrooms} bed`)}
              </span>
            </span>
          </span>
        );
      },
    },
    { title: "Status", dataIndex: "status", width: "11%", render: (s: TurnStatus) => <StatusChip status={s} /> },
    {
      title: "Why",
      key: "why",
      width: "22%",
      render: (_, t) => <span className="text-[13px] font-semibold text-ink">{turnReason(t)}</span>,
    },
    { title: "Steps done", key: "steps", width: "14%", render: (_, t) => <StepsMeter done={t.steps_done} total={t.steps_total} /> },
    { title: "Resources", key: "resources", width: "13%", render: (_, t) => <ResourceStack resources={t.resources} /> },
    {
      title: "Ready by",
      key: "ready",
      width: "11%",
      // Every row is an open turn, so the date is always a prediction (never an actual finish).
      render: (_, t) => (
        <span className="flex flex-col gap-0.5 whitespace-nowrap" title={`Planned move-in ready ${formatDay(t.planned_move_in_ready)}`}>
          <span className={cx("text-[13px] font-semibold italic", t.status === "on_track" ? "text-ink" : "text-risk")}>{formatDay(t.predicted_move_in_ready)}</span>
          <span className="text-[11px] text-subtle">Predicted</span>
        </span>
      ),
    },
    {
      title: "Slip",
      dataIndex: "slip_days",
      width: "10%",
      sorter: (a, b) => a.slip_days - b.slip_days,
      render: (d: number) => <span className={cx("text-sm font-semibold", d > 0 ? "text-late" : "text-ink")}>{formatSlip(d)}</span>,
    },
    {
      key: "menu",
      width: 48,
      render: (_, t) => (
        <span onClick={(e) => e.stopPropagation()}>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                { key: "open", label: "Open turn" },
                { key: "ask", label: "Ask why it is late" },
              ],
              onClick: ({ key }) => (key === "open" ? open(t) : ask(`Why is ${t.unit_code} ${t.status === "late" ? "late" : "at risk"}?`)),
            }}
          >
            <button type="button" aria-label={`Actions for ${t.unit_code}`} className="flex size-8 cursor-pointer items-center justify-center rounded-full text-lg leading-none text-subtle hover:bg-well hover:text-ink">
              ⋮
            </button>
          </Dropdown>
        </span>
      ),
    },
  ];

  return (
    <Card ref={ref} id="turns" className={cx("flex min-w-px flex-col scroll-mt-6 px-3 pb-3 pt-[22px]", className)}>
      <CardHeader
        className="pb-3 pl-3 pr-2"
        title={active ? "Active turns" : "Turns that need action"}
        subtitle={
          (component || resourceId || (active && tab === "attention")) && !search.trim() ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              {active && tab === "attention" && <FilterTag label="Needs attention or at risk" onClear={() => onTab("late")} />}
              {component && <FilterTag label={`Primary cause: ${COMPONENT_LABEL[component]}`} onClear={onClearComponent} />}
              {resourceId && <FilterTag label={`Resource: ${resourceId}`} onClear={onClearResource} />}
            </span>
          ) : (
            tab === "all" ? "Every open turn, sorted by slip" : `${tab === "attention" ? "Needs attention or at risk" : STATUS_LABEL[tab]}, sorted by slip`
          )
        }
        right={
          <span className="flex flex-wrap items-center justify-end gap-2">
            {/* Frame 04 tabs. Only the active tab shows a count: it is this table's own total (open turns), which can differ
                from the KPI tiles, where late also counts finished turns. The Turns screen has its own tabs in its header. */}
            {!active && (
              <SegmentedTabs<ActionTab>
                ariaLabel="Show turns by status"
                value={tab}
                onChange={onTab}
                options={(["late", "at_risk", "on_track", "all"] as const).map((k) => ({
                  key: k,
                  label: `${k === "all" ? "All" : STATUS_LABEL[k]}${k === tab && q.data ? ` ${q.data.pagination.total}` : ""}`,
                }))}
              />
            )}
            {/* Search narrows only this table, so it lives in the table header. */}
            <label className="flex h-10 w-[280px] items-center gap-2 rounded-full border border-line bg-surface px-3.5 focus-within:border-primary-300">
              <Icon src={searchIcon} size={16} className="icon-mono" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search unit, turn or resource"
                aria-label="Search unit, turn or resource"
                className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-subtle"
              />
            </label>
            {!active && total > 0 && (
              <button type="button" onClick={viewAll} className="inline-flex cursor-pointer items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-ink-2 hover:bg-well focus-visible:outline-2 focus-visible:outline-primary">
                View all {total}
                <span aria-hidden>→</span>
              </button>
            )}
          </span>
        }
      />
      {q.error ? (
        <div className="px-3 py-6">
          <InlineError error={q.error} />
        </div>
      ) : (
        <ConfigProvider theme={{ components: { Table: { headerBg: "transparent", headerColor: "var(--color-muted)", headerBorderRadius: 0, cellPaddingBlock: 14 } } }}>
          <Table<TurnListItem>
            rowKey="turn_id"
            size="middle"
            scroll={{ x: 1100 }}
            columns={columns}
            dataSource={rows}
            loading={q.isLoading || (q.isFetching && q.isPlaceholderData)}
            onRow={(t) => ({ onClick: () => open(t), className: "cursor-pointer" })}
            pagination={tablePagination(pageSize, { current: page, total: rowTotal, onChange: setPage })}
            locale={{ emptyText: <EmptyState text={search ? "No turns match your search" : active ? "No active turns in this range" : "No turns needing attention or at risk in this range"} onReset={search ? undefined : reset} /> }}
          />
        </ConfigProvider>
      )}
    </Card>
  );
}
