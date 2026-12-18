"""Source reader (D15 seam): CSV files from the generator today, csp-be PostgreSQL later.

Reads only the csp-be-shaped source tables. It refuses to read ground truth (D2): the engine must never see it.
Timestamps are converted to the property's local time (R8), as naive datetimes, so working-time maths is simple.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import pandas as pd

from app.core.logging import get_logger

log = get_logger("engine.sources")

# Tables the engine reads, with the columns it needs.
REQUIRED: dict[str, list[str]] = {
    "property": ["property_code", "name", "local_time_zone"],
    "unit": ["unit_hmy", "unit_code", "number_of_bedrooms", "neighborhood_name", "property_code"],  # unit_type is read when present (D47)
    "work_order": ["workorder_identifier", "record_type", "created_at", "work_type", "unit_hmy"],
    "work_order_line_item": ["workorder_line_item_identifier", "workorder_identifier", "status", "created_at"],
    "service_appointments": ["service_appointment_id", "scheduled_start", "scheduled_end", "actual_start", "actual_end", "status",
                             "workorder_identifier", "workorder_line_item_identifier", "workorder_record_type", "work_type",
                             "move_out_date", "property_code", "unit_hmy"],
    "com_schedules": ["service_appointment_id", "resource_id", "resource_type", "offer_status", "scheduled_at", "is_deleted"],
    "resource": ["resource_id", "name", "resource_type"],
    "vendor": ["vendor_code"],
    "property_operating_hours": ["property_code", "day_of_week", "is_open", "open_time", "close_time"],
    "property_holidays": ["property_code", "holiday_date"],
    "manager_property": ["manager_id", "property_code"],
}
FORBIDDEN = {"ground_truth", "ground_truth_turn"}  # decision D2: never read by the engine


class SourceError(Exception):
    """A source table is missing, empty of required columns, or forbidden. Always surfaced, never swallowed."""


@dataclass
class SourceTables:
    property: pd.DataFrame
    unit: pd.DataFrame
    work_order: pd.DataFrame
    line_item: pd.DataFrame
    appointments: pd.DataFrame
    schedules: pd.DataFrame
    resource: pd.DataFrame
    vendor: pd.DataFrame
    hours: pd.DataFrame
    holidays: pd.DataFrame
    managers: pd.DataFrame


def _read(data_dir: Path, table: str) -> pd.DataFrame:
    if table in FORBIDDEN:
        raise SourceError(f"{table} is hidden ground truth and must not be read by the engine (D2)")
    path = data_dir / f"{table}.csv"
    if not path.exists():
        raise SourceError(f"missing source table file: {path}")
    df = pd.read_csv(path)
    missing = [c for c in REQUIRED[table] if c not in df.columns]
    if missing:
        raise SourceError(f"{table}.csv is missing columns {missing}")
    return df


def _to_local(df: pd.DataFrame, cols: list[str], prop_codes: pd.Series, tz_by_prop: dict[str, str]) -> None:
    """ISO strings with an offset -> naive datetimes in each row's property time zone (in place)."""
    for col in cols:
        out = pd.Series(pd.NaT, index=df.index, dtype="datetime64[ns]")
        for code, tz in tz_by_prop.items():
            m = (prop_codes == code) & df[col].notna()
            if m.any():
                out[m] = pd.to_datetime(df.loc[m, col], utc=True).dt.tz_convert(tz).dt.tz_localize(None)
        df[col] = out


def load_sources(data_dir: Path | str) -> SourceTables:
    data_dir = Path(data_dir)
    if not data_dir.is_dir():
        raise SourceError(f"data directory not found: {data_dir}")
    t = {name: _read(data_dir, name) for name in REQUIRED}
    tz = dict(zip(t["property"].property_code, t["property"].local_time_zone))
    unit_prop = t["unit"].set_index("unit_hmy").property_code

    sa = t["service_appointments"]
    _to_local(sa, ["scheduled_start", "scheduled_end", "actual_start", "actual_end"], sa.property_code, tz)
    sa["move_out_date"] = pd.to_datetime(sa.move_out_date).dt.date

    wo = t["work_order"]
    wo_prop = wo.unit_hmy.map(unit_prop)
    _to_local(wo, ["created_at"], wo_prop, tz)

    li = t["work_order_line_item"]
    li_prop = li.workorder_identifier.map(wo.set_index("workorder_identifier").unit_hmy).map(unit_prop)
    _to_local(li, ["created_at"], li_prop, tz)

    com = t["com_schedules"]
    com_prop = com.service_appointment_id.map(sa.set_index("service_appointment_id").property_code)
    _to_local(com, ["scheduled_at"], com_prop, tz)
    com["is_deleted"] = com.is_deleted.astype(bool)

    hol = t["property_holidays"]
    hol["holiday_date"] = pd.to_datetime(hol.holiday_date).dt.date

    log.info("[Sources] loaded %s: %d appointments, %d work orders, %d units", data_dir, len(sa), len(wo), len(t["unit"]))
    return SourceTables(property=t["property"], unit=t["unit"], work_order=wo, line_item=li, appointments=sa, schedules=com,
                        resource=t["resource"], vendor=t["vendor"], hours=t["property_operating_hours"], holidays=hol,
                        managers=t["manager_property"])
