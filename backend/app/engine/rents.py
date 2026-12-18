"""Rent per property (decision D47): a default monthly rent, an optional rent per unit type and an optional rent per unit.

The rent that prices a unit is the unit's own rent, else its type's rent, else the property default. Daily rent is monthly / 30.
Stored as {property_code: {default_monthly, by_type, by_unit, updated_at}} in a JSON file beside the overrides (D9). Shared by
everyone who uses the API. A property with no entry uses DEFAULT_MONTHLY_RENT and no type or unit rents.
"""
from __future__ import annotations

import copy
import json
import math
import threading
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

import pandas as pd

from app.engine.errors import InvalidRent, RentStoreError, UnitNotFound

DEFAULT_MONTHLY_RENT = 1800.0  # A3: an assumption, not from the KPI report ($60 a day, the earlier single rate, times 30)
DAYS_PER_MONTH = 30
MAX_MONTHLY_RENT = 100_000.0   # anything above this is a typing mistake, not a rent
TYPE_ORDER = ("Studio", "1BR", "2BR", "3BR", "4BR")


@dataclass(frozen=True)
class UnitInfo:
    unit_code: str
    unit_type: str
    bedrooms: int


def unit_type_for(bedrooms: int, given: str | None = None) -> str:
    """The unit type from the data, or one made from the bedroom count when the column is missing."""
    if isinstance(given, str) and given.strip():
        return given.strip()
    return "Studio" if int(bedrooms) <= 0 else f"{int(bedrooms)}BR"


def build_units(unit: pd.DataFrame) -> dict[str, dict[str, UnitInfo]]:
    """property_code -> unit_code -> UnitInfo, from the unit table."""
    has_type = "unit_type" in unit.columns
    out: dict[str, dict[str, UnitInfo]] = {}
    for r in unit.itertuples():
        beds = int(r.number_of_bedrooms) if pd.notna(r.number_of_bedrooms) else 0
        ut = unit_type_for(beds, getattr(r, "unit_type", None) if has_type else None)
        out.setdefault(str(r.property_code), {})[str(r.unit_code)] = UnitInfo(str(r.unit_code), ut, beds)
    return out


