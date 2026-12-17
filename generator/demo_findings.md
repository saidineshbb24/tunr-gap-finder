# Demo findings the app should surface

Built against TRD 1.0. Each finding is reproducible from the **source tables only** (no `ground_truth`), which is what the app has too. Expected values are for the default run (`--seed 42`, 36 months, approved calibration file), property BUCK01. The same seed gives the same numbers.

Load first: `psql "$DATABASE_URL" -f schema.sql -f load.psql -f schema_fks.sql` (from the output folder). Queries are PostgreSQL. Set the property and its time zone once per psql session; every query below uses them:

```
\set prop BUCK01
\set tz America/Denver
```

Shared fragment used below: the step comes from `service_appointments.work_type` (decision D8): `Unit Turn Inspection` is Inspection, `COM Flooring` is Flooring, `COM Cleaning` is Cleaning, `Final QA Walk` is Final QA. `Pre Move Out Inspection` and `Final Move Out Inspection` happen before move-out and are not steps. Ignore `status = 'Canceled'`.

## 1. The problem neighborhood's flooring runs about twice as long
Planted: one problem neighborhood per property has flooring overruns of 2 to 5 days (`synthetic_overlay`). At BUCK01 it is Lakeside.

```sql
SELECT u.neighborhood_name, count(*) AS jobs,
       round(avg(extract(epoch FROM sa.actual_end - sa.actual_start) / 86400)::numeric, 1) AS avg_days
FROM service_appointments sa JOIN unit u USING (unit_hmy)
WHERE sa.property_code = :'prop' AND sa.work_type = 'COM Flooring'
  AND sa.status = 'Completed' AND sa.actual_end IS NOT NULL
GROUP BY 1 ORDER BY 3 DESC;
```
Expect (BUCK01): Lakeside 6.8 days over 116 jobs, the other three neighborhoods 2.4 to 3.0. In the app: S2, the problem neighborhood's row, top component Overrun on Flooring.

## 2. Summit Floors offers fail far more often than any other vendor
Planted: Summit Floors is slow to accept offers (rejected or expired, then reassigned) and takes 3 to 5 days to be assigned.

```sql
SELECT r.name, count(*) AS offers,
       count(*) FILTER (WHERE cs.offer_status IN ('Rejected','Expired')) AS rejected_or_expired,
       round(100.0 * count(*) FILTER (WHERE cs.offer_status IN ('Rejected','Expired')) / count(*), 1) AS pct
FROM com_schedules cs JOIN resource r USING (resource_id)
WHERE r.resource_type = 'external'
GROUP BY 1 ORDER BY pct DESC;
```
Expect: Summit Floors 23.9% (39 of 163), every other vendor 2.0% to 6.4%. Rejected and expired rows are kept with `is_deleted = true`. In the app: S4, Summit Floors has the worst Offer acceptance (D33). Its pending-offer days are manager-owned (D23), so they do not count in its own days lost.

## 3. One technician is slow to start inspections
Planted: at BUCK01, Dan Whitfield picks up inspections 2 to 4 days late. Each property has one such technician.

```sql
SELECT r.name, count(*) AS inspections,
       round(avg(extract(epoch FROM (sa.actual_start AT TIME ZONE :'tz')
                                   - (sa.move_out_date + time '08:00')) / 86400)::numeric, 2) AS avg_start_lag_days
FROM service_appointments sa
JOIN com_schedules cs ON cs.service_appointment_id = sa.service_appointment_id AND NOT cs.is_deleted
JOIN resource r ON r.resource_id = cs.resource_id
WHERE sa.property_code = :'prop' AND sa.work_type = 'Unit Turn Inspection'
  AND sa.status = 'Completed'
GROUP BY 1 ORDER BY 3 DESC;
```
Expect (BUCK01): Dan Whitfield 2.97 days over 29 inspections, the other five technicians 0.32 to 0.52.

## 4. Cycle time is longest from August
From the real calibration: cycle time is shortest in Jun and Jul and longest Aug to Nov, even though volume peaks in Jun and Jul. No summer crunch is modelled.

