// Colours for code that cannot use Tailwind classes (recharts, inline SVG, antd theme).
// Keep in step with the @theme block in index.css.

// TRD 11.6: days lost = warning orange, recovered days = brand blue, late = failure red.
export const colors = {
  brand: "#1d6ade",
  failure: "#bd0b43",
  warning: "#cc5806",

  primary: "#2563eb",
  primary400: "#3b82f6",
  primary300: "#60a5fa",
  primary200: "#bfdbfe",
  primary100: "#dbeafe",
  ink: "#0f172a",
  ink2: "#334155",
  muted: "#64748b",
  subtle: "#94a3b8",
  line: "#e8ebf0",
  lineSoft: "#eef0f4",
  well: "#f6f7f9",
  track: "#eef1f5",
  barIdle: "#e6e9ee",
  late: "#dc2626",
  risk: "#b45309",
  amber: "#f59e0b",
} as const;

/** Component colours used across S1, S2, S3 and S5 legends. */
export const componentColor = {
  overrun: colors.primary,
  late_start: colors.amber,
  late_assignment: colors.ink,
  other: colors.subtle,
  carried_over: colors.subtle,
} as const;
