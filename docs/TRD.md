# Turn Gap Finder: Technical Requirements Document

| | |
|---|---|
| Version | 1.2 (proposed; 1.0 stays the agreed version until one teammate approves) |
| Status | Agreed after grilling 0.4. **Frozen:** §8, §9, the Core endpoints in §10 (properties, summary, turns, turn detail, resources, override) and `GLOSSARY.md`. Optional sections (§12) change with a 1.x bump and a decision row. All decisions D1 to D36 are `Agreed` (see README, "Versioning the TRD") |
| Date | 2026-12-17 |
| Build window | Thu 17 Dec 10:00 to Fri 18 Dec 10:00. Demo Fri 10:30 |
| Sources | Hackathon One Pager (Turn Gap Finder section); Turn KPI report (COM KPI and Occupancy KPI, Sep-25 to Nov-26); `GLOSSARY.md`; `CLAUDE.md`; `docs/decisions.md`; `docs/cause-catalogue.md`; `docs/data-generator-prompt.md`; csp-be at commit `58070af` (2026-11-13); csp-fe at commit `d0fb059a` (2026-11-10) |

**Basis tags.** `[ONE-PAGER]` traced to the One Pager. `[CONTEXT]` driven by csp-be, csp-fe or the KPI report. `[TEAM]` from team docs (decision ID cited). `[PRACTICE]` engineering judgement.

**Citations.** `be:` is the csp-be repo, `fe:` is the csp-fe repo. Paths are repo-relative.

**Vocabulary.** Every domain term in this document is defined in `GLOSSARY.md`. Terms there in bold mean exactly what the glossary says.

## Contents
0. Assumptions
1. Problem, users and demo story
2. Language
3. One Pager traceability
4. What exists in csp-be and csp-fe
5. Architecture and the derivation engine
6. Data model
7. Cause catalogue: confirmed availability
8. Days-lost breakdown rules and scenarios
9. Planned finish and predicted move-in ready
10. API
11. Dashboard spec
12. Optional scope O1 to O10
13. Synthetic data and accuracy scoring
14. Non-functional targets
15. Demo script and success criteria
16. Risks and edge cases
17. Vision
18. Build impact
19. Open questions for grilling
20. Unverifiable items
21. Change log
22. Review items and where they landed

---

## 0. Assumptions
Listed first so the grilling attacks them first.

| # | Assumption | Basis | If wrong |
|---|---|---|---|
| A1 | A turn starts at move-out, not at notice. No notice date exists in csp-be | `[CONTEXT]` no notice field in any model | The One Pager says "from notice". The notice window becomes a Vision cause (C01) |
| A2 | Move-in ready = Final QA passes | `[ONE-PAGER]` key terms | If Final QA rows are missing in real data (R4), move-in ready = the last finished trade step |
| A3 | Rent per vacant day is $60 | `[ONE-PAGER]` assumption, not in the KPI report | Money figures scale linearly; it is one setting |
| A4 | One property proves the core, and the demo uses one: Buckley (`--properties 1 --seed 42`, 36 months). The generator default stays 2, so properties can be compared when more than one is generated | `[ONE-PAGER]` initial scope; `[TEAM D31]` | The portfolio view (O2) and cross-property questions need 2 or more properties and are cut unless they are generated |
| A5 | Steps run strictly one after another. Every kind of work order is its own step. Inspection is first and Final QA is last; the work between happens in a varying order, and each step waits for the step before it in that turn's order. Overlapping steps are Vision | `[TEAM]` review E1; `[CONTEXT]` the client's real work orders (D37) | Predecessor rules in §8 change; the formula does not |
| A6 | Everything shown is derived from timestamps; nothing is entered by hand except overrides | `[TEAM D2]` | None |
| A7 | Days are **working days**: the property's operating hours and holidays, one standard day length per property. Late or not is judged by **calendar date** | `[TEAM]` review E8, F7, F8 | If managers count calendar days, change one helper; the rules stay |
| A8 | The data date (`as_of`) is fixed to the end of the generated data, 16 Dec 2026 17:00 local, and shown on every screen | `[TEAM]` review E3 | Numbers would drift between rehearsal and demo |

## 1. Problem, users and demo story
- **Problem** `[ONE-PAGER]`: each step is assigned and tracked on its own, so days are lost between steps and nobody sees it until the home is already late.
- **Users** `[ONE-PAGER]`: property and maintenance managers who assign and chase turn work; regional leads who compare neighborhoods and properties.
- **What we add** `[TEAM D1]`: for every late or at-risk turn, a **days-lost breakdown** of each step into **carried over**, **late assignment**, **late start** and **overrun**. The parts add up to the **gap** exactly, and carried-over days are traced to their **root step**.
- **Demo story**: Buckley's dashboard shows Lakeside behind. One turn (move-out Thu 19 Nov) was planned to be move-in ready on Fri 11 Dec and is now predicted for Fri 18 Dec: 5.0 working days late. 3.0 of those days are Summit Floors' flooring overrun. The other 2.0 come from the inspection: half a day to assign it and a day and a half to start it. The resource scorecard confirms the pattern, and the money view prices it. (Illustrative numbers from the §8.3 Example 3 fixture. Replace them with the demo turn chosen after the final generator run, using the rule in §15.)

## 2. Language
`GLOSSARY.md` is the single source of terms. Two choices the team should know:

| We say | Not | Why |
|---|---|---|
| **Gap** (per step), **slip** (per turn) | "delay" for both | One word for two levels caused confusion between a step being late and a turn being late |
| **Component** | "cause" | A step usually has several components at once; "cause" implies one |
| **Late turn** vs **at-risk turn** | "late" for both | A late turn has already missed its plan; an at-risk turn is predicted to. They need different actions |
| **Move-in ready** | "ready" alone | **Ready time** (when a step can start) is a different thing |
| **Resource** | assignee, vendor or technician alone | One word for internal and external, matching csp-be's `resource` |

## 3. One Pager traceability

| One Pager item | TRD section | Tier | Notes |
|---|---|---|---|
| Neighborhood and property dashboard: turns behind plan, days slipped, predicted move-in ready | §11 S1, S2; §9 | Core | Neighborhoods within one property are Core; comparing properties is O2 |
| Gap tracking per step, with the cause | §8; §11 S3 | Core | One cause extended to a full breakdown `[TEAM D1]` |
| Turnaround by technician or vendor: assignment to start, start to finish | §11 S4 | Core | |
| Planned dates from past turns of similar homes, or set by hand | §9; §10 override | Core | |
| Expected: each late step shows planned, actual and days slipped | §11 S3 | Core | |
| Expected: every delay traced to a cause | §8 | Core | Plus root-step tracing `[TEAM D6]` |
| Expected: neighborhoods and properties compared by delay carried | §11 S2; O2 | Core / Optional | |
| Expected: planned dates close to what past turns took | §9 backtest | Core | |
| Financial impact | O1; §15 | Optional | KPI-backed figures |
| Scope: one community, notice to final QA walk, read-only | §0 A1; §5 | Core | Starts at move-out (A1) |

**Content with no One Pager basis**, each kept for a reason: the scorecard's on-time % (makes resource data actionable), O3 to O7 (optional, cut first), and accuracy scoring (demo credibility, D2).

## 4. What exists in csp-be and csp-fe

### 4.1 Data that exists (csp-be: PostgreSQL, async SQLAlchemy)
| Need | Exists as | Citation |
|---|---|---|
| Unit size and location | `unit`: bedrooms, bathrooms, `gross_area`, `unit_type`, `neighbourhood_id`, `neighborhood_name`, `property_code` | be:app/models/unit.py:19-46 |
| Move-out | `service_appointments.move_out_date` (Date, nullable), only on appointments, from Salesforce `leaseMoveOutDate` | be:app/models/service_appointment.py:51; be:app/schemas/requests/service_appointment_request.py:146 |
| Turn grouping | None explicit. A move-out change is copied to every appointment on the unit, so `(unit_hmy, move_out_date)` is a usable key | be:app/repositories/service_appointment_repository.py:524-580 |
| Step type | `work_order.record_type` (Inspection, Technician Work) and free-text `work_type`; no work-type enum | be:app/enums/work_order_record_type.py:5-6; be:app/models/work_order.py:20,37 |
| Known work types | "Final Move Out Inspection", "Pre-Move Out Inspection", "Final Walk Through", "COM-Flooring" | be:shared/config/constants/app_constants.py:14-18 |
| Work order created | `work_order.created_date`, a Date (no time) | be:app/models/work_order.py:36 |
| Assignment | `com_schedules.scheduled_at`, set to now on create | be:app/models/com_schedule.py:81; be:app/repositories/com_schedule_repository.py:64 |
| Scheduled and actual times | `scheduled_start/end`, `actual_start/end` (tz DateTime) | be:app/models/service_appointment.py:27-30 |
| Time worked | `time_sheet_entry` start/end, bypass and auto clock-out flags | be:app/models/time_sheet_entry.py:19-56 |
| Status history | Exists for `service_appointments` and `com_schedules` (SQLAlchemy-Continuum `*_history`) | be:app/models/service_appointment.py:21-23; be:app/models/com_schedule.py:25-27; be:app/migrations/versions/92ba287a3b31_add_sa_schedules_audit_table.py:85-140 |
| Vendor offers | `offer_status` overwritten; Rejected or Expired deletes the schedule row (history keeps it) | be:app/models/com_schedule.py:64-72; be:app/services/com_schedule_service.py:1885-1890 |
| Inspection checklist | `work_step.conditions_assessment` (Acceptable, Unacceptable, N/A) | be:app/models/work_step.py:21-29 |
| Working calendar | `property_operating_hours` (split shifts per weekday), `property_holidays` | be:app/models/property_operating_hours.py:20-35; be:app/models/property_holidays.py:14-21 |
| Technician calendars | `technician_outlook_events` busy blocks | be:app/models/technician_outlook_events.py:25-64 |
| Skills and vendor scope | `resource_skills.skill_name` (free text); contract line item `scope`, `gl_code_id` | be:app/models/resource_skills.py:16-23; be:app/models/vendor_contract_line_item.py:18-32 |
| Purchase order flag | `com_schedules.vendor_po_needed` | be:app/models/com_schedule.py:63 |

