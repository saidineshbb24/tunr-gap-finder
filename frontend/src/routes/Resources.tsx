// S4 Resource scorecard (TRD 11.5). Built from Figma frame "08 · Resource scorecard".
import { Skeleton } from "antd";
import { useCallback, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import searchIcon from "@/assets/icons/search.svg";
import { useResources } from "@/api/resource";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/IconCircle";
import { RangePicker } from "@/components/ui/RangePicker";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { useFilters } from "@/hooks/useFilters";
import { STEPS, type Step } from "@/types/common.type";
import type { ResourceType } from "@/types/resource.type";
import { ownDaysPerJob, spotlights } from "./resources/scoring";
import { ScorecardTable, type SortState } from "./resources/ScorecardTable";
import { Spotlight } from "./resources/Spotlight";
import { useTurnsLink } from "./resources/useTurnsLink";

type StepTab = "all" | Step;
type TypeTab = "all" | ResourceType;

const STEP_OPTIONS: { key: StepTab; label: string }[] = [{ key: "all", label: "All steps" }, ...STEPS.map((s) => ({ key: s, label: s }))];
const TYPE_OPTIONS: { key: TypeTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "internal", label: "Internal" },
  { key: "external", label: "External" },
];

export default function Resources() {
  const { filters, update } = useFilters();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const turnsLink = useTurnsLink();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortState>({ key: "own_days", order: "descend" });

  // The step tabs reuse the global step filter (?step=); one step or all of them.
  const stepTab: StepTab = filters.steps.length === 1 ? filters.steps[0] : "all";
  const rawType = params.get("resource_type");
  const typeTab: TypeTab = rawType === "internal" || rawType === "external" ? rawType : "all";
  const setType = (t: TypeTab) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (t === "all") next.delete("resource_type");
        else next.set("resource_type", t);
        return next;
      },
      { replace: true },
    );

  const { data, error, isLoading, isFetching, refetch } = useResources(filters, typeTab === "all" ? null : typeTab);
  const all = useMemo(() => data?.resources ?? [], [data]);

  // Avatar tint follows the order the API returns, so a resource keeps its colour when searching.
  const toneIndex = useMemo(() => new Map(all.map((r, i) => [r.resource_id, i])), [all]);
  const toneOf = useCallback((id: string) => toneIndex.get(id) ?? 0, [toneIndex]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q ? all.filter((r) => r.resource_name.toLowerCase().includes(q) || r.step.toLowerCase().includes(q)) : all;
    // Initial order before the table applies its own sort: own days lost, largest first.
    return [...filtered].sort((a, b) => (ownDaysPerJob(b) ?? -1) - (ownDaysPerJob(a) ?? -1));
  }, [all, search]);
  const spots = useMemo(() => spotlights(all), [all]);

  const resetAll = () => {
    setSearch("");
    update({ steps: [] });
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
        <SegmentedTabs
          ariaLabel="Step"
          tone="dark"
          className="bg-surface! p-[5px]!"
          options={STEP_OPTIONS}
          value={stepTab}
          onChange={(k) => update({ steps: k === "all" ? [] : [k] })}
        />
        <div className="flex-1" />
        <SegmentedTabs ariaLabel="Resource type" className="bg-[#e9ecf1]! dark:bg-[#1b1e2a]!" options={TYPE_OPTIONS} value={typeTab} onChange={setType} />
        <RangePicker look="calendar" />
      </div>

      {error && !data ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <>
          {isLoading ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {[0, 1].map((i) => (
                <Card key={i} className="px-6 py-[22px]">
                  <Skeleton avatar active paragraph={{ rows: 6 }} />
                </Card>
              ))}
            </div>
          ) : (
            spots.length > 0 && (
              <section aria-label="Longest start lag" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {spots.map((r, i) => (
                  <Spotlight key={`${r.resource_id}-${r.step}`} r={r} index={i} turnsHref={turnsLink(r.resource_id)} />
                ))}
              </section>
            )
          )}

          {error && data && <ErrorState error={error} onRetry={() => refetch()} />}

          <ScorecardTable
            rows={rows}
            toneOf={toneOf}
            sort={sort}
            onSort={setSort}
            onOpen={(r) => navigate(turnsLink(r.resource_id))}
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
    </main>
  );
}
