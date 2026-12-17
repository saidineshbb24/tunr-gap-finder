import type { Pagination } from "@/types/common.type";

export type Method = "GET" | "POST" | "PUT" | "DELETE";

export interface MockContext {
  /** Path params, from ":name" segments in the handler path. */
  params: Record<string, string>;
  /** Query params as sent (arrays stay arrays). */
  query: Record<string, unknown>;
  body: unknown;
}

export interface MockHandler {
  method: Method;
  /** Path under /api/v1, with ":name" segments, e.g. "/turns/:turnId". */
  path: string;
  handle: (ctx: MockContext) => unknown;
}

/** Throw from a handler to return a csp-be style error (TRD 10, Errors). */
export class MockHttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public errorType = "MockError",
  ) {
    super(message);
  }
}

/** The data date every mock response uses. */
export const MOCK_AS_OF = "2026-12-17T17:00:00-07:00";

const PAGE = "__mockPage";

/** Return this from a handler for a paginated list: the client gets `pagination` beside `data`. */
export function paged<T>(items: T[], query: Record<string, unknown>, wrap: (pageItems: T[]) => unknown) {
  const size = Math.max(1, Number(query.size ?? 20));
  const page = Math.max(1, Number(query.page ?? 1));
  const total = items.length;
  const total_pages = Math.max(1, Math.ceil(total / size));
  const pagination: Pagination = { page, size, total, total_pages, has_next: page < total_pages, has_previous: page > 1 };
  return { [PAGE]: true, data: wrap(items.slice((page - 1) * size, page * size)), pagination };
}

export function isMockPage(v: unknown): v is { data: unknown; pagination: Pagination } {
  return typeof v === "object" && v !== null && PAGE in v;
}

/** Query values may arrive as a string or an array of strings. */
export function asList(v: unknown): string[] {
  if (v == null || v === "") return [];
  return (Array.isArray(v) ? v : [v]).map(String);
}

/** The move-out range of a request, as the client sends it (`from` and `to`, both inclusive). */
export interface MockRange {
  from: string;
  to: string;
  /** Length in days, snapped to the nearest preset the mocks hold numbers for (7, 14, 30, 90, 180). */
  days: 7 | 14 | 30 | 90 | 180;
}

const MOCK_PRESETS = [7, 14, 30, 90, 180] as const;

/** Reads `from` and `to`; without them it is the last 90 days to the data date, as before ranges were mocked. */
export function mockRange(query: Record<string, unknown>): MockRange {
  const to = query.to ? String(query.to) : MOCK_AS_OF.slice(0, 10);
  const len = query.from ? Math.round((Date.parse(to) - Date.parse(String(query.from))) / 86_400_000) + 1 : 90;
  if (!Number.isFinite(len) || len < 1) throw new MockHttpError(400, "from must be on or before to", "BadRequest");
  const days = MOCK_PRESETS.reduce((best, d) => (Math.abs(d - len) < Math.abs(best - len) ? d : best));
  const from = query.from ? String(query.from) : new Date(Date.parse(to) - (len - 1) * 86_400_000).toISOString().slice(0, 10);
  return { from, to, days };
}