```sql
WITH qa AS (
  SELECT unit_hmy, move_out_date, max(actual_end) AS passed
  FROM service_appointments
  WHERE property_code = :'prop' AND work_type = 'Final QA Walk'
    AND status = 'Completed' AND actual_end IS NOT NULL
  GROUP BY 1, 2)
SELECT extract(month FROM move_out_date) AS month, count(*) AS turns,
       round(avg(extract(epoch FROM (passed AT TIME ZONE :'tz') - (move_out_date + time '08:00')) / 86400)::numeric, 1) AS avg_days
FROM qa GROUP BY 1 ORDER BY 1;
```
Expect (BUCK01): Jul 15.3 days, Aug 18.1, Sep 19.8, Oct 19.4. Turn counts per month peak in Jun and Jul.

## 5. BrightPath Cleaning has a heavier tail than SparkleCo
Planted: BrightPath cleaning overruns about 40% of the time. The typical job is only slightly longer, but long jobs are more common. Cleaning is split 50/50 between the two vendors.

```sql
SELECT r.name, count(*) AS jobs,
       round(100.0 * avg((extract(epoch FROM sa.actual_end - sa.actual_start) / 86400 > 4)::int), 1) AS pct_over_4_days,
       round((percentile_cont(0.9) WITHIN GROUP (ORDER BY extract(epoch FROM sa.actual_end - sa.actual_start) / 86400))::numeric, 1) AS p90_days
FROM service_appointments sa
JOIN com_schedules cs ON cs.service_appointment_id = sa.service_appointment_id AND NOT cs.is_deleted
JOIN resource r ON r.resource_id = cs.resource_id
WHERE sa.property_code = :'prop' AND sa.work_type = 'COM Cleaning'
  AND sa.status = 'Completed' AND sa.actual_end IS NOT NULL
GROUP BY 1 ORDER BY 3 DESC;
```
Expect (BUCK01): BrightPath 188 jobs, 10.1% over 4 days, P90 3.9 days; SparkleCo 210 jobs, 3.8% over 4 days, P90 3.0 days. Show it as a spread (O8 duration spread per resource), not as an average.

## 6. Homes sit ready for weeks before anyone moves in
From the real calibration: days to move-in ready and vacant days are far apart (BUCK01: about 17 and 33). More than half of vacancy happens after Final QA passes. This is the leasing gap (C29), a Vision item in the TRD, shown here from `turn_index.move_in_date`.

```sql
WITH qa AS (
  SELECT unit_hmy, move_out_date, max(actual_end) AS passed
  FROM service_appointments
  WHERE work_type = 'Final QA Walk' AND status = 'Completed' AND actual_end IS NOT NULL
  GROUP BY 1, 2)
SELECT t.property_code,
       round(avg(extract(epoch FROM (qa.passed AT TIME ZONE :'tz') - (t.move_out_date + time '08:00')) / 86400)::numeric, 1) AS days_to_ready,
       round(avg(t.move_in_date - t.move_out_date)::numeric, 1) AS vacant_days
FROM turn_index t JOIN qa USING (unit_hmy, move_out_date)
WHERE t.status = 'completed' AND t.move_in_date IS NOT NULL AND t.move_out_date < '2026-08-01'
GROUP BY 1;
```
Expect (BUCK01): about 17.2 days to ready and 32.9 vacant. The query returns one row per loaded property, using the one time zone you set, so it is only exact for that property. `turn_index` is a generator file standing in for Yardi move-in data, which csp-be does not have (TRD section 17).

## Checks the app can be scored on
- `ground_truth.csv` holds the planted days-lost breakdown per finished step, in working days, as the engine's four components: `carried_over`, `late_assignment`, `late_start`, `overrun` (C6). Score the app's derived components against it (TRD section 13). The app must never read it outside that check (D2).
- `ground_truth_turn.csv` holds the hidden target move-in ready date. About a third of turns finish after it. Use it only to validate predictions (D4).