### 4.2 Patterns to mirror
| Area | Pattern | Citation | Mirror? |
|---|---|---|---|
| API | FastAPI 0.115, routers per domain, versioned prefix | be:requirements.txt; be:app/main.py:246-258 | Yes |
| Envelope | `{success, message, timestamp, path, request_id, data}`; errors add `error_type`, `details` | be:shared/utils/response_factory.py:23-71 | Yes |
| Pagination | `page`, `size`; meta `{page, size, total, total_pages, has_next, has_previous}` | be:app/schemas/common.py:19-48 | Yes |
| Auth | MS Entra bearer JWT, then an active manager row | be:shared/guards/auth_guards.py:33-104 | Not for the demo (D13) |
| Property access | `manager_property`; checks applied in controllers, services or queries (mixed) | be:app/models/manager_property.py:13-32; be:shared/utils/access_control.py:18-62 | Query scoping in one place (D13) |
| Logging | Shared logger, `[Component]` prefix, request id | be:shared/config/logging.py:20-31 | Yes |
| FE stack | React 19, Vite, TypeScript 5.9, antd 5 + Tailwind v4, Zustand, TanStack React Query, react-router 7, dayjs, Vitest | fe:package.json | Yes |
| FE API layer | axios, `ApiResponse<T>`, `toCamelCase`, `apiRequest`, `createQueryHook` | fe:src/api/services/manager.service.ts:11-25; fe:src/types/apiResponse.type.ts:1-18; fe:src/hooks/createQueryHook.ts:19-33 | Yes, rewritten, not copied |
| Theme | Brand `#1d6ade`, failure `#bd0b43`, warning `#cc5806`, Geist | fe:src/index.css:1-97,354 | Yes |
| Shared UI | antd Table, StatusChips, Filter, DateRangePicker, Spinner, StatusPage | fe:src/components/ | Same building blocks |

### 4.3 What is missing (we build it)
- No turn, move-in, notice or make-ready concept (be: no matching fields or logic).
- No analytics, KPI or reporting endpoints in be:app/api/v1.
- No chart library in fe:package.json; the only visualisation is a custom Gantt (fe:src/components/GanttChart/).
- No neighborhood anywhere in csp-fe, although be `unit.neighborhood_name` exists.
- "Final Walk Through" (Final QA) is excluded from appointment queries (be:shared/config/constants/app_constants.py:22-25). See R4.

## 5. Architecture and the derivation engine

### 5.1 Shape
**D9 (Proposed):** the simplest stack that demos well `[PRACTICE]`. The generator writes CSVs. The backend loads them into memory at start-up, derives everything once, and serves read-only JSON. No database: about 3,000 turns and 18,000 steps on 8 properties fits easily. Overrides live in a small JSON file.

```mermaid
flowchart LR
  G[Generator] -->|source CSVs| SR[Source reader<br/>CSV adapter]
  G -->|ground truth| S[Accuracy scorer]
  SR --> E[Derivation engine]
  O[(overrides.json)] --> E
  E --> A[API: filter and page]
  A --> F[Dashboard]
  A --> X[Explainer<br/>Claude or template]
  E --> S
  S --> R[Accuracy report]
```

| Module | Does | Does not |
|---|---|---|
| Generator | Writes csp-be-shaped source tables and hidden ground truth `[TEAM D2]` | Compute gaps or components |
| Source reader | Turns CSV files into in-memory source tables | Any business rule |
| **Derivation engine** | Groups turns, maps steps, builds baselines, computes breakdowns, predictions and rollups | Read ground truth; know about HTTP |
| API | Filters, pages and wraps results in the envelope; stores overrides | Calculate anything |
| Explainer (O4) | Turns one turn's breakdown into a short explanation | See anything but that turn |
| Accuracy scorer | Compares derived components with ground truth | Feed results back into the engine |
| Dashboard | Renders S1 to S5 | Calculate anything |

### 5.2 The derivation engine: one deep module
**D15 (Proposed).** All the domain logic sits behind one small interface, so the API, the scorer and the tests use the same behaviour. `[PRACTICE]`

**Interface**
```python
derive(sources: SourceTables, overrides: list[Override], as_of: datetime) -> TurnModel

TurnModel.turns(filter: TurnFilter) -> list[TurnSummary]       # filter: property, neighborhood, status (late, at_risk, on_track, completed), open_only, step, resource, move-out date range
TurnModel.turn(turn_id: str) -> TurnDetail                      # steps, attempts, breakdown, root steps, predictions
TurnModel.rollup(level: str, key: str, period: DateRange) -> Rollup   # level: portfolio | property | neighborhood
TurnModel.resources(filter: ResourceFilter) -> list[ResourceScore]
TurnModel.baselines() -> list[Baseline]                         # for transparency and the scorer
```

| Part of the interface | Statement |
|---|---|
| Invariant 1 | For every step attempt: carried over + late assignment + late start + overrun + other = gap, and other = 0 always, because overrides never change the original plan (D26) |
| Invariant 2 | Baselines for a turn use only turns that became move-in ready before that turn's move-out. No future data |
| Invariant 3 | The same `sources`, `overrides` and `as_of` give the same `TurnModel` (pure; no clock reads inside) |
| Error modes | A step with a missing timestamp is marked `incomplete` and kept out of baselines; an unmapped work type becomes Repairs and is counted; an unknown `turn_id` raises `TurnNotFound`. Nothing is silently dropped: each turn carries a `data_issues` list |
| Performance | 8 properties derived in under 30 s; every query method under 50 ms after derivation |

**Seams** (only where something really varies):
| Seam | Adapter today | Second adapter | Why it is real |
|---|---|---|---|
| Source reader | CSV files from the generator | csp-be PostgreSQL (read-only), after the hackathon | The engine must not change when real data arrives |
| Explainer | Claude API | Template text | The demo must survive the AI call failing |

Everything else (step mapping, baselines, breakdown, prediction) stays internal to the engine. These are internal seams for its own tests, not interface.

**Tests through the interface:** the §8.3 worked example as a one-turn fixture is the first test. Then a scenario test per row of §8.4, and the property-based check that invariant 1 holds on random timestamps (already run on 100,000 random steps: maximum |other| ≈ 1e-14).

**Production line:** read-only access to csp-be PostgreSQL through the second source-reader adapter; derivation as a scheduled job writing its own tables; deployment matches csp-be's container setup. DR, CI/CD and scaling are out of scope for the demo.

## 6. Data model

### 6.1 Source tables (generated, csp-be shape) `[TEAM D2]`
`property`, `unit`, `work_order`, `work_order_line_item`, `service_appointments`, `com_schedules`, `time_sheet_entry`, `resource`, `vendor`, `property_operating_hours`, `property_holidays`, and `manager_property` for demo scoping. Columns follow §4.1.

### 6.2 What the engine derives
| Entity | Key | Main fields | From |
|---|---|---|---|
| Turn | `turn_id` = hash(`unit_hmy`, `move_out_date`) | property, neighborhood, bedrooms, move-out, planned move-in ready, actual or predicted move-in ready, status (completed, in progress), slip, late, at risk, `data_issues` | appointments grouped by D10 |
| Step attempt | (`turn_id`, step, attempt) | resource, ready time, assigned, scheduled start, actual start and finish, planned finish, override flag, gap, components, primary cause, root step, on critical path | appointments, schedules, work orders, mapped by D8 |
| Baseline | (step, bedroom band, scope, scope key) | n, P50 assignment lag, P50 start lag, P50 duration, P80 duration | completed step attempts before each turn's move-out |
| Resource score | (resource, step, property) | jobs, P50 assignment-to-start, P50 start-to-finish, on-time %, average own days lost | step attempts |
| Rollup | (level, key, week) | turns in progress, late, at risk, average slip, days lost by component, top component | turns and step attempts |

### 6.3 Step mapping (D8, D38) `[CONTEXT]`
`work_type` is free text, so steps come from `backend/config/step_map.json`, first match wins. The names follow the client's real work orders, shown in their UI with a ` - <unit>` suffix, so every rule uses "contains". A work order with several work steps is one step.

| Rule | Step |
|---|---|
| `work_type` contains "Pre Move Out Inspection", "Pre-Move Out Inspection" or "Final Move Out Inspection" | **Not a step.** These happen before move-out, so they are kept as history (C31) and left out of the turn |
| `work_type` contains "Final QA Work Order" | Final QA **rework** (D21, D39): work for failed items, never a walk |
| `work_type` contains "Final QA Walk", or equals "Final Walk Through" | Final QA |
| `record_type` = Inspection and `work_type` contains "Unit Turn Inspection" | Inspection |
| `work_type` contains "Paint" | Paint |
| `work_type` contains "Floor" or "Carpet" | Flooring |
| `work_type` contains "Clean" | Cleaning |
| `work_type` contains "Pest Control", "Grounds", "In-House Punch", "Re-Key" or "Preventative Maintenance" | its own step of that name |
| `work_type` contains "Repair", "Patch", "Hardware", "Fixture", "Service", "Screens" or "Cabinet" | Repairs |
| any other Technician Work | Repairs, recorded in `data_issues` as an unmapped work type |

The real values are still unverified (U1): the keyword lists are the file's to change, not the code's.

## 7. Cause catalogue: confirmed availability
Checked against csp-be. Changes from `docs/cause-catalogue.md` are in **bold**. D7 (Proposed) asks the team to apply them to the catalogue.

