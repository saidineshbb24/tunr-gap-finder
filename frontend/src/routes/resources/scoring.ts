// Display rules for the S4 scorecard (TRD 11.5). The engine computes every number; these only decide emphasis.
import type { ResourceScore } from "@/types/resource.type";

/** Assignment to start counts as a long start lag at this multiple of the step median or more. */
export const LONG_START_LAG_RATIO = 1.5;
/** On-time share below this is marked. */
export const LOW_ON_TIME = 0.6;
/** Own days lost per job at or above this is marked. */
export const HIGH_OWN_DAYS = 1.0;

/** Own days lost per job: late start plus overrun, the resource-owned components (F24). Null when both are missing. */
export function ownDaysPerJob(r: ResourceScore): number | null {
  if (r.avg_late_start == null && r.avg_overrun == null) return null;
  return Math.round(((r.avg_late_start ?? 0) + (r.avg_overrun ?? 0)) * 100) / 100;
}

/** Assignment-to-start as a multiple of the step median, or null if either is missing. */
export function startLagRatio(r: ResourceScore): number | null {
  const m = r.step_p50_assign_to_start;
  if (r.p50_assign_to_start == null || m == null || m <= 0) return null;
  return r.p50_assign_to_start / m;
}

export const flags = {
  startLag: (r: ResourceScore) => (startLagRatio(r) ?? 0) >= LONG_START_LAG_RATIO,
  onTime: (r: ResourceScore) => r.on_time_pct != null && r.on_time_pct < LOW_ON_TIME,
  ownDays: (r: ResourceScore) => (ownDaysPerJob(r) ?? 0) >= HIGH_OWN_DAYS,
};

/** The resources with the longest start lag against their step median, for the two spotlight cards. */
export function spotlights(rows: ResourceScore[], n = 2): ResourceScore[] {
  return rows
    .filter(flags.startLag)
    .sort((a, b) => (startLagRatio(b) ?? 0) - (startLagRatio(a) ?? 0))
    .slice(0, n);
}

/** "1.9 d"; missing values show as "-" so messy data never breaks a row. */
export function formatDays(v: number | null | undefined): string {
  return v == null || Number.isNaN(v) ? "-" : `${v.toFixed(1)} d`;
}

/** Avatar tints from the Figma table, given out in the order the API returns resources. */
export const AVATAR_TONES = [
  { bg: "bg-[#2563eb1f]", text: "text-primary" },
  { bg: "bg-[#0f172a1f]", text: "text-ink" },
  { bg: "bg-[#7c3aed1f]", text: "text-[#7c3aed]" },
  { bg: "bg-[#0f766e1f]", text: "text-[#0f766e]" },
  { bg: "bg-[#be185d1f]", text: "text-[#be185d]" },
  { bg: "bg-[#b453091f]", text: "text-risk" },
] as const;

export const TYPE_LABEL = { internal: "Internal", external: "External" } as const;
export const TYPE_ROLE = { internal: "Internal technician", external: "External vendor" } as const;

/** Work time people can picture: hours under one working day ("4.1 h"), working days from there ("2.3 d"). */
export function formatWork(days: number | null | undefined, hoursPerDay: number): string {
  if (days == null || Number.isNaN(days)) return "-";
  return Math.abs(days) < 1 ? `${(days * hoursPerDay).toFixed(1)} h` : `${days.toFixed(1)} d`;
}
