import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { commonParams, type Filters } from "@/hooks/useFilters";
import type { MoneyResponse } from "@/types/money.type";
import { apiRequest } from "./client";

/**
 * GET /properties/{code}/money (TRD 10, O1). Priced on the server with each unit's rent (D47); saving a rent refreshes it.
 */
export const useMoney = (f: Filters) =>
  useQuery({
    queryKey: ["money", f.property, f.from, f.to, f.neighborhoods, f.steps],
    queryFn: () => apiRequest<MoneyResponse>(`/properties/${f.property}/money`, { params: commonParams(f) }),
    enabled: f.ready,
    placeholderData: keepPreviousData,
  });
