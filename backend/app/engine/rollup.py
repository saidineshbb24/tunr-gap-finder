"""Rollups behind the dashboard, the neighborhood view, the resource scorecard and the insight cards
(TRD 6.2, 10, 11.2, 11.3, 11.5; decisions D17, D23, D24, D28).

One rule for days lost everywhere (D24, F23): the sum of the POSITIVE own components (late assignment, late start, overrun).
Carried-over days are not counted, so a day is never counted twice, and recovered days (negative) appear only on the waterfall.
Every widget filters on the turn's move-out date and defaults to the last 365 days up to the data date.

Everything the screens need is computed once at start-up into per-turn and per-step facts (performance rules 2 and 3); a request
only filters and sums them.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from statistics import median
from typing import Callable

import pandas as pd

from app.engine.baselines import bedroom_band
from app.engine.breakdown import EPS, TurnBreakdown
from app.engine.prediction import TurnForecast
from app.engine.turns import TurnStore
from app.engine.working_time import WorkingCalendar

RentFn = Callable[[str, str], float]  # (property_code, unit_code) -> daily rent (D47)

COMPONENTS = ("overrun", "late_start", "late_assignment")  # display order on ties
MIN_TURNS = 5            # D28: at least 5 turns before a comparison means anything
RATIO = 1.5              # D28: at least 1.5 times the median of its peers
MIN_DAYS_PER_TURN = 0.1  # below this a loss is too small to point a manager at, however large the ratio
PHRASE = {"overrun": "overruns", "late_start": "late starts", "late_assignment": "late assignments"}


@dataclass(frozen=True)
class Filters:
    date_from: date
    date_to: date
    neighborhoods: tuple[str, ...] = ()
    steps: tuple[str, ...] = ()
    statuses: tuple[str, ...] = ()  # late | at_risk | on_track | completed


def default_filters(as_of: datetime) -> Filters:
    return Filters(as_of.date() - timedelta(days=365), as_of.date())


@dataclass(frozen=True)
class TurnFacts:
    turn_id: str
    property_code: str
    neighborhood: str
    bedrooms: int
    move_out: date
    completed: bool
    late: bool
    at_risk: bool
    slip_wd: float
    step_names: frozenset
    days: dict            # step -> {component: positive own days}, for steps that could be measured
    primary_cause: str | None
    root_step: str | None
    unit_code: str = ""
    rent_slip_days: float = 0.0   # D47: calendar days after the plan, weekends and holidays included; never below 0
    rent_ratio: float = 1.0       # D47: calendar days / working days from move-out to move-in ready, to price working-day breakdowns

    @property
    def statuses(self) -> set[str]:
        s = set()
        if self.late:
            s.add("late")
        if self.at_risk:
            s.add("at_risk")
        if not self.completed and not self.late and not self.at_risk:
            s.add("on_track")
        if self.completed:
            s.add("completed")
        return s


@dataclass(frozen=True)
class ResourceJob:
    resource_id: str
    resource_name: str
    resource_type: str
    property_code: str
    step: str
    band: str
    move_out: date
    assign_to_start: float
    duration: float
    late_start: float
    overrun: float
    late_assignment: float
    on_time: bool
    rework_excluded: bool   # Final QA that failed and was retried: its time is rework, not the resource's score (F15)
    neighborhood: str = ""
    turn_id: str = ""
    unit_code: str = ""
    rent_ratio: float = 1.0       # the turn's calendar / working day ratio (D47)

    @property
    def own_days(self) -> float:
        """The resource's own days lost on this job (D23, D24): positive late start plus positive overrun."""
        return max(0.0, self.late_start) + max(0.0, self.overrun)

    @property
    def ideal(self) -> float:
        """The usual time for this step in similar homes: the P50 duration this turn's plan was built on (TRD 9)."""
        return self.duration - self.overrun


def _week(d: date) -> date:
    return d - timedelta(days=d.weekday())


def _r(x, n=2):
    return None if x is None else round(float(x), n)


