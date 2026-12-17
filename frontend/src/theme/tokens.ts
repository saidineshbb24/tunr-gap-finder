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

/**
 * Component colours used across S1, S2, S3 and S5 legends. CSS variables (index.css) so the dark theme can
 * re-tint them; the light values are the same as before (primary, amber, ink, subtle).
 */
export const componentColor = {
  overrun: "var(--color-comp-overrun)",
  late_start: "var(--color-comp-late-start)",
  late_assignment: "var(--color-comp-late-assignment)",
  other: "var(--color-comp-other)",
  carried_over: "var(--color-comp-other)",
} as const;
