import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { commonParams, type Filters } from "@/hooks/useFilters";
import type { ResourceDetail, ResourcesResponse, ResourceType } from "@/types/resource.type";
import { apiRequest } from "./client";

/** S4 scorecard, one row per resource (TRD 10). One call for the whole screen; search and sort happen on the client. */
export const useResources = (f: Filters, resourceType: ResourceType | null) =>
  useQuery({
    queryKey: ["resources", f.property, f.from, f.to, f.neighborhoods, f.steps, resourceType],
    queryFn: () =>
      apiRequest<ResourcesResponse>(`/properties/${f.property}/resources`, {
        params: { ...commonParams(f), by: "resource", resource_type: resourceType ?? undefined },
      }),
    enabled: f.ready,
    placeholderData: keepPreviousData,
  });

/** One resource's own metrics. One call, made only when the panel opens (performance rules 1 and 4). */
export const useResourceDetail = (f: Filters, resourceId: string | null) =>
  useQuery({
    queryKey: ["resource", f.property, f.from, f.to, f.neighborhoods, f.steps, resourceId],
    queryFn: () => apiRequest<ResourceDetail>(`/properties/${f.property}/resources/${encodeURIComponent(resourceId!)}`, { params: commonParams(f) }),
    enabled: f.ready && Boolean(resourceId),
  });
