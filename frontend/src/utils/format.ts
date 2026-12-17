import dayjs from "dayjs";
import type { ComponentOrCarried, TurnStatus } from "@/types/common.type";

/**
 * Times carry the property's offset (TRD 10). Parsing a full timestamp would move it into the browser's
 * time zone and can shift the day, so read the calendar date straight from the string.
 */
function wallDate(value: string) {
  const m = /^\d{4}-\d{2}-\d{2}/.exec(value);
  return dayjs(m ? m[0] : value);
}

/** "2026-12-25" -> "25 Dec". Empty or bad input -> "-" so messy data never crashes a row. */
export function formatDay(value: string | null | undefined): string {
  if (!value) return "-";
  const d = wallDate(value);
  return d.isValid() ? d.format("D MMM") : "-";
}

/** "2026-12-19" -> "Sat 19 Dec". */
export function formatWeekday(value: string | null | undefined): string {
  if (!value) return "-";
  const d = wallDate(value);
  return d.isValid() ? d.format("ddd D MMM") : "-";
}

/** Times are kept in the property's offset, so read the wall clock straight from the string. */
export function formatDayTime(value: string | null | undefined): string {
  if (!value) return "-";
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(value);
  if (!m) return formatDay(value);
  return `${formatDay(m[1])} ${m[2]}`;
}

/** 6 -> "+6.0 d", -1 -> "-1.0 d". */
export function formatSlip(days: number | null | undefined, unit = " d"): string {
  if (days == null || Number.isNaN(days)) return "-";
  const sign = days > 0 ? "+" : days < 0 ? "-" : "";
  return `${sign}${Math.abs(days).toFixed(1)}${unit}`;
}

export function formatPct(fraction: number | null | undefined): string {
  if (fraction == null || Number.isNaN(fraction)) return "-";
  return `${Math.round(fraction * 100)}%`;
}

export function formatMoney(value: number, compact = false): string {
  if (compact) {
    if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
    if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  }
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

export const COMPONENT_LABEL: Record<ComponentOrCarried, string> = {
  late_assignment: "Late assignment",
  late_start: "Late start",
  overrun: "Overrun",
  other: "Other",
  carried_over: "Carried over",
};

export const STATUS_LABEL: Record<TurnStatus, string> = {
  late: "Needs attention", // the status: planned move-in ready has passed (still `late` in code and the API)
  at_risk: "At risk",
  on_track: "On track",
  completed: "Completed",
};

/** Two-letter initials for a resource or neighborhood avatar. */
export function initials(name: string): string {
  const parts = name.replace(/[^A-Za-z ]/g, " ").split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
