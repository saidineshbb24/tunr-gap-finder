# TurnOps pitch: speaker notes

The script for the 4-minute story at `/story` (12 cards). The same notes show on screen when you press **N**, and in the presenter window at `/story?presenter`. This file is generated from `frontend/src/routes/story/scenes.tsx`, so edit the notes there.

## Before you start
- Start the backend and the frontend, then open `http://localhost:5173/story` and press **F** for full screen.
- For a second screen, open `http://localhost:5173/story?presenter` in another window of the same browser. It shows these notes, the next card and a clock, and its arrow keys move the main screen too.
- **Keys:** click, → or Space for the next card; ← back; Home restarts; N shows or hides the notes; F full screen.
- The last card's **Open the live app** button opens the launch page, so the live demo starts there.
- All figures are from synthetic, seeded data calibrated to HMC's COM and Occupancy KPI reports. Say so when asked.

## Part 1: Problem and user (1 minute)

### 1. TurnOps (0:00 to 0:12, about 12 s)

Every time a family moves out, the home is turned: inspected, repaired, painted, cleaned and checked. Every day that takes is rent we never get back. This is TurnOps.

### 2. Who has the problem (0:12 to 0:27, about 15 s)

Managers live with this every day. They assign every step and chase late starts and slow work. They compare neighborhoods, decide where crews go, and answer for move-in dates, vacancy and lost rent. They see each step; nobody sees the whole turn.

### 3. The problem (0:27 to 0:42, about 15 s)

That's the problem. A turn is six steps, each assigned and tracked on its own. The days lost between them, waiting to assign, waiting to start, running over, belong to nobody until the home is already late.

### 4. Why it matters (0:42 to 1:00, about 18 s)

And it's expensive. Make-ready takes about 17 days, yet homes sit vacant 33 to 39. Buckley turns about 142 homes a year, so one day saved per turn is worth about 8,500 dollars a year there. Now imagine, across the whole portfolio, how much is being lost.

## Part 2: How we built it (2 minutes)

### 5. The data, honestly (1:00 to 1:20, about 20 s)

How we built it, starting with the data, honestly: it's synthetic. A seeded generator writes csp-be-shaped tables, 424 turns at Buckley over three years, calibrated to HMC's COM and Occupancy KPI reports. We planted known delays in it on purpose, so we can prove the app finds every one.

### 6. Decision: a breakdown that adds up (1:20 to 1:42, about 22 s)

Our biggest decision: one breakdown that adds up exactly. Every late day splits into late assignment, late start, overrun, or days carried over from an earlier step, traced to its root. Here, five days late: half a day to assign the inspection, a day and a half to start it, three days of flooring overrun.

### 7. Decision: judge fairly (1:42 to 2:02, about 20 s)

We also made it fair. Time runs on each property's working hours and holidays. Typical step times alone made 77 percent of turns late, so each plan carries an allowance, and the true late share is 34 percent. And rent counts calendar days, at each unit's own rent.

### 8. The product (2:02 to 2:19, about 17 s)

One engine derives all of this once, and every screen only reads it: the dashboard shows where the days go, the turn page each step against its plan, resources who starts late or overruns, and Impact prices it in rent.

### 9. Proof it's right (2:19 to 2:42, about 23 s)

How do we know it's right? We planted the answers. A separate scorer reads the hidden planted delays the engine never sees. Component error is a third of a day, under our half-day target. Root step matches 85 percent, and the sum is exact every time. Primary cause is 83, two points short, and we say so.

### 10. How we used AI (2:42 to 3:00, about 18 s)

AI was with us throughout. We used it to challenge our spec, draft after draft, and recorded 47 decisions along the way. We built with Claude Code and our team's skills, checking every change in a browser. [Add one example of your own here.] One rule held: AI never calculates. Every number comes from the engine.

## Part 3: What we cut and what's next (1 minute)

### 11. What we cut (3:00 to 3:18, about 18 s)

We cut on purpose. The portfolio view, since the demo runs on one property. Machine-learning prediction, because the rule-based one already works. And what-if and live updates, parked until the core is proven.

### 12. What's next (3:18 to 4:00, about 42 s)

What's next starts with an AI assistant that explains any turn and answers questions, using only the engine's numbers. Then Yardi's notice date, to show risk before move-out, and follow-up work orders, to show quality escapes. Then auto-dispatch, and a Monday email digest of at-risk turns. TurnOps: every lost day of a turn, found and notified. Let me show you.

Total: 4:00. The script reads in about 3 minutes 40 seconds at a calm pace, leaving room for pauses.
