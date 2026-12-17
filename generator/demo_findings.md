# Demo findings the app should surface

Built against TRD 0.1 (draft). Each finding is reproducible from the **source tables only** (no `ground_truth`), which is what the app has too. Numbers below are from `--properties 2 --seed 42` with the approved calibration file. Your run gives the same numbers with the same seed.

Load first: `psql "$DATABASE_URL" -f schema.sql -f load.psql -f schema_fks.sql` (from the output folder). Queries are PostgreSQL.

Shared fragment used below: the step comes from `service_appointments.work_type` (decision D8): `Final Move Out Inspection` is Inspection, `COM-Flooring` is Flooring, `Make Ready Cleaning` is Cleaning, `Final Walk Through` is Final QA. Ignore `status = 'Canceled'`.

## 1. Lakeside flooring runs about twice as long (Buckley)
Planted: Lakeside flooring overruns of 2 to 5 days (`synthetic_overlay`).

```sql
SELECT u.neighborhood_name, count(*) AS jobs,
       round(avg(extract(epoch FROM sa.actual_end - sa.actual_start) / 86400)::numeric, 1) AS avg_days
FROM service_appointments sa JOIN unit u USING (unit_hmy)
WHERE sa.property_code = 'BUCK01' AND sa.work_type = 'COM-Flooring'
  AND sa.status = 'Completed' AND sa.actual_end IS NOT NULL
GROUP BY 1 ORDER BY 3 DESC;
```
Expect: Lakeside 8.3 days over 76 jobs, the other three neighborhoods 3.9 to 4.9. In the app: Buckley S2, Lakeside row, top component Overrun on Flooring.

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
Expect: Summit Floors 18.1% (62 of 342), every other vendor 1.4% to 4.4%. Rejected and expired rows are kept with `is_deleted = true`. The late assignment component on Flooring is largest for Summit on S4.

## 3. Dan Whitfield is slow to start inspections (Buckley)
Planted: Dan picks up inspections 2 to 4 days late.

```sql
SELECT r.name, count(*) AS inspections,
       round(avg(extract(epoch FROM (sa.actual_start AT TIME ZONE 'America/Denver')
                                   - (sa.move_out_date + time '08:00')) / 86400)::numeric, 2) AS avg_start_lag_days
FROM service_appointments sa
JOIN com_schedules cs ON cs.service_appointment_id = sa.service_appointment_id AND NOT cs.is_deleted
JOIN resource r ON r.resource_id = cs.resource_id
WHERE sa.property_code = 'BUCK01' AND sa.work_type = 'Final Move Out Inspection'
  AND sa.status = 'Completed'
GROUP BY 1 ORDER BY 3 DESC;
```
Expect: Dan Whitfield 2.55 days over 41 inspections, the other five technicians 0.24 to 0.73.

## 4. Buckley slows down in August and September
From the real calibration: cycle time is shortest in Jun and Jul and longest Aug to Nov, even though volume peaks in Jun and Jul. No summer crunch is modelled.

```sql
WITH qa AS (
  SELECT unit_hmy, move_out_date, max(actual_end) AS passed
  FROM service_appointments
  WHERE property_code = 'BUCK01' AND work_type = 'Final Walk Through'
    AND status = 'Completed' AND actual_end IS NOT NULL
  GROUP BY 1, 2)
SELECT extract(month FROM move_out_date) AS month, count(*) AS turns,
       round(avg(extract(epoch FROM (passed AT TIME ZONE 'America/Denver') - (move_out_date + time '08:00')) / 86400)::numeric, 1) AS avg_days
FROM qa GROUP BY 1 ORDER BY 1;
```
Expect: Jul 14.0 days, Aug 21.2, Sep 22.6, Oct 17.7. Turn counts per month peak in Jun and Jul.

## 5. Cottonwood starts inspections later than Buckley
From the real calibration: average not-started days 1.39 at Cottonwood against 0.59 at Buckley.

```sql
SELECT sa.property_code,
       round(avg(extract(epoch FROM sa.actual_start - ((sa.move_out_date + time '08:00') AT TIME ZONE p.local_time_zone)) / 86400)::numeric, 2) AS avg_start_lag_days
FROM service_appointments sa JOIN property p USING (property_code)
WHERE sa.work_type = 'Final Move Out Inspection' AND sa.status = 'Completed'
GROUP BY 1;
```
Expect: BUCK01 0.66, COTT01 1.38. Cottonwood's lag is spread across all technicians (no single slow person), which separates it from finding 3.

## 6. Homes are ready about 16 days before anyone moves in
From the real calibration: days to move-in ready average about 17 days, vacant days 33 to 39. More than half of vacancy happens after Final QA passes. This is the leasing gap (C29), a Vision item in the TRD, shown here from `turn_index.move_in_date`.

```sql
WITH qa AS (
  SELECT unit_hmy, move_out_date, max(actual_end) AS passed
  FROM service_appointments
  WHERE work_type = 'Final Walk Through' AND status = 'Completed' AND actual_end IS NOT NULL
  GROUP BY 1, 2)
SELECT t.property_code,
       round(avg(extract(epoch FROM qa.passed - (t.move_out_date + time '08:00')) / 86400)::numeric, 1) AS days_to_ready,
       round(avg(t.move_in_date - t.move_out_date)::numeric, 1) AS vacant_days
FROM turn_index t JOIN qa USING (unit_hmy, move_out_date)
WHERE t.status = 'completed' AND t.move_in_date IS NOT NULL AND t.move_out_date < '2026-08-01'
GROUP BY 1;
```
Expect (time zones ignored, so values are within a few hours): BUCK01 17.3 ready and 32.9 vacant, COTT01 16.4 ready and 37.3 vacant. `turn_index` is a generator file standing in for Yardi move-in data, which csp-be does not have (TRD section 17).

## Checks the app can be scored on
- `ground_truth.csv` holds the planted days-lost breakdown per finished step (carried over, assignment, scheduling, start, overrun, rework, material and access waits). Score the app's derived components against it (TRD section 13). The app must never read it outside that check (D2).
- `ground_truth_turn.csv` holds the hidden target move-in ready date. About a third of turns finish after it. Use it only to validate predictions (D4).
