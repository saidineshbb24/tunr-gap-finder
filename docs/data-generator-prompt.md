# Prompt: synthetic data generator

The team's generator prompt, with the agreed fixes applied (decisions D1 to D4 in `docs/decisions.md`). What changed from the original:
- The generator plants a **multi-part delay per step** in `ground_truth`, not one root cause. The app derives the breakdown itself.
- `turn_step` with precomputed gaps and causes is removed from the generator. The app builds it.
- Calibration uses the approved KPI exports (D3 Agreed): per-property values from `property_calibration.csv`, with inline fallbacks. The CSV is read from a local path and never committed.
- Attribution of planted delays follows decision D6, so the ground truth and the app measure days the same way.
- MATERIAL_WAIT and RESIDENT_ACCESS are planted only through their observable traces (time sheet gaps, Pending Vendor Action), never as bare labels.
- Step shares are renormalised when steps are skipped. The Buckley July conflict is resolved. scikit-learn is allowed. Calibration checks are warnings; integrity checks are hard failures.
- Work is tiered so the generator cannot eat the whole hackathon.
- Superseded in part by D37, D38 and D42 (TRD 1.1): every kind of work order is its own step in a varying order, the names follow the client's real work orders, a Pre and a Final Move Out Inspection come before every move-out, and flooring is needed in about half of turns. Where this prompt lists six fixed steps or Flooring at about 35%, read those decisions instead.
- The ML target moves from snapshot day 4 to snapshot day 10, because a learning-curve check showed day 4 error does not fall below about 4.9 days however much history is generated.

Copy everything below the line.

---

# ROLE
You are a senior data engineer. Write a reproducible Python synthetic-data generator for a hackathon project called **Turn Gap Finder**. It emits unit-turn data for a configurable number of residential properties, shaped exactly like an existing Postgres schema (csp-be), with planted delays whose true breakdown is stored separately so the app's analysis can be scored. Deliver runnable code, not sample rows.

# PRODUCT CONTEXT
A turn is everything between one resident moving out and the next moving in. Steps, in order: Inspection → Repairs → Paint → Flooring → Cleaning → Final QA walk. Each step is a work order or line item assigned to an internal technician or an external vendor. Delays appear between and within steps. The app (not this generator) compares planned vs actual finish per step and splits each gap into components: assignment delay, scheduling delay, start delay, overrun, rework, idle handoff, non-working days, carried over, other. The agreed handover date is not recorded in source data.

# CALIBRATION (real portfolio KPIs; decision D3 Agreed)
Two KPI exports (COM KPI and Occupancy KPI, 53 properties, Sep-25 to Nov-26) drive the numbers. Per-property parameters are in `property_calibration.csv` (columns: property, units, completed_12mo, turnover_pct, avg_completed_days, completed_days_min_month, completed_days_max_month, avg_not_started_days, max_not_started_days, avg_days_vacant, occupancy_pct, gov_inspections, gov_fail_pct, wo_30d_per_completed). Read it from `--calibration <path>`; it lives outside the repo and is never committed. Fall back to the inline values below if it is absent.

Interpretation (state these assumptions in `DATA_DICTIONARY.md`):
- `avg_completed_days` = calendar days from move-out to the final QA walk being passed, volume-weighted over a year.
- `avg_not_started_days` = days a unit waits between being ready for work and the first work starting (the Inspection assignment and start lag).
- `avg_days_vacant` = move-out to next move-in. Longer than `avg_completed_days`; the difference is the leasing gap after QA.
- `gov_fail_pct` = share of final inspections failed (drives QA rework).
- `wo_30d_per_completed` = work orders opened within 30 days after move-in, per completed turn.

Inline fallback (12 months, Nov-25 to Oct-26):
| Property | Units | Turns/yr | Turnover | Avg days to complete (month min to max) | Avg not-started days (max month) | Avg days vacant | Final QA fail % | 30-day WOs per turn |
|---|---|---|---|---|---|---|---|---|
| Buckley | 353 | 142 | 40% | 17.3 (10.1 to 26.0) | 0.59 (3.7) | 33.3 | 0.7 (floor 3) | 2.26 |
| Cottonwood | 299 | 116 | 39% | 16.6 (11.8 to 23.3) | 1.39 (3.2) | 39.2 | 4.9 (portfolio) | 2.38 |

Portfolio context (for extra properties and sanity checks): turnover about 37% a year; average days to complete P10 13, median 20, P90 37; days vacant 38 to 45; occupancy about 95%; final QA fail about 5%; not-started days heavy-tailed (median about 1.4, occasional months of 6+). Turn totals are right-skewed (lognormal, P10 about 0.6× and P90 about 1.7× the mean).

