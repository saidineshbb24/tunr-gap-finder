import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { RentsResponse, RentsUpdate } from "@/types/rents.type";
import { apiRequest } from "./client";

// Rent settings (decision D47). Saved on the server and shared by everyone, so every money figure is priced the same way.
export const rentsKey = (property: string) => ["rents", property] as const;

const path = (property: string) => `/properties/${encodeURIComponent(property)}/rents`;

/** Only fetched when the rent drawer or the Impact view needs it (performance rule 4). */
export const useRents = (property: string, enabled = true) =>
  useQuery({
    queryKey: rentsKey(property),
    queryFn: () => apiRequest<RentsResponse>(path(property)),
    enabled: enabled && Boolean(property),
  });

/** Every figure priced with rent. Refreshed after a rent is saved, so no screen keeps an old price. */
const PRICED = ["money", "summary", "turns", "resources", "resource", "turn", "neighborhoods"];

function refreshPriced(qc: QueryClient) {
  return qc.invalidateQueries({ predicate: (q) => PRICED.includes(String(q.queryKey[0])) });
}

/** The default rent and the rent per unit type, saved together. */
export function useSaveRents(property: string) {
  const qc = useQueryClient();
  return useMutation<RentsResponse, Error, RentsUpdate>({
    mutationFn: (body) => apiRequest<RentsResponse>(path(property), { method: "PUT", body }),
    onSuccess: (data) => {
      qc.setQueryData(rentsKey(property), data);
      void refreshPriced(qc);
    },
  });
}

interface Snapshot {
  previous: RentsResponse | undefined;
}

/** One unit's own rent, or null to clear it. The row changes at once and goes back exactly as it was if the save fails. */
export function useSaveUnitRent(property: string) {
  const qc = useQueryClient();
  return useMutation<RentsResponse, Error, { unitCode: string; monthly: number | null }, Snapshot>({
    mutationFn: ({ unitCode, monthly }) =>
      apiRequest<RentsResponse>(`${path(property)}/units/${encodeURIComponent(unitCode)}`, { method: "PUT", body: { monthly } }),
    onMutate: async ({ unitCode, monthly }) => {
      const key = rentsKey(property);
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<RentsResponse>(key);
      if (previous) {
        qc.setQueryData<RentsResponse>(key, {
          ...previous,
          units: previous.units.map((u) => {
            if (u.unit_code !== unitCode) return u;
            if (monthly != null) return { ...u, monthly, effective_monthly: monthly, source: "unit" };
            const typeRent = previous.types.find((t) => t.unit_type === u.unit_type)?.monthly ?? null;
            return { ...u, monthly: null, effective_monthly: typeRent ?? previous.default_monthly, source: typeRent != null ? "type" : "default" };
          }),
        });
      }
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) qc.setQueryData(rentsKey(property), ctx.previous);
    },
    onSuccess: (data) => {
      qc.setQueryData(rentsKey(property), data);
      void refreshPriced(qc);
    },
  });
}
