#!/usr/bin/env python3
"""Turn Gap Finder synthetic data generator.

Builds against TRD 0.1 (draft) and docs/data-generator-prompt.md (decisions D1 to D6).

Writes csp-be-shaped source tables, a hidden ground truth, a turn index, optional ML
features, schema.sql, a psql load script and a validation report. It never computes
turn_step, step_estimates, resource_performance or dashboard_rollup: the app derives those (D2).

All data is synthetic. Calibration targets come from property_calibration.csv, which lives
outside the repo and is never committed (D3).

Usage:
  python generator/generate_turn_data.py --properties 2 --seed 42 --out ./out \
      --calibration /path/to/property_calibration.csv
"""
from __future__ import annotations

import argparse
import bisect
import json
import math
import sys
import time as _time
import uuid
from datetime import date, datetime, time, timedelta
from pathlib import Path
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
from faker import Faker

# --------------------------------------------------------------------------------------
# Constants
# --------------------------------------------------------------------------------------
AS_OF_DATE = date(2026, 12, 16)
AS_OF = datetime(2026, 12, 16, 17, 0)  # history ends at close of business, local time
ML_CUTOFF = date(2026, 7, 1)

# Each work order type is its own step. STEPS is the usual order; a turn's real order varies between Inspection (first) and
# Final QA (last), and each step waits for the one before it in that turn's order (D22, strictly one after another).
STEPS = ["Inspection", "Repairs", "Paint", "Pest Control", "Grounds", "Flooring", "Cleaning", "Re-Key", "Preventative Maintenance",
         "In-House Punch", "Final QA"]
SHARE = {"Inspection": .08, "Repairs": .28, "Paint": .20, "Flooring": .20, "Cleaning": .10, "Final QA": .06,
         "Pest Control": .03, "Grounds": .04, "Re-Key": .03, "Preventative Maintenance": .04, "In-House Punch": .06}
# The problem neighborhood (overlay): flooring is more often needed there and runs 2 to 5 working days over. Keep its presence moderate:
# if the problem neighborhood does about half of all flooring jobs, the property-wide flooring baseline is mostly its own slow times
# and the overrun no longer shows against the plan (decision D25: neighborhood is not a baseline scope).
FLOORING_PRESENCE = .50  # elsewhere
PROBLEM_FLOORING_PRESENCE = .90
PROBLEM_FLOORING_OVERRUN_P = .95
PROBLEM_FLOORING_OVERRUN_WD = (2.0, 5.0)
PRESENCE = {"Repairs": .70, "Paint": .85, "Pest Control": .25, "Grounds": .30, "Re-Key": .25, "Preventative Maintenance": .15,
            "In-House Punch": .60}  # Flooring: .35, or .60 in the problem neighborhood. Inspection, Cleaning and Final QA always.
LAG_SHARE = 0.08
STEP_WORK_TYPE = {  # real work order names (the client's UI adds " - <unit>"); the engine maps them with step_map.json
    "Inspection": "Unit Turn Inspection", "Repairs": "Make Ready Repairs", "Paint": "COM Painting",
    "Flooring": "COM Flooring", "Cleaning": "COM Cleaning", "Final QA": "Final QA Walk", "Pest Control": "COM Pest Control",
    "Grounds": "COM Grounds", "Re-Key": "COM Re-Key", "Preventative Maintenance": "Preventative Maintenance",
    "In-House Punch": "COM In-House Punch"}
PRE_MOVE_OUT_WORK_TYPES = ["Pre Move Out Inspection", "Final Move Out Inspection"]  # before move-out: not steps of the turn
WORK_TYPE_STEP = {v: k for k, v in STEP_WORK_TYPE.items()}
STEP_MAP_PATH = Path(__file__).resolve().parents[1] / "backend" / "config" / "step_map.json"


def load_step_map() -> dict:
    """The engine's own mapping file (decision D8). The generator checks every work_type it emits against it (C4)."""
    try:
        return json.loads(STEP_MAP_PATH.read_text())
    except (OSError, ValueError) as e:
        raise RuntimeError(f"cannot read {STEP_MAP_PATH}: {e}") from e


STEP_MAP = load_step_map()


def _rule(record_type: str, work_type: str) -> dict | None:
    for r in STEP_MAP["rules"]:
        if r.get("record_type") not in (None, record_type):
            continue
        if work_type in r.get("work_type_equals", []) or any(k in work_type for k in r.get("work_type_contains", [])):
            return r
    return None


def map_step(record_type: str, work_type: str) -> str | None:
    """The engine's mapping: a step name, or None when the work is excluded from the turn (it happens before move-out)."""
    r = _rule(record_type, work_type)
    return STEP_MAP["fallback"]["step"] if r is None else r["step"]


def is_rework_type(record_type: str, work_type: str) -> bool:
    r = _rule(record_type, work_type)
    return bool(r and r.get("rework"))


REPAIR_ITEMS = ["Plumbing Repair", "Drywall Patch", "Door Hardware", "Appliance Repair", "Electrical Fixture",
                "Blinds and Screens", "HVAC Service", "Cabinet Repair"]
FOLLOWUP_WORK_TYPE = "Final QA Work Order"  # work for failed items, created after a failed Final QA: Final QA rework (D21)
POST_WO_TYPES = ["Plumbing", "HVAC", "Appliance", "Electrical", "Lock and Key", "Pest Control", "Faucet Leak"]

def check_step_map() -> None:
    bad = [(st, wt) for st, wt in STEP_WORK_TYPE.items()
           if map_step("Inspection" if st == "Inspection" else "Technician Work", wt) != st]
    bad += [("Repairs", wt) for wt in REPAIR_ITEMS if map_step("Technician Work", wt) != "Repairs"]
    bad += [("excluded", wt) for wt in PRE_MOVE_OUT_WORK_TYPES if map_step("Inspection", wt) is not None]
    bad += [("rework", FOLLOWUP_WORK_TYPE)] if not is_rework_type("Technician Work", FOLLOWUP_WORK_TYPE) else []
    if bad:
        raise RuntimeError(f"work types drifted from {STEP_MAP_PATH.name}: {bad}")


check_step_map()
VOL_IDX = [.80, .80, .92, .95, 1.00, 1.35, 1.51, 1.14, 1.01, .98, .70, .83]
CYC_IDX = [1.03, .99, .99, 1.00, .98, .87, .91, 1.04, 1.17, 1.06, 1.00, 1.07]
K = 1.4  # calendar days per working day (typical), used to express typical lags in calendar days
WEEKDAY_W = [1, 1, 1, 1, 1, .30, .15]  # move-out weights Mon..Sun
BAND = lambda bed: 0 if bed <= 1 else (1 if bed == 2 else 2)

INLINE_CAL = [
    dict(property="Buckley", units=353, completed_12mo=142, turnover_pct=40.2, avg_completed_days=17.3,
         completed_days_min_month=10.1, completed_days_max_month=26.0, avg_not_started_days=0.59,
         max_not_started_days=3.7, avg_days_vacant=33.3, occupancy_pct=96.3, gov_inspections=142,
         gov_fail_pct=0.7, wo_30d_per_completed=2.26),
    dict(property="Cottonwood", units=299, completed_12mo=116, turnover_pct=38.8, avg_completed_days=16.6,
         completed_days_min_month=11.8, completed_days_max_month=23.3, avg_not_started_days=1.39,
         max_not_started_days=3.2, avg_days_vacant=39.2, occupancy_pct=96.2, gov_inspections=0,
         gov_fail_pct=np.nan, wo_30d_per_completed=2.38),
]
PORTFOLIO_QA_FAIL = 4.9
CITIES = [("Colorado Springs", "CO", "America/Denver", 38.83, -104.82), ("San Antonio", "TX", "America/Chicago", 29.42, -98.49),
          ("Norfolk", "VA", "America/New_York", 36.85, -76.29), ("Tacoma", "WA", "America/Los_Angeles", 47.25, -122.44),
          ("Fayetteville", "NC", "America/New_York", 35.05, -78.88), ("Killeen", "TX", "America/Chicago", 31.12, -97.73),
          ("Oklahoma City", "OK", "America/Chicago", 35.47, -97.52), ("Phoenix", "AZ", "America/Phoenix", 33.45, -112.07)]
NEIGH_POOL = {
    "Buckley": ["Lakeside", "Prairie View", "Cedar Ridge", "Summit Park", "Willow Creek"],
    "Cottonwood": ["Riverbend", "Oak Hollow", "Mesa Court", "Sunset Terrace", "Pecan Grove"]}
NEIGH_GENERIC = ["Maple Court", "Heritage Square", "Stonebridge", "Fairview", "Hawthorn Commons", "Birchwood",
                 "Harbor Point", "Meadowlark", "Ironwood", "Briar Glen", "Eastgate", "Foxhollow", "Granite Run"]
BUCK_TECHS = [("Marcus Reed", .85, .97, None, .20), ("Elena Ruiz", .95, .96, None, .18),
              ("Dan Whitfield", 1.0, .90, (2, 4), .08), ("Rachel Hughes", 1.0, .92, None, .18),
              ("Josh Carter", 1.02, .91, None, .18), ("Lena Fischer", 1.0, .92, None, .18)]
VENDORS = [  # code, name, rel, speed, over{step:(p,lo,hi)}, assign_lag cal days, reject_p, overlay
    ("V01", "BrightPath Cleaning", .88, 1.0, {"Cleaning": (.40, 1.4, 2.0)}, None, .04, True),
    ("V02", "Summit Floors", .85, 1.0, {"Flooring": (.50, 1.4, 2.2)}, (3, 5), .25, True),
    ("V03", "ProCoat Painters", .97, .97, {}, None, .02, False),
    ("V04", "ReadyHome Repairs", .92, 1.0, {}, None, .04, False),
    ("V05", "SparkleCo Cleaning", .96, .97, {}, None, .02, False),
    ("V06", "Apex Flooring Group", .92, 1.0, {}, None, .04, False),
    ("V07", "Keystone Make-Ready Services", .91, 1.0, {}, None, .04, False),
    ("V08", "FreshStart Cleaning Co", .92, 1.0, {}, None, .04, False)]
NS = uuid.UUID("6f1d3c52-0b7e-4a57-9b52-7a3c2f9d1e00")


def uid(*parts) -> str:
    return str(uuid.uuid5(NS, ":".join(map(str, parts))))


def log(msg: str) -> None:
    print(msg, flush=True)


# --------------------------------------------------------------------------------------
# Calendar: operating hours and holidays
# --------------------------------------------------------------------------------------
def us_holidays(y0: int, y1: int) -> dict[date, str]:
    def nth(y, m, wd, n):
        d = date(y, m, 1)
        d += timedelta((wd - d.weekday()) % 7 + 7 * (n - 1))
        return d

    def last(y, m, wd):
        d = date(y, m + 1, 1) - timedelta(1) if m < 12 else date(y, 12, 31)
        return d - timedelta((d.weekday() - wd) % 7)

    def observed(d):
        return d - timedelta(1) if d.weekday() == 5 else d + timedelta(1) if d.weekday() == 6 else d

    out = {}
    for y in range(y0, y1 + 1):
        for d, n in [(date(y, 1, 1), "New Year's Day"), (nth(y, 1, 0, 3), "Martin Luther King Jr. Day"),
                     (nth(y, 2, 0, 3), "Presidents Day"), (last(y, 5, 0), "Memorial Day"),
                     (date(y, 6, 19), "Juneteenth"), (date(y, 7, 4), "Independence Day"),
                     (nth(y, 9, 0, 1), "Labor Day"), (nth(y, 11, 3, 4), "Thanksgiving"), (date(y, 12, 25), "Christmas Day")]:
            out[observed(d)] = n
    return out


class Cal:
    """Per-property working calendar. One working day = 9 hours (Mon-Fri 8-17); optional Saturday 9-13."""

    def __init__(self, holidays: set[date], saturday: bool):
        self.h, self.sat = holidays, saturday

    def window(self, d: date):
        if d in self.h:
            return None
        wd = d.weekday()
        if wd < 5:
            return 8.0, 17.0
        return (9.0, 13.0) if (wd == 5 and self.sat) else None

    def snap(self, dt: datetime) -> datetime:
        dt = dt.replace(second=0, microsecond=0)
        while True:
            w = self.window(dt.date())
            if w:
                h = dt.hour + dt.minute / 60
                if h < w[0]:
                    return datetime.combine(dt.date(), time(int(w[0]), 0))
                if h <= w[1] + 1e-9:
                    return dt
            dt = datetime.combine(dt.date() + timedelta(1), time(0, 0))

    def add_work(self, dt: datetime, wd: float) -> datetime:
        dt = self.snap(dt)
        rem = max(wd, 0.0) * 9.0
        while True:
            w = self.window(dt.date())
            avail = w[1] - (dt.hour + dt.minute / 60)
            if rem <= avail + 1e-9:
                out = dt + timedelta(hours=rem)
                return (out + timedelta(seconds=30)).replace(second=0, microsecond=0)
            rem -= avail
            dt = self.snap(datetime.combine(dt.date() + timedelta(1), time(0, 0)))

    def wdelta(self, a: datetime, b: datetime) -> float:
        """Working days from a to b (signed), counting only operating hours. Adds up exactly: wdelta(a,c) = wdelta(a,b) + wdelta(b,c)."""
        if b < a:
            return -self.wdelta(b, a)
        hrs, d = 0.0, a.date()
        while d <= b.date():
            w = self.window(d)
            if w:
                lo = max(a, datetime.combine(d, time(int(w[0]), 0)))
                hi = min(b, datetime.combine(d, time(int(w[1]), 0)))
                if hi > lo:
                    hrs += (hi - lo).total_seconds() / 3600
            d += timedelta(1)
        return hrs / 9.0

    def inside(self, dt: datetime) -> bool:
        w = self.window(dt.date())
        if not w:
            return False
        h = dt.hour + dt.minute / 60
        return w[0] - 1e-9 <= h <= w[1] + 1e-9


# --------------------------------------------------------------------------------------
# Calibration
# --------------------------------------------------------------------------------------
def load_calibration(path: str | None) -> tuple[pd.DataFrame, str]:
    if path and Path(path).exists():
        df, src = pd.read_csv(path), path
    else:
        if path:
            log(f"WARNING: calibration file {path} not found, using inline fallback (2 properties only)")
        df, src = pd.DataFrame(INLINE_CAL), "inline fallback"
    have = set(df["property"])
    extra = [r for r in INLINE_CAL if r["property"] not in have]
    if extra:
        df = pd.concat([df, pd.DataFrame(extra)], ignore_index=True)
    return df, src