## Seasonality (multiply the property mean by these, by calendar month)
| Month | Volume index | Cycle-time index |
|---|---|---|
| Jan | 0.80 | 1.03 |
| Feb | 0.80 | 0.99 |
| Mar | 0.92 | 0.99 |
| Apr | 0.95 | 1.00 |
| May | 1.00 | 0.98 |
| Jun | 1.35 | 0.87 |
| Jul | 1.51 | 0.91 |
| Aug | 1.14 | 1.04 |
| Sep | 1.01 | 1.17 |
| Oct | 0.98 | 1.06 |
| Nov | 0.70 | 1.00 |
| Dec | 0.83 | 1.07 |

Volume peaks in Jun to Jul (PCS moving season), but cycle time is shortest then and longest Aug to Nov. Add ±15% month noise on volume and ±10% on cycle time. **Buckley** is strongly seasonal: fast in spring, slow from **August** to October (resolves the July conflict: July follows the table). **Cottonwood** is flatter, with a longer start lag. No holiday-backlog or summer-crunch stories; holidays only affect working-day calendars.

# CLI
`python generate_turn_data.py --properties 2 --history-months 36 --seed 42 --out ./out [--property-names Buckley,Cottonwood,...] [--calibration file.csv]`
- `--properties N` (default 2). The first two are always Buckley and Cottonwood. For N > 2, take the next properties by name from the calibration CSV (eligible: units >= 150 and completed_12mo >= 20; order by unit count descending unless `--property-names` is given). If N exceeds the eligible list, synthesize extra properties by resampling the CSV distributions and name them "Property N".
- Unit counts come from the CSV (Buckley 353, Cottonwood 299). No jitter.
- History ends 2026-12-16. Seeded RNG. Print row counts per table and per property.
- Run guide note: 2 properties give about 750 turns over 36 months; use `--properties 8` for a stronger ML demo.

# PROPERTIES AND UNITS
- `property_code`: BUCK01, COTT01, PROP03 and so on. Display names plain.
- Buckley: Aurora, CO, America/Denver. Cottonwood: Austin, TX, America/Chicago. Others: assign city, state and time zone from a list.
- 3 to 5 synthetic neighborhoods per property, 60 to 130 units each, ids prefixed by the property code (BUCK01-N3). Fill `neighborhood_name`, `neighbourhood_id` and `wing` consistently.
- Unit mix: studio 10%, 1BR 35%, 2BR 38%, 3BR 14%, 4BR 3%, with gross area consistent with bedrooms (studio 450 to 600, 1BR 600 to 800, 2BR 850 to 1,150, 3BR 1,200 to 1,500, 4BR 1,600 to 1,900 sq ft).
- Each property has operating hours (Mon to Fri 8:00 to 17:00, some Saturdays) and a holiday calendar. Timestamps respect them.
- Volume = units × turnover × monthly volume index, Poisson per month. In-flight turns: move-outs in the last 3 to 18 days (about 3 to 5% of units), at assorted stages, at least 3 per property already behind, across 2 or more neighborhoods.

# STAFF
Each property has 6 to 10 internal technicians. Vendors (6 to 8) are shared across properties, each property using 3 or 4. Each person has hidden speed and reliability profiles; a shared vendor behaves consistently across properties.
Named staff for Buckley (generate similar profiles elsewhere):
- Internal: T01 Marcus Reed (fast, reliable), T02 Elena Ruiz (reliable), T03 Dan Whitfield (slow to pick up inspections, start lag 2 to 4 days), T04 Rachel Hughes, T05 Josh Carter, T06 Lena Fischer (average)
- Vendors: V01 BrightPath Cleaning (cleaning overruns about 40%), V02 Summit Floors (flooring overruns about 50%, slow to accept offers, assignment lag 3 to 5 days), V03 ProCoat Painters (reliable), V04 ReadyHome Repairs (average), V05 SparkleCo Cleaning (reliable)

Assignment: Flooring → V02 about 40% (C5), the rest split between another flooring vendor and technicians; Cleaning → V01 or V05 50/50; Paint → V03 or technician; Repairs → technician or V04; Final QA → T01, T02, T04-type technicians. All names are synthetic.

