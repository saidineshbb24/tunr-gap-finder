# Turn Gap Finder

Turn Gap Finder shows managers where each home turn loses days against its plan, which step and resource lost them, and when the home will be ready.

## Places

**Property**:
One community of homes managed together, such as Buckley or Cottonwood.
_Avoid_: community, base, site, installation

**Neighborhood**:
A named group of homes within a property.
_Avoid_: area, section, zone

**Portfolio**:
All the properties a manager or region can see, taken together.
_Avoid_: enterprise view, all sites

## Turns and steps

**Turn**:
Everything that happens to one home between one family moving out and the next moving in.
_Avoid_: make-ready (only the work part of a turn), job, vacancy

**Step**:
One stage of the work in a turn. Every kind of work order is its own step: Inspection, Repairs, Paint, Flooring, Cleaning, Pest Control, Grounds, Re-Key, Preventative Maintenance, In-House Punch and Final QA. Inspection is first and Final QA is last; the work between happens one after another in the order it actually happened.
_Avoid_: task, phase, work order (a work order is how a step is recorded, not the step itself)

**Attempt**:
One try at a step. A step that could not be completed and was retried has two attempts.
_Avoid_: retry step, rework step

**Resource**:
The technician or vendor assigned to do a step.
_Avoid_: assignee, crew, worker

**Move-out**:
The day the previous family leaves; the moment a turn begins.
_Avoid_: vacate date, start date

**Move-in ready**:
The moment a Final QA walk is completed and passed, so the home can be handed to the next family. Follow-up work after a failed walk never sets it; only a completed walk does.
_Avoid_: ready, complete, done (ambiguous without "move-in")

**Ready time**:
The earliest moment a step could start, because every step before it has finished.
_Avoid_: available date, release time

**Open step**:
A step that has started or is ready but has not finished.
_Avoid_: active step, pending step

**Offer pending**:
A step offered to a vendor who has not yet accepted it. The days it waits are the manager's, not the vendor's.
_Avoid_: unassigned, awaiting vendor

**Working day**:
One standard day of a property's operating hours, skipping weekends and holidays. Lags and gaps are counted in working days.
_Avoid_: business day, calendar day (late is judged by calendar date)

**Data date**:
The moment the data runs to; everything is shown as of this moment.
_Avoid_: today, now, as of date

## Plans and slippage

**Planned finish**:
When a step should finish in the original plan, based on what similar homes took before. A manager's override never changes it.
_Avoid_: due date, target date, SLA

**Override**:
A date a manager sets for a step, shown as the manager's plan beside the original plan. It does not change slip or late status.
_Avoid_: manual date, adjustment

**Manager's plan**:
The planned dates that follow from a manager's override, shown beside the original plan.
_Avoid_: new plan, revised plan

**Gap**:
How many days later (or earlier) a step finished than its planned finish.
_Avoid_: delay (used loosely for any lateness), variance

**Slip**:
How many days later a whole turn becomes move-in ready than planned. The plan includes the plan allowance.
_Avoid_: turn gap, overall delay

**Late turn**:
A turn whose move-in ready calendar date is after its planned move-in ready date, or that is still in progress after its planned move-in ready date has passed.
_Avoid_: delayed turn, overdue turn

**At-risk turn**:
A turn still in progress, not yet past its planned move-in ready, whose predicted move-in ready is at least one day after plan.
_Avoid_: late turn (a late turn has already missed its plan; an at-risk turn is predicted to)

## Where the days went

**Days-lost breakdown**:
A step's gap split into parts that add up to it exactly.
_Avoid_: root cause analysis, cause (a single cause is what we moved away from)

**Component**:
One part of a days-lost breakdown: carried over, late assignment, late start or overrun.
_Avoid_: cause, reason, factor

**Carried over**:
Days a step starts behind because earlier steps finished late.
_Avoid_: upstream push, knock-on delay, inherited delay

**Late assignment**:
Days lost because a step was given to a resource later than usual.
_Avoid_: assignment delay, dispatch delay

**Late start**:
Days lost between assignment and the work actually starting, beyond what is usual.
_Avoid_: no-show (one kind of late start, not a synonym), scheduling delay

**Overrun**:
Days lost because the work itself took longer than usual.
_Avoid_: slow work, duration delay

**Recovered days**:
Days a step gives back by going faster than usual, shown as a negative component.
_Avoid_: savings, gain

**Primary cause**:
The largest of a step's own components (late assignment, late start or overrun), named only when more than 2 hours of working time were lost.
_Avoid_: root cause (that is the root step)

**Root step**:
The step that lost the most days of its own in a turn, and more than 2 hours of working time; the earliest step wins a tie.
_Avoid_: source step, culprit, first lost step

**Insight**:
A short, rule-based finding that points a manager at where days are being lost, with the number behind it.
_Avoid_: alert, AI insight (insights are rules, not AI)

**Cause catalogue**:
The full list of known reasons a turn can be late, including ones the data cannot show yet.
_Avoid_: cause list, taxonomy

**Plan allowance**:
The extra working days added to a turn's chain of step plans, so that about two thirds of past turns finish within plan. It is the P67 of past turns' (actual length / chain length) for the same property and bedroom band, times this turn's chain length, less the chain. It is shown as a recovered bar in the days-lost breakdown.
_Avoid_: buffer (D35 dropped per-step buffers), padding, contingency

**Rework**:
Work created after a failed Final QA walk started, to fix the failed items. It adds days to the Final QA step and shows as detail rows, but it never finishes the step. A new Final QA walk is a retry, not rework.
_Avoid_: retry step, punch list (one kind of rework), follow-up
