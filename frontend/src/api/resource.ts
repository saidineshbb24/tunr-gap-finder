import { useQuery } from "@tanstack/react-query";
import { commonParams, type Filters } from "@/hooks/useFilters";
import type { ResourceDetail, ResourcesResponse, ResourceType } from "@/types/resource.type";
import { apiRequest } from "./client";

/**
 * S4 scorecard rows (TRD 10). One call for the whole screen; search and sort happen on the client.
 * `by: "resource"` (the default) is one row per resource; `by: "step"` is one row per resource and step, for totals per step.
 */
export const useResources = (f: Filters, resourceType: ResourceType | null, { enabled = true, by = "resource" }: { enabled?: boolean; by?: "resource" | "step" } = {}) =>
  useQuery({
    queryKey: ["resources", f.property, f.from, f.to, f.neighborhoods, f.steps, resourceType, by],
    queryFn: () =>
      apiRequest<ResourcesResponse>(`/properties/${f.property}/resources`, {
        params: { ...commonParams(f), by, resource_type: resourceType ?? undefined },
      }),
    enabled: f.ready && enabled,
    // Keep the old rows while filters change, but never show one grouping's rows as the other's.
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey.at(-1) === by ? prev : undefined),
  });

/** One resource's own metrics. One call, made only when the panel opens (performance rules 1 and 4). */
export const useResourceDetail = (f: Filters, resourceId: string | null) =>
  useQuery({
    queryKey: ["resource", f.property, f.from, f.to, f.neighborhoods, f.steps, resourceId],
    queryFn: () => apiRequest<ResourceDetail>(`/properties/${f.property}/resources/${encodeURIComponent(resourceId!)}`, { params: commonParams(f) }),
    enabled: f.ready && Boolean(resourceId),
  });