# TARGET SCHEMA (mirror names and types exactly; Postgres)
- property(property_code PK, property_id, name, local_time_zone, property_type, allow_geofencing, created_at, updated_at)
- unit(unit_hmy PK, unit_id, unit_code, address_street, address_city, address_postal_code, address_state_code, address_country, number_of_bedrooms, number_of_bathrooms, gross_area, latitude, longitude, unit_type, floor, room, wing, neighbourhood_id, neighborhood_name, property_code FK, created_at, updated_at)
- work_order(workorder_identifier PK, workorder_number, record_type ['Inspection'|'Technician Work'], problem_description, description, status ['New Inspection','Call','Scheduled','In_Progress','Work_Completed','Canceled'], technician_notes, work_steps_ready, created_date, work_type, unit_hmy FK, created_at, updated_at)
- work_order_line_item(workorder_line_item_identifier PK, line_item_number, status ['Pending Review','Call','Scheduled','In_Progress','Work_Completed','Canceled','Work Reassigned'], work_type, follow_up_work_required, technician_notes, description, workorder_identifier FK, created_at, updated_at)
- service_appointments(service_appointment_id PK, appointment_number, scheduled_start, scheduled_end, actual_start, actual_end, status ['None','Needs Scheduling','Pending Resident Scheduling','Scheduled','In Progress','Pending Vendor Action','Completed','Canceled','Cannot Complete','Pending COM Sync'], due_date, workorder_identifier, workorder_number, workorder_line_item_identifier, workorder_record_type, work_type, duration (minutes), move_out_date, date_of_work, property_code FK, unit_code, unit_hmy FK, created_at, updated_at)
- time_sheet_entry(id UUID PK, start_time, end_time, description, is_clock_in_bypassed, is_clock_out_bypassed, is_auto_clocked_out, service_appointment_id FK, created_at, updated_at)
- com_schedules(service_appointment_id FK, resource_id FK, resource_type ['internal'|'external'], offer_status ['Pending Vendor Action','Accepted','Rejected','Completed','Canceled','Expired'], scheduled_at, created_at, updated_at, is_deleted)
- resource(resource_id UUID PK, employee_code, name, resource_type, email, vendor_code, is_active, is_hhr)
- vendor(vendor_code PK, vendor_account_id, vendor_status)
- property_operating_hours, property_holidays: simple rows per property.

All ids globally unique; every FK valid. Where the code survey of csp-be shows a different name or type, the csp-be model wins.

# PER-TURN GENERATION
1. Pick a unit not mid-turn and a move-out date from the seasonal volume. Create the Inspection work order, then Technician Work orders and line items for the other steps. Probabilities: Paint about 85%, Flooring about 35%, Repairs about 70% (1 to 4 line items); Inspection, Cleaning and QA always.
2. Dependencies (D22): steps run strictly in sequence. Each step starts only after the previous step present in the turn has finished. No overlap.
3. Strictly ordered timestamps per step: `work_order.created_date` and `created_at` → `com_schedules.scheduled_at` (assignment, C7) → `scheduled_start` → `actual_start` → `actual_end`. 1 to 3 time sheet entries per appointment inside `actual_start` to `actual_end`; about 5% auto-clocked-out or bypassed.
4. Durations: draw step durations in working days, then scale so the turn total matches the property mean × cycle-time index with a right-skewed spread. Reference shares of the total: Inspection 8%, Repairs 28%, Paint 20%, Flooring 20%, Cleaning 10%, QA 6%, lags 8%. **When a step is skipped, renormalise the remaining shares to 100%.** Add 1 working day for 3 to 4 bedrooms, subtract half a day for studios.
5. Start lag on Inspection: heavy-tailed as in Calibration.
6. QA rework (D21): each Final QA fails with the calibrated probability. Write a fail as Final QA status Cannot Complete. Follow-up work orders and line items are created after the fail, with a `created_at` timestamp later than the failed QA's `actual_start` (some on the same day), followed by a retry Final QA 1 to 3 working days later. Some fails have no retry booked yet at the data date.
7a. Closed rows (F16): every cancelled, rejected or expired appointment or schedule gets a closed time (`updated_at`) and a reason (`technician_notes` or a `closed_reason` column).
7b. Working time (D18): durations and lags are drawn in working days and placed on the property's operating hours and holidays.
7c. Step mapping (C4): read `work_type` values from `backend/config/step_map.json` and use only those values, so the engine maps every row.
7. Vacancy: move-in = QA pass + a lognormal leasing gap. Post-move-in work orders as in Calibration.

