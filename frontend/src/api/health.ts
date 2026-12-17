import { type UseQueryOptions, useQuery } from "@tanstack/react-query";
import { apiRequest } from "./client";

export interface Health { status: string; service: string; data_dir_exists: boolean; data_loaded: boolean }

export const useHealth = (opts?: { refetchInterval?: UseQueryOptions<Health>["refetchInterval"]; enabled?: boolean }) =>
  useQuery({ queryKey: ["health"], queryFn: () => apiRequest<Health>("/health"), retry: false, ...opts });