def select_properties(n: int, names: list[str] | None, cal: pd.DataFrame, rng) -> list[dict]:
    elig = cal[(cal.units >= 150) & (cal.completed_12mo >= 20)].sort_values(["units", "property"], ascending=[False, True])
    rows = [cal[cal.property == "Buckley"].iloc[0].to_dict(), cal[cal.property == "Cottonwood"].iloc[0].to_dict()]
    if names:
        rest = [x for x in names if x not in ("Buckley", "Cottonwood")]
    else:
        rest = [x for x in elig["property"] if x not in ("Buckley", "Cottonwood")]
    out = rows[:max(1, min(n, 2))]
    for nm in rest:
        if len(out) >= n:
            break
        m = cal[cal.property == nm]
        if m.empty:
            log(f"WARNING: property '{nm}' is not in the calibration file, skipped")
            continue
        out.append(m.iloc[0].to_dict())
    k = 0
    while len(out) < n:  # synthesize by resampling the empirical distributions
        k += 1
        row = {c: elig[c].dropna().sample(1, random_state=int(rng.integers(1 << 30))).iloc[0] for c in elig.columns if c != "property"}
        row["property"] = f"Property {len(out) + 1}"
        out.append(row)
    return out


def clean_row(r: dict, portfolio: pd.DataFrame) -> dict:
    med = portfolio.median(numeric_only=True)
    g = lambda k, d=None: (r[k] if k in r and pd.notna(r[k]) else (d if d is not None else med.get(k)))
    units = int(g("units"))
    t = g("turnover_pct", 37.0)
    avg = float(g("avg_completed_days", 20.0))
    qa = r.get("gov_fail_pct")
    qa = PORTFOLIO_QA_FAIL if pd.isna(qa) else max(3.0, float(qa))
    return dict(name=r["property"], units=units, turnover=float(t) / 100, annual=float(g("completed_12mo", units * t / 100)),
                avg=avg, mn=float(g("completed_days_min_month", avg * .6)), mx=float(g("completed_days_max_month", avg * 1.5)),
                lag_raw=float(g("avg_not_started_days", 1.4)), lag=min(float(g("avg_not_started_days", 1.4)), .3 * avg),
                lag_max=max(float(g("max_not_started_days", 4.0)), 1.0),
                vacant=float(g("avg_days_vacant", 40.0)), qa_fail=qa / 100, wo30=float(g("wo_30d_per_completed", 2.3)))


def cycle_profile(avg: float, mn: float, mx: float) -> list[float]:
    lo, hi = min(CYC_IDX), max(CYC_IDX)
    mn_r, mx_r = min(max(mn / avg, .4), .95), min(max(mx / avg, 1.05), 3.0)
    prof = [mn_r + (c - lo) * (mx_r - mn_r) / (hi - lo) for c in CYC_IDX]
    m = sum(p * v for p, v in zip(prof, VOL_IDX)) / sum(VOL_IDX)
    return [p / m for p in prof]


# --------------------------------------------------------------------------------------
# Properties, units, staff
# --------------------------------------------------------------------------------------
def months_back(d: date, m: int) -> date:
    y, mo = divmod(d.year * 12 + d.month - 1 - m, 12)
    return date(y, mo + 1, min(d.day, 28))


def neigh_prefix(name: str, used: set) -> str:
    w = name.split()
    if len(w) >= 2:
        p = (w[0][0] + w[1][0]).upper()
    else:
        cons = [c for c in name[1:].lower() if c not in "aeiou"]
        p = (name[0] + (cons[0] if cons else name[1])).upper()
    base, i = p, 1
    while p in used:
        i += 1
        p = f"{base}{i}"
    used.add(p)
    return p


def build_property(idx: int, row: dict, rng, fake: Faker, hist_start: date, hist_end: date, vstress: dict) -> SimpleNamespace:
    c = clean_row(row, pd.DataFrame(INLINE_CAL))
    name = c["name"]
    code = {"Buckley": "BUCK01", "Cottonwood": "COTT01"}.get(name, f"PROP{idx + 1:02d}")
    if name == "Buckley":
        city = ("Aurora", "CO", "America/Denver", 39.73, -104.80)
    elif name == "Cottonwood":
        city = ("Austin", "TX", "America/Chicago", 30.27, -97.74)
    else:
        city = CITIES[(idx - 2) % len(CITIES)]
    tz = ZoneInfo(city[2])
    hol = us_holidays(hist_start.year - 1, AS_OF_DATE.year + 1)
    cal = Cal(set(hol), saturday=bool(rng.random() < .4))
    P = SimpleNamespace(idx=idx, code=code, c=c, name=name, pid=1000 + idx, city=city, tz=tz, tzname=city[2], cal=cal, hol=hol)
    # neighborhoods and units
    n_n = int(min(5, max(3, round(c["units"] / 95))))
    pool = NEIGH_POOL.get(name) or list(rng.permutation(NEIGH_GENERIC))
    names = list(pool[:n_n])
    P.problem = names[0] if name == "Buckley" else str(names[int(rng.integers(n_n))])
    used: set = set()
    prefixes = ["LK" if nm == "Lakeside" else neigh_prefix(nm, used) for nm in names]
    w = rng.uniform(.7, 1.3, n_n)
    sizes = np.floor(w / w.sum() * c["units"]).astype(int)
    sizes[: c["units"] - sizes.sum()] += 1
    mix = rng.choice([0, 1, 2, 3, 4], size=c["units"], p=[.10, .35, .38, .14, .03])
    rng.shuffle(mix)
    area_rng = {0: (450, 600), 1: (600, 800), 2: (850, 1150), 3: (1200, 1500), 4: (1600, 1900)}
    units, k, hmy = [], 0, 100000 + idx * 10000
    P.neighs = []
    for ni, (nm, pf, sz) in enumerate(zip(names, prefixes, sizes)):
        nid = f"{code}-N{ni + 1}"
        P.neighs.append(dict(id=nid, name=nm, prefix=pf, size=int(sz)))
        off_lat, off_lon = rng.normal(0, .004), rng.normal(0, .004)
        n_wings = max(1, math.ceil(sz / 24))
        streets = [f"{int(rng.integers(100, 9999))} {fake.street_name()}" for _ in range(n_wings)]
        for i in range(int(sz)):
            floor = 1 + i * 3 // int(sz)
            floor_start = (floor - 1) * int(sz) // 3
            num = i - floor_start + 1
            bed = int(mix[k]); k += 1; hmy += 1
            baths = {0: 1, 1: 1, 2: float(rng.choice([1, 2], p=[.4, .6])), 3: float(rng.choice([2, 2.5])), 4: 3.0}[bed]
            wing = i * n_wings // int(sz)
            units.append(dict(
                unit_hmy=hmy, unit_id=f"U-{hmy}", unit_code=f"{pf}-{floor}{num:02d}", address_street=streets[wing],
                address_city=city[0], address_postal_code=f"{int(rng.integers(10000, 99999))}", address_state_code=city[1],
                address_country="US", number_of_bedrooms=bed, number_of_bathrooms=baths,
                gross_area=int(rng.integers(*area_rng[bed])), latitude=round(city[3] + off_lat + rng.normal(0, .0015), 6),
                longitude=round(city[4] + off_lon + rng.normal(0, .0015), 6),
                unit_type="Studio" if bed == 0 else f"{bed}BR", floor=floor, room=f"{floor}{num:02d}",
                wing=f"Bldg {chr(65 + wing % 26)}", neighbourhood_id=nid, neighborhood_name=nm, property_code=code))
    P.units = pd.DataFrame(units)
    # staff
    n_t = int(min(10, max(6, round(c["units"] / 55))))
    techs = []
    for i in range(n_t):
        if name == "Buckley" and i < len(BUCK_TECHS):
            nm, sp, rel, il, wgt = BUCK_TECHS[i]
        else:
            nm = fake.name()
            sp, rel, il, wgt = float(np.clip(rng.normal(1, .07), .85, 1.15)), float(rng.uniform(.88, .95)), None, .15
            if i == 0:
                sp, rel = .85, .97
            elif i == 1:
                rel = .96
            elif i == 2:
                il, wgt = (2, 4), .08
        techs.append(SimpleNamespace(rid=uid("tech", code, i), code=None, name=nm, kind="internal", vendor=None, speed=sp, rel=rel,
                                     insp_lag=il, insp_w=wgt, over={}, assign_lag=None, reject_p=.01, overlay=il is not None,
                                     prop=code, qa=i in (0, 1, 3)))
    w = np.array([t.insp_w for t in techs]); P.insp_w = w / w.sum()
    P.techs = techs
    # vendors: 3 or 4 per property; Buckley uses its five named vendors
    if name == "Buckley":
        vcodes = ["V01", "V02", "V03", "V04", "V05", "V06"]
    elif name == "Cottonwood":
        vcodes = ["V01", "V02", "V03", "V05"]
    else:
        pick = [str(rng.choice(["V02", "V06"])), str(rng.choice(["V01", "V05", "V08"])), str(rng.choice(["V03", "V07"]))]
        extra = [v[0] for v in VENDORS if v[0] not in pick]
        pick.append(str(rng.choice(extra))) if rng.random() < .6 else None
        vcodes = sorted(set(pick))
    P.vcodes = vcodes
    P.vmod = {v: float(1 + rng.normal(0, .03)) for v in vcodes}
    P.vendor_prof = {v[0]: v for v in VENDORS}
    P.floor_v = sorted([v for v in vcodes if v in ("V02", "V06")], key=lambda v: (v != "V02", v))
    P.clean_v = [v for v in vcodes if v in ("V01", "V05", "V08")]
    P.paint_v = [v for v in vcodes if v in ("V03", "V07")]
    P.rep_v = [v for v in vcodes if v in ("V04", "V07")]
    # seasonality, noise, stress, volume parameters
    P.profile = cycle_profile(c["avg"], c["mn"], c["mx"])
    nm_months = (hist_end.year - hist_start.year) * 12 + hist_end.month - hist_start.month + 2
    ym0 = hist_start.year * 12 + hist_start.month - 1
    P.vnoise = {ym0 + i: float(math.exp(rng.normal(-.5 * .15 ** 2, .15))) for i in range(nm_months + 2)}
    P.cnoise = {ym0 + i: float(math.exp(rng.normal(-.5 * .10 ** 2, .10))) for i in range(nm_months + 2)}
    P.hist_start = hist_start
    nw = (AS_OF_DATE - hist_start).days // 7 + 3
    st = np.zeros(nw)
    for i in range(1, nw):
        st[i] = .7 * st[i - 1] + rng.normal(0, .25)
    P.wstress = np.exp(st)
    P.spike_p = min(.05, .35 * c["lag"] / 5.5)
    P.lag_cap = max(2 * c["lag_max"], 7.0)
    return P


def cycle_mult(P, d: date) -> float:
    return P.profile[d.month - 1] * P.cnoise[d.year * 12 + d.month - 1]


