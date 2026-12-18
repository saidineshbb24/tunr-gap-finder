// Rent helpers for the Impact view (decision D47). Rents are monthly; the server prices every figure with daily = monthly / 30.

/** Why a typed rent cannot be saved, or null when it can. The server checks the same rule. */
export function rentProblem(value: number | null | undefined, max: number): string | null {
  if (value == null || !Number.isFinite(value)) return "Enter an amount";
  if (value <= 0) return "Must be more than $0";
  if (value > max) return `Must be at most $${max.toLocaleString("en-US")}`;
  return null;
}

/** 1800 -> "$1,800/mo". */
export const perMonth = (v: number) => `$${Math.round(v).toLocaleString("en-US")}/mo`;

/** Daily rent shown beside a monthly one: 1800 / 30 -> "$60/day". */
export function perDay(monthly: number, daysPerMonth: number): string {
  const d = monthly / daysPerMonth;
  return `$${d >= 100 ? Math.round(d).toLocaleString("en-US") : d.toFixed(d % 1 === 0 ? 0 : 2)}/day`;
}

/** 8520 -> "$8.5K", 942000 -> "$0.94M", 540 -> "$540". */
export function compactMoney(v: number): string {
  if (!Number.isFinite(v)) return "-";
  const a = Math.abs(v);
  if (a >= 100_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (a >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${Math.round(v).toLocaleString("en-US")}`;
}
