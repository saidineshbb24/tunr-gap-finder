# Cause catalogue: everything that can make a turn late

The single home for delay causes. The TRD and the app refer to these IDs. Add new causes by PR.

**Availability**
- **Present**: a field in csp-be records it directly.
- **Derivable**: computed from csp-be timestamps or tables.
- **Proxy**: an indirect signal hints at it.
- **Not captured**: no data today. Named source is where it could come from later.

**Build**: `Core` (built for the demo), `Optional` (built if time allows), `Vision` (slide only).

| ID | Stage | Cause | How we detect it | Availability | Build |
|---|---|---|---|---|---|
| C01 | Handoff | Short move-out notice | notice date vs move-out date | Not captured (Yardi tenant notice date) | Vision |
| C02 | Handoff | Unit not released (holdover, keys not returned) | move-out vs first access | Not captured | Vision |
| C03 | Handoff | Inspection created late after move-out | `service_appointments.move_out_date` → inspection `work_order.created_date` | Derivable | Core |
| C04 | Handoff | Scope found late (work added mid-turn) | work orders or line items created after the inspection, `follow_up_work_required` | Derivable | Core |
| C05 | Assignment | Late assignment | `work_order.created_date` → `com_schedules.created_at` | Derivable | Core |
| C06 | Assignment | Vendor offer rejected or expired, then reassigned | `com_schedules.offer_status`, line item `Work Reassigned` | Present | Core |
| C07 | Assignment | No capacity (resource overloaded) | open appointments per resource per day, `technician_outlook_events` | Derivable | Optional |
| C08 | Assignment | Skill or contract mismatch | `resource_skills`, `vendor_contract*` vs step work type | Derivable | Optional |
| C09 | Scheduling | Scheduled far out | `com_schedules.created_at` → `scheduled_start` | Derivable | Core |
| C10 | Scheduling | Stuck in Needs Scheduling or Pending Vendor Action | appointment status; `job_sync_audit` may give partial history | Proxy | Optional |
| C11 | Start | Late start or no-show | `scheduled_start` → `actual_start` | Present | Core |
| C12 | Start | Site or base access delay (gate pass, keys, lockbox) | none today | Not captured (base access system) | Vision |
| C13 | Start | Non-working days (weekends, holidays, outside hours) | `property_holidays`, `property_operating_hours` | Derivable | Core |
| C14 | Execution | Overrun vs expected duration | actual duration vs P50 of similar homes | Derivable | Core |
| C15 | Execution | Idle time inside a step | elapsed time vs hours logged in `time_sheet_entry` | Derivable | Optional |
| C16 | Execution | Material or parts wait (flooring, appliances) | gaps between time sheet entries, Pending Vendor Action | Proxy (Not captured: purchase orders, lead times) | Optional |
| C17 | Execution | Larger scope than typical (size, condition, pets, damage) | bedrooms, area, `ConditionsAssessment` = Unacceptable | Partly present | Core (as a factor in planned dates) |
| C18 | Execution | Hazard abatement (mold, lead, asbestos) | none today | Not captured (EHS records) | Vision |
| C19 | Execution | Approval wait (budget or PO for large repairs) | none today | Not captured | Vision |
| C20 | Execution | Rework, or Cannot Complete then retry | appointment `Cannot Complete`, retry appointment | Present | Core |
| C21 | Between steps | Idle handoff (previous step done, next not started) | previous `actual_end` → next `actual_start`, minus that step's own assignment and start lag | Derivable | Core |
| C22 | Between steps | Carried over (late only because the step before ran over) | predecessor overrun carried forward | Derivable | Core |
| C23 | Between steps | Missed parallel work (steps run one after another that could overlap) | step overlap vs allowed overlap rules | Derivable (an opportunity, not a delay) | Optional |
| C24 | Completion | Final QA walk scheduled late | Cleaning finish → QA start | Derivable | Core |
| C25 | Completion | QA or government inspection failed, rework needed | QA retry appointment | Present (QA). Not captured: inspector availability | Core |
| C26 | Systemic | Seasonal volume (PCS moving season) | active turns per property per month | Derivable | Core (as context) |
| C27 | Systemic | Weather delaying exterior work | weather by ZIP code | Not captured (weather.gov) | Vision |
| C28 | Systemic | Sync lag (Pending COM Sync, Mulesoft) | appointment status, `job_sync` | Present | Optional |
| C29 | After ready | Leasing gap (home ready, nobody moves in) | QA pass → move-in date | Not captured (Yardi move-in) | Vision |
| C30 | After ready | Quality escapes (work orders within 30 days of move-in) | work orders after move-in | Derivable once move-in is known | Vision |

## Days-lost breakdown (decision D1)
For each step:

```
gap_days = assignment_delay + scheduling_delay + start_delay + overrun
         + rework + idle_handoff + non_working_days + carried_over + other
```

**Core components (build first):** `carried_over`, `assignment_delay`, `start_delay`, `overrun`. The others are added if time allows; until then their days land in `other`.

**Worked example:** Cleaning finishes 3 days late. Paint finished 2 days late, so Cleaning could only start 2 days late (`carried_over = 2`). Cleaning then started 1 day after it was scheduled (`start_delay = 1`) and took its normal time (`overrun = 0`). Breakdown: 2 carried over + 1 late start = 3. Primary own cause: late start. Root cause of the carried-over days: Paint.

**Attribution rules (decision D6), so components never double count:**
1. **Carried over first.** `carried_over` = how late the step could first begin, which is the predecessor's actual finish minus its planned finish. Every other component is measured from the step's own ready time (when it could have started), not from its original plan.
2. **Own components second, in time order:** assignment, then scheduling, then start, then overrun, then rework. Each one is compared with its own P50 for similar homes.
3. **Negative values are recovered days.** A step that runs faster than usual gets a negative component, so a step can absorb carried-over delay. Example: 2 carried over, 1 day faster than usual, so the step is only 1 day late. The UI shows recovered days in green.
4. **`other` closes the sum** so the components always equal the gap exactly. It should stay small. If it grows, the catalogue is missing a cause.
5. **Primary own cause** = the largest positive component other than `carried_over`. This is what the step's owner can fix.
6. **Root cause for carried-over days:** follow `carried_over` back through the chain to the step where the days were first lost, for example "2 of Cleaning's 3 days started in Paint (ProCoat ran over)". This is what the manager should act on.

- **Turn slip** = the sum of the components along the critical path (the chain of steps that set the ready date). Carried-over days are counted once, at the step where they started.
- **Views**: a waterfall per turn (recovered days in green), a Pareto of days lost by cause per property and neighborhood, and the top fixable cause first.
