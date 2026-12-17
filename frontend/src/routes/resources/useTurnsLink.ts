import { useCallback } from "react";
import { useFilterSearch } from "@/hooks/useFilters";

/** Link to the dashboard turn list filtered by one resource, keeping the global filters (TRD 11.5 row click). */
export function useTurnsLink() {
  const search = useFilterSearch();
  return useCallback(
    (resourceId: string) => {
      const p = new URLSearchParams(search);
      p.set("resource_id", resourceId);
      return `/?${p.toString()}`;
    },
    [search],
  );
}
