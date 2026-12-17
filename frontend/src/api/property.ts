import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { commonParams, type Filters } from "@/hooks/useFilters";
import type { Component, TurnStatus } from "@/types/common.type";
import type { PropertiesResponse, PropertySummary, TurnSort, TurnsResponse } from "@/types/property.type";
import { apiRequest, apiRequestPaged } from "./client";

const LONG = 30 * 60_000; // properties never change in a session (performance rule 3)

export const useProperties = () =>
  useQuery({ queryKey: ["properties"], queryFn: () => apiRequest<PropertiesResponse>("/properties"), staleTime: LONG });

export const usePropertySummary = (f: Filters) =>
  useQuery({
    queryKey: ["summary", f.property, f.from, f.to, f.neighborhoods, f.steps],
    queryFn: () => apiRequest<PropertySummary>(`/properties/${f.property}/summary`, { params: commonParams(f) }),
    enabled: f.ready,
    placeholderData: keepPreviousData,
  });

export interface TurnQuery {
  status?: TurnStatus[];
  component?: Component;
  resourceId?: string;
  openOnly?: boolean;
  sort?: TurnSort;
  page?: number;
  size?: number;
}

export const usePropertyTurns = (f: Filters, q: TurnQuery) =>
  useQuery({
    queryKey: ["turns", f.property, f.from, f.to, f.neighborhoods, f.steps, q],
    queryFn: () =>
      apiRequestPaged<TurnsResponse>(`/properties/${f.property}/turns`, {
        params: { ...commonParams(f), status: q.status, component: q.component, resource_id: q.resourceId, open_only: q.openOnly, sort: q.sort ?? "slip_desc", page: q.page ?? 1, size: q.size ?? 20 },
      }),
    enabled: f.ready,
    placeholderData: keepPreviousData,
  });
