import axios from "axios";
import { ApiError, type ApiResponse } from "@/types/apiResponse.type";

const http = axios.create({ baseURL: "/api/v1" });

/** One place that unwraps the envelope. Failures keep the request_id so the UI can show it. */
export async function apiRequest<T>(path: string, params?: Record<string, unknown>): Promise<T> {
  try {
    const res = await http.get<ApiResponse<T>>(path, { params });
    return res.data.data;
  } catch (e) {
    if (axios.isAxiosError(e)) {
      const body = e.response?.data as Partial<ApiResponse<unknown>> | undefined;
      throw new ApiError(body?.message ?? e.message, body?.request_id ?? e.response?.headers["x-request-id"], body?.error_type);
    }
    throw e;
  }
}
