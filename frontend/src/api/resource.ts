import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { commonParams, type Filters } from "@/hooks/useFilters";
import type { ResourcesResponse, ResourceType } from "@/types/resource.type";
import { apiRequest } from "./client";

/** S4 scorecard rows (TRD 10). One call for the whole screen; search and sort happen on the client. */
export const useResources = (f: Filters, resourceType: ResourceType | null, opts: { enabled?: boolean } = {}) =>
  useQuery({
    queryKey: ["resources", f.property, f.from, f.to, f.neighborhoods, f.steps, resourceType],
    queryFn: () =>
      apiRequest<ResourcesResponse>(`/properties/${f.property}/resources`, {
        params: { ...commonParams(f), resource_type: resourceType ?? undefined },
      }),
    enabled: opts.enabled ?? true,
    placeholderData: keepPreviousData,
  });