def rent_days(forecast: TurnForecast, move_out: datetime, cal: WorkingCalendar | None) -> tuple[float, float]:
    """D47: (calendar days after the plan, calendar / working day ratio from move-out to move-in ready). Rent is paid every day,
    so weekends and holidays count for rent while resources are still judged in working days. With no working span the ratio is 1."""
    slip = max(0.0, (forecast.predicted_move_in_ready - forecast.planned_move_in_ready).total_seconds() / 86400)
    ratio = 1.0
    if cal is not None:
        work = cal.wdelta(move_out, forecast.predicted_move_in_ready)
        span = (forecast.predicted_move_in_ready - move_out).total_seconds() / 86400
        if work > 0 and span > 0:
            ratio = span / work
    return slip, ratio


class RollupIndex:
    def __init__(self, store: TurnStore, breakdowns: dict[str, TurnBreakdown], forecasts: dict[str, TurnForecast],
                 units: dict[str, int], offers: pd.DataFrame, as_of: datetime, calendars: dict[str, WorkingCalendar] | None = None):
        self.as_of, self.units, self.offers = as_of, units, offers
        self.facts: dict[str, list[TurnFacts]] = {}
        self.jobs: dict[str, list[ResourceJob]] = {}
        for tid, t in store.by_id.items():
            b, f = breakdowns[tid], forecasts[tid]
            slip_cd, ratio = rent_days(f, t.move_out, (calendars or {}).get(t.property_code))
            days = {}
            for x in b.steps:
                if not x.complete:
                    continue
                days[x.step] = {c: max(0.0, getattr(x, c)) for c in COMPONENTS}
                if x.resource_id:
                    self.jobs.setdefault(t.property_code, []).append(ResourceJob(
                        x.resource_id, x.resource_name or x.resource_id, x.resource_type or "internal", t.property_code, x.step,
                        bedroom_band(t.bedrooms), t.move_out.date(), x.assign_to_start, x.duration, x.late_start, x.overrun,
                        x.late_assignment, x.gap <= EPS, x.step == "Final QA" and x.had_failed_attempt, t.neighborhood,
                        tid, t.unit_code, ratio))
            self.facts.setdefault(t.property_code, []).append(TurnFacts(
                tid, t.property_code, t.neighborhood, t.bedrooms, t.move_out.date(), f.state == "completed", f.late, f.at_risk,
                f.slip_wd, frozenset(t.steps), days, b.primary_cause, b.root_step, t.unit_code, slip_cd, ratio))

    @classmethod
    def from_facts(cls, facts: list[TurnFacts], jobs: list[ResourceJob], units: dict[str, int], offers: pd.DataFrame | None,
                   as_of: datetime) -> "RollupIndex":
        """Build an index straight from facts (used by tests and any other source of per-turn facts)."""
        ix = cls.__new__(cls)
        ix.as_of, ix.units, ix.offers = as_of, units, offers if offers is not None else pd.DataFrame()
        ix.facts, ix.jobs = {}, {}
        for t in facts:
            ix.facts.setdefault(t.property_code, []).append(t)
        for j in jobs:
            ix.jobs.setdefault(j.property_code, []).append(j)
        return ix

    # ------------------------------------------------------------------ selection
    def select(self, prop: str, f: Filters, use_neighborhoods: bool = True, use_statuses: bool = True) -> list[TurnFacts]:
        out = []
        for t in self.facts.get(prop, []):
            if not (f.date_from <= t.move_out <= f.date_to):
                continue
            if use_neighborhoods and f.neighborhoods and t.neighborhood not in f.neighborhoods:
                continue
            if f.steps and not (t.step_names & set(f.steps)):
                continue
            if use_statuses and f.statuses and not (t.statuses & set(f.statuses)):
                continue
            out.append(t)
        return out

    @staticmethod
    def _days_by_component(turns: list[TurnFacts], steps: tuple[str, ...] = ()) -> dict[str, float]:
        tot = {c: 0.0 for c in COMPONENTS}
        for t in turns:
            for step, comp in t.days.items():
                if steps and step not in steps:
                    continue
                for c in COMPONENTS:
                    tot[c] += comp[c]
        return tot

    @staticmethod
    def _avg_slip(turns: list[TurnFacts]) -> tuple[float | None, int]:
        s = [t.slip_wd for t in turns if t.completed]
        return (sum(s) / len(s) if len(s) >= MIN_TURNS else None), len(s)

    @staticmethod
    def _money_by_component(turns: list[TurnFacts], rent: RentFn, steps: tuple[str, ...] = ()) -> dict[str, float]:
        """D47: each turn's own working days lost, turned into calendar days with its ratio and priced at its unit's daily rent."""
        tot = {c: 0.0 for c in COMPONENTS}
        for t in turns:
            price = t.rent_ratio * rent(t.property_code, t.unit_code)
            for step, comp in t.days.items():
                if steps and step not in steps:
                    continue
                for c in COMPONENTS:
                    tot[c] += comp[c] * price
        return tot

    def money(self, prop: str, f: Filters, rent: RentFn) -> dict:
        """The Impact figures (D47): late turns' calendar slip priced per unit, and what one day is worth over a year."""
        late = [t for t in self.select(prop, f) if t.late]
        days = sum(t.rent_slip_days for t in late)
        money = sum(t.rent_slip_days * rent(prop, t.unit_code) for t in late)
        year_end = self.as_of.date()
        year = self.select(prop, Filters(year_end - timedelta(days=365), year_end), use_statuses=False)
        return {"late_turns": len(late), "late_slip_days": _r(sum(max(0.0, t.slip_wd) for t in late)), "rent_days": _r(days),
                "money_at_risk": _r(money), "avg_rent_per_day": _r(money / days) if days > 0 else None,
                "turns_per_year": len(year), "value_of_one_day_per_year": _r(sum(rent(prop, t.unit_code) for t in year))}

    # ------------------------------------------------------------------ the dashboard
    def tiles(self, prop: str, f: Filters) -> dict:
        sel = self.select(prop, f)
        n = len(sel)
        late = sum(1 for t in sel if t.late)
        length = (f.date_to - f.date_from).days + 1
        prev = Filters(f.date_from - timedelta(days=length), f.date_from - timedelta(days=1), f.neighborhoods, f.steps, f.statuses)
        avg, n_done = self._avg_slip(sel)
        prev_sel = self.select(prop, prev)
        avg_prev, _ = self._avg_slip(prev_sel)
        # late_prev_range is a design extension (TRD 1.x change). Lateness is final once a turn is late, so the previous range
        # can be counted honestly. At-risk and in-progress are states as of the data date only, so they get no previous value.
        return {"turns_in_range": n, "in_progress": sum(1 for t in sel if not t.completed), "late": late,
                "late_pct": _r(late / n) if n else None, "at_risk": sum(1 for t in sel if t.at_risk), "avg_slip_days": _r(avg),
                "avg_slip_prev_range": _r(avg_prev), "n_completed": n_done, "late_prev_range": sum(1 for t in prev_sel if t.late),
                "trend": self.trend(prop, f)}

    def trend(self, prop: str, f: Filters, weeks: int = 8) -> list[dict]:
        """Design extension: average slip of finished turns and late turns, by week of move-out, for the tile sparklines.
        The last `weeks` weeks of the range, oldest first. A week with too few finished turns has avg_slip_days None."""
        by: dict[date, list[TurnFacts]] = {}
        for t in self.select(prop, f):
            by.setdefault(_week(t.move_out), []).append(t)
        last = _week(f.date_to)
        first = max(_week(f.date_from), last - timedelta(days=7 * (weeks - 1)))
        out, week = [], first
        while week <= last:
            ts = by.get(week, [])
            done = [t.slip_wd for t in ts if t.completed]
            out.append({"week": week.isoformat(), "avg_slip_days": _r(sum(done) / len(done)) if done else None,
                        "late": sum(1 for t in ts if t.late)})
            week += timedelta(days=7)
        return out

    def days_lost_by_month(self, prop: str, f: Filters, months: int = 6) -> list[dict]:
        """Design extension: own days lost (D24 rule), late turns and the top component by month of move-out, for the last
        `months` calendar months ending at the range end. Neighborhood and step filters apply; the date range does not, so the
        chart always shows six months of context."""
        end = f.date_to.replace(day=1)
        starts = []
        y, m = end.year, end.month
        for _ in range(months):
            starts.append(date(y, m, 1))
            y, m = (y - 1, 12) if m == 1 else (y, m - 1)
        starts.reverse()
        span = Filters(starts[0], f.date_to, f.neighborhoods, f.steps, f.statuses)
        by: dict[str, list[TurnFacts]] = {}
        for t in self.select(prop, span):
            by.setdefault(t.move_out.strftime("%Y-%m"), []).append(t)
        out = []
        for s in starts:
            key = s.strftime("%Y-%m")
            ts = by.get(key, [])
            lost = self._days_by_component(ts, f.steps)
            total = sum(lost.values())
            top = max(COMPONENTS, key=lambda c: (lost[c], -COMPONENTS.index(c))) if total > 0 else None
            out.append({"month": key, "days": _r(total), "late": sum(1 for t in ts if t.late), "top_component": top})
        return out

    def days_lost(self, prop: str, f: Filters) -> list[dict]:
        tot = self._days_by_component(self.select(prop, f), f.steps)
        return [{"component": c, "days": _r(tot[c])} for c in sorted(COMPONENTS, key=lambda c: (-tot[c], COMPONENTS.index(c)))]

    def late_per_week(self, prop: str, f: Filters) -> list[dict]:
        """Late turns by week of move-out, a point for every week in the range (a week with none is 0)."""
        counts: dict[date, int] = {}
        for t in self.select(prop, f):
            if t.late:
                counts[_week(t.move_out)] = counts.get(_week(t.move_out), 0) + 1
        week, last, out = _week(f.date_from), _week(f.date_to), []
        while week <= last:
            out.append({"week": week.isoformat(), "late": counts.get(week, 0)})
            week += timedelta(days=7)
        return out

    def neighborhoods(self, prop: str, f: Filters, rent: RentFn | None = None) -> list[dict]:
        sel = self.select(prop, f, use_neighborhoods=False)
        by: dict[str, list[TurnFacts]] = {}
        for t in sel:
            by.setdefault(t.neighborhood, []).append(t)
        rows = []
        for name, ts in by.items():
            lost = self._days_by_component(ts, f.steps)
            total = sum(lost.values())
            avg, _ = self._avg_slip(ts)
            top = max(COMPONENTS, key=lambda c: (lost[c], -COMPONENTS.index(c))) if total > 0 else None
            rows.append({"name": name, "turns": len(ts), "in_progress": sum(1 for t in ts if not t.completed),
                         "late_pct": _r(sum(1 for t in ts if t.late) / len(ts)), "at_risk": sum(1 for t in ts if t.at_risk),
                         "avg_slip_days": _r(avg), "days_lost": _r(total), "days_lost_per_turn": _r(total / len(ts)), "top_component": top})
            if rent is not None:  # D47: the same days in calendar days, priced at each unit's rent
                rows[-1]["money"] = _r(sum(self._money_by_component(ts, rent, f.steps).values()))
        return sorted(rows, key=lambda r: -r["days_lost"])

    def property_row(self, prop: str, f: Filters) -> dict:
        t, lost = self.tiles(prop, f), self.days_lost(prop, f)
        total = sum(x["days"] for x in lost)
        units = self.units.get(prop, 0)
        return {"property_code": prop, "units": units, "turns_in_range": t["turns_in_range"], "in_progress": t["in_progress"],
                "late": t["late"], "at_risk": t["at_risk"], "late_pct": t["late_pct"], "avg_slip_days": t["avg_slip_days"],
                "days_lost_per_100_units": _r(total / units * 100) if units else None,   # D17: compared by rates, never raw totals
                "top_component": lost[0]["component"] if total > 0 else None}

    def summary(self, prop: str, f: Filters, rent: RentFn | None = None) -> dict:
        out = {"filters": {"from": f.date_from.isoformat(), "to": f.date_to.isoformat(), "basis": "move_out_date"},
               "tiles": self.tiles(prop, f), "days_lost_by_component": self.days_lost(prop, f),
               "late_per_week": self.late_per_week(prop, f), "neighborhoods": self.neighborhoods(prop, f, rent),
               "insights": self.insights(prop, f), "days_lost_by_month": self.days_lost_by_month(prop, f)}
        if rent is not None:
            m = self._money_by_component(self.select(prop, f), rent, f.steps)
            out["money_by_component"] = [{"component": c, "money": _r(m[c])} for c in sorted(COMPONENTS, key=lambda c: (-m[c], COMPONENTS.index(c)))]
        return out

    # ------------------------------------------------------------------ the resource scorecard
    def _jobs(self, prop: str, f: Filters, step: str | None = None) -> list[ResourceJob]:
        return [j for j in self.jobs.get(prop, []) if f.date_from <= j.move_out <= f.date_to and (not step or j.step == step)
                and not j.rework_excluded and (not f.steps or j.step in f.steps)]

    def scored_jobs(self, prop: str, f: Filters, step: str | None = None) -> list[ResourceJob]:
        """The finished, measured jobs the scorecard and the resource detail both count, so the two always agree."""
        return [j for j in self._jobs(prop, f, step) if not f.neighborhoods or j.neighborhood in f.neighborhoods]

    def resources(self, prop: str, f: Filters, resource_type: str | None = None, step: str | None = None, by: str = "step",
                  rent: RentFn | None = None) -> list[dict]:
        """The scorecard. `by="step"` is one row per resource and step (TRD 10); `by="resource"` is one row per resource, with the
        step they do most as `step` and every step they did in `work_types`."""
        jobs = self.scored_jobs(prop, f, step)
        groups: dict[tuple, list[ResourceJob]] = {}
        step_lags: dict[str, list[float]] = {}
        for j in jobs:
            groups.setdefault((j.resource_id, j.step if by == "step" else None), []).append(j)
            step_lags.setdefault(j.step, []).append(j.assign_to_start)
        step_p50_lag = {s: median(v) for s, v in step_lags.items()}
        pool: dict[tuple, list[tuple[str, float]]] = {}
        for j in jobs:
            pool.setdefault((j.step, j.band), []).append((j.resource_id, j.duration))
        offers = self._offers(prop, f)
        rows = []
        for (rid, _), js in groups.items():
            if resource_type and js[0].resource_type != resource_type:
                continue
            mix = Counter((j.step, j.band) for j in js)
            work = Counter(j.step for j in js).most_common()
            peer_num = peer_den = 0.0
            for key, n in mix.items():  # peers on the same step and bedroom band, weighted by this resource's own mix (F11)
                peers = [d for r, d in pool.get(key, []) if r != rid]
                if peers:
                    peer_num += n * median(peers)
                    peer_den += n
            m = lambda xs: sum(xs) / len(xs)
            ls, ov = m([j.late_start for j in js]), m([j.overrun for j in js])
            o = offers.get(rid, (0, 0))
            rows.append({"resource_id": rid, "resource_name": js[0].resource_name, "resource_type": js[0].resource_type, "step": work[0][0],
                         "work_types": [{"step": s, "jobs": n} for s, n in work],
                         # design extension: what this resource's own mix of work usually waits, across every resource
                         "step_p50_assign_to_start": _r(sum(step_p50_lag[s] * n for s, n in work) / len(js)),
                         "jobs": len(js), "p50_assign_to_start": _r(median(j.assign_to_start for j in js)),
                         "p50_start_to_finish": _r(median(j.duration for j in js)),
                         "peer_p50_start_to_finish": _r(peer_num / peer_den) if peer_den else None,
                         "on_time_pct": _r(sum(1 for j in js if j.on_time) / len(js)),
                         "avg_late_start": _r(ls), "avg_overrun": _r(ov), "avg_own_days": _r(ls + ov),
                         "avg_manager_owned_days": _r(m([j.late_assignment for j in js])),   # late assignment: not charged to the resource (D23)
                         "offers": o[0], "offers_rejected_or_expired": o[1],
                         "offer_reject_or_expire_pct": _r(o[1] / o[0]) if o[0] else None,   # the agreed field (D33); no days to accept (D44)
                         "offer_acceptance_pct": _r(1 - o[1] / o[0]) if o[0] else None})
            if rent is not None:  # D47: the resource's own days lost in calendar days, priced at each job's unit rent
                rows[-1]["rent_days_owned"] = _r(sum(j.own_days * j.rent_ratio for j in js))
                rows[-1]["money_owned"] = _r(sum(j.own_days * j.rent_ratio * rent(j.property_code, j.unit_code) for j in js))
        return sorted(rows, key=lambda r: -r["avg_own_days"])

    def _offers(self, prop: str, f: Filters) -> dict[str, tuple[int, int]]:
        df = self.offers
        if df is None or df.empty:
            return {}
        d = df[(df.property_code == prop) & (df.move_out_date >= f.date_from) & (df.move_out_date <= f.date_to)]
        g = d.groupby("resource_id").agg(offers=("bad", "size"), bad=("bad", "sum"))
        return {rid: (int(r.offers), int(r.bad)) for rid, r in g.iterrows()}

    # ------------------------------------------------------------------ insight cards (D28, F25)
    def insights(self, prop: str, f: Filters, top: int = 3) -> list[dict]:
        cands = self._neighborhood_insights(prop, f) + self._resource_insights(prop, f)
        cands.sort(key=lambda c: -c["value"])
        out = []
        for i, c in enumerate(cands[:top], 1):
            out.append({"id": f"ins-{i}", **c})
        return out

    def _neighborhood_insights(self, prop: str, f: Filters) -> list[dict]:
        sel = self.select(prop, f, use_neighborhoods=False, use_statuses=False)
        by: dict[str, list[TurnFacts]] = {}
        for t in sel:
            by.setdefault(t.neighborhood, []).append(t)
        by = {n: ts for n, ts in by.items() if len(ts) >= MIN_TURNS}
        out = []
        steps = {s for t in sel for s in t.days}
        for step in sorted(steps):
            if f.steps and step not in f.steps:
                continue
            for c in COMPONENTS:
                per = {n: sum(t.days.get(step, {}).get(c, 0.0) for t in ts) / len(ts) for n, ts in by.items()}
                for n, v in per.items():
                    peers = [x for k, x in per.items() if k != n]
                    if not peers or v < MIN_DAYS_PER_TURN:
                        continue
                    peer = median(peers)
                    if peer < MIN_DAYS_PER_TURN / 2 or v / peer < RATIO:
                        continue
                    ratio = v / peer
                    total = v * len(by[n])
                    out.append({"kind": "neighborhood_component", "value": _r(ratio, 1),
                                "text": f"{step} {PHRASE[c]} cost {n} {ratio:.1f}x more days per turn than other neighborhoods",
                                "detail": f"{total:.0f} days across {len(by[n])} turns, {v:.1f} per turn against {peer:.1f} elsewhere.",
                                "link": f"/properties/{prop}/turns?neighborhood={n}&component={c}&step={step}"})
        return out

    def _resource_insights(self, prop: str, f: Filters) -> list[dict]:
        jobs = self._jobs(prop, f)
        by: dict[tuple, list[ResourceJob]] = {}
        for j in jobs:
            by.setdefault((j.step, j.resource_id), []).append(j)
        out = []
        for step in sorted({k[0] for k in by}):
            mine = {rid: js for (s, rid), js in by.items() if s == step and len(js) >= MIN_TURNS}
            for c in ("overrun", "late_start"):  # resource-owned days only (D23)
                per = {rid: sum(max(0.0, getattr(j, c)) for j in js) / len(js) for rid, js in mine.items()}
                for rid, v in per.items():
                    peers = [x for k, x in per.items() if k != rid]
                    if not peers or v < MIN_DAYS_PER_TURN:
                        continue
                    peer = median(peers)
                    if peer < MIN_DAYS_PER_TURN / 2 or v / peer < RATIO:
                        continue
                    name = mine[rid][0].resource_name
                    out.append({"kind": "resource_component", "value": _r(v / peer, 1),
                                "text": f"{name} {step.lower()} {PHRASE[c]}: {v:.1f} days per job against {peer:.1f} for other resources",
                                "detail": f"That is {v / peer:.1f}x the other resources on {step}, across {len(mine[rid])} jobs.",
                                "link": f"/properties/{prop}/resources?step={step}&resource_id={rid}"})
        return out


def build_offers(schedules: pd.DataFrame, appointments: pd.DataFrame) -> pd.DataFrame:
    """One row per vendor offer or assignment: who, which property, which turn's move-out, and whether it was rejected or expired."""
    sa = appointments[["service_appointment_id", "property_code", "move_out_date"]]
    df = schedules.merge(sa, on="service_appointment_id", how="inner")
    df = df[df.move_out_date.notna()].copy()
    df["bad"] = df.offer_status.isin(["Rejected", "Expired"])
    return df[["resource_id", "property_code", "move_out_date", "bad"]]
