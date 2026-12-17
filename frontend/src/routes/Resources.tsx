// S4 Resource scorecard (TRD 11.5). Built from Figma frame "08 · Resource scorecard".
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import searchIcon from "@/assets/icons/search.svg";
import { useResources } from "@/api/resource";
import { PageHeader } from "@/components/layout/PageHeader";
import { Icon } from "@/components/ui/IconCircle";
import { RangePicker } from "@/components/ui/RangePicker";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { useFilters } from "@/hooks/useFilters";
import type { ResourceType } from "@/types/resource.type";
import { ResourcePanel } from "./resources/ResourcePanel";
import { ownDaysPerJob } from "./resources/scoring";
import { ScorecardTable, type SortState } from "./resources/ScorecardTable";

type TypeTab = "all" | ResourceType;

const TYPE_OPTIONS: { key: TypeTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "internal", label: "Internal" },
  { key: "external", label: "External" },
];

export default function Resources() {
  const { filters, update } = useFilters();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortState>({ key: "own_days", order: "descend" });

  const rawType = params.get("resource_type");
  const typeTab: TypeTab = rawType === "internal" || rawType === "external" ? rawType : "all";
  // The open resource lives in the URL, so a panel can be shared and insight links (?resource_id=) open it directly.
  const openId = params.get("resource_id");
  const setParam = (key: string, value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  const setType = (t: TypeTab) => setParam("resource_type", t === "all" ? null : t);

  const { data, error, isLoading, isFetching, refetch } = useResources(filters, typeTab === "all" ? null : typeTab);
  const all = useMemo(() => data?.resources ?? [], [data]);

  // Avatar tint follows the order the API returns, so a resource keeps its colour when searching.
  const toneIndex = useMemo(() => new Map(all.map((r, i) => [r.resource_id, i])), [all]);
  const toneOf = useCallback((id: string) => toneIndex.get(id) ?? 0, [toneIndex]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q ? all.filter((r) => [r.resource_name, r.step, ...(r.work_types ?? []).map((w) => w.step)].some((v) => v.toLowerCase().includes(q))) : all;
    // Initial order before the table applies its own sort: own days lost, largest first.
    return [...filtered].sort((a, b) => (ownDaysPerJob(b) ?? -1) - (ownDaysPerJob(a) ?? -1));
  }, [all, search]);

  const resetAll = () => {
    setSearch("");
    update({ steps: [], neighborhoods: [] });
    setType("all");
  };

  return (
    <main className="stagger flex flex-col gap-5">
      <PageHeader
        title="Resources"
        subtitle="How fast each technician and vendor starts and finishes, against the step's usual time."
        actions={
          <label className="flex h-[42px] w-[260px] items-center gap-2 rounded-full border border-line bg-surface px-3.5 focus-within:border-primary-300">
            <Icon src={searchIcon} size={16} className="icon-mono" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search resource"
              aria-label="Search resource"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-subtle"
            />
          </label>
        }
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <SegmentedTabs ariaLabel="Resource type" className="bg-[#e9ecf1]! dark:bg-[#1b1e2a]!" options={TYPE_OPTIONS} value={typeTab} onChange={setType} />
        {/* Step and neighborhood filters have no control here, but they can arrive from another screen. Never filter silently. */}
        {filters.steps.map((s) => (
          <FilterTag key={s} label={`Step: ${s}`} onClear={() => update({ steps: filters.steps.filter((x) => x !== s) })} />
        ))}
        {filters.neighborhoods.map((n) => (
          <FilterTag key={n} label={`Neighborhood: ${n}`} onClear={() => update({ neighborhoods: filters.neighborhoods.filter((x) => x !== n) })} />
        ))}
        <div className="flex-1" />
        <RangePicker look="calendar" />
      </div>

      {error && !data ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <>
          {error && data && <ErrorState error={error} onRetry={() => refetch()} />}

          <ScorecardTable
            rows={rows}
            toneOf={toneOf}
            sort={sort}
            onSort={setSort}
            onOpen={(r) => setParam("resource_id", r.resource_id)}
            loading={isLoading || (isFetching && !data)}
            empty={
              isLoading ? (
                <span />
              ) : (
                <EmptyState text={search ? `No resource matches "${search}".` : "No resources did work in this range and filter."} onReset={resetAll} />
              )
            }
          />
        </>
      )}
      <ResourcePanel resourceId={openId} onClose={() => setParam("resource_id", null)} />
    </main>
  );
}

function FilterTag({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-100 py-1 pl-3 pr-1.5 text-xs font-semibold text-primary">
      {label}
      <button type="button" onClick={onClear} aria-label={`Clear ${label}`} className="cursor-pointer rounded-full px-1.5 hover:bg-primary-200">
        ×
      </button>
    </span>
  );
}
