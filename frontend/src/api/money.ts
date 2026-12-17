import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { commonParams, type Filters } from "@/hooks/useFilters";
import type { MoneyResponse } from "@/types/money.type";
import { apiRequest } from "./client";

/**
 * GET /properties/{code}/money (TRD 10, O1). The rent is left out of the key on purpose: money is days x rent, so the
 * screen multiplies on the client and the slider never waits on the network.
 */
export const useMoney = (f: Filters) =>
  useQuery({
    queryKey: ["money", f.property, f.from, f.to, f.neighborhoods, f.steps],
    queryFn: () => apiRequest<MoneyResponse>(`/properties/${f.property}/money`, { params: commonParams(f) }),
    enabled: f.ready,
    placeholderData: keepPreviousData,
  });