def check_amount(value, what: str) -> float:
    """A monthly rent must be a finite number above 0 and at most MAX_MONTHLY_RENT."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise InvalidRent(f"{what} must be a number")
    v = float(value)
    if not math.isfinite(v) or v <= 0:
        raise InvalidRent(f"{what} must be more than 0")
    if v > MAX_MONTHLY_RENT:
        raise InvalidRent(f"{what} must be at most {MAX_MONTHLY_RENT:,.0f} a month")
    return round(v, 2)


@dataclass
class PropertyRents:
    default_monthly: float = DEFAULT_MONTHLY_RENT
    by_type: dict[str, float] = field(default_factory=dict)
    by_unit: dict[str, float] = field(default_factory=dict)
    updated_at: datetime | None = None

    def monthly(self, unit: UnitInfo | None) -> tuple[float, str]:
        """The monthly rent for a unit and where it came from: unit, type or default."""
        if unit is not None:
            if unit.unit_code in self.by_unit:
                return self.by_unit[unit.unit_code], "unit"
            if unit.unit_type in self.by_type:
                return self.by_type[unit.unit_type], "type"
        return self.default_monthly, "default"


class RentStore:
    """In-memory rents with an optional JSON file behind it. One writer: the API process."""

    def __init__(self, path: Path | str | None = None):
        self.path = Path(path) if path else None
        self.props: dict[str, PropertyRents] = {}
        self._lock = threading.Lock()  # the API runs sync routes in a thread pool
        if self.path and self.path.exists():
            try:
                raw = json.loads(self.path.read_text() or "{}")
                if not isinstance(raw, dict):
                    raise ValueError("expected an object keyed by property code")
                for code, r in raw.items():
                    self.props[code] = PropertyRents(
                        check_amount(r["default_monthly"], f"{code} default rent"),
                        {t: check_amount(v, f"{code} {t} rent") for t, v in (r.get("by_type") or {}).items()},
                        {u: check_amount(v, f"{code} {u} rent") for u, v in (r.get("by_unit") or {}).items()},
                        datetime.fromisoformat(r["updated_at"]) if r.get("updated_at") else None)
            except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
                raise RentStoreError(f"cannot read rents file {self.path}: {e}") from e

    def get(self, prop: str) -> PropertyRents:
        return self.props.get(prop) or PropertyRents()

    def _save(self) -> None:
        if not self.path:
            return
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(json.dumps({code: {"default_monthly": r.default_monthly, "by_type": r.by_type, "by_unit": r.by_unit,
                                              "updated_at": r.updated_at.isoformat() if r.updated_at else None}
                                       for code, r in self.props.items()}, indent=1))
            tmp.replace(self.path)
        except OSError as e:
            raise RentStoreError(f"cannot write rents file {self.path}: {e}") from e

    def _apply(self, prop: str, change) -> PropertyRents:
        """Change one property's rents and save. A failed save restores the old rents, so memory and file always agree."""
        with self._lock:
            before = copy.deepcopy(self.props.get(prop))
            new = copy.deepcopy(self.get(prop))
            change(new)
            new.updated_at = datetime.now().replace(microsecond=0)
            self.props[prop] = new
            try:
                self._save()
            except RentStoreError:
                if before is None:
                    self.props.pop(prop, None)
                else:
                    self.props[prop] = before
                raise
            return new

    def set_rents(self, prop: str, default_monthly, by_type: dict, known_types: set[str]) -> PropertyRents:
        """Set the default and the type rents. A type sent as None goes back to the default; a type not sent keeps its rent."""
        default = check_amount(default_monthly, "Default rent")
        unknown = sorted(t for t in by_type if t not in known_types)
        if unknown:
            raise InvalidRent(f"Unknown unit type {', '.join(unknown)}. Use one of {', '.join(sorted(known_types, key=_type_key))}")
        checked = {t: (None if v is None else check_amount(v, f"{t} rent")) for t, v in by_type.items()}

        def change(r: PropertyRents):
            r.default_monthly = default
            for t, v in checked.items():
                if v is None:
                    r.by_type.pop(t, None)
                else:
                    r.by_type[t] = v
        return self._apply(prop, change)

    def set_unit_rent(self, prop: str, unit_code: str, monthly, units: dict[str, UnitInfo]) -> PropertyRents:
        """Set one unit's own rent, or clear it with None so the unit falls back to its type or the default."""
        if unit_code not in units:
            raise UnitNotFound(unit_code)
        value = None if monthly is None else check_amount(monthly, f"{unit_code} rent")

        def change(r: PropertyRents):
            if value is None:
                r.by_unit.pop(unit_code, None)
            else:
                r.by_unit[unit_code] = value
        return self._apply(prop, change)


def _type_key(t: str) -> tuple[int, str]:
    return (TYPE_ORDER.index(t) if t in TYPE_ORDER else len(TYPE_ORDER), t)


class RentBook:
    """Rents joined to the units: what the money figures and the rent settings read."""

    def __init__(self, store: RentStore, units: dict[str, dict[str, UnitInfo]]):
        self.store, self.units = store, units

    def daily_rent(self, prop: str, unit_code: str) -> float:
        return self.store.get(prop).monthly(self.units.get(prop, {}).get(unit_code))[0] / DAYS_PER_MONTH

    def known_types(self, prop: str) -> set[str]:
        return {u.unit_type for u in self.units.get(prop, {}).values()}

    def view(self, prop: str) -> dict:
        r = self.store.get(prop)
        units = sorted(self.units.get(prop, {}).values(), key=lambda u: u.unit_code)
        counts: dict[str, int] = {}
        for u in units:
            counts[u.unit_type] = counts.get(u.unit_type, 0) + 1
        rows = []
        for u in units:
            monthly, source = r.monthly(u)
            rows.append({"unit_code": u.unit_code, "unit_type": u.unit_type, "bedrooms": u.bedrooms, "monthly": r.by_unit.get(u.unit_code),
                         "effective_monthly": monthly, "source": source})
        return {"property_code": prop, "default_monthly": r.default_monthly, "days_per_month": DAYS_PER_MONTH,
                "max_monthly": MAX_MONTHLY_RENT, "updated_at": r.updated_at,
                "types": [{"unit_type": t, "units": counts[t], "monthly": r.by_type.get(t)} for t in sorted(counts, key=_type_key)],
                "units": rows}
