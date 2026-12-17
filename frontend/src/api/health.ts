import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "./client";

export interface Health { status: string; service: string; data_dir_exists: boolean; data_loaded: boolean }

export const useHealth = () => useQuery({ queryKey: ["health"], queryFn: () => apiRequest<Health>("/health"), retry: false });
