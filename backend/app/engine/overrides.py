"""Overrides (TRD 9, decision D26): a manager's own planned finish for a step.

The ORIGINAL plan never changes: slip, gaps, the breakdown and late status keep using it. An override is shown beside it as the
manager's plan, which chains forward from the LATER of the override and that step's actual or predicted finish. Stored as
{turn_id, step, planned_finish, reason, set_at}; the latest per step wins and earlier ones are kept as history. Removing an override
is recorded the same way (a later entry with no date), so history is never lost.
"""
from __future__ import annotations

import json
import threading
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from app.engine.errors import OverrideStoreError


@dataclass(frozen=True)
class Override:
    turn_id: str
    step: str
    planned_finish: datetime | None  # None records the removal of an earlier override
    reason: str
    set_at: datetime


class OverrideStore:
    """In-memory list with an optional JSON file behind it (decision D9). One writer: the API process."""

    def __init__(self, path: Path | str | None = None):
        self.path = Path(path) if path else None
        self.entries: list[Override] = []
        self._lock = threading.Lock()  # the API runs sync routes in a thread pool
        if self.path and self.path.exists():
            try:
                raw = json.loads(self.path.read_text() or "[]")
                self.entries = [Override(r["turn_id"], r["step"], datetime.fromisoformat(r["planned_finish"]) if r["planned_finish"] else None,
                                         r.get("reason", ""), datetime.fromisoformat(r["set_at"])) for r in raw]
            except (OSError, ValueError, KeyError, TypeError) as e:
                raise OverrideStoreError(f"cannot read overrides file {self.path}: {e}") from e

    def _save(self) -> None:
        if not self.path:
            return
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(json.dumps([{"turn_id": e.turn_id, "step": e.step, "planned_finish": e.planned_finish.isoformat() if e.planned_finish else None,
                                        "reason": e.reason, "set_at": e.set_at.isoformat()} for e in self.entries], indent=1))
            tmp.replace(self.path)
        except OSError as e:
            raise OverrideStoreError(f"cannot write overrides file {self.path}: {e}") from e

    def add(self, entry: Override) -> None:
        with self._lock:
            self.entries.append(entry)
            try:
                self._save()
            except OverrideStoreError:
                self.entries.pop()  # keep memory and file the same: a failed save is not a saved override
                raise

    def current(self, turn_id: str) -> dict[str, Override]:
        """The latest entry per step that still holds a date."""
        latest: dict[str, Override] = {}
        for e in self.entries:
            if e.turn_id == turn_id:
                latest[e.step] = e
        return {s: e for s, e in latest.items() if e.planned_finish is not None}

    def history(self, turn_id: str) -> list[Override]:
        return [e for e in self.entries if e.turn_id == turn_id]
