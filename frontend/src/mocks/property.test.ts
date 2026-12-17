import { describe, expect, it } from "vitest";
import type { PropertySummary, TurnListItem } from "@/types/property.type";
import { handlers } from "./property";
import { mockRange } from "./types";

const TO = "2026-12-17";
const fromFor = (days: number) => new Date(Date.parse(TO) - (days - 1) * 86_400_000).toISOString().slice(0, 10);
const call = (path: string, query: Record<string, unknown>) => {
  const h = handlers.find((x) => x.path === path)!;
  return h.handle({ params: { code: "BUCK01" }, query, body: undefined });
};

describe("mock ranges", () => {
  it("snaps from and to to the preset and rejects a reversed range", () => {
    expect(mockRange({ from: fromFor(7), to: TO }).days).toBe(7);
    expect(mockRange({ from: fromFor(180), to: TO }).days).toBe(180);
    expect(mockRange({}).days).toBe(90);
    expect(() => mockRange({ from: "2026-12-18", to: TO })).toThrow();
  });

  for (const days of [7, 14, 30, 90, 180]) {
    it(`tells one story for the last ${days} days`, () => {
      const q = { from: fromFor(days), to: TO };
      const s = call("/properties/:code/summary", q) as PropertySummary;
      const page = call("/properties/:code/turns", { ...q, size: 200 }) as { data: { turns: TurnListItem[] } };
      const turns = page.data.turns;

      // Every turn in the table moved out in the range, and the tiles count at least the open ones it lists.
      expect(turns.every((t) => t.move_out_date >= q.from && t.move_out_date <= TO)).toBe(true);
      // The tiles count exactly the open turns the table lists, so the Turns tab counts match the rows.
      const n = (st: TurnListItem["status"]) => turns.filter((t) => t.status === st).length;
      expect(s.tiles.late).toBe(n("late"));
      expect(s.tiles.at_risk).toBe(n("at_risk"));
      expect(s.tiles.in_progress).toBe(n("late") + n("at_risk") + n("on_track"));

      // Monthly bars add up to the component bars, within rounding to half days.
      const total = s.days_lost_by_component.reduce((a, c) => a + c.days, 0);
      const months = s.days_lost_by_month ?? [];
      expect(Math.abs(months.reduce((a, m) => a + m.days, 0) - total)).toBeLessThanOrEqual(months.length * 0.25);

      // The trend ends on the tile values, so the sparkline and the number agree.
      const last = s.tiles.trend?.at(-1);
      if (last) {
        expect(last.late).toBe(s.tiles.late);
        expect(last.in_progress).toBe(s.tiles.in_progress);
      }
    });
  }
});
