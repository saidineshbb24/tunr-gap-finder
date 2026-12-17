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
  if (useMocks) {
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