| ID | Cause | Confirmed availability | Evidence | Build |
|---|---|---|---|---|
| C03 | Inspection created late after move-out | Derivable, **day granularity only** | be:app/models/work_order.py:36; be:app/models/service_appointment.py:51 | Core (inside late assignment) |
| C04 | Scope found late | Derivable | be:app/models/work_order_line_item.py:29 | Optional |
| C05 | Late assignment | Derivable | be:app/models/com_schedule.py:81 | Core |
| C06 | Offer rejected or expired, reassigned | **Derivable from history only** | be:app/services/com_schedule_service.py:1885-1890 | Optional |
| C07 | No capacity | Derivable | be:app/models/technician_outlook_events.py:25-64 | Optional |
| C08 | Skill or contract mismatch | Derivable, weak (free-text skills) | be:app/models/resource_skills.py:16-23 | Vision |
| C09 | Scheduled far out | Derivable | be:app/models/service_appointment.py:27 | Core (inside late start) |
| C10 | Stuck in Needs Scheduling or Pending Vendor Action | **Derivable from history** (was Proxy) | be:app/models/service_appointment.py:21-23 | Optional |
| C11 | Late start or no-show | Present | be:app/models/service_appointment.py:27-29 | Core |
| C13 | Non-working days | Derivable | be:app/models/property_operating_hours.py:20-35 | Optional |
| C14 | Overrun | Derivable | be:app/models/service_appointment.py:29-30 | Core |
| C15 | Idle time inside a step | Derivable | be:app/models/time_sheet_entry.py:19-20 | Optional |
| C16 | Material wait | Proxy | time sheet gaps; Pending Vendor Action | Optional |
| C17 | Larger scope | Partly present: **Unacceptable items are on `work_step`, not `unit`**; size on `unit`; `bedroom_count_incorrect` on `work_order` | be:app/models/work_step.py:21-29; be:app/models/work_order.py:33-34 | Core (bedroom band in baselines) |
| C19 | Approval wait | **Proxy** (was Not captured): `vendor_po_needed`, no approval time | be:app/models/com_schedule.py:63 | Vision |
| C20 | Rework, Cannot Complete then retry | Present | be:app/enums/service_appointment_status.py:8-17 | Core (as attempts) |
| C21 | Idle handoff | Derivable | §8 | Optional |
| C22 | Carried over | Derivable | §8 | Core |
| C24, C25 | Final QA late or failed | **At risk**: "Final Walk Through" excluded from queries | be:shared/config/constants/app_constants.py:22-25 | Core on synthetic data; R4 |
| C28 | Sync lag | Present | be:app/models/service_appointment.py:57 | Vision |
| **C31 (new)** | **No pre-move-out inspection** | **Derivable**: the work type exists | be:shared/config/constants/app_constants.py:17 | Optional insight |
| C01, C02, C12, C18, C27, C29, C30 | Notice, holdover, access, hazards, weather, leasing gap, quality escapes | Not captured (no fields) | csp-be models | Vision (§17) |

C23 (missed parallel work) and C26 (seasonal volume) stay as context, not components.

## 8. Days-lost breakdown rules and scenarios `[TEAM D1, D6]`

### 8.1 Working time, steps and the moments that count
**Working time (A7, D18).**
- Lags and durations are measured in **working days**: working hours between two moments, using the property's operating hours and holidays, divided by the property's **standard working day**. The standard day is the property's most common weekday length, one number per property (F8).
- Working time adds up exactly (time from a to c = a to b plus b to c), so the breakdown still sums to the gap.
- **Display only:** a moment outside working hours is shown on the earlier working edge for finishes (Fri 17:00) and the later edge for ready and start times (Mon 08:00). The maths uses the real instants (F9).
- **Late or not** is judged by calendar date (F7, D12): a turn is late when its actual or predicted move-in ready **date** is after its planned move-in ready **date**. Slip is still shown in working days.
- Steps whose recorded work falls entirely outside operating hours have zero working duration. They are kept on the turn but left out of baselines and resource scores (F17).

**Which step waits for which (E1, D22, D37).** Inspection is first and waits for move-out (08:00 local on the move-out date). Final QA is last. The steps between happen **one after another in the order they actually happened**: started steps by first start, then booked steps by scheduled start, then the rest in the usual order (Repairs, Paint, Pest Control, Grounds, Flooring, Cleaning, Re-Key, Preventative Maintenance, In-House Punch). Each step waits for the step **before it in that turn's order**. The plan follows the same order for that turn, because the order of the work is not a cause of delay. No overlap in Core.

**Which steps are in the plan (F2, D20).**
- Inspection, Cleaning and Final QA are always in the plan, even before their work orders exist.
- Repairs, Paint and Flooring are in the plan when the turn has a work order or line item mapped to them.
- A step that was cancelled stays in the plan until the next step starts, so the planned move-in ready date does not jump when work is cancelled and replaced.

**One breakdown per step (E4, F1, D20).** A step can have several appointments (line items, retries, replacements). Only open or completed ones count; cancelled, rejected and expired rows are ignored for the breakdown (E5) and used only for history.
| Moment | Rule |
|---|---|
| `ready` | Latest finish of the previous step present in the turn; move-out for Inspection |
| `assigned` | If the step has started: the assignment (`com_schedules.scheduled_at`, C7) behind the **first start**. If not started: the latest assignment that is not closed. A pending vendor offer counts and the step shows "Offer pending" (F3) |
| `start` | First `actual_start` |
| `finish` | The step is finished when its last appointment that is not closed is Completed. For Final QA, only **walks** count (D39). `finish` = the last `actual_end` of those appointments |
| Attempts | Retries and replacements are detail rows under the step, not separate breakdowns |

**Failed Final QA (E6, F4, D21).** Applied **before** step mapping:
- A Final QA appointment marked Cannot Complete is a **fail**, even if no retry is booked yet.
- Any work order or line item **created** after a failed Final QA started (by `created_at` timestamp, not `created_date`, which has no time) is rework under **Final QA**, whatever its `work_type`.
- Move-in ready = the finish of the last Final QA **walk** that is Completed (D39). Rework appointments are detail rows: their days count in the step's duration, but they never finish Final QA or set move-in ready. A new Final Walk Through appointment, even on a new work order, is a retry walk, not rework.
- A failed walk with finished rework and no retry booked is still a fail: the turn stays in progress.

**Open steps and the data date (E2, E3, F12).**
- `as_of` is fixed (A8). Nothing is ever predicted earlier than `as_of`.
- A step that is ready but not assigned shows late assignment **so far**: working time from `ready` to `as_of`, minus P50. A step assigned but not started shows late start so far the same way.
- Predicted start = the latest of `as_of`, the scheduled start (when one is booked) and the P50 chain. Predicted finish = predicted start + P50 duration, never earlier than `as_of`.

Lags, in working days:
- `assign_lag = max(0, assigned - ready)`
- `start_lag = start - max(assigned, ready)`
- `duration = finish - start`

### 8.2 Planned finish and components
`P50x` is the baseline from §9 for similar homes.
```
planned_ready    = planned finish of the previous step in the plan (move-out for Inspection)
planned_finish   = planned_ready + P50assign + P50start + P50duration   (original plan, never changed by an override)

carried_over     = ready - planned_ready
late_assignment  = assign_lag - P50assign
late_start       = start_lag  - P50start
overrun          = duration   - P50duration
gap              = finish - planned_finish
other            = gap - (carried_over + late_assignment + late_start + overrun)
```
- **Exact sum.** `ready + assign_lag = max(assigned, ready)`, so `finish = ready + assign_lag + start_lag + duration` always holds and `other = 0`. Out-of-order timestamps show up as a negative late start; they do not break the sum. Because overrides never change the original plan (§9), `other` is always 0. Verified by script on 100,000 random steps in calendar time and 3,000 in working time (largest difference under 0.001 days, rounding only).
- **Recovered days** are negative components, shown in the recovered colour (§11.6).
- **Primary cause** = the largest of late assignment, late start and overrun, **if it is more than 2 hours of working time** (D43). If none is: "On time", or "Carried over only" when carried over is more than 2 hours. Smaller losses still count in days lost (D24), so only the label changes, never the totals.
- **Root step (C2, F21).** A step's carried-over days equal the gap of the step before it. Expanding that gap back towards Inspection gives each earlier step's own contribution. The UI lists them ("2.0 of Flooring's 5.0 days started at Inspection"). The **root step** is the step with the **largest** own contribution, and it must have lost more than 2 hours of its own (D43); the earliest step wins a tie.
- **Slip** = the Final QA gap **minus the plan allowance** (§9, D40). Each day is counted once, at the step where it was lost. The turn's `slip_by_component` adds up to the slip exactly: the sum of every step's late assignment, late start and overrun, plus `skipped_plan` (plan time of steps the turn did not need, recovered) and `plan_allowance` (recovered).
- **What the generator's extra delay types count as (C6):** scheduling, start, idle and waiting-for-access time count as late start; rework and waiting for material count as overrun. Non-working time is already excluded by working days.
- **Optional splits (D11, Proposed):** late start into scheduling (`scheduled_start - max(assigned, ready)`) and start (`start - scheduled_start`); separate rework and idle handoff. Until then those days sit inside the four core components, and the sum stays exact.

### 8.3 Worked examples (verified)
**Example 1: one step.** P50s for Cleaning on a 2-bedroom: assignment 0.5, start 1.0, duration 1.0 (working days).

| Item | Value |
|---|---|
| Paint planned finish | day 10.0 |
| Paint actual finish = Cleaning ready | day 12.0 → carried over **+2.0** |
| Assigned day 12.5 (lag 0.5) | late assignment **0.0** |
| Started day 14.5 (lag 2.0) | late start **+1.0** |
| Finished day 15.5 (duration 1.0) | overrun **0.0** |
| Planned finish = 10.0 + 0.5 + 1.0 + 1.0 | day 12.5 |
| Gap = 15.5 - 12.5 | **3.0** = 2 + 0 + 1 + 0, other 0 |
| Primary cause / root step | Late start / Paint |

Variant: finishing 1 day faster (duration 0) gives overrun -1.0 (recovered), finish day 14.5, gap 2.0 = 2 + 0 + 1 - 1.

