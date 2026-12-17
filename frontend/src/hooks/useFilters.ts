import dayjs from "dayjs";
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { STEPS, type Step } from "@/types/common.type";

// Global filters live in the URL so a view can be shared and survives drill-down and back (TRD 11.1).

export const RANGE_PRESETS = [90, 180, 365] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];

export const DEFAULT_PROPERTY = "BUCK01";
/** Data date of the demo data set. Replace with `as_of` from /properties once the backend serves it. */
export const DATA_DATE = "2026-12-17";
export const DEFAULT_RANGE: RangePreset = 90;

export interface Filters {
  property: string;
  range: RangePreset;
  from: string;
  to: string;
  neighborhoods: string[];
  steps: Step[];
}

export function useFilters() {
  const [params, setParams] = useSearchParams();

  const filters = useMemo<Filters>(() => {
    const raw = Number(params.get("range"));
    const range = (RANGE_PRESETS as readonly number[]).includes(raw) ? (raw as RangePreset) : DEFAULT_RANGE;
    const to = DATA_DATE;
    const from = dayjs(to).subtract(range, "day").format("YYYY-MM-DD");
    const steps = params.getAll("step").filter((s): s is Step => (STEPS as string[]).includes(s));
    return { property: params.get("property") ?? DEFAULT_PROPERTY, range, from, to, neighborhoods: params.getAll("neighborhood"), steps };
  }, [params]);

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

  /** Filters that differ from the default: each picked neighborhood or step, plus a non-default range. */
  const activeCount = filters.neighborhoods.length + filters.steps.length + (filters.range === DEFAULT_RANGE ? 0 : 1);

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
