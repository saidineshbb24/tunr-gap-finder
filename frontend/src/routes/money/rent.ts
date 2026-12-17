import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

// Rent per vacant day (TRD 11.5, A3). Kept in the URL as `rent_per_day` so a shared link shows the same figures.
export const RENT_MIN = 30;
export const RENT_MAX = 120;
export const RENT_STEP = 5;
export const RENT_DEFAULT = 60;
/** The editable pill accepts more than the slider shows, for homes that rent above $120 a day. */
export const RENT_INPUT_MAX = 1000;

export function parseRent(raw: string | null): number | null {
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 && n <= RENT_INPUT_MAX ? Math.round(n) : null;
}

/** URL value first, then the server's default, then $60. */
export function useRent(serverDefault: number | undefined) {
  const [params, setParams] = useSearchParams();
  const rent = parseRent(params.get("rent_per_day")) ?? (serverDefault && serverDefault > 0 ? serverDefault : RENT_DEFAULT);
  const setRent = useCallback(
    (next: number) =>
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          p.set("rent_per_day", String(Math.round(Math.min(RENT_INPUT_MAX, Math.max(1, next)))));
          return p;
        },
        { replace: true },
      ),
    [setParams],
  );
  return { rent, setRent };
}

/** 8520 -> "$8.5K", 942000 -> "$0.94M", 540 -> "$540". */
export function compactMoney(v: number): string {
  if (!Number.isFinite(v)) return "-";
  const a = Math.abs(v);
  if (a >= 100_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (a >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${Math.round(v).toLocaleString("en-US")}`;
}
