// Dev-only mock API. Imported lazily by api/client.ts, so it never ships in a production build.
// Each domain file owns its handlers; add new endpoints there, not here.
import { ApiError } from "@/types/apiResponse.type";
import { handlers as assistant } from "./assistant";
import { handlers as health } from "./health";
import { handlers as money } from "./money";
import { handlers as neighborhood } from "./neighborhood";
import { handlers as property } from "./property";
import { handlers as resource } from "./resource";
import { handlers as turn } from "./turn";
import type { Pagination } from "@/types/common.type";
import { type Method, type MockHandler, MockHttpError, isMockPage } from "./types";

const all: MockHandler[] = [...health, ...property, ...neighborhood, ...turn, ...resource, ...money, ...assistant];

// Close to a real backend, so loading states (skeletons) are visible in dev.
const LATENCY_MS = 600;

function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split("/").filter(Boolean);
  const a = path.split("?")[0].split("/").filter(Boolean);
  if (p.length !== a.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(":")) params[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return params;
}

function requestId() {
  return `mock-${Math.random().toString(16).slice(2, 10)}`;
}

export async function mockRequest<T>(
  method: Method,
  path: string,
  query: Record<string, unknown> = {},
  body?: unknown,
): Promise<{ data: T; pagination?: Pagination }> {
  await new Promise((r) => setTimeout(r, LATENCY_MS));
  for (const h of all) {
    if (h.method !== method) continue;
    const params = match(h.path, path);
    if (!params) continue;
    try {
      // Clone so a screen can never mutate the mock store by accident.
      const out = structuredClone(h.handle({ params, query, body }));
      return isMockPage(out) ? { data: out.data as T, pagination: out.pagination } : { data: out as T };
    } catch (e) {
      const id = requestId();
      if (e instanceof MockHttpError) {
        console.error(`[mock] ${method} ${path} -> ${e.status} ${e.message} (request_id ${id})`);
        throw new ApiError(e.message, id, e.errorType, e.status);
      }
      console.error(`[mock] ${method} ${path} -> 500 (request_id ${id})`, e);
      throw new ApiError("Mock handler failed", id, "InternalError", 500);
    }
  }
  const id = requestId();
  console.error(`[mock] no handler for ${method} ${path} (request_id ${id})`);
  throw new ApiError(`Not found: ${method} ${path}`, id, "NotFound", 404);
}
