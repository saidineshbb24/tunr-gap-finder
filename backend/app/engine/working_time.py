"""Working time (decision D18). Lags, gaps and durations are counted in working days: hours inside a property's operating
hours (holidays skipped), divided by the property's standard working day. Working time adds up exactly, so the days-lost
breakdown still sums to the gap."""
from __future__ import annotations

from collections import Counter
from datetime import date, datetime, time, timedelta

import pandas as pd


def _hours(t: str) -> float:
    h, m, *_ = str(t).split(":")
    return int(h) + int(m) / 60


class WorkingCalendar:
    def __init__(self, windows: dict[int, tuple[float, float] | None], holidays: set[date]):
        self.windows, self.holidays = windows, holidays
        weekday = [w[1] - w[0] for d, w in windows.items() if d < 5 and w]
        # the property's most common weekday length is its standard working day (F8)
        self.standard_day = Counter(round(x, 4) for x in weekday).most_common(1)[0][0] if weekday else 9.0

    def window(self, d: date) -> tuple[float, float] | None:
        return None if d in self.holidays else self.windows.get(d.weekday())

    def is_working_moment(self, dt: datetime) -> bool:
        w = self.window(dt.date())
        h = dt.hour + dt.minute / 60
        return bool(w and w[0] - 1e-9 <= h <= w[1] + 1e-9)

    def _at(self, d: date, hour: float) -> datetime:
        return datetime.combine(d, time(0)) + timedelta(hours=hour)

    def snap(self, dt: datetime) -> datetime:
        """The first working moment at or after dt."""
        for _ in range(400):
            w = self.window(dt.date())
            if w:
                h = dt.hour + dt.minute / 60 + dt.second / 3600
                if h < w[0]:
                    return self._at(dt.date(), w[0])
                if h <= w[1] + 1e-9:
                    return dt
            dt = datetime.combine(dt.date() + timedelta(1), time(0))
        raise ValueError("no working time within 400 days: the operating hours table has no open day")

    def add_work(self, dt: datetime, working_days: float) -> datetime:
        """The moment that is `working_days` of working time after dt (the inverse of wdelta, for non-negative days)."""
        dt, remaining = self.snap(dt), max(working_days, 0.0) * self.standard_day
        while True:
            w = self.window(dt.date())
            left = w[1] - (dt.hour + dt.minute / 60 + dt.second / 3600)
            if remaining <= left + 1e-9:
                return (dt + timedelta(hours=remaining)).replace(microsecond=0)
            remaining -= left
            dt = self.snap(datetime.combine(dt.date() + timedelta(1), time(0)))

    def timeline(self, start: date, end: date) -> list[dict]:
        """Every working day from start to end with its opening hours and `x`, the working days elapsed since `start` opened.
        A chart can lay time out on this axis without knowing the calendar: nights, weekends and holidays take no width."""
        out, x, d = [], 0.0, start
        while d <= end:
            w = self.window(d)
            if w:
                out.append({"date": d, "open": round(w[0], 4), "close": round(w[1], 4), "x": round(x, 6)})
                x += (w[1] - w[0]) / self.standard_day
            d += timedelta(1)
        return out

    def wdelta(self, a: datetime, b: datetime) -> float:
        """Signed working days from a to b."""
        if b < a:
            return -self.wdelta(b, a)
        hours, d = 0.0, a.date()
        while d <= b.date():
            w = self.window(d)
            if w:
                lo = max(a, datetime.combine(d, time(int(w[0]), int(round(w[0] % 1 * 60)))))
                hi = min(b, datetime.combine(d, time(int(w[1]), int(round(w[1] % 1 * 60)))))
                if hi > lo:
                    hours += (hi - lo).total_seconds() / 3600
            d += timedelta(1)
        return hours / self.standard_day


def build_calendars(hours: pd.DataFrame, holidays: pd.DataFrame) -> dict[str, WorkingCalendar]:
    """One calendar per property, built once at start-up (performance rule 3)."""
    out = {}
    for code, g in hours.groupby("property_code"):
        windows = {int(r.day_of_week): ((_hours(r.open_time), _hours(r.close_time)) if bool(r.is_open) else None) for r in g.itertuples()}
        hol = set(holidays.loc[holidays.property_code == code, "holiday_date"])
        out[code] = WorkingCalendar(windows, hol)
    return out
