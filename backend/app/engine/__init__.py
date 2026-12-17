"""Derivation engine (decision D15): derive(sources, overrides, as_of) -> TurnModel.
Built: sources.py (reader seam), step_map.py, working_time.py, turns.py, baselines.py, plan.py, breakdown.py, prediction.py, rollup.py, loader.py,
queries.py (turn list, turn detail, action table, the manager's plan), overrides.py, errors.py. Still to build: the API.
Must never read ground_truth. Pure: no clock reads, no HTTP.

Departures from TRD 1.0. They are written into the TRD as 1.1 and decisions D37 to D43 (Proposed, awaiting a teammate's approval); delete each
note below once its decision is Agreed:
  1. Final QA finish (TRD 8.1, D21): only a completed Final QA walk finishes the step and sets move-in ready. Work created
     after a failed walk is rework: it adds days to the step and is shown as detail rows, but never finishes it.
     Implemented in turns.py (_apply_failed_qa_rule, _build_step) and covered by tests/test_engine_foundation.py.
  2. Step mapping (TRD 6.3, D8): step_map.json has an explicit Repairs rule for the known repair work types, so they are not
     flagged as unmapped. Unknown Technician Work still falls back to Repairs and is flagged (R9). TRD 6.3 lists no Repairs rule.
  3. Real work order names (U1 is still open): Pre Move Out Inspection and Final Move Out Inspection happen before move-out, so
     step_map.json excludes them from the steps and the engine keeps them as history. Unit Turn Inspection is the Inspection
     step, Final QA Walk is Final QA, and Final QA Work Order is Final QA rework.
  4. Steps (TRD glossary, A5, D22, 8.1): every work order type is its own step (Cleaning, Paint, Flooring, Pest Control, Grounds,
     In-House Punch, Re-Key, Preventative Maintenance, Repairs), not six fixed steps. Inspection is first and Final QA last; the work
     between happens in a varying order, one after another. Each step waits for the step before it in that turn's actual order
     (started steps by first start, then booked ones, then the usual order). A work order with several work steps is one step.
     The plan must follow the same per-turn order. Dashboard step filters and timeline rows grow with the step list.
  5. Final QA finish is taken from walks only, so rework finishing later never moves move-in ready.

Plan allowance (departure from TRD 8.2 and 9; measured on the generated Buckley data):
  The TRD rule, a chain of per-step P50s, is optimistic: median planned length 9.2 working days against 12.4 actual, 73 to 77% of turns
  late, backtest 3.99 working days against a target of 3. Step times are right-skewed, so the chain is shorter than a typical turn.
  Scaling every step by a factor would hide real overruns (Lakeside flooring would look on time), so instead the step plans stay as the
  TRD says and each turn carries one visible allowance (plan.py): the P67 of past turns' actual/chain lengths, by property and bedroom
  band, from turns ready before this move-out. Late status and slip are judged against the plan with the allowance
  (slip = Final QA gap - allowance, the allowance shown as a recovered bar, so the parts still add up). Result: about 36% of turns
  late, backtest 4.2 working days. Even knowing the true median turn length gives 3.31, so the TRD target of 3 cannot be met by a plan
  made at move-out; 4 would be honest. The team's 0.2 text on buffers and flags (TRD section 22, F10, F13) is not in the repo and may
  already cover this.

Failed Final QA with no retry yet (TRD 8.1 and 9 are silent): the engine predicts a retry that waits for the follow-up work, then takes the
step's usual assignment lag, start lag and duration (prediction.py). Finished follow-up work never makes the turn ready.

Rollups (rollup.py), where the TRD leaves a choice:
  * An insight needs a loss of at least 0.1 days per turn (or per job) and a peer median of at least 0.05, so a large ratio of two tiny
    numbers never fires. The ratio of 1.5 and the minimum of 5 turns are D28.
  * Resource insights use resource-owned days only (D23), so the Summit Floors problem (late assignment, rejected offers) shows in the
    scorecard's manager-owned column and offer acceptance, not as an insight card. A manager-owned insight kind is a possible addition.
  * Offer acceptance (D33, D44) is the rate only: 1 - (rejected or expired offers / all offers) per resource. There is no days to accept, because
    the source data does not record when an offer is accepted.
  * Days lost against a median is large and mostly real (counting only losses of a full day or more barely changes it), because step times
    are right-skewed: use it to compare, never as an absolute (D17).
  * Late share is seasonal on this data: about 58% in the slow second half of 2024 and 11% in the fast first half of 2026, so the default
    365-day window (17%) mixes both. Baselines and the allowance are not seasonal (the TRD treats seasonality as context, C26).
"""
