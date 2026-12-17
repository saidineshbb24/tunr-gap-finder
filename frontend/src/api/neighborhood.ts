import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { commonParams, type Filters } from "@/hooks/useFilters";
import type { NeighborhoodsResponse } from "@/types/neighborhood.type";
import { apiRequest } from "./client";

/** Proposed, not in TRD 10: GET /properties/{code}/neighborhoods. One call for the whole S2 screen. */
export const useNeighborhoods = (f: Filters) =>
  useQuery({
    queryKey: ["neighborhoods", f.property, f.from, f.to, f.neighborhoods, f.steps],
    queryFn: () => apiRequest<NeighborhoodsResponse>(`/properties/${f.property}/neighborhoods`, { params: commonParams(f) }),
    placeholderData: keepPreviousData,
  });
