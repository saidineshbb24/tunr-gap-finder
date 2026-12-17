# Data dictionary

Built against TRD 0.1 (draft) and `docs/data-generator-prompt.md`. All data is **synthetic**. Calibration targets come from the approved KPI exports (decision D3); the data itself contains no production records. Table and column names mirror csp-be; no csp-be code is copied.

Terms follow `GLOSSARY.md`. A **step** is recorded as a work order (and line items, appointments); the generator never writes a step table.

## What is real-calibrated and what is a synthetic overlay
| Part | Source |
|---|---|
| Units per property, turns per year, turnover, average days to move-in ready, monthly cycle-time range, inspection start lag, vacant days, final QA fail rate, 30-day work orders per turn | **Real calibration** (`property_calibration.csv`, per property) |
| Monthly volume and cycle-time seasonality | **Real calibration** (portfolio table, applied to every property) |
| Neighborhoods, unit mix, areas, staff, vendors, holidays, operating hours, addresses, coordinates | **Synthetic**, labelled synthetic |
| One problem neighborhood per property (Buckley: Lakeside) with flooring overruns of 2 to 5 working days and more late turns. Against the engine's plan about 48% of its turns are late against 34% elsewhere, averaged over five seeds (seed 42 shows 40% against 31%). Flooring is needed in about half of the other neighborhoods' turns too, so the problem neighborhood is not most of the property-wide flooring sample and its overrun still shows against the pooled baseline (D25) | **Synthetic overlay** |
| Summit Floors (slow offers, assignment lag 3 to 5 days, flooring overruns about 50%), BrightPath Cleaning (cleaning overruns about 40%), Dan Whitfield (inspection start lag 2 to 4 days) | **Synthetic overlay** |
| Per property, one tech who is fast and one who is slow to start inspections (same pattern as Marcus and Dan) | **Synthetic overlay** |

No other stories: no holiday backlog, no summer staffing crunch, no Cottonwood improvement trend. In `ground_truth`, `synthetic_overlay = true` marks a component that an overlay contributed to.

## Interpretation assumptions
- `avg_completed_days` is calendar days from move-out (08:00 local) to Final QA passing, averaged over every turn.
- `avg_not_started_days` is calendar days from move-out 08:00 to the actual start of the Inspection (assignment lag plus scheduling lag plus start delay). **Deviation:** the effective target is capped at 30% of `avg_completed_days`, because a few real rows (for example 33 to 46 not-started days against about 20 days to complete) cannot both hold. The raw value is kept in the calibration; the cap only affects those properties.
- `avg_days_vacant` is move-out to the next move-in. The leasing gap (lognormal, capped at 75 days) is added after Final QA passes, so vacant days are always longer than days to ready.
- `gov_fail_pct` is the share of Final QA attempts that fail. Floor 3%. Missing values use the portfolio 4.9%.
- `wo_30d_per_completed` is work orders created within 30 days after move-in, per completed turn. Higher after a failed QA or a large slip.
- Move-out is 08:00 on the move-out date. About 8% of move-outs fall on a weekend, which adds non-working time to Inspection assignment and start.
- Volume is a multinomial draw over days within each 365-day block (Poisson conditioned on the annual total). This keeps turns per year within a few percent of `completed_12mo`.
- Cycle-time seasonality is the portfolio index stretched per property so its monthly minimum and maximum match the property's range. Month noise is lognormal, 15% on volume and 10% on cycle time.
- Working day: Mon to Fri 08:00 to 17:00, some properties open Saturday 09:00 to 13:00, US federal holidays closed. Every step timestamp, assignment time and time sheet entry sits inside these hours.
- All timestamps are ISO 8601 with the property's UTC offset. Dates are `YYYY-MM-DD`.
- Each property uses 3 or 4 vendors, except Buckley, which uses its five named vendors plus Apex Flooring Group (V06), so flooring has a second vendor (C5). Summit Floors does about 40% of Buckley's flooring, Apex about 30% and technicians the rest.
- Employee codes `T01` onward are global across properties; Buckley's six named technicians are `T01` to `T06`.

## How a turn is generated
Every work order type is its own step: Inspection (`Unit Turn Inspection`), Repairs, Paint, Pest Control, Grounds, Flooring, Cleaning, Re-Key, Preventative Maintenance, In-House Punch and Final QA. Inspection is first and Final QA last. Presence: Repairs 70%, Paint 85%, Flooring 50% (90% in the problem neighborhood), Grounds 30%, Pest Control 25%, Re-Key 25%, In-House Punch 60%, Preventative Maintenance 15%, and Inspection, Cleaning and Final QA always. The work in between happens in a varying order, mostly the usual one, with some swaps. Strictly one after another (D22): each step starts only after the step before it, in that turn's own order, has finished. A Repairs work order can have 1 to 4 work steps (line items); it is one step. Step shares are renormalised over the steps present. Durations and lags are drawn in working days and placed on the property's operating hours and holidays (D18).

