"""Step mapping (decision D8): work_type is free text, so steps come from backend/config/step_map.json. First rule wins.

A rule can map to a step, exclude the work from the turn (work that happens before move-out), or mark it as rework under
Final QA (work for failed items, D21)."""
from __future__ import annotations

import json
from pathlib import Path

# Every work order type is its own step. This is the usual order, used only to place steps that have not started and have no booked
# time. A turn's real order varies between Inspection (first) and Final QA (last), and is taken from what actually happened.
STEPS = ["Inspection", "Repairs", "Paint", "Pest Control", "Grounds", "Flooring", "Cleaning", "Re-Key", "Preventative Maintenance",
         "In-House Punch", "Final QA"]


class StepMapper:
    def __init__(self, config: dict):
        self.rules, self.fallback = config["rules"], config["fallback"]

    @classmethod
    def from_file(cls, path: Path | str) -> "StepMapper":
        return cls(json.loads(Path(path).read_text()))

    def _match(self, record_type: str, work_type: str) -> dict | None:
        wt = "" if work_type is None else str(work_type)
        for r in self.rules:
            if r.get("record_type") not in (None, record_type):
                continue
            if wt in r.get("work_type_equals", []) or any(k in wt for k in r.get("work_type_contains", [])):
                return r
        return None

    def map(self, record_type: str, work_type: str) -> tuple[str | None, bool]:
        """Returns (step, unmapped). step is None when the work is excluded from the turn (it happens before move-out).
        An unknown Technician Work type becomes Repairs and is recorded as a data issue."""
        r = self._match(record_type, work_type)
        if r is None:
            return self.fallback["step"], True
        return r["step"], False

    def is_rework(self, record_type: str, work_type: str) -> bool:
        r = self._match(record_type, work_type)
        return bool(r and r.get("rework"))
