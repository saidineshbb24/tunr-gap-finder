// Plain-language reasons for a turn's status, shared by the action table and the Move-in ready calendar.
import type { Component } from "@/types/common.type";
import type { TurnListItem } from "@/types/property.type";

const VERB: Record<Component, string> = {
  overrun: "overran",
  late_start: "started late",
  late_assignment: "was assigned late",
  other: "lost",
};

const days = (d: number) => `${d % 1 === 0 ? d.toFixed(0) : d.toFixed(1)} ${d === 1 ? "day" : "days"}`;

/** "Flooring overran 4 days", or a plain status line when nothing was lost. */
export function turnReason(t: TurnListItem): string {
  if (t.status === "completed") return "Finished on plan";
  if (!t.primary_cause || !t.root_step || t.slip_days <= 0) return "On plan";
  return `${t.root_step} ${VERB[t.primary_cause]} ${days(t.root_step_days ?? t.slip_days)}`;
}