For every step the generator draws an assignment lag, scheduling lag, start delay and duration, then records what each component added **against a typical chain** (the generator's own P50 plan, hidden), measured in **working days** (operating hours between two moments, divided by a 9 hour standard day). With `ready` = the previous step's finish and `plan` = typical chain:

```
gap = carried_over + late_assignment + late_start + overrun
```
The parts add up to the gap exactly (decisions D6 and D18). Planted delays are recorded as these four components only (C6): scheduling delay, start delay and waiting for resident access count as `late_start`; rework after a failed attempt and waiting for material count as `overrun`. The app builds its own baselines from past turns and will not match the generator's typical chain exactly; that difference is what the accuracy scoring measures.

## Source tables (csp-be shape)
Foreign keys are in `schema_fks.sql` and applied after load. Primary keys and indexes are in `schema.sql`.

| Table | Columns | Notes |
|---|---|---|
| `property` | property_code (PK), property_id, name, local_time_zone, property_type, allow_geofencing, created_at, updated_at | BUCK01 Buckley (Aurora CO, America/Denver), COTT01 Cottonwood (Austin TX, America/Chicago), then PROP03 and up |
| `unit` | unit_hmy (PK), unit_id, unit_code, address_street, address_city, address_postal_code, address_state_code, address_country, number_of_bedrooms, number_of_bathrooms, gross_area, latitude, longitude, unit_type, floor, room, wing, neighbourhood_id, neighborhood_name, property_code, created_at, updated_at | Unit counts come from the calibration file. 3 to 5 **synthetic** neighborhoods per property (`BUCK01-N3`). Very large properties exceed 130 units per neighborhood. Bedrooms 0 (studio) to 4, area in sq ft consistent with bedrooms |
| `work_order` | workorder_identifier (PK), workorder_number, record_type (`Inspection`, `Technician Work`), problem_description, description, status (`New Inspection`, `Call`, `Scheduled`, `In_Progress`, `Work_Completed`, `Canceled`), technician_notes, work_steps_ready, created_date, work_type, unit_hmy, created_at, updated_at | One per step per turn. Later steps are created when the Inspection finishes. Also holds post move-in resident work orders (quality escapes, C30), which have no appointment and never join a turn |
| `work_order_line_item` | workorder_line_item_identifier (PK), line_item_number, status (`Pending Review`, `Call`, `Scheduled`, `In_Progress`, `Work_Completed`, `Canceled`, `Work Reassigned`), work_type, follow_up_work_required, technician_notes, description, workorder_identifier, created_at, updated_at | Repairs has 1 to 4 line items. `Work Reassigned` and `Canceled` items are messiness. A failed Final QA is followed by a separate `Final QA Work Order` work order |
| `service_appointments` | service_appointment_id (PK), appointment_number, scheduled_start, scheduled_end, actual_start, actual_end, status, due_date, workorder_identifier, workorder_number, workorder_line_item_identifier, workorder_record_type, work_type, duration (minutes), move_out_date, date_of_work, property_code, unit_code, unit_hmy, created_at, updated_at, closed_reason | One per attempt. A retry after `Cannot Complete` is a second appointment on the same line item; a failed Final QA is `Cannot Complete`, and some fails have no retry booked yet at the data date (D21). One in-flight turn is always planted that way: a failed Final QA, a punch list under way and no retry booked (with the default seed, unit SP-204 in Summit Park, moved out 2 Dec). The generator warns if that case is missing. Cancelled appointments carry a closed time (`updated_at`) and a `closed_reason` (F16). `move_out_date` is set on every appointment of a turn (D10). About 3% of old completed non-QA appointments have no `actual_end`. In-flight turns have `Needs Scheduling`, `Scheduled` and `In Progress` rows |
| `com_schedules` | service_appointment_id, resource_id, resource_type, offer_status, scheduled_at, created_at, updated_at, is_deleted, closed_reason | `scheduled_at` is the assignment time and is the field to read (C7); `created_at` is set to the same moment. Rejected or expired offers stay as `is_deleted = true` rows with a closed time and reason (F16); the live row follows. No primary key (an appointment can have several rows) |
| `time_sheet_entry` | id (PK), start_time, end_time, description, is_clock_in_bypassed, is_clock_out_bypassed, is_auto_clocked_out, service_appointment_id, created_at, updated_at | 1 to 3 entries per started appointment, inside actual start and end. About 5% auto clocked out or bypassed. A multi-day gap between entries is the observable trace of a material wait (about 1% of steps). An access wait delays the start of work and leaves the line item note "Waited for resident access" |
| `resource` | resource_id (PK), employee_code, name, resource_type (`internal`, `external`), email, vendor_code, is_active, is_hhr | Vendors are one resource each, shared across properties |
| `vendor` | vendor_code (PK), vendor_account_id, vendor_status | |
| `property_operating_hours` | id, property_code, day_of_week (0 Monday), is_open, open_time, close_time | Mirrors the idea, not csp-be's exact columns |
| `property_holidays` | id, property_code, holiday_date, description, is_closed | US federal holidays |
| `manager_property` | id, manager_id, manager_name, manager_email, property_code, is_active | TRD 6.1 and D13: one synthetic manager per property plus a regional lead `M00` with a row for every property |

Work types, as the real work orders are named (the client's UI shows them with a ` - <unit>` suffix). `backend/config/step_map.json` maps them (D8) and the generator reads the same file (C4):
- **Turn steps, all after move-out:** Inspection `Unit Turn Inspection`; Paint `COM Painting`; Flooring `COM Flooring`; Cleaning `COM Cleaning`; Final QA `Final QA Walk`; Repairs `Make Ready Repairs` with line items such as `Plumbing Repair` or `Drywall Patch`; and the other make-ready work below.
- **Before move-out, not steps:** `Pre Move Out Inspection` (4 to 10 days before) and `Final Move Out Inspection` (the working day before). Every turn has both. They carry the turn's `move_out_date` and are excluded by the step map; the engine keeps them as history (C31).
- **Failed items:** `Final QA Work Order`, created after a failed Final QA, is Final QA rework (D21). A retry is a second `Final QA Walk` appointment.
- **Other make-ready work:** `COM Pest Control`, `COM Grounds`, `COM Re-Key`, `Preventative Maintenance` and `COM In-House Punch` are generated as steps of their own, and `Make Ready Repairs` (with line items such as `Plumbing Repair`) as Repairs.

## Hidden and reference tables
| Table | Columns | Notes |
|---|---|---|
| `turn_index` | turn_id (PK), unit_hmy, property_code, neighborhood_name, move_out_date, move_in_date, status (`completed`, `in_flight`) | Reference for checking the app's grouping by `(unit_hmy, move_out_date)`. `move_in_date` is the leasing outcome, standing in for Yardi data, and is null until it happens |
| `ground_truth` (**hidden**) | turn_id, unit_hmy, step_name, component, days, synthetic_overlay | Four rows per finished step, in working days: `carried_over`, `late_assignment`, `late_start`, `overrun` (C6). Negative days are recovered days. Idle handoff is not separated and non-working days are not planted: working time already excludes them (D18) |
| `ground_truth_turn` (**hidden**) | turn_id (PK), target_ready_date, generator_planned_ready, move_in_ready_actual, qa_failed, wo_30d_count, vacant_days, late_vs_target | `target_ready_date` is the hidden handover: move-out plus the P67 of that property and bedroom band's turn length, so about a third of turns finish after it. Used only to validate predictions (D4) |

## Tier 3: `ml_features`
One row per turn per snapshot day 0, 2, 4 ... 14 after move-out, only while the turn is open. Leakage-free: each feature uses only events at or before the snapshot, checked by the generator.

| Column | Meaning |
|---|---|
| turn_id, snapshot_day, snapshot_at, property_code, neighborhood, bedrooms, bathrooms, area, month, day_of_week, days_since_move_out | Identity and calendar |
| steps_done, steps_remaining, current_step | Progress at the snapshot |
| cumulative_slip_so_far, last_step_gap_days | Slip against the typical chain so far |
| planned_days_remaining, done_duration_ratio, current_step_elapsed_days | Added beyond the prompt: remaining typical chain, how long finished steps took relative to typical, and time already spent in the current step |
| assignment_lag_so_far | Calendar days of assignment lag on steps assigned so far |
| assigned_resource_trailing_avg_lag, resource_known, vendor_vs_internal | Resource's trailing average assignment-to-start lag from finished steps only (1.0 if unknown or under 3 jobs) |
| open_followups, holiday_in_window | Open retries; holiday in the next 14 days |
| active_turns_in_property, active_turns_in_neighborhood | Turns open at the snapshot |
| month_cycle_index, property_trailing_avg_completed_days | Known seasonality; trailing 365-day average of completed turns |
| days_to_ready, final_slip_days, will_miss_target | Targets. `final_slip_days` and `will_miss_target` use the hidden target ready date, so they are for validating predictions only (D4); the app's late status uses the planned finish (D12) |
| label_observed | False for turns still open at the data date. Their outcomes are generator-only values, so keep them out of training and testing |

## Not generated (the app builds these, decision D2)
`turn_step`, `step_estimates`, `resource_performance`, `dashboard_rollup`, planned finishes and gaps.

## Known limits
- The baseline model (decision D30) is trained on turns before 2026-07-01 and tested after, using only turns finished at the data date (`label_observed`). For Buckley the MAE on `days_to_ready` is about 4.7 days at snapshot day 4 (a naive mean gives 5.1), 3.8 at day 8 (naive 5.9) and 3.6 at day 10 (naive 6.0, about 40% better). Five-fold cross-validation over all finished turns gives about 2.8 at day 10. The target is MAE of 4 days or less at day 10 and at least 30% better than the naive guess; it passes. Day 4 cannot reach 3 by design: turn length has a large unobserved per-turn component (P10 about 0.6x and P90 about 1.7x of the mean), and more history does not help (the learning curve flattens at about 180 turns). The day 10 test set is about 50 rows, so expect about 0.5 days of noise.
- Buckley's cycle time is fast in Jun and Jul and slow from Aug, following the portfolio table; the prompt's "10 to 13 days in spring" is not reproduced because it conflicts with that table.
- Synthesized "Property N" rows resample each calibration column independently, so they are plausible but not real combinations.
