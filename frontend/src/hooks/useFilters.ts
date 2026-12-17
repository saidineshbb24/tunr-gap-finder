import dayjs from "dayjs";
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useProperties } from "@/api/property";
import { STEPS, type Step } from "@/types/common.type";

// Global filters live in the URL so a view can be shared and survives drill-down and back (TRD 11.1).

export const RANGE_PRESETS = [7, 14, 30, 90, 180] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];

/** What each preset is called on screen ("Last week"), and the equal range before it that deltas compare with. */
export const RANGE_LABEL: Record<RangePreset, { current: string; previous: string }> = {
  7: { current: "Last week", previous: "Previous week" },
  14: { current: "Last 2 weeks", previous: "Previous 2 weeks" },
  30: { current: "Last month", previous: "Previous month" },
  90: { current: "Last 3 months", previous: "Previous 3 months" },
  180: { current: "Last 6 months", previous: "Previous 6 months" },
};

export const DEFAULT_PROPERTY = "BUCK01";
/** Fallback data date, used only until /properties answers with the real `as_of` (TRD 10, A8). */
export const DATA_DATE = "2026-12-16";
/** 3 months: a turn takes about 3 weeks, so shorter ranges by move-out have few late or completed turns (TRD R12). */
export const DEFAULT_RANGE: RangePreset = 90;

export interface Filters {
  property: string;
  range: RangePreset;
  from: string;
  to: string;
  /** The equal range just before `from`, which the tile deltas compare with (TRD 11.2, Average slip). */
  prevFrom: string;
  prevTo: string;
  neighborhoods: string[];
  steps: Step[];
  /** The data date the range ends on: `as_of` from /properties. */
  dataDate: string;
  /** False until the real data date is known. Queries wait on it so they never fetch a range twice. */
  ready: boolean;
}

export function useFilters() {
  const [params, setParams] = useSearchParams();
  const asOf = useProperties().data?.as_of;
  const dataDate = asOf ? dayjs(asOf).format("YYYY-MM-DD") : DATA_DATE;

  const filters = useMemo<Filters>(() => {
    const raw = Number(params.get("range"));
    const range = (RANGE_PRESETS as readonly number[]).includes(raw) ? (raw as RangePreset) : DEFAULT_RANGE;
    const to = dataDate;
    // Both ends are inclusive, so "Last week" is exactly 7 days ending on the data date.
    const from = dayjs(to).subtract(range - 1, "day").format("YYYY-MM-DD");
    const steps = params.getAll("step").filter((s): s is Step => (STEPS as string[]).includes(s));
    const prevTo = dayjs(from).subtract(1, "day").format("YYYY-MM-DD");
    const prevFrom = dayjs(prevTo).subtract(range - 1, "day").format("YYYY-MM-DD");
    return { property: params.get("property") ?? DEFAULT_PROPERTY, range, from, to, prevFrom, prevTo, neighborhoods: params.getAll("neighborhood"), steps, dataDate, ready: !!asOf };
  }, [params, dataDate, asOf]);

  const update = useCallback(
    (patch: Partial<Pick<Filters, "property" | "range" | "neighborhoods" | "steps">>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (patch.property !== undefined) next.set("property", patch.property);
          if (patch.range !== undefined) next.set("range", String(patch.range));
          if (patch.neighborhoods !== undefined) {
            next.delete("neighborhood");
            patch.neighborhoods.forEach((n) => next.append("neighborhood", n));
          }
          if (patch.steps !== undefined) {
            next.delete("step");
            patch.steps.forEach((s) => next.append("step", s));
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  /** Clears range, neighborhood and step. The property is a choice of view, not a filter, so it stays. */
  const reset = useCallback(
    () =>
      setParams(
        (prev) => {
          const next = new URLSearchParams();
          const property = prev.get("property");
          if (property) next.set("property", property);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  /** How many filters are on, by kind (at most 3): a non-default range, a neighborhood choice, a step choice.
   *  Picking three neighborhoods is one filter, not three. Empty means all, so it is not counted. */
  const activeCount = (filters.range === DEFAULT_RANGE ? 0 : 1) + (filters.neighborhoods.length > 0 ? 1 : 0) + (filters.steps.length > 0 ? 1 : 0);

  return { filters, update, reset, activeCount };
}

/** Common filter params every list and rollup endpoint accepts (TRD 10). */
export function commonParams(f: Filters) {
  return { from: f.from, to: f.to, neighborhood: f.neighborhoods.length ? f.neighborhoods : undefined, step: f.steps.length ? f.steps : undefined };
}

/** Keep the filter query string when navigating between screens. */
export function useFilterSearch(): string {
  const [params] = useSearchParams();
  const keep = new URLSearchParams();
  for (const k of ["property", "range", "neighborhood", "step"]) params.getAll(k).forEach((v) => keep.append(k, v));
  const s = keep.toString();
  return s ? `?${s}` : "";
}