# PLANTED DELAYS (multi-part; decision D1)
For every step, plant zero or more delay components and record each one in `ground_truth`, with the step, the component type and the days it added. Record them using the attribution rules in decision D6 (`docs/cause-catalogue.md`): carried over first, own components from the step's ready time in time order, negative values for recovered days, so the ground truth and the app's breakdown are measured the same way. Components:
- `assignment_delay` (over 2 days; Summit Floors' offer lag; Rejected or Expired offers then reassigned)
- `scheduling_delay` (scheduled far after assignment)
- `start_delay` (actual start after scheduled start; no-shows; Dan Whitfield on inspections)
- `overrun` (over 1.3× expected; flooring and cleaning most often; slow vendors; large units)
- `rework` (Cannot Complete then retry; QA fail)
- `idle_handoff` (previous step done, next not started)
- `carried_over` (late only because the predecessor ran over)
- **Mapping to the engine's four components (C6):** record every planted delay in `ground_truth` as one of `carried_over`, `late_assignment`, `late_start`, `overrun`. Scheduling, start, idle handoff and waiting for access count as `late_start`; rework and waiting for material count as `overrun`. Do not plant non-working days: working time already excludes them.
- `wait_material` and `wait_access`: plant **only through observable traces** (a multi-day gap between time sheet entries, or Pending Vendor Action status), so the app has something to detect. About 3% of steps together.

Delays are clustered, not uniform. Messiness: cancelled and Work Reassigned line items, rescheduled appointments, about 3% missing `actual_end` on old records, follow-up work orders, a few early finishes.

# STORIES (synthetic overlays; flag each with `synthetic_overlay = true`)
- One problem neighborhood per property (Buckley: "Lakeside") with flooring overruns of 2 to 5 days, about 50% of its turns late vs about 25% elsewhere. Rebalance the rest so the property average still matches.
- Summit Floors, BrightPath Cleaning and Dan Whitfield as above.
- Cottonwood: longer start lag than Buckley. Buckley: strong Aug to Oct slowdown.
- Extra properties: one problem neighborhood each.
- Nothing else. No holiday backlog, no summer staffing crunch, no Cottonwood improvement trend.

# OUTPUTS
**Tier 1 (must, first):**
- All source tables above as CSV, plus `schema.sql` and a load script.
- `ground_truth.csv`: turn_id, unit_hmy, step_name, component, days, synthetic_overlay. Plus a hidden `target_ready_date` per turn, used only to validate predictions.
- `turn_index.csv`: turn_id, unit_hmy, property_code, neighborhood_name, move_out_date, move_in_date, status (completed or in_flight). This only groups work orders into turns, which the app also needs to do; it is the reference for checking the app's grouping.

**Tier 2 (should, next):** validation report (below), `DATA_DICTIONARY.md` (every table and column, assumptions, which parts are calibrated vs synthetic overlay).

**Tier 3 (optional):** `ml_features.csv` (one row per turn per snapshot day 0, 2, 4 ... 14 while open, leakage-free features as in the original prompt, targets `days_to_ready`, `final_slip_days`, `will_miss_target`), and a baseline model.

Not generated here (the app builds these from source tables, decision D2): `turn_step` with gaps and causes, `step_estimates`, `resource_performance`, `dashboard_rollup`.

# VALIDATION (print a report and write `validation_report.csv`)
**Hard failures (exit non-zero):**
- Timestamps monotonic, predecessor-respecting, inside operating hours; all FKs valid; ids unique.
- Every `ground_truth` row matches what the timestamps imply (planted days are visible in the source data).
- Leakage: no ML feature uses information after its snapshot date.

**Warnings only:**
- Turns per year, mean days to ready, mean start lag, QA fail rate and vacancy against the calibration targets.
- Monthly volume and cycle-time shapes vs the seasonality table (correlation).
- Each story detectable (per-neighborhood late %, per-vendor overrun, per-technician lag).
- Baseline model (scikit-learn GradientBoostingRegressor) trained on turns before 2026-07-01, tested after, MAE per property on `days_to_ready` at snapshot days 4, 8 and 10. Target (D30): MAE at or under 4 days at snapshot day 10 and at least 30% better than the naive guess, excluding turns unfinished at the data date; report the cross-validated MAE beside it. Days 4 and 8 are reported, with the naive (training mean) MAE beside them, but are not targets: early in a turn the per-turn randomness cannot be predicted (Buckley: about 4.9 days at day 4, 3.9 at day 10 on the July-onward split, 3.0 cross-validated). If near perfect, check for leakage.

# DELIVERABLES
1. `generate_turn_data.py` (numpy, pandas, faker; scikit-learn for the Tier 3 model only; CLI args; seeded).
2. Output folder with Tier 1 and Tier 2 files.
3. `DATA_DICTIONARY.md`.
4. `demo_findings.md`: 5 or 6 findings the app should surface (Lakeside flooring overruns, Summit Floors' assignment lag, Dan Whitfield's inspection start lag, Buckley's Aug to Oct slowdown, Cottonwood's longer start lag, the gap between ready and move-in), each with the query that reproduces it from source tables.

Return the full runnable code first, then a short run guide.
