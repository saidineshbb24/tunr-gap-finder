import axios from "axios";
import { ApiError, type ApiResponse } from "@/types/apiResponse.type";
import type { Pagination } from "@/types/common.type";

const http = axios.create({ baseURL: "/api/v1" });

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  params?: Record<string, unknown>;
  body?: unknown;
}

/**
 * Dev-only mock layer (src/mocks). Its JSON follows TRD section 10, so turning it off changes nothing else.
 * On by default in `npm run dev`; set VITE_USE_MOCKS=false to hit the real backend. Never in a production build.
 */
const useMocks = import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS !== "false";

/**
 * Paths the backend already serves. These always go to the real API, even with mocks on, so a screen can go live on its own.
 * When a screen is integrated, add its paths here and delete their handlers from src/mocks.
 */
const LIVE_PATHS: RegExp[] = [
  /^\/health$/, // AppGate: the real backend must have loaded its data before a live screen shows
  /^\/properties$/, // S1 property switcher and the data date
  /^\/properties\/[^/]+\/summary$/, // S1 tiles, charts and insights
  /^\/properties\/[^/]+\/turns$/, // S1 action table and move-in calendar
  /^\/properties\/[^/]+\/money$/, // S1 welcome banner (minimal O1 shape)
  /^\/turns\/[^/]+$/, // S3 turn detail: ids come from the live turn list, so the mock turns would never match them
  /^\/turns\/[^/]+\/steps\/[^/]+\/planned-finish$/, // S3 override set and remove
  /^\/properties\/[^/]+\/resources(\/[^/]+)?$/, // S4 scorecard and one resource's detail
  /^\/properties\/[^/]+\/rents(\/units\/[^/]+)?$/, // Impact rent settings (D47): read, save, and one unit's rent
];

export const isLivePath = (path: string) => LIVE_PATHS.some((re) => re.test(path.split("?")[0]));

export interface Paged<T> {
  data: T;
  pagination: Pagination;
}

/** One place that unwraps the envelope. Failures keep the request_id so the UI can show it. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return (await request<T>(path, options)).data;
}

/** For paginated lists: csp-be puts `pagination` beside `data` in the envelope (TRD 10). */
export async function apiRequestPaged<T>(path: string, options: RequestOptions = {}): Promise<Paged<T>> {
  const res = await request<T>(path, options);
  if (!res.pagination) throw new ApiError(`Expected pagination from ${path}`, undefined, "BadResponse");
  return { data: res.data, pagination: res.pagination };
}

async function request<T>(path: string, options: RequestOptions): Promise<{ data: T; pagination?: Pagination }> {
  const { method = "GET", params, body } = options;
  if (useMocks && !isLivePath(path)) {
    const { mockRequest } = await import("@/mocks");
    return mockRequest<T>(method, path, params, body);
  }
  try {
    const res = await http.request<ApiResponse<T> & { pagination?: Pagination }>({ url: path, method, params, data: body, paramsSerializer: { indexes: null } });
    return { data: res.data.data, pagination: res.data.pagination };
  } catch (e) {
    if (axios.isAxiosError(e)) {
      const res = e.response?.data as Partial<ApiResponse<unknown>> | undefined;
      throw new ApiError(res?.message ?? e.message, res?.request_id ?? e.response?.headers["x-request-id"], res?.error_type, e.response?.status);
    }
    throw e;
  }
}
