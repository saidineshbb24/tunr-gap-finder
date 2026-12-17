# Turn Gap Finder: shared context for every AI session

Read `GLOSSARY.md`, `docs/TRD.md`, `docs/cause-catalogue.md` and `docs/decisions.md` before changing anything. They are the source of truth. If your change departs from them, say so and propose a decision row instead of silently changing direction.

## The problem
A turn is everything between one family moving out and the next moving in. Steps: the unit turn inspection, then every kind of work order in the order it happens (Cleaning, Paint, Flooring, Pest Control, Grounds, Repairs and so on), then the Final QA walk (see `GLOSSARY.md`). Each step is a work order assigned and tracked on its own, so delays creep in between steps and nobody sees them until the home is late. We show, per neighborhood and property, which turns are behind plan, **where every lost day went (all causes, not one)**, who is behind each delay, and the predicted move-in ready date.

## Glossary
`GLOSSARY.md` at the repo root is the only source of domain terms. Use its words exactly and avoid the ones it lists under _Avoid_. If you need a new term, add it there first.

## Data contract
- All data is **synthetic**, shaped like the csp-be tables (property, unit, work_order, work_order_line_item, service_appointments, com_schedules, time_sheet_entry, resource, vendor, property_holidays, property_operating_hours).
- The generator writes those source tables plus a hidden `ground_truth` table. **The app derives planned dates, gaps and the days-lost breakdown itself.** It must never read `ground_truth` except in the accuracy check.

## TRD versions
- Build against the latest agreed TRD version (1.0 or later; 0.x is a draft). Check the Version row in the TRD header.
- If a change needs behaviour the TRD does not describe, stop and propose a TRD change first, following the README's "Versioning the TRD" rules (bump version, change-log row, decision row).
- Name the TRD version you built against in the PR description.

## Rules
- No production records. The KPI exports are approved for calibration (decision D3) but stay outside the repo; read them from a local path. Never commit them, UAT extracts or generated data.
- Never copy csp-be or csp-fe source code into this repo. Mirror names only.
- Never commit secrets. Keys live in `.env`.
- Every failure is surfaced to the caller and logged. Never show a success when a step failed.
- Handle empty, missing and out-of-order timestamps. Real data is messy.
- No em dashes in docs, UI copy or commit messages.
- Keep changes small and reviewable. One PR per task.

## Performance rules
Apply these to every change. Measure before optimising anything further.
1. **No N+1 calls.**
   - **Backend:** never look things up one turn or step at a time inside a loop. Group, join or index once, then read from that.
   - **Frontend:** a screen gets what it needs in one or two API calls, never one call per table row.
2. **Index what you filter and sort by.**
   - **In memory:** keep lookups by `turn_id`, `property_code`, neighborhood, resource and move-out date, built once at start-up.
   - **In a database:** add indexes on those same columns plus `unit_hmy`.
3. **Cache what rarely changes.**
   - Derive once at start-up and reuse the result. Properties, neighborhoods, baselines and the step map never change during a session.
   - On the frontend, give those queries a long React Query `staleTime`.
   - Re-derive only when an override changes, and only what it affects.
4. **Load lazily what is not on screen.**
   - Lazy-load routes, as csp-fe already does.
   - Render charts and images below the fold only when they scroll into view.
   - Do not fetch the turn detail until a row is opened.
5. **Optimistic UI, with honest rollback.**
   - Overrides and filter changes update the screen at once, before the server answers.
   - If the server fails, undo the change on screen and show the error with its `request_id`. Never leave a success state on screen when the save failed.