**Example 2: a retry (F1).** Ready day 10. Resource A is assigned at 10.5, starts at 11 and cannot complete at 12. Resource B is assigned at 14, starts at 15 and finishes at 16. P50s 0.5, 1, 1. Using the assignment behind the first start: late assignment 0.0, late start -0.5, overrun +4.0, gap 3.5. (Using B's assignment would give +3.5, -4.0, +4.0: it also sums to 3.5, which is why the sum check alone cannot catch this mistake.)

**Example 3: engine test fixture (F18, C3).** Used only to test the arithmetic; the live demo turn is chosen from generated data (§15, D34). Buckley, Lakeside, 3 bedrooms. Operating hours Mon to Fri 08:00 to 17:00; holidays 26 Nov and 25 Dec. Data date 16 Dec 17:00. P50s (assign, start, duration): Inspection 0.5, 0.5, 0.5; Repairs, Paint, Flooring 0.5, 1, 2; Cleaning 0.5, 1, 1; Final QA 0.5, 0.5, 0.5.

| Step | Planned finish | Actual or predicted finish | Carried over | Late assignment | Late start | Overrun | Gap |
|---|---|---|---|---|---|---|---|
| Inspection | Fri 20 Nov 12:30 | Tue 24 Nov 12:30 | 0.0 | +0.5 | +1.5 | 0.0 | 2.0 |
| Repairs | Wed 25 Nov 17:00 | Mon 30 Nov 17:00 | 2.0 | 0.0 | 0.0 | 0.0 | 2.0 |
| Paint | Wed 2 Dec 12:30 | Fri 4 Dec 12:30 | 2.0 | 0.0 | 0.0 | 0.0 | 2.0 |
| Flooring (Summit Floors) | Mon 7 Dec 17:00 | Mon 14 Dec 17:00 | 2.0 | 0.0 | 0.0 | +3.0 | 5.0 |
| Cleaning (in progress) | Thu 10 Dec 12:30 | *Thu 17 Dec 12:30* | 5.0 | 0.0 | 0.0 | 0.0 | 5.0 |
| Final QA (not started) | Fri 11 Dec 17:00 | *Fri 18 Dec 17:00* | 5.0 | 0.0 | 0.0 | 0.0 | 5.0 |

Slip 5.0 = 0.5 + 1.5 + 3.0. Planned move-in ready Fri 11 Dec has passed, so this is a **late** turn (not at risk). Root step: Flooring (3.0); Inspection contributed 2.0. Inspection's 0.5 late assignment is manager-owned (§11.5).

### 8.4 Domain scenarios (each becomes an engine test)
| # | Scenario | Rule |
|---|---|---|
| S-1 | Repairs and Paint both present | They run in sequence (E1). Paint waits for Repairs. Overlap is Vision |
| S-2 | Cannot Complete, then a retry | One breakdown for the step: the assignment behind the first start, the first start, the last finish (Example 2). Attempts are detail rows |
| S-3 | Manager overrides Paint's planned finish mid-turn | The original plan, slip and late status do not change. The override plan is shown beside it (§9) |
| S-4 | No Flooring in this turn | Cleaning waits for Paint; the plan skips Flooring |
| S-5 | Work order created after Final QA **passed** | Not part of the turn's slip. Counted as a quality escape (C30) when move-in data exists |
| S-6 | A step finishes faster than usual | Negative component (recovered days); can cancel carried-over days |
| S-7 | Assigned before the step's ready time (C1, F6) | `assign_lag` is 0, so late assignment = -P50assign: recovered days for being early. Waiting after that shows in late start. The formula stands |
| S-8 | Start logged before assignment | Late start is negative and the step is flagged "Check timestamps"; the sum still holds |
| S-9 | Turn in progress, planned move-in ready date already passed | Late turn (not at risk). Slip so far uses predicted finishes, never earlier than `as_of` |
| S-10 | Two turns on one unit in the same year | Separate turns: the move-out date is part of the turn key |
| S-11 | Flooring cancelled Monday, replaced Wednesday (F2) | Flooring stays in the plan, so the planned move-in ready date does not move |
| S-12 | Final QA fails at 10:00; a repair is created at 14:00 the same day (F4) | The repair is Final QA rework (created after the fail, by `created_at`), not Repairs |
| S-13 | Final QA is Cannot Complete with no retry booked (F4) | It is a fail; the turn stays in progress |
| S-14 | A job is booked to start on day 17, but the P50 chain says day 11 (F12) | Predicted start = day 17 |
| S-15 | Vendor offer still pending (F3) | The step shows "Offer pending"; late assignment so far keeps counting and is manager-owned |
| S-16 | Planned Fri 12:00, ready Mon 11:00 (F7) | 0.89 working days, but Monday is a later calendar date: the turn is late |

## 9. Planned finish and predicted move-in ready
- **Baselines (C5, F19, D25)** `[TEAM]`: P50 of each lag over turns that became move-in ready before this turn's move-out. Use the first scope with n ≥ 15:
  1. property and bedroom band
  2. property
  3. portfolio

  The neighborhood is **not** a baseline scope, so Lakeside is not judged mostly against Lakeside. Bedroom bands: 0 to 1, 2, 3+. Each step records `estimate_level`.
- **Plan allowance (D40)** `[TEAM]`: the chain of step P50s is optimistic, because step times are right-skewed: on Buckley the chain is a median 9.4 working days against 13.0 actual, and 77% of turns finish after it. So each turn also carries one allowance: the **P67** of past turns' (actual length / chain length) for the same property and bedroom band, from turns ready before this move-out (property alone below 15 turns, none below that), times this turn's chain length, less the chain; never negative. **Planned move-in ready = chain end + allowance**; late status, slip and the backtest use it. The step plans stay as they are (unscaled), so a real overrun such as Lakeside flooring stays visible; scaling every step would hide it. On Buckley about a third of turns are late.
- **Thin history:** if even the portfolio has n < 15, use the generator's reference step shares applied to the property's median turn length, with `estimate_level = rule`.
- **Overrides (E7, F14, D26):**
  - Stored as `{turn_id, step, planned_finish, reason, set_at}`; the latest per step wins, earlier ones are kept for history.
  - **The original plan never changes.** Slip, gap, the breakdown and late status always use the original plan. The override is shown beside it as "Manager's plan".
  - The manager's plan chains forward from the **later** of the override and that step's actual or predicted finish.
  - Dates before `as_of` are rejected (400), as are overrides on a finished step (409).
- **Predicted move-in ready** (Core, simple):
  - Finished steps use their actual finish.
  - Started steps finish at `max(as_of, start + P50duration)`.
  - Steps not started: predicted start = latest of `as_of`, scheduled start (if booked) and the P50 chain (F12).
  - Failed Final QA with no retry booked (D39): the retry waits for any open rework, then takes the step's usual assignment lag, start lag and duration from the later of `as_of` and the rework finishing.
  - O6 replaces this with ML, and must beat this (D30). Asked at day 4, 8 and 10 of finished turns it is off by 5.8, 4.3 and 4.0 days (Buckley, test window).
- **Backtest** (Core): median |planned move-in ready − actual|, in working days, over completed turns, per property. Target ≤ 4 days `[PRACTICE]` (D40). 3 cannot be met by a plan made at move-out: even a plan equal to the true median turn length is off by 3.2.

## 10. API
Mirrors csp-be's envelope and pagination. Base path `/api/v1`. **The contract is frozen at kick-off** so the frontend and backend build in parallel. Every endpoint is one call into `TurnModel` plus filtering and paging.

| Endpoint | TurnModel call | Key params |
|---|---|---|
| `GET /health` | | |
| `GET /properties` | `rollup("property", ...)` per visible property | |
| `GET /properties/{code}/summary` | `rollup("property")`, `rollup("neighborhood")` and insight rules | common filters |
| `GET /properties/{code}/turns` | `turns(filter)` | common filters, `status` (several values), `open_only`, `component`, `resource_id`, `sort`, `page`, `size` |
| `GET /turns/{turn_id}` | `turn(id)` | |
| `PUT /turns/{turn_id}/steps/{step}/planned-finish` | stores an override, re-derives | body `{planned_finish, reason}` |
| `DELETE /turns/{turn_id}/steps/{step}/planned-finish` | removes it, re-derives | |
| `GET /properties/{code}/resources` | `resources(filter)` | common filters, `resource_type` |
| `GET /properties/{code}/money` (O1) | `rollup` plus rent setting | `rent_per_day` |
| `POST /turns/{turn_id}/explain` (O4a) | explainer on `turn(id)` | |
| `POST /assistant/ask` (O4b) | model with five tools mapped to `turns`, `turn`, `rollup`, `resources`, `baselines` | body `{question, conversation_id?}`; returns `{answer, numbers_used[], links[], tool_calls[]}` |

**Common filters (A3, A4, F23).** Every list and rollup endpoint accepts the same filters:
| Param | Values | Default |
|---|---|---|
| `from`, `to` | ISO dates, applied to the turn's **move-out date** | last 365 days to `as_of` |
| `neighborhood` | one or more names | all |
| `step` | one or more steps | all |
| `status` | one or more of `late`, `at_risk`, `on_track`, `completed` | all |
| `sort` | `slip_desc` (default), `move_out_desc`, `predicted_asc` | |

Every response's `data` carries `as_of`, so the screen can show "Data as of 16 Dec 2026".

**`GET /properties`**
```json
{"data": {"as_of": "2026-12-16T17:00:00-07:00", "properties": [
  {"property_code": "BUCK01", "name": "Buckley", "units": 353, "turns_in_range": 142,
   "in_progress": 14, "late": 9, "at_risk": 4, "late_pct": 0.31, "avg_slip_days": 2.8,
   "days_lost_per_100_units": 19.5, "top_component": "overrun"}]}}
```

**`GET /properties/{code}/summary`** (insight cards included, A2)
```json
{"data": {"as_of": "2026-12-16T17:00:00-07:00", "filters": {"from": "2025-12-16", "to": "2026-12-16", "basis": "move_out_date"},
  "tiles": {"in_progress": 14, "late": 9, "late_pct": 0.31, "at_risk": 4, "avg_slip_days": 2.8, "avg_slip_prev_range": 2.2, "n_completed": 128},
  "days_lost_by_component": [{"component": "overrun", "days": 41.0}, {"component": "late_start", "days": 19.0}, {"component": "late_assignment", "days": 9.0}],
  "late_per_week": [{"week": "2026-11-30", "late": 3}],
  "neighborhoods": [{"name": "Lakeside", "in_progress": 5, "late_pct": 0.52, "at_risk": 2, "avg_slip_days": 4.1, "days_lost": 27.5, "top_component": "overrun"}],
  "insights": [{"id": "ins-1", "kind": "neighborhood_component", "text": "Flooring overruns cost Lakeside 2.1x more days per turn than other neighborhoods", "value": 2.1, "link": "/properties/BUCK01/turns?neighborhood=Lakeside&component=overrun&step=Flooring"}]}}
```

**`GET /properties/{code}/turns`**
```json
{"data": {"as_of": "2026-12-16T17:00:00-07:00", "turns": [
  {"turn_id": "T-BUCK01-0412", "unit_code": "LK-214", "neighborhood_name": "Lakeside", "move_out_date": "2026-11-19",
   "planned_move_in_ready": "2026-12-11", "predicted_move_in_ready": "2026-12-18", "slip_days": 5.0,
   "status": "late", "open_step": "Cleaning", "open_step_label": null, "primary_cause": "overrun", "root_step": "Flooring"}]},
 "pagination": {"page": 1, "size": 20, "total": 13, "total_pages": 1, "has_next": false, "has_previous": false}}
```
`open_step_label` is one of `null`, `"Offer pending"`, `"Ready, not assigned"` (F5).

**`GET /turns/{turn_id}`** (every field the S3 timeline needs, A5)
```json
{"data": {"as_of": "2026-12-16T17:00:00-07:00",
  "turn_id": "T-BUCK01-0412", "property_code": "BUCK01", "neighborhood_name": "Lakeside", "unit_code": "LK-214", "bedrooms": 3,
  "move_out_date": "2026-11-19", "planned_move_in_ready": "2026-12-11", "predicted_move_in_ready": "2026-12-18",
  "managers_plan_move_in_ready": null, "slip_days": 5.0, "status": "late",
  "slip_by_component": {"late_assignment": 0.5, "late_start": 1.5, "overrun": 3.0, "skipped_plan": 0.0, "plan_allowance": 0.0, "other": 0.0},
  "root_step": "Flooring", "contributions": [{"step": "Flooring", "days": 3.0}, {"step": "Inspection", "days": 2.0}],
  "data_issues": [],
  "steps": [
    {"step": "Flooring", "state": "completed", "in_plan": true, "resource_name": "Summit Floors", "resource_type": "external",
     "ready": "2026-12-04T12:30:00-07:00", "assigned": "2026-12-04T17:00:00-07:00", "scheduled_start": "2026-12-07T17:00:00-07:00",
     "start": "2026-12-07T17:00:00-07:00", "finish": "2026-12-14T17:00:00-07:00", "predicted_finish": null,
     "planned_ready": "2026-12-02T12:30:00-07:00", "planned_finish": "2026-12-07T17:00:00-07:00", "override_planned_finish": null,
     "gap_days": 5.0, "estimate_level": "property_bedroom_band",
     "components": {"carried_over": 2.0, "late_assignment": 0.0, "late_start": 0.0, "overrun": 3.0, "other": 0.0},
     "primary_cause": "overrun", "label": "Flooring ran 3.0 days over",
     "attempts": [{"resource_name": "Summit Floors", "status": "Completed", "assigned": "2026-12-04T17:00:00-07:00", "start": "2026-12-07T17:00:00-07:00", "finish": "2026-12-14T17:00:00-07:00"}]},
    {"step": "Cleaning", "state": "in_progress", "in_plan": true, "resource_name": "SparkleCo Cleaning", "resource_type": "external",
     "start": "2026-12-16T12:30:00-07:00", "finish": null, "predicted_finish": "2026-12-17T12:30:00-07:00",
     "planned_finish": "2026-12-10T12:30:00-07:00", "gap_days": 5.0,
     "components": {"carried_over": 5.0, "late_assignment": 0.0, "late_start": 0.0, "overrun": 0.0, "other": 0.0},
     "primary_cause": null, "label": "Carried over only"}]}}
```
(Only two steps shown; the real response lists every step in the plan. Times use the property's offset. Values are from the §8.3 Example 3 fixture.)

**`GET /properties/{code}/resources`**
```json
{"data": {"as_of": "2026-12-16T17:00:00-07:00", "resources": [
  {"resource_id": "V02", "resource_name": "Summit Floors", "resource_type": "external", "step": "Flooring", "jobs": 31,
   "p50_assign_to_start": 3.2, "p50_start_to_finish": 3.6, "peer_p50_start_to_finish": 2.0,
   "on_time_pct": 0.42, "avg_late_start": 0.4, "avg_overrun": 1.6, "avg_manager_owned_days": 1.1,
   "offers": 61, "offer_reject_or_expire_pct": 0.23, "offer_acceptance_pct": 0.77}]}}
```

**`PUT /turns/{turn_id}/steps/{step}/planned-finish`**
Request `{"planned_finish": "2026-12-21T17:00:00-07:00", "reason": "Vendor confirmed new date"}`. Response: the turn detail above with `override_planned_finish` and `managers_plan_move_in_ready` set. Slip and status do not change (§9).

**`GET /properties/{code}/money`** (O1): `{"data": {"as_of": "...", "rent_per_day": 60, "late_slip_days": 46.0, "money_at_risk": 2760, "turns_per_year": 142, "value_of_one_day_per_year": 8520}}`

**Errors** (csp-be shape):
- 400 bad params or override body
- 403 property out of scope (D13; csp-be returns 401)
- 404 unknown property, turn or step
- 409 override on a finished step
- 500 derivation failure, logged with `request_id`
- 503 explainer failed (the UI shows the template text)

**Access (D13, Proposed):** no login in the demo. A demo-manager header selects a synthetic manager. Scoping by generated `manager_property` happens in one place, the turn filter. Production uses MS Entra exactly as csp-be does (be:shared/guards/auth_guards.py:33-104), with query scoping everywhere.

## 11. Dashboard spec
csp-fe stack (§4.2), plus **recharts** for charts (D9; csp-fe has none). Chart forms and colours follow a data-visualisation method: pick the form by the reader's job, colour by meaning, and validate the colours.

### 11.1 Navigation and global filters
```
Property dashboard (S1) ──► Neighborhood view (S2) ──► Turn detail (S3)
        │                          ▲                          │
        ├──► Resource scorecard (S4) ──────────────────────────┘ (resource name links to S4 filtered)
        ├──► Money view (S5, O1)
        └──◄ Portfolio view (S6, O2, needs 2 or more properties): pick a property to open its S1
```
An "Ask" button (O4b) sits in the top bar on every screen and opens the assistant in a side panel.
- **Top filter bar**, one row, present on S1, S2, S4 and S5:
  - property switcher
  - date range on **move-out date** (default: last 3 months to the data date; presets last week, last 2 weeks, last month, last 3 months, last 6 months, both ends inclusive). Every widget uses this one basis and says so in its subtitle (F23). Deltas name the equal range before it ("vs previous 3 months") and show its dates on hover (D46)
  - neighborhood (multi-select)
  - step (multi-select)
- Filters live in the URL, so a view can be shared, and they survive drill-down and back.
- A breadcrumb shows the path (Buckley › Lakeside › LK-214).
- "Data as of 16 Dec 2026" shows in the top bar on every screen (A8).

### 11.2 S1 Property dashboard
```
┌──────────────────────────────────────────────────────────────────────┐
│ Filters: [Buckley ▾] [Last 365 days ▾] [Neighborhood ▾] [Step ▾]       │
├──────────────────────────────────────────────────────────────────────┤
│ Insights: ① Flooring overruns cost Lakeside 2.1x more days per turn   │
│           ② Summit Floors: flooring takes 3.6 days vs 2.0 for peers    │
├─────────────┬─────────────┬──────────────┬───────────────────────────┤
│ In progress │ Late turns  │ At-risk turns│ Average slip              │
│     14      │  9 (31%)    │      4       │ 2.8 days  ▲0.6 vs prior   │
├─────────────┴─────────────┴──────────────┴───────────────────────────┤
│ Days lost by component (ranked bars)  │ Late turns per week (line)   │
│ Overrun          ████████████ 41      │                              │
│ Late start       ██████ 19            │   ╱╲    ╱‾╲                   │
│ Late assignment  ███ 9                │ _╱  ╲__╱   ╲_                 │
├───────────────────────────────────────┴──────────────────────────────┤
│ At-risk and late turns (table, sorted by slip)                         │
└──────────────────────────────────────────────────────────────────────┘
```
| Widget | Question it answers | Definition | Form | Interaction | States |
|---|---|---|---|---|---|
| Insight cards (Core) | What should I look at first? | Rule (F25): for each component and step, compare each neighborhood's (or resource's) **days lost per turn** with the **median of its peers** (the other neighborhoods, or the other resources on the same step and bedroom band) in the same property and date range. Fire when it is at least **1.5x** that median and has at least **5 turns**, and the loss is at least 0.1 days per turn (or job) with a peer median of at least 0.05, so a large ratio of two tiny numbers never fires (D41). Resource insights use resource-owned days only (D23), so a vendor's late assignment shows in the scorecard, not as an insight. Show the top 3 by ratio. No AI | Text cards: icon, one sentence, link | Click: the filtered view behind the insight | Hidden when no rule fires |
| In progress | How much is in flight? | count of turns with status in progress | Stat tile | Click: turn list filtered to in progress | Loading, empty ("0") |
| Late turns | How many missed plan? | count and % of turns that are **late** (by calendar date, A7), in range | Stat tile with % | Click: list filtered `status=late` | Loading |
| At-risk turns | What will miss plan next? | count of **at-risk** turns as of the data date | Stat tile | Click: list filtered `status=at_risk` | Loading |
| Average slip | Is it getting better? | mean slip (working days) of completed turns whose move-out is in range; delta vs the previous equal range | Stat tile, value + delta | Hover: n turns | Loading; "Not enough data" if n < 5 |
| Days lost by component | Where do days go? | **Days lost (one rule everywhere, F23):** sum of **positive** own components (late assignment, late start, overrun) across turns in range. Carried over is excluded so a day is not counted twice; recovered days appear only on the waterfall | Ranked horizontal bars, one hue (brand blue), largest first | Click a bar: turn list filtered by that component as primary cause | Empty: "No days lost in this range" |
| Late turns per week | Trend | count of late turns by week of **move-out** | Line, one series, crosshair tooltip | Hover: week, count | Empty |
| Action table | Which turns need action? | **Open turns only (F5):** in-progress turns that are late or at risk, plus turns with a step that is ready but not assigned for longer than its P50 assignment lag ("Ready, not assigned") or with an offer pending. Finished turns are reached through the Late tile, not this table. Columns: unit, neighborhood, move-out, planned vs predicted move-in ready, slip, open step and its label, primary cause, root step | antd Table, sortable, paginated (page size 20) | Row click: S3 | Empty, loading, error |

### 11.3 S2 Neighborhood view
| Widget | Definition | Form | Interaction |
|---|---|---|---|
| Neighborhood table | per neighborhood: turns in progress, late %, at risk, average slip, top component, days lost | antd Table with a thin meter bar in the late % column | Row click: turn table filtered to that neighborhood |
| Days lost by neighborhood | Days lost (same rule as S1) per neighborhood, and per turn | Ranked horizontal bars, one hue; worst neighborhood emphasised, others grey | Click: filter |
| Days-lost calendar (Optional, moved by F26) | Days lost per neighborhood per week of move-out | Heatmap: rows = neighborhoods, columns = weeks, one sequential blue ramp (light = few days, dark = many), value in the tooltip, "View as table" toggle | Click a cell: turns of that neighborhood and week |

### 11.4 S3 Turn detail
```
┌────────────────────────────────────────────────────────────────────┐
│ LK-214 · Lakeside · 3 bed · Move-out 19 Nov · Data as of 16 Dec     │
│ Planned move-in ready 11 Dec  Predicted 18 Dec  ⚠ Late, +5.0 days   │
├────────────────────────────────────────────────────────────────────┤
│ Step timeline: planned (outline) vs actual (filled), per step row  │
│ Inspection  ▭▭  ██▌                                                 │
│ Flooring        ▭▭▭▭  ████████                                      │
│ ...                                                                │
├────────────────────────────────────────────────────────────────────┤
│ Where the 5.0 working days went (waterfall)                        │
│ Late assignment (Insp) ▌0.5   (manager-owned)                      │
│ Late start (Insp)       █1.5                                       │
│ Overrun (Flooring)        ███ 3.0                                  │
│ Total slip ════════ 5.0                                            │
│ Root step: Flooring (Summit Floors) caused 3.0 of 5.0 days          │
├────────────────────────────────────────────────────────────────────┤
│ Steps table: planned, actual, gap, components, primary cause,      │
│ override [Edit]                                                    │
│ [Why is this late?] (O4)                                           │
└────────────────────────────────────────────────────────────────────┘
```
Numbers shown are from the §8.3 Example 3 fixture; replace them with the chosen demo turn (§15).

| Widget | Definition | Form | Interaction | States |
|---|---|---|---|---|
| Header | planned vs predicted move-in ready, slip, late or at-risk status | Text plus status chip (icon + label, failure colour for late, warning for at risk) | | "Predicted" in italics for in-progress |
| Step timeline | planned window (planned ready to planned finish) vs actual (start to finish) per step attempt | Horizontal bars: planned as outline, actual as fill, on one time axis | Hover: exact times, resource | Missing timestamp: hatched bar + "Data incomplete" |
| Waterfall | each critical-path own component in time order, then the total = slip | Waterfall bars on one axis: days lost in the loss colour, recovered days in the recovered colour; components named on the axis, values labelled at bar ends | Hover: step, resource, baseline used; click: highlights that step's row | Turn on plan: "No days lost" message instead of the chart |
| Root step callout | the upstream step with the largest contribution | One line of text | Resource name links to S4 | Hidden when slip ≤ 0 |
| Steps table | one row per step (attempts as expandable detail rows, F1): planned, actual or predicted, gap, the four components, primary cause, estimate level, manager's plan | antd Table | [Edit] opens the override form (date + reason, required); the screen updates at once and rolls back with the error if the save fails | 400 for a date before the data date; 409 on a finished step |

### 11.5 S4 Resource scorecard and S5 Money view
| Widget | Definition | Form | Interaction |
|---|---|---|---|
| Scorecard table | per resource and step: jobs, P50 assignment-to-start, P50 start-to-finish, **peer P50** (other resources on the same step and bedroom band, F11), on-time %, average **late start and overrun** (the resource-owned days, F24). Late assignment and pending-offer days are shown in a separate "Manager-owned days" column and do not count against the resource. Rework after a failed Final QA is left out of the Final QA resource's score (F15). Labels are neutral ("Longest start lag"), never "worst". **Offer acceptance** column (D33, D44): the share of offers accepted, and how many were rejected or expired, per resource. It shows how reliably a vendor accepts work, without adding those days to its own days lost. There is no "days to accept": the source data does not record when an offer is accepted | antd Table, sortable; largest values in bold, not colour alone | Filter by step and type; row click: turn list filtered by resource |
| Own days lost by resource | average late start + overrun per resource for the selected step, with the peer P50 as a reference line | Ranked horizontal bars, one hue; the selected resource emphasised | Click: same as the row |
| Money now (O1) | Σ slip days of late turns in range × rent per day | Hero figure | Rent per day editable (default $60, A3) |
| Value of one day | turns per year × rent per day | Stat tile per property | |

### 11.6 Colour, marks and accessibility
| Job | Colour | Token | Check |
|---|---|---|---|
| Days lost (waterfall, timeline overrun) | Orange | csp-fe warning `#cc5806` | Validated as a pair with brand blue: colour-blind separation ΔE 29.1, normal-vision ΔE 34.7, both ≥ 3:1 contrast on white. All checks pass |
| Recovered days | Blue | csp-fe brand `#1d6ade` | Same pair as above |
| Magnitude (ranked bars) | One hue, blue | brand `#1d6ade`; others grey for emphasis | Single hue, no legend needed |
| Late status | Red, always with icon + label | csp-fe failure `#bd0b43` | Never colour alone |
| At-risk status | Orange, always with icon + label | csp-fe warning | Never colour alone |

**Rules:**
- **Marks:** thin bars with a 2 px gap between bars, a single y-axis (no dual axes), values labelled selectively (totals and the largest bar), and a recessive grid.
- **Text** stays in text colours, never in series colours.
- **Hover:** a tooltip on every bar and point; hit targets are larger than the marks.
- **The waterfall has a "View as table" toggle** (Core). Toggles on other charts are Optional (F26).
- **Dark mode is out of scope for the demo.**

### 11.7 States (all screens)
| State | Shown as |
|---|---|
| Loading | Skeleton blocks in the widget's shape (antd Skeleton) |
| Empty | One sentence plus a reset-filters action |
| Error | csp-fe-style StatusPage with the `request_id` |
| Data incomplete | Hatched bar and a "Data incomplete" chip; the turn's `data_issues` listed on hover |
| Predicted | Italic dates with a "Predicted" label |

## 12. Optional scope O1 to O10
Build in this order, only after Core is done (§18) `[TEAM]`. Insight cards (S1) are Core. The days-lost calendar (S2) and "View as table" on charts other than the waterfall are Optional (F26).

| ID | Feature | Design | Size | Depends on | Cut line |
|---|---|---|---|---|---|
| O1 | Money view | §11.5 | S | Core rollup | Keep, cheap |
| O2 | Portfolio view (multiple properties) | §12.1 | S to M | Core; generator with 2 or more properties | Cut for the one-property demo (D31). Keep only if 2 or more properties are generated |
| O3 | At-risk list | Already on S1 (turn table, at-risk filter); O3 adds a "next 7 days" view sorted by days at risk | S | §9 prediction | Keep |
| O4 | AI assistant: (a) explain one turn, (b) answer questions on historic data | §12.2 | M (a), M (b) | S3; engine interface | (a) cut if not working when optional time runs out; (b) cut if (a) is not done |
| O5 | What-if | Re-derive with one resource's lags set to the step P50; show days and dollars saved | M | `derive` with modified sources | Cut before O4 |
| O6 | ML predicted move-in ready | scikit-learn GradientBoostingRegressor on generator Tier 3 features; P10 to P90 band; time split before 2026-07-01. Target: MAE of 4 days or less at snapshot day 10 and at least 30% better than the naive guess (the training mean), on the time split with unfinished turns excluded; the cross-validated MAE is reported beside it; days 4 and 8 are reported, not targets. It must also beat the Core §9 prediction, otherwise the Core prediction is used (D30) | M | Generator Tier 3 | Stretch; Core prediction is the fallback |
| O7 | Days-lost flow | Flow diagram (Sankey): step → component → resource, widths = days lost, for the filtered range | M | Core rollup | Visual extra; ranked bars already answer the question |
| O8 | Duration spread per resource | Distribution strip of step durations per resource, with the step P50 as a reference line; shows an inconsistent resource, not just a slow one | M | Core | Cut before O7 |
| O9 | Live updates | Tiles and at-risk list refresh when data changes, using server-sent events as csp-fe already does (fe:src/services/sseService.ts:6,118); the demo uses a replay feed that releases one day of generated events every few seconds | M | Core; a replay script | Cut first if time is short |
| O10 | Map view | Units placed on a map, coloured by late or at-risk status (icon and label in the tooltip) | M | Unit coordinates (U7) | Only if coordinates exist; otherwise Vision |

### 12.1 O2 Portfolio view (screen S6)
| Widget | Definition | Form | Interaction |
|---|---|---|---|
| Property table | per property: units, turns in range, late %, at-risk turns, average slip, days lost **per 100 units**, top component | antd Table, sortable | Row click: S1 for that property |
| Days lost per 100 units | Σ own components ÷ units × 100, per property | Ranked horizontal bars, one hue | Click: S1 |
| Slip trend per property | weekly average slip | Small multiples: one mini line per property, shared y-axis, same scale | Hover: crosshair across all panels |
| Unit-mix note | share of 3+ bedroom units per property | Text next to each property name | |

**Fair comparison rules** `[PRACTICE]` (D17):
- Compare rates (per 100 units, per turn, late %), never raw totals, so large properties do not always look worst.
- Each turn is judged against its own property's baselines (§9), so a property is not penalised for bigger homes.
- A portfolio-wide P50 is shown as a reference line, never used to judge a single turn.
- **Regions:** no region field was found on csp-be's property model, so grouping by region is Vision until one is confirmed (U8).
- **Scale:** the full portfolio, about 47,000 turns over 3 years, still fits in memory. The §14 targets apply at 8 properties; the full portfolio is a stretch test.

### 12.2 O4 AI assistant
**Principle:** the AI never calculates. It only explains numbers the engine produced, so every figure on screen traces back to the §8 rules. `[PRACTICE]`

**(a) Explain one turn**
- **Model:** `claude-sonnet-5-5`.
- **Data sent:** only the §10 turn detail. It is synthetic, with no resident data.
- **Prompt:** "You are an operations analyst. Given this turn's days-lost breakdown and root steps, explain in 3 sentences why it is late and give the single most useful next action for the manager. Use only the numbers provided."
- **Fallback:** the template adapter returns "{slip} days late. {primary cause} on {step} ({resource}) is the main cause. {n} days started in {root step}." It is used when the call fails or takes over 8 s.
- **Cost:** about 2,000 tokens per call, cached per turn.

**(b) Ask Turn Gap Finder (questions on historic data)**
- **How it answers: tool calls over the engine (D16).** The model gets five tools that map one-to-one to the engine interface (§5.2): `turns`, `turn`, `rollup`, `resources` and `baselines`, each with the same filters as the API. The model picks the tool and filters; the engine computes. No generated queries, no raw data in the prompt.
- **Answer format:** 1 to 4 sentences, then the numbers used, each linked to the screen that shows it (for example the filtered turn list). A "Show the data" toggle displays the tool results as a table.
- **Guardrails:**
  - If a question needs data we do not have (notice dates, move-in dates, weather), the assistant says so and names the missing source from §17. It does not estimate.
  - It answers only for properties the demo manager can see; the API's scoping applies to every tool call.
  - At most 4 tool calls per question and 1 follow-up turn of conversation.
- **Starter questions**, shown as chips:
  1. "Which vendor lost Lakeside the most days last quarter?"
  2. "Why were August to October turns slower at Buckley?"
  3. "Which step is most often the root step for late turns?"
  4. "How many turns are at risk this week, and why?"
  5. "Compare Buckley and Cottonwood on days lost per 100 units." (shown only when 2 or more properties are loaded, D31)
- **Test set:** 15 questions with answers computed directly from the engine, kept next to the accuracy scorer and scored in §13.
- **Cost:** about 4,000 to 8,000 tokens per question.
- **Fallback:** if the model call fails, show "The assistant is unavailable" with a link to the screen that answers the starter question.
- **Secrets:** the model API key lives in the local environment file, never in the repo.

## 13. Synthetic data and accuracy scoring
- Generator spec: `docs/data-generator-prompt.md`. Tier 1 (source tables and ground truth) comes first, so the engine can run on real generated data early `[TEAM D2, D3]`.
- **Ground truth:** one row per (turn, step, component) with days, using the same attribution rules as §8, plus a hidden target move-in ready per turn. The engine never reads it.
- **Calibration:** per property from `property_calibration.csv`, kept outside the repo `[TEAM D3]`. Volume peaks June to July; cycles are slowest August to November.
- **Generator must match the engine (review "other docs"):** the real work order names (`Unit Turn Inspection`, `COM Cleaning`, `COM Painting`, `COM Flooring`, `COM Pest Control`, `COM Grounds`, `COM In-House Punch`, `COM Re-Key`, `Preventative Maintenance`, `Final QA Walk`, `Final QA Work Order`), a Pre and a Final Move Out Inspection before every move-out, the work between inspection and walk in a varying order (D37, D42), steps in sequence, durations in working days, assignment at `scheduled_at`, a closed time and a reason on every cancelled, rejected or expired row (F16), failed Final QA written as Cannot Complete with rework created by `created_at` after it (F4), planted delays recorded as the four core components (C6), Summit Floors at about 40% of Buckley's flooring (C5), and `work_type` values read from `backend/config/step_map.json` so the two cannot drift (C4, F22).

| Accuracy metric | Target |
|---|---|
| Component MAE, derived vs planted | ≤ 0.5 day |
| Primary cause match rate | ≥ 85% |
| Root step match rate | ≥ 85% |
| Breakdown sum check (other = 0 without an override) | 100% |
| Planned-date backtest (§9) | ≤ 4 days median (D40) |
| Predicted move-in ready, ML (O6, D30) | MAE ≤ 4 days at snapshot day 10 and ≥ 30% better than the naive guess, unfinished turns excluded; cross-validated MAE and days 4 and 8 reported; must beat the §9 Core prediction |
| Assistant test set (O4b): answers with the right numbers | ≥ 13 of 15, and 0 invented numbers |

If a target is missed, the report shows by how much, and the demo states the real number.

## 14. Non-functional targets (demo)
| Target | Value | How checked |
|---|---|---|
| Generator, 1 / 2 / 8 properties | under 30 s / under 60 s / under 3 min | timed run |
| Back-end start (load and derive), 8 properties | under 30 s | log line |
| API p95, any read endpoint | under 300 ms locally | 100-call script |
| Page ready after navigation | under 2 s on a laptop | manual |
| Core flow end to end | under 4 minutes of demo | rehearsal timer |

**Production, one line each:**
- **Security:** MS Entra and query-scoped access, as in csp-be.
- **PII:** real data is resident-linked, so the explainer sends aggregates only.
- **Observability:** request-id logging, as in csp-be, plus a health check on the derivation job.
- **Reliability:** derivation is a rebuildable batch, so failures re-run without touching source data.

## 15. Demo script and success criteria
**Value case** `[CONTEXT]` (KPI report and team calibration):
- **Turns per year:** Buckley about 142, Cottonwood about 116. Portfolio about 42,500 units at about 37% turnover is about 15,700 turns a year.
- **Value of one day removed per turn,** at $60 a day (A3): about $8.5K a year at Buckley and about $0.94M a year across the portfolio.
- **Make-ready vs vacancy:** make-ready averages about 17 days at both properties, while homes stay vacant 33 to 39 days. More than half of vacancy happens after move-in ready, which is the Vision leasing-gap story (C29).

**Choosing the demo turn (D34).** After the final generator run (`--properties 1 --seed 42`), pick a turn that is: in Lakeside; late (planned move-in ready before the data date); root step Flooring by Summit Floors; slip of 4 to 7 working days with at least one other non-zero component, ideally an Inspection late start; and still in progress at the data date. If several match, take the one with the clearest split. Then replace the illustrative numbers in §1, §10 and §11.4.

**Framing O6 on stage (D30):** "sharper predictions mid-turn". The early-warning story is carried by the Core prediction and the at-risk list.

| Time | Show | Success criterion |
|---|---|---|
| 0:00 to 1:00 | Problem and user | |
| 1:00 to 2:00 | S1 Buckley: late and at-risk tiles; days lost led by overrun | Loads under 2 s; top component matches the planted story |
| 2:00 to 3:00 | S2 Lakeside, then S3 waterfall, root step Flooring | Waterfall visibly sums to the slip |
| 3:00 to 4:00 | S4: Summit Floors and the slow inspection technician rank worst; S5 money | Both planted resources rank worst on their step |
| 4:00 to 5:00 | O4: explain this turn, then one starter question; or the template text | Cites only engine numbers, with links |
| 5:00 to 7:00 | How we built it: csp-be-shaped synthetic data, the engine, the accuracy table, AI use | §13 table shown |
| 7:00 to 8:00 | What we cut and what's next: §17 | |

## 16. Risks and edge cases
| ID | Risk | Handling |
|---|---|---|
| R1 | Missing actual start or finish | Step `incomplete`, excluded from baselines, shown hatched; the turn stays listed with `data_issues` |
| R2 | Out-of-order timestamps | Sum stays exact; negative late start plus "Check timestamps" when start < assigned by more than 1 hour (S-8) |
| R3 | Skipped steps | Predecessor becomes the previous existing step (S-4) |
| R4 | Final QA ("Final Walk Through") excluded from csp-be queries | Synthetic data includes it; production must confirm rows are stored (U2), otherwise move-in ready = last trade step |
| R5 | Reopened or reassigned work | Attempts numbered (S-2); reassignment only via history (D7) |
| R6 | Long outliers (some KPI months average over 100 not-started days) | P50 baselines; charts cap at the 99th percentile with the raw value in the tooltip |
| R7 | No history for a unit type | Scope fallback to portfolio, then the rule (§9) |
| R8 | Time zones (Denver, Chicago) | Store UTC, compute in property local time, days = elapsed hours / 24 |
| R9 | Unmapped work types | Repairs plus a `data_issues` entry (D8) |
| R10 | Optional work blocks the core demo | Core frozen before optional work starts; optional features behind flags |
| R11 | Generator late | Frontend and backend start on a hand-made 20-turn fixture matching §10; the §8.3 Example 3 fixture is one of them |
| R12 | Small samples in a short range (90 days gives about 12 Buckley flooring jobs, about 3 in Lakeside) | Default range 365 days; insights need at least 5 turns |
| R13 | Weekend hides lateness (F7) | Late is judged by calendar date, not working days |

## 17. Vision
| Cause | Data source that unlocks it | What managers would see |
|---|---|---|
| C01 Short notice | Yardi tenant notice date, via the existing Snowflake connection | Turns at risk before move-out |
| C29 Leasing gap | Yardi move-in date | The full vacancy split: make-ready vs leasing (more than half of vacant days today) |
| C30 Quality escapes | Work orders after move-in | Which resources' turns generate follow-up work |
| C12 Site and base access | Base access or gate-pass system | Days lost waiting for access |
| C16, C19 Material and approval waits | Purchase orders and lead times | Waits separated from overruns |
| C18 Hazard abatement | EHS records | Abatement time planned up front |
| C27 Weather | weather.gov forecast by ZIP code | Exterior work moved before it slips |
| Auto-dispatch | Breakdown, capacity and skills together | A suggested resource per step, with expected days saved |
| Buffers and flags per step | Agreed buffer rules per step and home size (dropped from the build, D35) | A flag on each step as soon as it uses up its buffer, before the turn is late |
| Weekly digest | Email or Slack integration | A Monday summary of at-risk turns and the week's top insight |
| Regional view | A region field on properties | Portfolio grouped by region, with regional baselines |

## 18. Build impact
| Area | Change |
|---|---|
| Engine | One module behind `derive` (D15); `step_map.json` (D8); the §8.3 example and the §8.4 scenarios are its first tests |
| Frontend | recharts added; builds against the frozen §10 contract and the 20-turn fixture (R11); filters in the URL |
| Design | Waterfall in the loss and recovered colours; status chips with icons; hatched "Data incomplete"; "View as table" toggles; insight cards; days-lost calendar |
| Assistant (if O4 is reached) | Five tool definitions mirroring the engine interface; the 15-question test set |
| Generator | Emits `manager_property`; optionally `service_appointments_history` (D7); feeds the §13 metric table |

**Core done** means: the generator's Tier 1 data loads; the engine passes the §8.3 examples and §8.4 scenarios; S1 (tiles, insight cards, days lost by component, action table) and S3 (timeline, waterfall with its table toggle, steps table) run on generated data; the sum check is 100%; and the §13 accuracy table is produced. Everything else is Optional.

Cut line: Core first; optional order O1 to O10, then the days-lost calendar and extra table toggles (F26).

## 19. Open questions for grilling
| # | Question | Recommended answer |
|---|---|---|
| Q1 | Start the turn at move-out rather than notice? | Yes; say so on the vision slide (A1) |
| Q2 | Late start as one component, or split now? | One component in core (D11) |
| Q3 | Late at 1 day past plan, or a % of planned length? | **Settled:** late when the move-in ready calendar date is after the planned date (A7, D12) |
| Q4 | In-memory pandas, or Postgres? | In memory (D9) |
| Q5 | Use status history (C06, C10) in the demo? | Not in core (D7) |
| Q6 | recharts or @ant-design/charts? | recharts |
| Q7 | Show `other` to users? | Only under an override, labelled |
| Q8 | Is the AI explanation worth the stage risk? | Yes, with the template adapter ready |
| Q9 | Bedroom bands 0 to 1, 2, 3+? | Yes, matches the generator's unit mix |
| Q10 | Rent per day: assumption or sourced? | Assumption, editable on screen |
| Q11 | Should "days lost by component" exclude carried over? | Yes, otherwise the same day is counted at several steps |
| Q12 | Default date range? | **Settled:** 365 days by move-out; 90 days is too thin for the planted stories (R12) |
| Q13 | Should the assistant generate queries or call the engine? | Call the engine (D16): numbers match the screens and cannot be invented |
| Q14 | Compare properties by totals or rates? | Rates per 100 units and per turn (D17) |
| Q15 | Are insight cards and the calendar worth core time? | **Settled:** insight cards stay Core; the calendar moves to Optional (F26) |
| Q16 | Name a primary cause only when a step lost more than a minimum? | **Decided (D43):** more than 2 hours of working time. Every loss still counts in days lost. The scorer matches 83% of primary causes and 85% of root steps with it (78% and 83% without) |
| Q17 | D33's "P50 days to accept" needs an acceptance time on vendor offers, which the generator does not write | **Decided (D44):** drop that column; show the acceptance rate only |
| Q16 | Can a manager's override change whether a turn is late? | No. Late and slip use the original plan; the override shows beside it (D26) |
| Q17 | Who owns the days while a vendor's offer is pending? | The manager: counted as late assignment, shown as "Offer pending", not on the vendor's score (F3, F24) |
| Q18 | Do managers count calendar or working days? | Working days for the breakdown, calendar date for late (A7). Confirm with the client after the hackathon |
| Q19 | Is ranking named technicians acceptable? | Rank by metric with neutral labels ("Longest start lag"), never "worst". Demo names are synthetic |

**Top five to start with:** Q2, Q4, Q8, Q11, Q17.

## 20. Unverifiable items
| ID | Could not verify | What would resolve it |
|---|---|---|
| U1 | The real vocabulary of `work_type` beyond the five constants | Distinct values of `service_appointments.work_type` in UAT |
| U2 | Whether "Final Walk Through" rows are stored or only filtered from queries | Check UAT rows with that work type |
| U3 | Whether the history tables are populated in UAT, and from when | Row counts and earliest timestamp |
| U4 | What `service_appointments.due_date` (a String) holds | Sample UAT values; ask the client |
| U5 | The exact start point of the KPI report's "AVG Completed Days" | Ask whoever produces the KPI report |
| U6 | Rent per vacant day | Ask the business for an average |
| U7 | Whether csp-be units carry latitude and longitude (needed for O10) | Check the `unit` model and UAT values |
| U8 | Whether properties belong to regions in any source | Ask the client; check Yardi property attributes |

## 21. Change log
Version rules are in the README, "Versioning the TRD".

| Version | Date | Change | Decisions |
|---|---|---|---|
| 0.1 | 2026-12-17 | First shared draft | D1 to D17 |
| 0.2 | 2026-12-17 | Engine-rule revision shared outside the repo, after the first review | |
| 0.3 | 2026-12-17 | Applies both reviews: working time, step and attempt rules, failed Final QA, open steps and the data date, overrides keep the original plan, baselines from property level, root step = largest, one days-lost rule and date basis, scorecard on resource-owned days, testable insight rule, full Core API examples, demo turn recomputed, Core done defined. See §22 | D12, D18 to D29 |
| 0.4 | 2026-12-17 | Demo uses one property, Buckley (A4); O2 portfolio view cut for it and the cross-property assistant question made conditional (§12, §12.2); ML target set at snapshot day 10: MAE ≤ 4 days and ≥ 30% better than the naive guess (O6, §13); generator timing target for 1 property (§14). Calibration choices recorded in D32 | D30, D31, D32 |
| 1.0 | 2026-12-17 | Agreed after grilling 0.4. One-property demo confirmed; S4 Offer acceptance column; Example 3 kept as a test fixture and the demo turn chosen from generated data by a fixed rule; buffers and flags dropped (F10, F13 not applicable); ML target at day 10 confirmed as a stretch; D32 accepted and the slowdown worded Aug to Oct; all decisions Agreed; freeze scope set | D33 to D36 |
| 1.1 | 2026-12-17 | Proposed. Writes the engine's departures into the TRD after the real work orders were seen: every work order type is its own step, in a varying order, one after another (A5, §8.1, glossary); step map follows the real work order names, with Pre and Final Move Out Inspection kept out of the turn (§6.3); Final QA finishes only on a completed walk, with the retry prediction (§8.1, §9); the plan allowance, slip minus allowance, and the backtest target of 4 (§8.2, §9, §10 turn detail, §13); insight floor (§11.2); generator follows the real work orders (§13); Offer acceptance shows the rate only, without days to accept (§10, §11.5, D44). A primary cause or root step is named only above 2 hours of working time (§8.2, D43). Touches the frozen §8, §9, §10 and the glossary | D37 to D44 |
| 1.2 | 2026-12-17 | Proposed. Range presets become last week, 2 weeks, month, 3 months and 6 months, default 3 months (§11.1); the "Days lost per month" chart follows the range; tile deltas name the previous range | D46 |

## 22. Review items and where they landed
Two reviews: of 0.1 (E, A, C items) and of 0.2 (F items). Status: **Applied** in this version, **Pending** (needs the 0.2 text or a team call).

| Item | Topic | Where | Status |
|---|---|---|---|
| E1 | Which step waits for which | A5, §8.1, S-1 | Applied |
| E2 | Unfinished steps | §8.1, §9 | Applied |
| E3 | Value of `as_of` | A8, §8.1, §10, §11.1 | Applied |
| E4, F1 | Several appointments per step; retries | §8.1, §8.3 Example 2, S-2, §11.4 | Applied |
| E5 | Cancelled, rejected, rescheduled work | §8.1 | Applied |
| E6, F4 | Failed Final QA | §8.1, S-12, S-13 | Applied |
| E7, F14 | Override limits and chaining | §9, S-3, §10 | Applied |
| E8, F7, F8, F9, F17 | Working time, weekends, standard day, display, zero-duration steps | A7, §8.1, S-16, R13 | Applied |
| A1, F20 | Full response shapes | §10 (all Core endpoints) | Applied |
| A2 | Insights in an endpoint | §10 summary | Applied |
| A3, A4 | Date filter, multi-value status | §10 common filters | Applied |
| A5 | Turn detail fields for the timeline | §10 turn detail | Applied |
| C1, F6 | S-7 wording | S-7 | Applied |
| C2, F21 | Root step definition | §8.2, `GLOSSARY.md` | Applied |
| C3, F18 | Demo turn arithmetic | §1, §8.3 Example 3, §10, §11.4 | Applied (verified by script) |
| C4, F22 | Exact `work_type` values | §13, generator prompt | Applied |
| C5, F19 | Baselines hide the stories | §9, generator prompt | Applied |
| C6 | Generator delay types vs four components | §8.2, generator prompt | Applied |
| C7 | `scheduled_at` vs `created_at` | §8.1, generator prompt | Applied |
| F2 | Cancelled or not-yet-created steps move the plan | §8.1, S-11 | Applied |
| F3 | Assigned and finished for open steps | §8.1, S-15 | Applied |
| F5 | Action table fills with finished turns | §11.2 | Applied |
| F11 | Resource compared mostly with itself | §11.5 (peer P50), §9 | Applied |
| F12 | Predictions ignore booked dates | §8.1, §9, S-14 | Applied |
| F15 | Rework counted against the Final QA resource | §11.5 | Applied |
| F16 | Generator lacks closed time and reason | §13, generator prompt | Applied |
| F23 | Days lost and date ranges differ across widgets | §10, §11.1, §11.2, §11.3 | Applied |
| F24 | Scorecard includes late assignment | §11.5 | Applied |
| F25 | Insight rule not testable | §11.2 | Applied |
| F26 | Scope and "Core done" | §12, §18 | Applied (owners stay outside the repo) |
| F10 | A flag cleared by assigning a slow vendor | | **Not applicable**: no buffers or flags in this design (D35) |
| F13 | Turn late with no step past its buffer | | **Not applicable**: no buffers or flags in this design (D35) |
| 0.2 sections 8.5 to 8.8, Q16, Q17 | Content of the 0.2 revision | | **Closed**: 0.2 never reached the repo. Its rules were covered by 0.3 and the grilling of 0.4; its buffer rules were dropped (D35) |
| Team questions | Final say, freeze time, test-turn owner | Outside the repo (team plan) | Not in scope of this document |