def stress_at(P, d: date) -> float:
    return float(P.wstress[min(max((d - P.hist_start).days // 7, 0), len(P.wstress) - 1)])


def make_vendor_stress(rng, start: date) -> dict:
    nw = (AS_OF_DATE - start).days // 7 + 3
    out = {}
    for v in VENDORS:
        a = np.zeros(nw)
        for i in range(1, nw):
            a[i] = .7 * a[i - 1] + rng.normal(0, .25)
        out[v[0]] = np.exp(a)
    return out


# --------------------------------------------------------------------------------------
# Turn schedule (move-out dates and units)
# --------------------------------------------------------------------------------------
def plan_turns(P, rng, hist_start: date, n_inflight: int) -> list[SimpleNamespace]:
    c = P.c
    end = AS_OF_DATE - timedelta(19)
    days = [hist_start + timedelta(i) for i in range((end - hist_start).days + 1)]
    wts = np.array([VOL_IDX[d.month - 1] * P.vnoise[d.year * 12 + d.month - 1] * WEEKDAY_W[d.weekday()] for d in days])
    dd = np.arange(len(days))
    specs, b_hi = [], len(days)
    annual = c["annual"]
    while b_hi > 0:
        b_lo = max(0, b_hi - 365)
        n_days = b_hi - b_lo
        target = annual * n_days / 365 - (n_inflight * n_days / 365 if b_hi == len(days) else 0)
        N = max(0, int(round(target * (1 + rng.normal(0, .02)))))
        p = wts[b_lo:b_hi] / wts[b_lo:b_hi].sum()
        counts = rng.multinomial(N, p)
        for off, cnt in enumerate(counts):
            specs += [days[b_lo + off]] * int(cnt)
        b_hi = b_lo
    specs.sort()
    inflight = []
    ds = [AS_OF_DATE - timedelta(i) for i in range(3, 19)]
    dw = np.array([WEEKDAY_W[d.weekday()] for d in ds])
    for d in rng.choice(len(ds), size=n_inflight, p=dw / dw.sum()):
        inflight.append(ds[int(d)])
    inflight.sort()
    # unit assignment: no unit starts a turn within 240 days of its previous move-out
    units = P.units
    n_u = len(units)
    last = np.full(n_u, date(1990, 1, 1), dtype=object)
    by_neigh = {n["name"]: np.where(units.neighborhood_name.values == n["name"])[0] for n in P.neighs}
    out, serial = [], 0
    forced_n = max(3, min(5, n_inflight))
    names = [n["name"] for n in P.neighs]
    all_dates = [(d, False) for d in specs] + [(d, True) for d in inflight]
    n_forced_seen = 0
    qa_case_done = False  # one in-flight turn is planted with a failed Final QA and no retry booked yet (D21)
    for d, inf in all_dates:
        cand = None
        forced = inf and n_forced_seen < forced_n
        pool = by_neigh[names[n_forced_seen % len(names)]] if forced else None
        for _ in range(300):
            u = int(rng.choice(pool)) if pool is not None else int(rng.integers(n_u))
            if (d - last[u]).days >= 240:
                cand = u
                break
        if cand is None:
            cand = int(np.argmin([(x - date(1990, 1, 1)).days for x in last]))
        last[cand] = d
        if forced:
            n_forced_seen += 1
        serial += 1
        qa_case = bool(inf and not forced and n_forced_seen >= forced_n and not qa_case_done)
        qa_case_done = qa_case_done or qa_case
        r = units.iloc[cand]
        out.append(SimpleNamespace(serial=serial, move_out=d, unit_idx=cand, hmy=int(r.unit_hmy), unit_code=r.unit_code,
                                   bed=int(r.number_of_bedrooms), baths=float(r.number_of_bathrooms), area=int(r.gross_area),
                                   neigh=r.neighborhood_name, neigh_id=r.neighbourhood_id, inflight=inf, forced=forced, qa_case=qa_case))
    return out


PLANTED_LATE_DAYS = (30, 34, 38)  # D45: move-out this many days before the data date, one per neighborhood
PLANTED_SERIAL_BASE = 100_000     # far above any regular serial, so their keyed random streams never collide


def plant_late_turns(P, specs: list[SimpleNamespace]) -> list[SimpleNamespace]:
    """D45: in-flight turns whose planned move-in ready has already passed, so the dashboard has Late rows.

    Added after plan_turns and drawing no random numbers here, so every other turn, unit and row stays exactly as it was.
    One per neighborhood, Lakeside first. The unit is the lowest unit_hmy in that neighborhood whose last move-out is at least
    240 days earlier (the rule plan_turns uses) and that has no later turn.
    """
    units = P.units
    last: dict[int, date] = {}
    for s in specs:
        last[s.unit_idx] = max(last.get(s.unit_idx, date(1990, 1, 1)), s.move_out)
    names = sorted((n["name"] for n in P.neighs), key=lambda nm: (nm != "Lakeside", nm))
    planted = []
    for k, (days_back, neigh) in enumerate(zip(PLANTED_LATE_DAYS, names)):
        mo = AS_OF_DATE - timedelta(days_back)
        while mo.weekday() >= 5:  # a weekday move-out
            mo -= timedelta(1)
        idx = np.where(units.neighborhood_name.values == neigh)[0]
        free = [int(i) for i in idx if (mo - last.get(int(i), date(1990, 1, 1))).days >= 240]
        if not free:
            log(f"WARNING: no free unit in {neigh} for a planted late turn, skipped")
            continue
        u = min(free, key=lambda i: int(units.iloc[i].unit_hmy))
        last[u] = mo
        r = units.iloc[u]
        planted.append(SimpleNamespace(serial=PLANTED_SERIAL_BASE + k + 1, move_out=mo, unit_idx=u, hmy=int(r.unit_hmy),
                                       unit_code=r.unit_code, bed=int(r.number_of_bedrooms), baths=float(r.number_of_bathrooms),
                                       area=int(r.gross_area), neigh=r.neighborhood_name, neigh_id=r.neighbourhood_id,
                                       inflight=True, forced=True, qa_case=False, planted_late=True))
    return planted


# --------------------------------------------------------------------------------------
# Turn simulation
# --------------------------------------------------------------------------------------
def lognorm(rng, sigma: float) -> float:
    return math.exp(rng.normal(-.5 * sigma * sigma, sigma))


def pick_resource(P, step: str, rng) -> SimpleNamespace:
    r = rng.random()
    tech = lambda: P.techs[int(rng.integers(len(P.techs)))]
    vend = lambda lst: vendor_staff(P, lst[int(rng.integers(len(lst)))])
    if step == "Inspection":
        return P.techs[int(rng.choice(len(P.techs), p=P.insp_w))]
    if step == "Flooring":  # C5: Summit Floors (first flooring vendor) about 40%, another flooring vendor and technicians the rest
        if P.floor_v and r < .40:
            return vendor_staff(P, P.floor_v[0])
        if len(P.floor_v) > 1 and r < .70:
            return vendor_staff(P, P.floor_v[1])
        return tech()
    if step == "Cleaning":
        if len(P.clean_v) >= 2:
            return vendor_staff(P, P.clean_v[0] if r < .5 else P.clean_v[1])
        return vend(P.clean_v) if (P.clean_v and r < .7) else tech()
    if step == "Paint":
        return vend(P.paint_v) if (P.paint_v and r < .65) else tech()
    if step == "Repairs":
        return vend(P.rep_v) if (P.rep_v and r < .30) else tech()
    if step == "Final QA":
        qa = [t for t in P.techs if t.qa]
        return qa[int(rng.integers(len(qa)))]
    return tech()  # Pest Control, Grounds, Re-Key, Preventative Maintenance, In-House Punch


_VCACHE: dict = {}


def vendor_staff(P, code: str) -> SimpleNamespace:
    key = (P.code, code)
    if key not in _VCACHE:
        v = P.vendor_prof[code]
        _VCACHE[key] = SimpleNamespace(rid=uid("vendor", code), code=code, name=v[1], kind="external", vendor=code,
                                       speed=v[3] * P.vmod[code], rel=v[2], insp_lag=None, insp_w=0, over=v[4],
                                       assign_lag=v[5], reject_p=v[6], overlay=v[7], prop=None, qa=False)
    return _VCACHE[key]


def preds_of(step: str, order: list[str]) -> list[str]:
    """D22: each step waits for the step before it in this turn's order. No overlap."""
    i = order.index(step)
    return [] if i == 0 else [order[i - 1]]


def sim_turn(P, spec, calib, rng, vstress: dict, extra_wd: float = 0.0, comps: bool = True,
             force_qa_fail: bool = False) -> SimpleNamespace:
    cal, c = P.cal, P.c
    mo = datetime.combine(spec.move_out, time(8, 0))
    D = lambda x: cal.wdelta(mo, x)  # working days since move-out (D18): lags, gaps and the plan are all on this axis
    bed = spec.bed
    problem = spec.neigh == P.problem
    pres = {"Inspection": True, "Cleaning": True, "Final QA": True, "Flooring": rng.random() < (PROBLEM_FLOORING_PRESENCE if problem else FLOORING_PRESENCE)}
    for name_, p_ in PRESENCE.items():
        pres[name_] = rng.random() < p_
    # Inspection first, Final QA last; the work in between happens in a varying order, mostly the usual one
    middle = [x for x in STEPS[1:-1] if pres[x]]
    keys = {x: STEPS.index(x) + float(rng.normal(0, 1.3)) for x in middle}
    steps = ["Inspection"] + sorted(middle, key=keys.get) + ["Final QA"]
    tot = sum(SHARE[s] for s in steps)
    TW = max(3.0, c["avg"] * 5 / 7 * calib.dur + (1.0 if bed >= 3 else -.5 if bed == 0 else 0.0))
    dtyp = {s: max(.15, SHARE[s] / tot * (1 - LAG_SHARE) * TW) for s in steps}
    lag_typ_wd = min(max(.3 * c["lag"] / K, .08), .8)
    cm = cycle_mult(P, spec.move_out)
    turn_mult = lognorm(rng, .33)
    preds = {s: preds_of(s, steps) for s in steps}
    # generator plan: the typical chain, in working days from move-out (hidden, used for ground truth only)
    plan = {}
    for s in steps:
        if s == "Inspection":
            a_wd, s_wd = lag_typ_wd * .4, lag_typ_wd * .6
        else:
            a_wd, s_wd = .10, .15
        pr = max([plan[p]["pf"] for p in preds[s]], default=0.0)
        a, sd, d = a_wd, s_wd, dtyp[s]
        plan[s] = dict(a=a, s=sd, d=d, pr=pr, pf=pr + a + sd + d, a_wd=a_wd, s_wd=s_wd)
    res: dict = {}
    first_trade = next((s for s in steps if s != "Inspection"), None)
    qa_failed = False
    for s in steps:
        pl = plan[s]
        R = mo if s == "Inspection" else max(res[p]["end"] for p in preds[s])
        st = pick_resource(P, s, rng)
        ov: set = set()
        stress = stress_at(P, R.date())
        vs = float(vstress[st.code][min(max((R.date() - P.hist_start).days // 7, 0), len(P.wstress) - 1)]) if st.code else 1.0
        # --- assignment
        lagf = calib.lag if s == "Inspection" else 1.0
        a_wd = pl["a_wd"] * lognorm(rng, .7) * lagf * (1.3 if st.kind == "external" else 1.0)
        if st.assign_lag:
            a_wd = rng.uniform(*st.assign_lag) / K
            ov.add("assignment_delay")
        a0 = cal.add_work(R, a_wd)
        assigned, rejected = a0, None
        if rng.random() < st.reject_p * stress:
            rejected = "Expired" if rng.random() < .5 else "Rejected"
            assigned = cal.add_work(a0, rng.uniform(1, 3))
            if st.overlay and st.assign_lag:
                ov.add("assignment_delay")
        pre = False
        if s != "Inspection" and rejected is None and rng.random() < .10:
            ie = res["Inspection"]["end"]
            if (R - ie).total_seconds() > 3600:
                assigned = cal.snap(ie + (R - ie) * float(rng.random()))
                a0, pre = assigned, True
        # --- scheduling
        base = max(assigned, R)
        ss_wd = pl["s_wd"] * lognorm(rng, .6) * lagf * (1.3 if st.kind == "external" else 1.0)
        if rng.random() < .04:
            ss_wd += rng.uniform(.5, 2)
        sched = cal.add_work(base, ss_wd)
        sched_end = cal.add_work(sched, dtyp[s])
        # --- waits. Material: a multi-day gap inside the appointment (time sheet trace), counted as overrun (C6).
        # Access: the work cannot start until the resident gives access, so it is a start delay (C6); the trace is a line item note.
        wait, wkind = 0.0, None
        n_li = int(rng.integers(1, 5)) if s == "Repairs" else 1
        r2 = rng.random()
        acc_wait = 0.0
        if s not in ("Inspection", "Final QA") and n_li == 1:
            if r2 < (.025 if s == "Flooring" else .008):
                wait, wkind = rng.uniform(2, 5), "wait_material"
            elif r2 < (.037 if s == "Flooring" else .020):
                acc_wait, wkind = rng.uniform(1, 4) / K, "wait_access"
        # --- start
        delay = acc_wait
        p_late = min(.9, (1 - st.rel) * stress * 1.2)
        if rng.random() < p_late:
            delay += .4 * math.exp(rng.normal(0, .8))
            if rng.random() < .35:
                delay += rng.uniform(1, 2.5)
        if s == "Inspection":
            if st.insp_lag and rng.random() < .85:
                delay += rng.uniform(*st.insp_lag) / K
                ov.add("start_delay")
            if rng.random() < P.spike_p:
                delay += rng.uniform(4, 7) / K
        start = cal.add_work(sched, delay)
        if s == "Inspection" and (start - mo).total_seconds() / 86400 > P.lag_cap:
            start = max(sched, cal.snap(mo + timedelta(days=P.lag_cap)))
        # --- duration
        sig = .22 + .35 * (1 - st.rel)
        mult = lognorm(rng, sig) * turn_mult * cm * st.speed
        p_o, lo, hi = st.over.get(s, (.12 if s == "Flooring" else .10 if s == "Cleaning" else .08, 1.3, 1.8))
        if bed >= 3:
            p_o += .08
        if rng.random() < p_o * stress * vs:
            mult *= rng.uniform(lo, hi)
            if s in st.over and st.overlay:
                ov.add("overrun")
        dur = dtyp[s] * mult
        if s == "Flooring" and problem and rng.random() < PROBLEM_FLOORING_OVERRUN_P:
            dur += rng.uniform(*PROBLEM_FLOORING_OVERRUN_WD)
            ov.add("overrun")
        if s == first_trade:
            dur += extra_wd
        work_end = cal.add_work(start, dur)
        end1 = cal.snap(work_end + timedelta(days=wait)) if wait else work_end
        att = [dict(ss=sched, se=sched_end, st=start, en=end1, we=work_end, status="Completed", wait=wait, wkind=wkind)]
        fail = (s == "Final QA" and (force_qa_fail or rng.random() < c["qa_fail"])) or (s not in ("Inspection", "Final QA") and n_li == 1 and rng.random() < .03)
        end = end1
        punch = None
        if fail:
            att[0]["status"] = "Cannot Complete"
            gap_wd = float(rng.uniform(1, 3))  # retry 1 to 3 working days later (D21)
            r_ss = cal.add_work(end1, gap_wd)
            r_asg = cal.add_work(end1, gap_wd * float(rng.uniform(.1, .6)))  # booked part-way; later than the data date means no retry yet
            r_end = cal.add_work(r_ss, dtyp[s] * float(rng.uniform(.3, .6)))
            att.append(dict(ss=r_ss, se=r_end, st=r_ss, en=r_end, we=r_end, status="Completed", wait=0.0, wkind=None, assigned=r_asg))
            end = r_end
            if s == "Final QA":
                qa_failed = True
                ps = cal.add_work(end1, .1)
                punch = dict(st=P.techs[int(rng.integers(len(P.techs)))], assigned=cal.snap(end1), start=ps,
                             end=cal.add_work(ps, float(rng.uniform(.2, .5))))
        if not comps:
            res[s] = dict(R=R, st=st, assigned=assigned, start=start, end=end)
            continue
        # --- ground truth components (working days, measured from this step's ready time, decisions D6 and D18)
        rd = D(R)
        al = max(0.0, D(assigned) - rd)
        base_d = max(D(assigned), rd)
        comp = {"carried_over": rd - pl["pr"], "assignment_delay": al - pl["a"],
                "scheduling_delay": (D(sched) - base_d) - pl["s"], "start_delay": D(start) - D(sched),
                "overrun": (D(att[0]["we"]) - D(start)) - pl["d"], "rework": D(end) - D(end1) if fail else 0.0}
        if wkind == "wait_material":
            comp[wkind] = D(end1) - D(att[0]["we"])
        res[s] = dict(R=R, st=st, assigned=assigned, a0=a0, rejected=rejected, pre=pre, start=start, end=end, att=att, n_li=n_li,
                      comp=comp, ov=ov, punch=punch, gap=D(end) - pl["pf"])
    qa_end = res["Final QA"]["end"]
    if comps:
        for s_ in steps:
            plan[s_]["pf_dt"] = cal.add_work(mo, plan[s_]["pf"])  # the plan as an instant, for "behind plan" and ML features
    return SimpleNamespace(spec=spec, mo=mo, steps=steps, pres=pres, preds=preds, plan=plan, res=res, qa_end=qa_end,
                           qa_failed=qa_failed, days=(qa_end - mo).total_seconds() / 86400, wdays=D(qa_end) if comps else None,
                           planned_ready=plan["Final QA"]["pf"])


def calibrate(P, specs, seed: int, vstress: dict) -> SimpleNamespace:
    calib = SimpleNamespace(dur=1.0, lag=1.0)
    reg = [s for s in specs if not s.inflight]
    for it in range(7):
        ds, ls = [], []
        for sp in reg:
            t = sim_turn(P, sp, calib, np.random.default_rng([seed, P.idx, sp.serial, 0]), vstress, comps=False)
            if t.qa_end <= AS_OF:
                ds.append(t.days)
                ls.append((t.res["Inspection"]["start"] - t.mo).total_seconds() / 86400)
        obs, lobs = float(np.mean(ds)), float(np.mean(ls))
        if abs(obs - P.c["avg"]) < .05 and abs(lobs - P.c["lag"]) < .03:
            break
        calib.dur *= float(np.clip((P.c["avg"] / obs) ** .9, .6, 1.6))
        calib.lag *= float(np.clip((P.c["lag"] / max(lobs, .05)) ** .9, .3, 2.0))
        calib.lag = max(calib.lag, .05)
    P.calib = calib
    return calib


def simulate_property(P, specs, seed: int, vstress: dict) -> list[SimpleNamespace]:
    calib = calibrate(P, specs, seed, vstress)
    sims = []
    for sp in specs:
        if not sp.inflight:
            sims.append(sim_turn(P, sp, calib, np.random.default_rng([seed, P.idx, sp.serial, 0]), vstress))
            continue
        planted = getattr(sp, "planted_late", False)
        accepted = False
        for k in range(1, 401 if sp.qa_case else 301):
            rng = np.random.default_rng([seed, P.idx, sp.serial, k])
            extra = (float(rng.uniform(2, 6)) * (1 + k // 10)) if sp.forced else 0.0
            t = sim_turn(P, sp, calib, rng, vstress, extra_wd=extra, force_qa_fail=sp.qa_case)
            if sp.qa_case:
                a_ = t.res["Final QA"]["att"]  # failed before the data date, retry not booked until after it
                if len(a_) == 2 and a_[0]["en"] <= AS_OF < a_[1]["assigned"]:
                    break
                continue
            if planted:  # D45: the whole plan is due before the data date and the home is still not ready
                if t.qa_end > AS_OF and max(t.plan[s]["pf_dt"] for s in t.steps) < AS_OF:
                    accepted = True
                    break
                continue
            behind = any(t.plan[s]["pf_dt"] < AS_OF < t.res[s]["end"] for s in t.steps)
            if t.qa_end > AS_OF and (behind or not sp.forced):
                break
        if planted and not accepted:
            log(f"WARNING: planted late turn {sp.unit_code} found no late sample; it is left out")
            continue
        sims.append(t)
    # Planted turns go last, so existing turns keep their turn ids and every running id number in build_tables (D45).
    sims = sorted((t for t in sims if not getattr(t.spec, "planted_late", False)), key=lambda t: (t.mo, t.spec.serial)) + \
        sorted((t for t in sims if getattr(t.spec, "planted_late", False)), key=lambda t: (t.mo, t.spec.serial))
    # targets, vacancy, 30-day work orders
    days = np.array([t.days for t in sims if t.qa_end <= AS_OF])
    by = {b: np.array([t.days for t in sims if t.qa_end <= AS_OF and BAND(t.spec.bed) == b]) for b in range(3)}
    for i, t in enumerate(sims, 1):
        t.turn_id = f"T-{P.code}-{i:04d}"
        arr = by[BAND(t.spec.bed)]
        pctl = float(np.percentile(arr if len(arr) >= 30 else days, 67))
        t.target_ready = (t.mo + timedelta(days=pctl)).date()
        t.late = t.qa_end.date() > t.target_ready
    gap_mean = max(3.0, P.c["vacant"] - P.c["avg"])
    sig = .6
    f_all = []
    for t in sims:
        rng = np.random.default_rng([seed, P.idx, t.spec.serial, 99])
        gap = min(75.0, gap_mean * math.exp(rng.normal(-.5 * sig * sig, sig)))
        t.move_in = (t.qa_end + timedelta(days=gap)).date()
        t.vacant = (t.move_in - t.spec.move_out).days
        slip = max(0.0, t.wdays - t.planned_ready)
        t.wo_f = 1 + .5 * t.qa_failed + .03 * min(slip, 15)
        if not getattr(t.spec, "planted_late", False):  # keeps every other turn's 30-day work-order count unchanged (D45)
            f_all.append(t.wo_f)
    mf = float(np.mean(f_all))
    for t in sims:
        rng = np.random.default_rng([seed, P.idx, t.spec.serial, 98])
        t.wo30 = int(rng.poisson(P.c["wo30"] * t.wo_f / mf))
    return sims


# --------------------------------------------------------------------------------------
# Row builders
# --------------------------------------------------------------------------------------
def build_tables(P_list, sims_by_prop, seed: int) -> dict[str, pd.DataFrame]:
    T = {k: [] for k in ["property", "vendor", "resource", "manager_property", "unit", "property_operating_hours",
                         "property_holidays", "work_order", "work_order_line_item", "service_appointments", "com_schedules",
                         "time_sheet_entry", "turn_index", "ground_truth", "ground_truth_turn"]}
    n = SimpleNamespace(wo=0, li=0, sa=0, ts=0)
    seen_res = {}
    ISO = lambda P, dt: None if dt is None else dt.replace(tzinfo=P.tz).isoformat(timespec="seconds")
    DS = lambda d: None if d is None else d.isoformat()
    now_ts = datetime(2026, 12, 16, 17, 0)
    fake = Faker("en_US"); fake.seed_instance(seed)
    for P in P_list:
        c = P.c
        T["property"].append(dict(property_code=P.code, property_id=P.pid, name=P.name, local_time_zone=P.tzname,
                                  property_type="Multifamily", allow_geofencing=bool(P.idx % 2 == 0),
                                  created_at=ISO(P, datetime(2022, 1, 3, 9)), updated_at=ISO(P, datetime(2026, 1, 5, 9))))
        T["unit"] += [dict(r, created_at=ISO(P, datetime(2022, 1, 3, 9)), updated_at=ISO(P, datetime(2026, 1, 5, 9)))
                      for r in P.units.to_dict("records")]
        for dow in range(7):
            w = (8.0, 17.0) if dow < 5 else ((9.0, 13.0) if (dow == 5 and P.cal.sat) else None)
            T["property_operating_hours"].append(dict(
                id=uid("hours", P.code, dow), property_code=P.code, day_of_week=dow, is_open=w is not None,
                open_time=f"{int(w[0]):02d}:00:00" if w else None, close_time=f"{int(w[1]):02d}:00:00" if w else None))
        for d, nm in sorted(P.hol.items()):
            if d.year >= P.hist_start.year - 1:
                T["property_holidays"].append(dict(id=uid("hol", P.code, d), property_code=P.code, holiday_date=d.isoformat(),
                                                   description=nm, is_closed=True))
        for t in P.techs:
            seen_res[t.rid] = t
        for v in P.vcodes:
            seen_res[vendor_staff(P, v).rid] = vendor_staff(P, v)
        sims = sims_by_prop[P.code]
        for t in sims:
            sp = t.spec
            mo_s = sp.move_out
            inflight = t.qa_end > AS_OF
            T["turn_index"].append(dict(turn_id=t.turn_id, unit_hmy=sp.hmy, property_code=P.code, neighborhood_name=sp.neigh,
                                        move_out_date=DS(mo_s), move_in_date=DS(t.move_in) if (not inflight and t.move_in <= AS_OF_DATE) else None,
                                        status="in_flight" if inflight else "completed"))
            win = (t.move_in + timedelta(days=30)) <= AS_OF_DATE
            T["ground_truth_turn"].append(dict(
                turn_id=t.turn_id, target_ready_date=DS(t.target_ready), generator_planned_ready=DS(t.plan["Final QA"]["pf_dt"].date()),
                move_in_ready_actual=DS(t.qa_end.date()) if not inflight else None, qa_failed=bool(t.qa_failed),
                wo_30d_count=t.wo30 if (win and not inflight) else None, vacant_days=t.vacant if (not inflight and t.move_in <= AS_OF_DATE) else None,
                late_vs_target=bool(t.late) if not inflight else None))
            old = mo_s < AS_OF_DATE - timedelta(365)
            rng = np.random.default_rng([seed, P.idx, sp.serial, 77])
            insp_end = t.res["Inspection"]["end"]
            for s in t.steps:
                r = t.res[s]
                if s != "Inspection" and insp_end.date() > AS_OF_DATE:
                    continue
                created_date = mo_s if s == "Inspection" else insp_end.date()
                if s == "Inspection" and r["assigned"].date() > mo_s and rng.random() < .35:
                    created_date = mo_s + timedelta(1) if r["assigned"].date() >= mo_s + timedelta(1) else mo_s
                n.wo += 1
                wo_id, wo_num = f"WOI-{n.wo:07d}", f"WO-{n.wo:07d}"
                complete = r["end"] <= AS_OF
                if r["assigned"] > AS_OF:
                    wo_status = "New Inspection" if s == "Inspection" else "Call"
                elif r["start"] > AS_OF:
                    wo_status = "Scheduled"
                else:
                    wo_status = "Work_Completed" if complete else "In_Progress"
                T["work_order"].append(dict(
                    workorder_identifier=wo_id, workorder_number=wo_num, record_type="Inspection" if s == "Inspection" else "Technician Work",
                    problem_description=f"{s} for turn at {sp.unit_code}", description=f"{STEP_WORK_TYPE[s]} for unit {sp.unit_code}",
                    status=wo_status, technician_notes=None, work_steps_ready=bool(r["assigned"] <= AS_OF),
                    created_date=DS(created_date), work_type=STEP_WORK_TYPE[s], unit_hmy=sp.hmy,
                    created_at=ISO(P, datetime.combine(created_date, time(8, 0))), updated_at=ISO(P, min(r["end"], now_ts))))
                n_li = r["n_li"]
                extra_cancel = s == "Repairs" and rng.random() < .10
                reassign_li = r["rejected"] is not None and rng.random() < .5 and r["a0"] <= AS_OF
                li_specs = []  # (li_status_hint, sa_windows)
                att = r["att"]
                if n_li == 1:
                    wins = [(a["ss"], a["se"], a["st"], a["en"], a["status"], a.get("assigned")) for a in att]
                    li_specs.append(("main", wins, STEP_WORK_TYPE[s] if s != "Repairs" else REPAIR_ITEMS[int(rng.integers(len(REPAIR_ITEMS)))]))
                else:
                    a = att[0]
                    tot = (a["en"] - a["st"]).total_seconds()
                    snapc = lambda x, hi: min(P.cal.snap(x), hi)
                    cuts = [a["st"]] + [snapc(a["st"] + (a["en"] - a["st"]) * (k / n_li), a["en"]) for k in range(1, n_li)] + [a["en"]]
                    scuts = [a["ss"]] + [snapc(a["ss"] + (a["se"] - a["ss"]) * (k / n_li), a["se"]) for k in range(1, n_li)] + [a["se"]]
                    for k in range(n_li):
                        seg_ss = min(scuts[k], cuts[k])  # a segment is never scheduled after it actually started
                        w = (seg_ss, max(scuts[k + 1], seg_ss), cuts[k], cuts[k + 1], "Completed", None)
                        li_specs.append(("main", [w], REPAIR_ITEMS[(int(rng.integers(len(REPAIR_ITEMS))) + k) % len(REPAIR_ITEMS)]))
                if reassign_li:
                    li_specs.insert(0, ("reassigned", [(r["a0"], r["a0"], None, None, "Canceled", None)], STEP_WORK_TYPE[s]))
                if extra_cancel:
                    li_specs.append(("canceled", [(r["assigned"], r["assigned"], None, None, "Canceled", None)], "Cabinet Repair"))
                followup = any(a["status"] == "Cannot Complete" and a["en"] <= AS_OF for a in att)
                for kind, wins, li_wt in li_specs:
                    n.li += 1
                    li_id = f"WLI-{n.li:07d}"
                    final_state = None
                    for ai, (ss, se, st_, en_, status, asg) in enumerate(wins):
                        assigned = asg if asg is not None else (r["a0"] if kind == "reassigned" else r["assigned"])
                        if ai > 0 and (wins[0][3] is None or wins[0][3] > AS_OF or assigned > AS_OF):
                            continue  # no retry booked yet at the data date (D21)
                        if assigned > AS_OF:
                            state = "Needs Scheduling"
                        elif kind in ("reassigned", "canceled"):
                            state = "Canceled"
                        elif st_ > AS_OF:
                            state = "Scheduled"
                        elif en_ > AS_OF:
                            state = "In Progress"
                        else:
                            state = status
                        n.sa += 1
                        sa_id = f"SAI-{n.sa:07d}"
                        closed_at = closed_reason = None
                        if state == "Canceled":
                            closed_at = min(r["assigned"] if kind == "reassigned" else P.cal.add_work(r["assigned"], .5), AS_OF)
                            closed_reason = ("Work reassigned to another resource" if kind == "reassigned" else "Scope no longer needed")
                        a_start = st_ if state in ("In Progress", "Completed", "Cannot Complete") else None
                        a_end = en_ if state in ("Completed", "Cannot Complete") else None
                        miss = old and state == "Completed" and s != "Final QA" and rng.random() < .03
                        if miss:
                            a_end = None
                        has_sched = state != "Needs Scheduling"
                        dur_min = int(round(((en_ if (a_end is not None or state == "Completed") else se) - (st_ if st_ else ss)).total_seconds() / 60)) \
                            if has_sched else None
                        if has_sched and state in ("Scheduled", "Canceled"):
                            dur_min = int(round((se - ss).total_seconds() / 60))
                        T["service_appointments"].append(dict(
                            service_appointment_id=sa_id, appointment_number=f"SA-{n.sa:07d}",
                            scheduled_start=ISO(P, ss) if has_sched else None, scheduled_end=ISO(P, se) if has_sched else None,
                            actual_start=ISO(P, a_start), actual_end=ISO(P, a_end), status=state,
                            due_date=DS(se.date()) if has_sched else None, workorder_identifier=wo_id, workorder_number=wo_num,
                            workorder_line_item_identifier=li_id, workorder_record_type="Inspection" if s == "Inspection" else "Technician Work",
                            work_type=li_wt if s == "Repairs" else STEP_WORK_TYPE[s], duration=dur_min, move_out_date=DS(mo_s),
                            date_of_work=DS((st_ if a_start else ss).date()) if has_sched else None, property_code=P.code,
                            unit_code=sp.unit_code, unit_hmy=sp.hmy, created_at=ISO(P, min(assigned, AS_OF)) if assigned <= AS_OF else ISO(P, datetime.combine(created_date, time(8, 0))),
                            updated_at=ISO(P, closed_at if closed_at else min(en_ if en_ else assigned, AS_OF)), closed_reason=closed_reason))
                        st_obj = r["st"]
                        # rejected / expired offer row (soft deleted); the live row follows
                        if r["rejected"] is not None and ai == 0 and kind in ("main", "reassigned") and r["a0"] <= AS_OF and (kind == "reassigned" or not reassign_li):
                            T["com_schedules"].append(dict(
                                service_appointment_id=sa_id, resource_id=st_obj.rid, resource_type=st_obj.kind,
                                offer_status=r["rejected"], scheduled_at=ISO(P, r["a0"]), created_at=ISO(P, r["a0"]),
                                updated_at=ISO(P, min(cal_next(P, r["a0"]), AS_OF)), is_deleted=True,
                                closed_reason="Vendor declined the offer" if r["rejected"] == "Rejected" else "Offer expired with no vendor response"))
                        if kind == "reassigned":
                            continue
                        if has_sched:
                            if state == "Canceled":
                                offer = "Canceled"
                            elif state in ("Completed", "Cannot Complete"):
                                offer = "Completed"
                            else:
                                acc = cal_after(P, assigned, 3.0 if st_obj.assign_lag else 1.0) if st_obj.kind == "external" else assigned
                                offer = "Accepted" if acc <= AS_OF else "Pending Vendor Action"
                            T["com_schedules"].append(dict(
                                service_appointment_id=sa_id, resource_id=st_obj.rid, resource_type=st_obj.kind, offer_status=offer,
                                scheduled_at=ISO(P, assigned), created_at=ISO(P, assigned),
                                updated_at=ISO(P, closed_at if closed_at else min(en_ if state in ("Completed", "Cannot Complete") else assigned, AS_OF)),
                                is_deleted=state == "Canceled", closed_reason=closed_reason))
                        if a_start is not None:
                            for e in make_entries(P, rng, st_, en_ if state in ("Completed", "Cannot Complete") else None,
                                                  wins[0] if False else None, r, ai):
                                n.ts += 1
                                T["time_sheet_entry"].append(dict(
                                    id=uid("ts", n.ts), start_time=ISO(P, e[0]), end_time=ISO(P, e[1]),
                                    description=e[2], is_clock_in_bypassed=e[3], is_clock_out_bypassed=e[4],
                                    is_auto_clocked_out=e[5], service_appointment_id=sa_id,
                                    created_at=ISO(P, e[0]), updated_at=ISO(P, e[1] or e[0])))
                        final_state = state
                    li_status = {"main": None, "reassigned": "Work Reassigned", "canceled": "Canceled"}[kind]
                    if li_status is None:
                        li_status = {"Needs Scheduling": "Call", "Scheduled": "Scheduled", "In Progress": "In_Progress",
                                     "Completed": "Work_Completed", "Cannot Complete": "In_Progress", "Canceled": "Canceled"}[final_state or "Needs Scheduling"]
                    T["work_order_line_item"].append(dict(
                        workorder_line_item_identifier=li_id, line_item_number=f"LI-{n.li:07d}", status=li_status, work_type=li_wt,
                        follow_up_work_required=bool(followup and kind == "main"),
                        technician_notes={"reassigned": "Work reassigned to another resource", "canceled": "Scope no longer needed"}.get(kind)
                        or ("Waited for resident access" if (kind == "main" and att[0]["wkind"] == "wait_access") else None),
                        description=f"{li_wt} ({s})", workorder_identifier=wo_id,
                        created_at=ISO(P, datetime.combine(created_date, time(8, 0))), updated_at=ISO(P, min(r["end"], now_ts))))
                # D21: work created after a failed Final QA started is Final QA rework, whatever its work_type
                pu = r.get("punch")
                if s == "Final QA" and pu and att[0]["en"] <= AS_OF:
                    n.wo += 1; n.li += 1; n.sa += 1
                    pw_id, pw_num, pl_id, ps_id = f"WOI-{n.wo:07d}", f"WO-{n.wo:07d}", f"WLI-{n.li:07d}", f"SAI-{n.sa:07d}"
                    p_state = "Scheduled" if pu["start"] > AS_OF else "In Progress" if pu["end"] > AS_OF else "Completed"
                    fail_at = att[0]["en"]
                    T["work_order"].append(dict(
                        workorder_identifier=pw_id, workorder_number=pw_num, record_type="Technician Work",
                        problem_description="Failed final walk: punch list items", description=f"{FOLLOWUP_WORK_TYPE} for unit {sp.unit_code}",
                        status={"Scheduled": "Scheduled", "In Progress": "In_Progress", "Completed": "Work_Completed"}[p_state],
                        technician_notes=None, work_steps_ready=True, created_date=DS(fail_at.date()), work_type=FOLLOWUP_WORK_TYPE,
                        unit_hmy=sp.hmy, created_at=ISO(P, fail_at), updated_at=ISO(P, min(pu["end"], now_ts))))
                    T["work_order_line_item"].append(dict(
                        workorder_line_item_identifier=pl_id, line_item_number=f"LI-{n.li:07d}",
                        status={"Scheduled": "Scheduled", "In Progress": "In_Progress", "Completed": "Work_Completed"}[p_state],
                        work_type=FOLLOWUP_WORK_TYPE, follow_up_work_required=False, technician_notes=None,
                        description="Punch list after failed final walk", workorder_identifier=pw_id,
                        created_at=ISO(P, fail_at), updated_at=ISO(P, min(pu["end"], now_ts))))
                    p_end = pu["end"] if p_state == "Completed" else None
                    T["service_appointments"].append(dict(
                        service_appointment_id=ps_id, appointment_number=f"SA-{n.sa:07d}", scheduled_start=ISO(P, pu["start"]),
                        scheduled_end=ISO(P, pu["end"]), actual_start=ISO(P, pu["start"]) if p_state != "Scheduled" else None,
                        actual_end=ISO(P, p_end), status=p_state, due_date=DS(pu["end"].date()), workorder_identifier=pw_id,
                        workorder_number=pw_num, workorder_line_item_identifier=pl_id, workorder_record_type="Technician Work",
                        work_type=FOLLOWUP_WORK_TYPE, duration=int(round((pu["end"] - pu["start"]).total_seconds() / 60)),
                        move_out_date=DS(mo_s), date_of_work=DS(pu["start"].date()), property_code=P.code, unit_code=sp.unit_code,
                        unit_hmy=sp.hmy, created_at=ISO(P, pu["assigned"]), updated_at=ISO(P, min(pu["end"], now_ts))))
                    T["com_schedules"].append(dict(
                        service_appointment_id=ps_id, resource_id=pu["st"].rid, resource_type="internal",
                        offer_status="Completed" if p_state == "Completed" else "Accepted", scheduled_at=ISO(P, pu["assigned"]),
                        created_at=ISO(P, pu["assigned"]), updated_at=ISO(P, min(pu["end"], now_ts)), is_deleted=False))
                    if p_state != "Scheduled":
                        for e in make_entries(P, rng, pu["start"], p_end, None, {"att": [{"wkind": None}]}, 0):
                            n.ts += 1
                            T["time_sheet_entry"].append(dict(
                                id=uid("ts", n.ts), start_time=ISO(P, e[0]), end_time=ISO(P, e[1]), description=e[2],
                                is_clock_in_bypassed=e[3], is_clock_out_bypassed=e[4], is_auto_clocked_out=e[5],
                                service_appointment_id=ps_id, created_at=ISO(P, e[0]), updated_at=ISO(P, e[1] or e[0])))
                # ground truth rows (finished steps only)
                if complete:
                    # C6: record planted delays as the engine's four components only. Scheduling and start delays and access waits
                    # count as late_start; rework and material waits count as overrun. Non-working days are not planted (D18).
                    cp, ovs = r["comp"], r["ov"]
                    four = {"carried_over": cp["carried_over"], "late_assignment": cp["assignment_delay"],
                            "late_start": cp["scheduling_delay"] + cp["start_delay"] + cp.get("wait_access", 0.0),
                            "overrun": cp["overrun"] + cp["rework"] + cp.get("wait_material", 0.0)}
                    flag = {"carried_over": False, "late_assignment": "assignment_delay" in ovs, "late_start": "start_delay" in ovs,
                            "overrun": "overrun" in ovs}
                    for comp, days in four.items():
                        T["ground_truth"].append(dict(turn_id=t.turn_id, unit_hmy=sp.hmy, step_name=s, component=comp,
                                                      days=round(days, 6), synthetic_overlay=flag[comp]))
            # Pre Move Out Inspection and Final Move Out Inspection happen BEFORE move-out, so they are not steps of the turn
            # (step_map.json excludes them). They still carry the turn's move_out_date, as csp-be propagates it (D10).
            prng = np.random.default_rng([seed, P.idx, sp.serial, 55])
            for wt_pm, back in zip(PRE_MOVE_OUT_WORK_TYPES, (int(prng.integers(4, 11)), 1)):
                day = mo_s - timedelta(back)
                while day.weekday() >= 5 or day in P.cal.h:
                    day -= timedelta(1)
                begin = datetime.combine(day, time(9 if wt_pm.startswith("Pre") else 13, 0))
                assigned_pm, a_start_pm, a_end_pm = begin - timedelta(minutes=30), begin + timedelta(minutes=5), begin + timedelta(minutes=55)
                tech_pm = P.techs[int(prng.integers(len(P.techs)))]
                n.wo += 1; n.li += 1; n.sa += 1; n.ts += 1
                pw, pl_, ps_ = f"WOI-{n.wo:07d}", f"WLI-{n.li:07d}", f"SAI-{n.sa:07d}"
                T["work_order"].append(dict(
                    workorder_identifier=pw, workorder_number=f"WO-{n.wo:07d}", record_type="Inspection",
                    problem_description=f"{wt_pm} at {sp.unit_code}", description=f"{wt_pm} for unit {sp.unit_code}",
                    status="Work_Completed", technician_notes=None, work_steps_ready=True, created_date=DS(day), work_type=wt_pm,
                    unit_hmy=sp.hmy, created_at=ISO(P, datetime.combine(day, time(8, 0))), updated_at=ISO(P, a_end_pm)))
                T["work_order_line_item"].append(dict(
                    workorder_line_item_identifier=pl_, line_item_number=f"LI-{n.li:07d}", status="Work_Completed", work_type=wt_pm,
                    follow_up_work_required=False, technician_notes=None, description=wt_pm, workorder_identifier=pw,
                    created_at=ISO(P, datetime.combine(day, time(8, 0))), updated_at=ISO(P, a_end_pm)))
                T["service_appointments"].append(dict(
                    service_appointment_id=ps_, appointment_number=f"SA-{n.sa:07d}", scheduled_start=ISO(P, begin),
                    scheduled_end=ISO(P, a_end_pm), actual_start=ISO(P, a_start_pm), actual_end=ISO(P, a_end_pm), status="Completed",
                    due_date=DS(day), workorder_identifier=pw, workorder_number=f"WO-{n.wo:07d}", workorder_line_item_identifier=pl_,
                    workorder_record_type="Inspection", work_type=wt_pm, duration=50, move_out_date=DS(mo_s), date_of_work=DS(day),
                    property_code=P.code, unit_code=sp.unit_code, unit_hmy=sp.hmy, created_at=ISO(P, assigned_pm), updated_at=ISO(P, a_end_pm)))
                T["com_schedules"].append(dict(
                    service_appointment_id=ps_, resource_id=tech_pm.rid, resource_type="internal", offer_status="Completed",
                    scheduled_at=ISO(P, assigned_pm), created_at=ISO(P, assigned_pm), updated_at=ISO(P, a_end_pm), is_deleted=False))
                T["time_sheet_entry"].append(dict(
                    id=uid("ts", n.ts), start_time=ISO(P, a_start_pm), end_time=ISO(P, a_end_pm), description="Work in progress",
                    is_clock_in_bypassed=False, is_clock_out_bypassed=False, is_auto_clocked_out=False, service_appointment_id=ps_,
                    created_at=ISO(P, a_start_pm), updated_at=ISO(P, a_end_pm)))
            # post move-in work orders (quality escapes, C30). No appointments, so they never join a turn.
            if not inflight and t.move_in <= AS_OF_DATE:
                for _ in range(t.wo30):
                    cd = t.move_in + timedelta(days=int(rng.integers(0, 31)))
                    if cd > AS_OF_DATE:
                        continue
                    n.wo += 1
                    wt = POST_WO_TYPES[int(rng.integers(len(POST_WO_TYPES)))]
                    T["work_order"].append(dict(
                        workorder_identifier=f"WOI-{n.wo:07d}", workorder_number=f"WO-{n.wo:07d}", record_type="Technician Work",
                        problem_description=f"Resident request: {wt}", description=wt, status="Work_Completed" if (AS_OF_DATE - cd).days > 5 else "Scheduled",
                        technician_notes=None, work_steps_ready=True, created_date=DS(cd), work_type=wt, unit_hmy=sp.hmy,
                        created_at=ISO(P, datetime.combine(cd, time(9, 0))), updated_at=ISO(P, datetime.combine(cd, time(9, 0)))))
    # resources and vendors
    for rid, st in seen_res.items():
        code = None if st.kind == "external" else None
        T["resource"].append(dict(resource_id=rid, employee_code=None, name=st.name, resource_type=st.kind, email=None,
                                  vendor_code=st.vendor, is_active=True, is_hhr=False))
    tcode = 0
    for r in T["resource"]:
        if r["resource_type"] == "internal":
            tcode += 1
            r["employee_code"] = f"T{tcode:02d}"
            nm = r["name"].lower().replace(" ", ".").replace("'", "")
            r["email"] = f"{nm}@turnco.example"
            r["is_hhr"] = tcode % 7 == 0
        else:
            r["email"] = f"dispatch@{r['vendor_code'].lower()}.vendor.example"
    for v in VENDORS:
        if any(r["vendor_code"] == v[0] for r in T["resource"]):
            T["vendor"].append(dict(vendor_code=v[0], vendor_account_id=f"ACC-{v[0]}-{uid('vendor', v[0])[:8]}", vendor_status="Active"))
    # demo managers (TRD 6.1, D13): one per property plus a regional lead who sees all
    mgr_names = [fake.name() for _ in range(len(P_list) + 1)]
    mid = 0
    T["manager_property"].append(dict(id=uid("mgr", "all"), manager_id="M00", manager_name=mgr_names[0], manager_email="regional.lead@turnco.example",
                                      property_code="*", is_active=True))
    for i, P in enumerate(P_list, 1):
        T["manager_property"].append(dict(id=uid("mgr", P.code), manager_id=f"M{i:02d}", manager_name=mgr_names[i],
                                          manager_email=f"manager.{P.code.lower()}@turnco.example", property_code=P.code, is_active=True))
    # the regional lead gets one row per property instead of a wildcard
    T["manager_property"] = [r for r in T["manager_property"] if r["property_code"] != "*"] + [
        dict(id=uid("mgr", "M00", P.code), manager_id="M00", manager_name=mgr_names[0], manager_email="regional.lead@turnco.example",
             property_code=P.code, is_active=True) for P in P_list]
    out = {k: pd.DataFrame(v) for k, v in T.items()}
    for tb in ("service_appointments", "com_schedules"):
        if "closed_reason" not in out[tb]:
            out[tb]["closed_reason"] = None
    return out


def cal_next(P, dt: datetime) -> datetime:
    return P.cal.add_work(dt, .3)


def cal_after(P, dt: datetime, wd: float) -> datetime:
    return P.cal.add_work(dt, wd * .4)


def make_entries(P, rng, s: datetime, e: datetime | None, _unused, r, ai):
    """Time sheet entries inside actual_start..actual_end, 1 to 3 per appointment, never across a night."""
    cal = P.cal
    auto = rng.random() < .03
    byp_in, byp_out = rng.random() < .02, rng.random() < .02
    if e is None:
        return [(s, None, "Clock in", byp_in, False, False)]
    att = r["att"][min(ai, len(r["att"]) - 1)]
    out = []
    sd, ed = s.date(), e.date()

    def close(d):
        w = cal.window(d)
        return datetime.combine(d, time(int(w[1]), 0))

    def opent(d):
        w = cal.window(d)
        return datetime.combine(d, time(int(w[0]), 0))

    if att["wkind"] == "wait_material" and sd != ed:
        out.append((s, close(sd), "Started, waiting on materials", False, False, False))
        out.append((opent(ed), e, "Work in progress", False, False, False))
    elif sd == ed:
        k = int(rng.integers(1, 4))
        tot = (e - s).total_seconds()
        if tot < 3600 * k:
            k = 1
        cuts = sorted(rng.uniform(.1, .9, k - 1)) if k > 1 else []
        pts = [0.0] + list(cuts) + [1.0]
        for i in range(k):
            a = s + timedelta(seconds=tot * pts[i] + (300 if i else 0))
            b = s + timedelta(seconds=tot * pts[i + 1])
            out.append((a.replace(second=0, microsecond=0), b.replace(second=0, microsecond=0), "Work in progress", False, False, False))
    else:
        out.append((s, close(sd), "Work in progress", False, False, False))
        mids = [sd + timedelta(i) for i in range(1, (ed - sd).days) if cal.window(sd + timedelta(i))]
        if mids and rng.random() < .6:
            m = mids[int(rng.integers(len(mids)))]
            out.append((opent(m), close(m), "Work in progress", False, False, False))
        out.append((opent(ed), e, "Work in progress", False, False, False))
    out = [(a, b, d, x, y, z) for (a, b, d, x, y, z) in out if b > a] or [(s, e, "Work in progress", False, False, False)]
    a, b, d, x, y, z = out[0]
    out[0] = (a, b, d, byp_in, y, z)
    if auto:
        a, b, d, x, y, z = out[-1]
        out[-1] = (a, b, d, x, y, True)
    elif byp_out:
        a, b, d, x, y, z = out[-1]
        out[-1] = (a, b, d, x, True, z)
    return out[:3]


# --------------------------------------------------------------------------------------
# ML features (Tier 3)
# --------------------------------------------------------------------------------------
def build_ml(P_list, sims_by_prop) -> pd.DataFrame:
    rows = []
    # trailing assignment->start lag per resource, from steps that have finished
    hist: dict = {}
    for P in P_list:
        for t in sims_by_prop[P.code]:
            for s in t.steps:
                r = t.res[s]
                if r["att"][0]["st"] >= r["assigned"]:
                    hist.setdefault(r["st"].rid, []).append((r["end"], P.cal.wdelta(r["assigned"], r["start"])))
    for k in hist:
        hist[k].sort()
    cum = {k: (np.array([x[0] for x in v], dtype="datetime64[s]"), np.cumsum([x[1] for x in v])) for k, v in hist.items()}
    for P in P_list:
        sims = sims_by_prop[P.code]
        mos = np.array([t.mo for t in sims], dtype="datetime64[s]")
        ends = np.array([t.qa_end for t in sims], dtype="datetime64[s]")
        neigh = np.array([t.spec.neigh for t in sims])
        done_sorted = sorted([(t.qa_end, t.days) for t in sims])
        d_ends = [x[0] for x in done_sorted]
        d_cum = np.cumsum([x[1] for x in done_sorted])
        hol = sorted(P.hol)
        for t in sims:
            for sd in range(0, 15, 2):
                snap = t.mo + timedelta(days=sd)
                if snap > AS_OF or t.qa_end <= snap:
                    break
                used = [t.mo]
                done = [s for s in t.steps if t.res[s]["end"] <= snap]
                used += [t.res[s]["end"] for s in done]
                cur = next((s for s in t.steps if t.res[s]["end"] > snap), "Final QA")
                cal = P.cal
                gaps = {s: cal.wdelta(t.plan[s]["pf_dt"], t.res[s]["end"]) for s in done}
                last_done = max(done, key=lambda s: t.res[s]["end"]) if done else None
                last_gap = gaps[last_done] if last_done else 0.0
                overdue = [cal.wdelta(t.plan[s]["pf_dt"], snap) for s in t.steps
                           if t.res[s]["end"] > snap and t.res[s]["start"] <= snap]
                cum_slip = max([0.0, last_gap] + overdue)
                asg = [s for s in t.steps if t.res[s]["assigned"] <= snap]
                used += [t.res[s]["assigned"] for s in asg]
                al = sum(max(0.0, cal.wdelta(t.res[s]["R"], t.res[s]["assigned"])) for s in asg if t.res[s]["R"] <= snap)
                cr = t.res[cur]
                known = cr["assigned"] <= snap
                tr, ext = 1.0, 0
                if known:
                    ext = int(cr["st"].kind == "external")
                    arr, cs = cum.get(cr["st"].rid, (np.array([], dtype="datetime64[s]"), np.array([])))
                    i = int(np.searchsorted(arr, np.datetime64(snap, "s"), side="right"))
                    if i >= 3:
                        tr = float(cs[i - 1] / i)
                        used.append(arr[i - 1].astype(datetime))
                dr_num = sum(cal.wdelta(t.res[x]["start"], t.res[x]["end"]) for x in done)
                dr_den = sum(t.plan[x]["d"] for x in done)
                dratio = dr_num / dr_den if dr_den > 0 else 1.0
                used += [t.res[x]["start"] for x in done]
                elapsed = max(0.0, cal.wdelta(cr["start"], snap)) if cr["start"] <= snap else 0.0
                if cr["start"] <= snap:
                    used.append(cr["start"])
                open_f = sum(1 for s in t.steps if len(t.res[s]["att"]) > 1 and t.res[s]["att"][0]["en"] <= snap < t.res[s]["end"])
                s64 = np.datetime64(snap, "s")
                act = (mos <= s64) & (ends > s64)
                a_prop = int(act.sum())
                a_n = int((act & (neigh == t.spec.neigh)).sum())
                j = bisect.bisect_right(d_ends, snap)
                lo = bisect.bisect_left(d_ends, snap - timedelta(days=365))
                trail = float((d_cum[j - 1] - (d_cum[lo - 1] if lo > 0 else 0)) / (j - lo)) if j - lo >= 5 else P.c["avg"]
                if j - lo >= 5:
                    used.append(d_ends[j - 1])
                hw = any(snap.date() <= h <= snap.date() + timedelta(14) for h in hol)
                rows.append(dict(
                    turn_id=t.turn_id, snapshot_day=sd, snapshot_at=snap.date().isoformat(), property_code=P.code,
                    neighborhood=t.spec.neigh, bedrooms=t.spec.bed, bathrooms=t.spec.baths, area=t.spec.area,
                    month=snap.month, day_of_week=snap.weekday(), days_since_move_out=sd, steps_done=len(done),
                    steps_remaining=len(t.steps) - len(done), current_step=cur, cumulative_slip_so_far=round(cum_slip, 3),
                    planned_days_remaining=round(max(0.0, cal.wdelta(snap, t.plan["Final QA"]["pf_dt"])), 3), last_step_gap_days=round(last_gap, 3), done_duration_ratio=round(dratio, 3),
                    current_step_elapsed_days=round(elapsed, 3), assignment_lag_so_far=round(al, 3),
                    assigned_resource_trailing_avg_lag=round(tr, 3), resource_known=int(known), vendor_vs_internal=ext,
                    open_followups=open_f, holiday_in_window=int(hw), active_turns_in_property=a_prop,
                    active_turns_in_neighborhood=a_n, month_cycle_index=round(P.profile[snap.month - 1], 4),
                    property_trailing_avg_completed_days=round(trail, 3),
                    days_to_ready=round((t.qa_end - snap).total_seconds() / 86400, 3),
                    final_slip_days=round((t.qa_end.date() - t.target_ready).days, 3), will_miss_target=bool(t.late),
                    label_observed=bool(t.qa_end <= AS_OF),
                    _max_info=max(used)))
    return pd.DataFrame(rows)


# --------------------------------------------------------------------------------------
# Schema and writers
# --------------------------------------------------------------------------------------
TS, DT, TX, BI, BO, IN, NU = "timestamptz", "date", "text", "bigint", "boolean", "integer", "numeric"
SCHEMA = {
    "property": ([("property_code", TX), ("property_id", BI), ("name", TX), ("local_time_zone", TX), ("property_type", TX),
                  ("allow_geofencing", BO), ("created_at", TS), ("updated_at", TS)], ["property_code"], []),
    "vendor": ([("vendor_code", TX), ("vendor_account_id", TX), ("vendor_status", TX)], ["vendor_code"], []),
    "resource": ([("resource_id", "uuid"), ("employee_code", TX), ("name", TX), ("resource_type", TX), ("email", TX),
                  ("vendor_code", TX), ("is_active", BO), ("is_hhr", BO)], ["resource_id"], [("vendor_code", "vendor", "vendor_code")]),
    "manager_property": ([("id", "uuid"), ("manager_id", TX), ("manager_name", TX), ("manager_email", TX), ("property_code", TX),
                          ("is_active", BO)], ["id"], [("property_code", "property", "property_code")]),
    "unit": ([("unit_hmy", BI), ("unit_id", TX), ("unit_code", TX), ("address_street", TX), ("address_city", TX),
              ("address_postal_code", TX), ("address_state_code", TX), ("address_country", TX), ("number_of_bedrooms", IN),
              ("number_of_bathrooms", NU), ("gross_area", IN), ("latitude", NU), ("longitude", NU), ("unit_type", TX), ("floor", IN),
              ("room", TX), ("wing", TX), ("neighbourhood_id", TX), ("neighborhood_name", TX), ("property_code", TX),
              ("created_at", TS), ("updated_at", TS)], ["unit_hmy"], [("property_code", "property", "property_code")]),
    "property_operating_hours": ([("id", "uuid"), ("property_code", TX), ("day_of_week", IN), ("is_open", BO), ("open_time", "time"),
                                  ("close_time", "time")], ["id"], [("property_code", "property", "property_code")]),
    "property_holidays": ([("id", "uuid"), ("property_code", TX), ("holiday_date", DT), ("description", TX), ("is_closed", BO)],
                          ["id"], [("property_code", "property", "property_code")]),
    "work_order": ([("workorder_identifier", TX), ("workorder_number", TX), ("record_type", TX), ("problem_description", TX),
                    ("description", TX), ("status", TX), ("technician_notes", TX), ("work_steps_ready", BO), ("created_date", DT),
                    ("work_type", TX), ("unit_hmy", BI), ("created_at", TS), ("updated_at", TS)], ["workorder_identifier"],
                   [("unit_hmy", "unit", "unit_hmy")]),
    "work_order_line_item": ([("workorder_line_item_identifier", TX), ("line_item_number", TX), ("status", TX), ("work_type", TX),
                              ("follow_up_work_required", BO), ("technician_notes", TX), ("description", TX),
                              ("workorder_identifier", TX), ("created_at", TS), ("updated_at", TS)],
                             ["workorder_line_item_identifier"], [("workorder_identifier", "work_order", "workorder_identifier")]),
    "service_appointments": ([("service_appointment_id", TX), ("appointment_number", TX), ("scheduled_start", TS), ("scheduled_end", TS),
                              ("actual_start", TS), ("actual_end", TS), ("status", TX), ("due_date", TX), ("workorder_identifier", TX),
                              ("workorder_number", TX), ("workorder_line_item_identifier", TX), ("workorder_record_type", TX),
                              ("work_type", TX), ("duration", IN), ("move_out_date", DT), ("date_of_work", DT), ("property_code", TX),
                              ("unit_code", TX), ("unit_hmy", BI), ("created_at", TS), ("updated_at", TS), ("closed_reason", TX)], ["service_appointment_id"],
                             [("workorder_identifier", "work_order", "workorder_identifier"),
                              ("workorder_line_item_identifier", "work_order_line_item", "workorder_line_item_identifier"),
                              ("property_code", "property", "property_code"), ("unit_hmy", "unit", "unit_hmy")]),
    "com_schedules": ([("service_appointment_id", TX), ("resource_id", "uuid"), ("resource_type", TX), ("offer_status", TX),
                       ("scheduled_at", TS), ("created_at", TS), ("updated_at", TS), ("is_deleted", BO), ("closed_reason", TX)], [],
                      [("service_appointment_id", "service_appointments", "service_appointment_id"),
                       ("resource_id", "resource", "resource_id")]),
    "time_sheet_entry": ([("id", "uuid"), ("start_time", TS), ("end_time", TS), ("description", TX), ("is_clock_in_bypassed", BO),
                          ("is_clock_out_bypassed", BO), ("is_auto_clocked_out", BO), ("service_appointment_id", TX),
                          ("created_at", TS), ("updated_at", TS)], ["id"],
                         [("service_appointment_id", "service_appointments", "service_appointment_id")]),
    "turn_index": ([("turn_id", TX), ("unit_hmy", BI), ("property_code", TX), ("neighborhood_name", TX), ("move_out_date", DT),
                    ("move_in_date", DT), ("status", TX)], ["turn_id"], [("unit_hmy", "unit", "unit_hmy")]),
    "ground_truth": ([("turn_id", TX), ("unit_hmy", BI), ("step_name", TX), ("component", TX), ("days", NU), ("synthetic_overlay", BO)],
                     [], [("turn_id", "turn_index", "turn_id")]),
    "ground_truth_turn": ([("turn_id", TX), ("target_ready_date", DT), ("generator_planned_ready", DT), ("move_in_ready_actual", DT),
                           ("qa_failed", BO), ("wo_30d_count", IN), ("vacant_days", IN), ("late_vs_target", BO)], ["turn_id"],
                          [("turn_id", "turn_index", "turn_id")]),
}
ML_COLS = [("turn_id", TX), ("snapshot_day", IN), ("snapshot_at", DT), ("property_code", TX), ("neighborhood", TX), ("bedrooms", IN),
           ("bathrooms", NU), ("area", IN), ("month", IN), ("day_of_week", IN), ("days_since_move_out", IN), ("steps_done", IN),
           ("steps_remaining", IN), ("current_step", TX), ("cumulative_slip_so_far", NU), ("planned_days_remaining", NU), ("last_step_gap_days", NU), ("done_duration_ratio", NU), ("current_step_elapsed_days", NU),
           ("assignment_lag_so_far", NU), ("assigned_resource_trailing_avg_lag", NU), ("resource_known", IN), ("vendor_vs_internal", IN),
           ("open_followups", IN), ("holiday_in_window", IN), ("active_turns_in_property", IN), ("active_turns_in_neighborhood", IN),
           ("month_cycle_index", NU), ("property_trailing_avg_completed_days", NU), ("days_to_ready", NU), ("final_slip_days", NU),
           ("will_miss_target", BO), ("label_observed", BO)]
SCHEMA["ml_features"] = (ML_COLS, ["turn_id", "snapshot_day"], [("turn_id", "turn_index", "turn_id")])
HIDDEN = {"ground_truth", "ground_truth_turn"}
INDEXES = {"unit": ["property_code", "neighbourhood_id"], "work_order": ["unit_hmy", "created_date"],
           "service_appointments": ["unit_hmy", "move_out_date", "property_code", "workorder_identifier", "workorder_line_item_identifier"],
           "com_schedules": ["service_appointment_id", "resource_id"], "time_sheet_entry": ["service_appointment_id"],
           "turn_index": ["property_code", "unit_hmy", "move_out_date"], "ground_truth": ["turn_id"],
           "ml_features": ["property_code", "turn_id"]}


def schema_sql() -> str:
    out = ["-- Turn Gap Finder source tables (csp-be shape), derived from SCHEMA in generate_turn_data.py.",
           "-- ground_truth and ground_truth_turn are hidden: the app must never read them, only the accuracy check does (D2).", ""]
    for tb, (cols, pk, fks) in SCHEMA.items():
        if tb in HIDDEN:
            out.append(f"-- HIDDEN: not for the app")
        lines = [f"  {c} {t}" for c, t in cols]
        if pk:
            lines.append(f"  PRIMARY KEY ({', '.join(pk)})")
        out.append(f"CREATE TABLE {tb} (\n" + ",\n".join(lines) + "\n);")
        for ix in INDEXES.get(tb, []):
            out.append(f"CREATE INDEX ix_{tb}_{ix} ON {tb} ({ix});")
        out.append("")
    out.append("-- Foreign keys live in schema_fks.sql and are applied after loading, so CSV load order does not matter.")
    return "\n".join(out) + "\n"


def load_script() -> str:
    lines = ["-- Usage: psql \"$DATABASE_URL\" -f schema.sql -f load.psql   (run from this folder)", ""]
    for tb in SCHEMA:
        lines.append(f"\\copy {tb} FROM '{tb}.csv' WITH (FORMAT csv, HEADER true)")
    lines += ["", "-- Then apply foreign keys: psql \"$DATABASE_URL\" -f schema_fks.sql"]
    return "\n".join(lines) + "\n"


def fk_sql() -> str:
    return "\n".join(f"ALTER TABLE {tb} ADD CONSTRAINT fk_{tb}_{col} FOREIGN KEY ({col}) REFERENCES {rt} ({rc});"
                     for tb, (_, _, fks) in SCHEMA.items() for col, rt, rc in fks) + "\n"


def write_tables(T: dict[str, pd.DataFrame], out: Path) -> None:
    for tb, (cols, _, _) in SCHEMA.items():
        if tb not in T:
            continue
        df = T[tb]
        names = [c for c, _ in cols]
        missing = [c for c in names if c not in df.columns]
        if missing:
            raise RuntimeError(f"table {tb} is missing columns {missing}")
        df = df[names]
        df.to_csv(out / f"{tb}.csv", index=False, float_format="%.6g")
    (out / "schema.sql").write_text(schema_sql())
    (out / "schema_fks.sql").write_text(fk_sql())
    (out / "load.psql").write_text(load_script())


# --------------------------------------------------------------------------------------
# Validation
# --------------------------------------------------------------------------------------
class Report:
    def __init__(self):
        self.rows = []

    def add(self, kind, check, prop, expected, observed, tol, ok):
        self.rows.append(dict(kind=kind, check=check, property_code=prop, expected=expected, observed=observed, tolerance=tol,
                              status="INFO" if kind == "info" else "PASS" if ok else ("FAIL" if kind == "hard" else "WARN")))

    @property
    def hard_fail(self):
        return sum(1 for r in self.rows if r["kind"] == "hard" and r["status"] == "FAIL")


def local(series: pd.Series) -> pd.Series:
    return pd.to_datetime(series.dropna().str[:19])


def validate(P_list, sims_by_prop, T, ml, vstress_unused, out: Path, run_model: bool) -> Report:
    rep = Report()
    cals = {P.code: P.cal for P in P_list}
    # ---------------- integrity (hard)
    for tb, (cols, pk, fks) in SCHEMA.items():
        df = T[tb] if tb != "ml_features" else ml
        if df is None:
            continue
        if pk:
            dup = int(df.duplicated(pk).sum())
            rep.add("hard", f"unique primary key {tb}", "all", 0, dup, 0, dup == 0)
        for col, rt, rc in fks:
            other = T.get(rt)
            bad = int((~df[col].dropna().isin(other[rc])).sum())
            rep.add("hard", f"foreign key {tb}.{col}", "all", 0, bad, 0, bad == 0)
    ids = pd.concat([T[t][c] for t, c in [("work_order", "workorder_identifier"), ("work_order_line_item", "workorder_line_item_identifier"),
                                           ("service_appointments", "service_appointment_id"), ("unit", "unit_id")]])
    rep.add("hard", "ids globally unique", "all", 0, int(ids.duplicated().sum()), 0, ids.duplicated().sum() == 0)

    sa, com, wo, ts = T["service_appointments"], T["com_schedules"], T["work_order"], T["time_sheet_entry"]
    live = com[~com.is_deleted].drop_duplicates("service_appointment_id")  # assignment is scheduled_at (C7)
    sa = sa.merge(live[["service_appointment_id", "scheduled_at"]].rename(columns={"scheduled_at": "asg"}), on="service_appointment_id", how="left")
    sa = sa.merge(wo[["workorder_identifier", "created_date"]], on="workorder_identifier", how="left")
    for c_ in ["scheduled_start", "scheduled_end", "actual_start", "actual_end", "asg"]:
        sa[c_ + "_l"] = pd.to_datetime(sa[c_].str[:19])
    sa["created_date_l"] = pd.to_datetime(sa.created_date)
    chain = sa.dropna(subset=["asg_l", "scheduled_start_l", "actual_start_l", "actual_end_l"])
    bad = int(((chain.asg_l > chain.scheduled_start_l) | (chain.scheduled_start_l > chain.actual_start_l) |
               (chain.actual_start_l > chain.actual_end_l)).sum())
    rep.add("hard", "timestamps monotonic: assigned <= scheduled <= start <= end", "all", 0, bad, 0, bad == 0)
    ws = sa.dropna(subset=["asg_l"])
    bad = int((ws.asg_l.dt.normalize() < ws.created_date_l).sum())
    rep.add("hard", "work_order.created_date <= assignment date", "all", 0, bad, 0, bad == 0)
    tsl = ts.merge(sa[["service_appointment_id", "actual_start_l", "actual_end_l", "property_code"]], on="service_appointment_id")
    tsl["s"], tsl["e"] = pd.to_datetime(tsl.start_time.str[:19]), pd.to_datetime(tsl.end_time.str[:19])
    chk = tsl.dropna(subset=["actual_end_l", "e"])
    bad = int(((chk.s < chk.actual_start_l) | (chk.e > chk.actual_end_l) | (chk.e < chk.s)).sum())
    rep.add("hard", "time sheet entries inside actual start..end", "all", 0, bad, 0, bad == 0)
    # operating hours
    bad = 0
    for col in ["scheduled_start_l", "scheduled_end_l", "actual_start_l", "actual_end_l", "asg_l"]:
        sub = sa[["property_code", col]].dropna()
        for pc, grp in sub.groupby("property_code"):
            cal = cals[pc]
            bad += sum(1 for v in grp[col] if not cal.inside(v.to_pydatetime()))
    for pc, grp in tsl.groupby("property_code"):
        bad += sum(1 for v in grp.s if not cals[pc].inside(v.to_pydatetime()))
    rep.add("hard", "timestamps inside operating hours and not on holidays", "all", 0, bad, 0, bad == 0)
    # turn structure, predecessors, ground truth recomputed from source tables
    work = sa[(sa.status != "Canceled")].copy()
    # D8 mapping from the engine's own file; D21: follow-up work after a failed Final QA is Final QA rework
    work["step"] = [map_step(rt, wt) for rt, wt in zip(work.workorder_record_type, work.work_type)]  # None = before move-out
    work = work[work.step.notna()]
    gt = T["ground_truth"]
    gtp = gt.pivot_table(index=["turn_id", "step_name"], columns="component", values="days", aggfunc="sum", fill_value=0.0)
    for c_ in ["carried_over", "late_assignment", "late_start", "overrun"]:
        if c_ not in gtp:
            gtp[c_] = 0.0
    key2turn = {(r.unit_hmy, r.move_out_date): r.turn_id for r in T["turn_index"].itertuples()}
    sim_by_id = {t.turn_id: t for lst in sims_by_prop.values() for t in lst}
    pred_bad = gt_bad = n_chk = grp_bad = 0
    gt_examples: list = []
    for (hmy, mo_s), g in work.groupby(["unit_hmy", "move_out_date"]):
        tid = key2turn.get((hmy, mo_s))
        if tid is None:
            grp_bad += 1
            continue
        t = sim_by_id[tid]
        info = {}
        for s, gs in g.groupby("step"):
            gs = gs.sort_values(["actual_start_l", "scheduled_start_l"])
            # finished = the last appointment that is not closed is Completed (TRD 8.1); a failed attempt with no retry booked is not finished
            # follow-up (rework) work is detail under Final QA: it never finishes the step, only a Final QA walk does
            walks = gs[[not is_rework_type(rt, wt) for rt, wt in zip(gs.workorder_record_type, gs.work_type)]]
            done = (len(walks) > 0 and walks.status.iloc[-1] == "Completed" and gs.status.isin(["Completed", "Cannot Complete"]).all()
                    and gs.actual_end_l.notna().all() and gs.asg_l.notna().all())
            info[s] = dict(done=done, start=gs.actual_start_l.min(), end=gs.actual_end_l.max(), asg=gs.asg_l.min(), ss=gs.scheduled_start_l.min(),
                           cc=gs[gs.status == "Cannot Complete"].actual_end_l.max() if (gs.status == "Cannot Complete").any() else pd.NaT)
        if set(info) - set(t.steps):
            grp_bad += 1
        for s in t.steps:
            if s not in info or not info[s]["done"]:
                continue
            ps = t.preds[s]
            if not all(p in info and info[p]["done"] for p in ps):
                continue
            ready = max(info[p]["end"] for p in ps) if ps else t.mo
            i = info[s]
            if i["start"] < ready:
                pred_bad += 1
            cal_ = cals[tid[2:8]]
            D = lambda x: cal_.wdelta(t.mo, x)  # working days (D18)
            pl = t.plan[s]
            rd = D(ready)
            al = max(0.0, D(i["asg"]) - rd)
            bd = max(D(i["asg"]), rd)
            got = dict(carried=rd - pl["pr"], asg=al - pl["a"], start=(D(i["start"]) - bd) - pl["s"], dur=(D(i["end"]) - D(i["start"])) - pl["d"])
            if (tid, s) not in gtp.index:
                gt_bad += 1
                if len(gt_examples) < 5:
                    gt_examples.append(f"{tid}/{s}: finished in source tables but no ground_truth row (sim end {t.res[s]['end']}, statuses {list(g[g.step == s].status)})")
                continue
            r_ = gtp.loc[(tid, s)]
            exp = dict(carried=r_.carried_over, asg=r_.late_assignment, start=r_.late_start, dur=r_.overrun)
            n_chk += 1
            if any(abs(got[k] - exp[k]) > 2e-3 for k in got):
                gt_bad += 1
                if len(gt_examples) < 5:
                    gt_examples.append(f"{tid}/{s}: " + ", ".join(f"{k} {got[k]:.3f} vs {exp[k]:.3f}" for k in got if abs(got[k] - exp[k]) > 2e-3))
    rep.add("hard", "turns group by (unit_hmy, move_out_date) into known steps", "all", 0, grp_bad, 0, grp_bad == 0)
    rep.add("hard", "predecessor-respecting (step starts after predecessors end)", "all", 0, pred_bad, 0, pred_bad == 0)
    rep.add("hard", f"ground_truth equals what timestamps imply ({n_chk} steps checked)", "all", 0,
            gt_bad if not gt_examples else f"{gt_bad}; first: {' | '.join(gt_examples)}", 0, gt_bad == 0)
    sums = gt.groupby(["turn_id", "step_name"]).days.sum()
    bad = sum(1 for (tid, s), v in sums.items() if abs(v - sim_by_id[tid].res[s]["gap"]) > 1e-3)
    rep.add("hard", "ground_truth components add up to each step's gap", "all", 0, bad, 0, bad == 0)
    # leakage
    if ml is not None and len(ml):
        snap_ts = pd.to_datetime(ml.snapshot_at) + pd.Timedelta(hours=17)
        mi = pd.to_datetime(ml._max_info)
        bad = int((mi > snap_ts).sum())
        rep.add("hard", "leakage: no ML feature uses information after its snapshot", "all", 0, bad, 0, bad == 0)
    # ---------------- calibration (warnings)
    ti = T["turn_index"].merge(T["ground_truth_turn"], on="turn_id")
    ti["mo"] = pd.to_datetime(ti.move_out_date)
    for P in P_list:
        c, sims = P.c, sims_by_prop[P.code]
        done = [t for t in sims if t.qa_end <= AS_OF]
        last12 = [t for t in sims if AS_OF_DATE - timedelta(365) < t.spec.move_out <= AS_OF_DATE]
        rep.add("warn", "turns per year (last 365 days)", P.code, round(c["annual"], 1), len(last12), "+/-10%", abs(len(last12) / c["annual"] - 1) <= .10)
        m = float(np.mean([t.days for t in done]))
        rep.add("warn", "mean days to move-in ready", P.code, c["avg"], round(m, 2), "+/-1.5", abs(m - c["avg"]) <= 1.5)
        mm = pd.Series({k: np.mean([t.days for t in done if t.spec.move_out.month == k]) for k in range(1, 13)})
        r1 = float(np.corrcoef(mm.values, P.profile)[0, 1])
        rep.add("warn", "monthly cycle time vs cycle index pattern (corr)", P.code, ">=0.6", round(r1, 2), "", r1 >= .6)
        vol = pd.Series({k: sum(1 for t in sims if t.spec.move_out.month == k and not t.spec.inflight) for k in range(1, 13)})
        r2 = float(np.corrcoef(vol.values, VOL_IDX)[0, 1])
        rep.add("warn", "monthly volume vs volume index (corr)", P.code, ">=0.7", round(r2, 2), "", r2 >= .7)
        lag = float(np.mean([(t.res["Inspection"]["start"] - t.mo).total_seconds() / 86400 for t in done]))
        rep.add("warn", "mean inspection start lag (days)", P.code, c["lag"], round(lag, 2), "+/-0.3", abs(lag - c["lag"]) <= .3)
        vac = [t.vacant for t in done if t.move_in <= AS_OF_DATE and t.spec.move_out < AS_OF_DATE - timedelta(120)]
        rep.add("warn", "mean vacant days", P.code, c["vacant"], round(float(np.mean(vac)), 1), "+/-3", abs(np.mean(vac) - c["vacant"]) <= 3)
        qa = np.mean([t.qa_failed for t in done]) * 100
        rep.add("warn", "final QA fail rate (%)", P.code, round(c["qa_fail"] * 100, 1), round(float(qa), 1), "+/-2 pts", abs(qa - c["qa_fail"] * 100) <= 2)
        wo = ti[(ti.property_code == P.code) & ti.wo_30d_count.notna()].wo_30d_count.mean()
        rep.add("warn", "30-day work orders per turn", P.code, c["wo30"], round(float(wo), 2), "+/-0.4", abs(wo - c["wo30"]) <= .4)
        late = float(np.mean([t.late for t in done])) * 100
        rep.add("warn", "share of turns finishing after target (%)", P.code, 33, round(late, 1), "+/-5", abs(late - 33) <= 5)
        nl = pd.Series({n["name"]: np.mean([t.late for t in done if t.spec.neigh == n["name"]]) * 100 for n in P.neighs})
        others = nl.drop(P.problem).mean()
        rep.add("warn", f"story: problem neighborhood '{P.problem}' late % vs others", P.code, ">= others + 15 pts",
                f"{nl[P.problem]:.0f}% vs {others:.0f}%", "", nl[P.problem] >= others + 15)
        infl = [t for t in sims if t.qa_end > AS_OF and t.spec.inflight]
        behind = [t for t in infl if any(t.plan[s]["pf_dt"] < AS_OF < t.res[s]["end"] for s in t.steps)]
        nb = len({t.spec.neigh for t in behind})
        rep.add("warn", "in-flight turns: >=3 behind plan across >=2 neighborhoods", P.code, ">=3 / >=2", f"{len(behind)} / {nb}", "", len(behind) >= 3 and nb >= 2)
        no_retry = [t for t in infl if len(t.res["Final QA"]["att"]) == 2
                    and t.res["Final QA"]["att"][0]["en"] <= AS_OF < t.res["Final QA"]["att"][1]["assigned"]]
        rep.add("warn", "in-flight: a failed Final QA with no retry booked yet (D21)", P.code, ">=1", len(no_retry), "", len(no_retry) >= 1)
        rep.add("warn", "in-flight turns per unit count (%)", P.code, "3 to 5", round(100 * len(infl) / c["units"], 1), "", 2.5 <= 100 * len(infl) / c["units"] <= 5.5)
    # stories: vendors and technicians, from ground truth
    names = {r.resource_id: r.name for r in T["resource"].itertuples()}
    rows = []
    for lst in sims_by_prop.values():
        for t in lst:
            for s in t.steps:
                r = t.res[s]
                if r["end"] <= AS_OF:
                    rows.append((r["st"].name, t.turn_id[2:8], s, r["comp"]["overrun"], r["comp"]["assignment_delay"], (r["start"] - t.mo).total_seconds() / 86400 if s == "Inspection" else np.nan))
    sd = pd.DataFrame(rows, columns=["res", "prop", "step", "overrun", "asg_d", "insp_lag"])
    fl = sd[sd.step == "Flooring"].groupby("res").agg(overrun=("overrun", "mean"), asg_d=("asg_d", "mean"), n=("res", "size"))
    if "Summit Floors" in fl.index and len(fl) > 1:
        o = fl.drop("Summit Floors")
        w_ = (o.overrun * o.n).sum() / o.n.sum()
        rep.add("warn", "story: Summit Floors flooring overrun vs others (days)", "all", "higher", f"{fl.loc['Summit Floors'].overrun:.2f} vs {w_:.2f}", "", fl.loc["Summit Floors"].overrun > w_ + .3)
        rep.add("warn", "story: Summit Floors assignment delay vs others (days)", "all", "higher", f"{fl.loc['Summit Floors'].asg_d:.2f} vs {o.asg_d.mean():.2f}", "", fl.loc["Summit Floors"].asg_d > o.asg_d.mean() + 1)
    cl = sd[sd.step == "Cleaning"].groupby("res").overrun.mean()
    if "BrightPath Cleaning" in cl.index and len(cl) > 1:
        rep.add("warn", "story: BrightPath cleaning overrun vs other cleaners (days)", "all", "higher", f"{cl['BrightPath Cleaning']:.2f} vs {cl.drop('BrightPath Cleaning').mean():.2f}", "", cl["BrightPath Cleaning"] > cl.drop("BrightPath Cleaning").mean() + .2)
    il = sd[(sd.step == "Inspection") & (sd.prop == "BUCK01")].groupby("res").insp_lag.mean()
    if "Dan Whitfield" in il.index and len(il) > 1:
        rest = il.drop("Dan Whitfield").mean()
        rep.add("warn", "story: Dan Whitfield inspection start lag vs other Buckley techs (days)", "BUCK01", "higher",
                f"{il['Dan Whitfield']:.2f} vs {rest:.2f}", "", il["Dan Whitfield"] > rest + 1)
    # ---------------- baseline model (decision D30)
    # Target: MAE <= 4 days at snapshot day 10 and >= 30% better than the naive guess (the training mean), on the time split,
    # using only turns finished at the data date (label_observed): an unfinished turn's outcome is not observable.
    # Days 4 and 8 and a cross-validated day 10 MAE are reported for information.
    if run_model and ml is not None and len(ml):
        try:
            from sklearn.ensemble import GradientBoostingRegressor
            from sklearn.model_selection import GroupKFold
            lab = ml[ml.label_observed].copy()
            X = pd.get_dummies(lab.drop(columns=["turn_id", "snapshot_at", "days_to_ready", "final_slip_days", "will_miss_target",
                                                 "label_observed", "_max_info"]),
                               columns=["property_code", "neighborhood", "current_step"]).astype(float)
            y = lab.days_to_ready
            mo_map = T["turn_index"].set_index("turn_id").move_out_date
            is_train = pd.to_datetime(lab.turn_id.map(mo_map)) < pd.Timestamp(ML_CUTOFF)
            mk = lambda: GradientBoostingRegressor(n_estimators=200, max_depth=3, learning_rate=.08, random_state=0)
            m_ = mk().fit(X[is_train], y[is_train])
            naive = float(y[is_train].mean())
            for day in (4, 8, 10):
                te = (~is_train) & (lab.snapshot_day == day)
                if not te.any():
                    continue
                err = (m_.predict(X[te]) - y[te]).abs()
                nerr = (naive - y[te]).abs()
                for pc, e in err.groupby(lab.property_code[te]):
                    base = float(nerr[e.index].mean())
                    gain = 100 * (1 - e.mean() / base) if base > 0 else 0.0
                    label = f"baseline model MAE at snapshot day {day} (naive {base:.2f}, {gain:.0f}% better, n={len(e)})"
                    if day == 10:
                        rep.add("warn", label, pc, "<=4 and >=30% better", round(float(e.mean()), 2), "", e.mean() <= 4 and gain >= 30)
                    else:
                        rep.add("info", label, pc, "", round(float(e.mean()), 2), "", True)
                    if e.mean() < .5:
                        rep.add("warn", f"baseline model near-perfect at day {day}: check for leakage", pc, ">=0.5", round(float(e.mean()), 2), "", False)
            d10 = lab.snapshot_day == 10
            errs = []
            for tri, tei in GroupKFold(5).split(X, y, lab.turn_id):
                g = mk().fit(X.iloc[tri], y.iloc[tri])
                m = d10.iloc[tei].values
                errs += list((g.predict(X.iloc[tei][m]) - y.iloc[tei][m]).abs())
            if errs:
                rep.add("info", f"baseline model 5-fold cross-validated MAE at snapshot day 10 (n={len(errs)})", "all", "", round(float(np.mean(errs)), 2), "", True)
        except ImportError:
            log("scikit-learn not installed: baseline model skipped")
    pd.DataFrame(rep.rows).to_csv(out / "validation_report.csv", index=False)
    return rep


# --------------------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------------------
def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Turn Gap Finder synthetic data generator")
    ap.add_argument("--properties", type=int, default=2)
    ap.add_argument("--calibration", default=None, help="path to property_calibration.csv (kept outside the repo)")
    ap.add_argument("--history-months", type=int, default=36)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--out", default="./out")
    ap.add_argument("--property-names", default=None, help="comma separated, after Buckley and Cottonwood")
    ap.add_argument("--skip-ml", action="store_true", help="skip Tier 3 (ml_features and the baseline model)")
    ap.add_argument("--no-samples", action="store_true")
    a = ap.parse_args(argv)
    t0 = _time.time()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng([a.seed, 0])
    fake = Faker("en_US"); fake.seed_instance(a.seed)
    cal, src = load_calibration(a.calibration)
    log(f"Calibration source: {src}")
    rows = select_properties(a.properties, a.property_names.split(",") if a.property_names else None, cal, rng)
    hist_start = months_back(AS_OF_DATE, a.history_months)
    vstress = make_vendor_stress(np.random.default_rng([a.seed, 1]), hist_start)
    P_list, sims_by_prop = [], {}
    for i, row in enumerate(rows):
        prng = np.random.default_rng([a.seed, 2, i])
        P = build_property(i, row, prng, fake, hist_start, AS_OF_DATE, vstress)
        n_if = int(round(P.c["units"] * prng.uniform(.03, .05)))
        specs = plan_turns(P, prng, hist_start, n_if)
        specs += plant_late_turns(P, specs)  # D45; draws no random numbers, so the turns above are unchanged
        sims = simulate_property(P, specs, a.seed, vstress)
        P_list.append(P)
        sims_by_prop[P.code] = sims
        log(f"  {P.code} {P.name}: {len(P.units)} units, {len(P.neighs)} neighborhoods, {len(sims)} turns "
            f"(calibration dur x{P.calib.dur:.2f}, lag x{P.calib.lag:.2f})")
    T = build_tables(P_list, sims_by_prop, a.seed)
    ml = None
    if not a.skip_ml:
        ml = build_ml(P_list, sims_by_prop)
        T["ml_features"] = ml
    # row counts first so a failed validation still tells you what was written
    write_tables(T, out)
    rep = validate(P_list, sims_by_prop, T, ml, None, out, run_model=not a.skip_ml)
    write_docs_hint(out)
    # report
    log("\nRow counts")
    for tb in SCHEMA:
        if tb in T:
            log(f"  {tb:28s} {len(T[tb]):>8d}")
    log("\nPer property")
    ti = T["turn_index"]
    sa = T["service_appointments"]
    for P in P_list:
        t_ = ti[ti.property_code == P.code]
        planted = sum(1 for t in sims_by_prop[P.code] if getattr(t.spec, "planted_late", False))
        log(f"  {P.code:8s} units={len(P.units):5d} turns={len(t_):5d} in_flight={(t_.status == 'in_flight').sum():3d} "
            f"planted_late={planted} appointments={(sa.property_code == P.code).sum():6d}")
    hard = [r for r in rep.rows if r["kind"] == "hard"]
    log(f"\nIntegrity checks (hard): {sum(r['status'] == 'PASS' for r in hard)} of {len(hard)} passed")
    log("\nCalibration and story checks (warnings only)")
    for r in rep.rows:
        if r["kind"] == "hard" and r["status"] == "PASS":
            continue
        log(f"  [{r['status']:4s}] {r['kind']:4s} {r['property_code']:6s} {r['check']}: expected {r['expected']} observed {r['observed']}")
    if not a.no_samples:
        pd.set_option("display.width", 220, "display.max_columns", 12, "display.max_colwidth", 22)
        for tb in SCHEMA:
            if tb in T:
                log(f"\n--- {tb} (10 rows)")
                log(T[tb].head(10).to_string(index=False))
    warns = sum(1 for r in rep.rows if r["status"] == "WARN")
    log(f"\nDone in {_time.time() - t0:.1f}s. Hard failures: {rep.hard_fail}. Warnings: {warns}. Output: {out.resolve()}")
    if rep.hard_fail:
        log("ERROR: integrity checks failed, see validation_report.csv")
        return 1
    return 0


def write_docs_hint(out: Path) -> None:
    (out / "README.txt").write_text("Generated by generator/generate_turn_data.py. Synthetic data, never commit this folder.\n"
                                     "Load: psql \"$DATABASE_URL\" -f schema.sql -f load.psql -f schema_fks.sql\n")


if __name__ == "__main__":
    sys.exit(main())
