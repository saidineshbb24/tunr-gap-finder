// The story behind TurnOps, as 12 cards in three chapters: problem and user (1 min), how we built it (2 min), what we cut and
// what's next (1 min). Each card carries its target time and speaker notes. Every figure comes from the TRD, the decision log
// or the accuracy scorer; the data behind them is synthetic, seeded and calibrated to HMC's COM and Occupancy KPI reports.
import { motion, type Variants } from "motion/react";
import type { ReactNode } from "react";
import dashboardDark from "@/assets/splash/dashboard-dark.png";
import dashboardLight from "@/assets/splash/dashboard-light.png";
import impactDark from "@/assets/splash/impact-dark.png";
import impactLight from "@/assets/splash/impact-light.png";
import resourcesDark from "@/assets/splash/resources-dark.png";
import resourcesLight from "@/assets/splash/resources-light.png";
import turnDark from "@/assets/splash/turn-dark.png";
import turnLight from "@/assets/splash/turn-light.png";
import turnopsTile from "@/assets/brand/turnops-tile.png";
import { cx } from "@/components/ui/cx";
import { useCountUp } from "@/hooks/useCountUp";
import { componentColor } from "@/theme/tokens";
import { ScreenPreview } from "../splash/ScreenPreview";

export type Chapter = 1 | 2 | 3;
export const CHAPTERS: Record<Chapter, string> = { 1: "Problem and user", 2: "How we built it", 3: "Cut and next" };

export interface SceneContext {
  dark: boolean;
  onOpenApp: () => void;
}

export interface Scene {
  id: string;
  chapter: Chapter;
  title: string;
  /** Target speaking time, in seconds. The 12 add up to 240. */
  seconds: number;
  notes: string;
  render: (ctx: SceneContext) => ReactNode;
}

// ---------------------------------------------------------------- shared pieces
/** Children arrive one after another; motion turns the movement off for reduced motion (MotionConfig in Story.tsx). */
export const stagger: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.12, delayChildren: 0.15 } } };
export const rise: Variants = {
  hidden: { opacity: 0, y: 22, filter: "blur(6px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } },
};

function Glass({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <motion.div
      variants={rise}
      className={cx(
        "rounded-[26px] border border-white/90 bg-white/70 p-6 shadow-[0_28px_60px_-22px_#0f172940] backdrop-blur-[14px] dark:border-white/10 dark:bg-[#161924]/75 dark:shadow-[0_28px_60px_-22px_#000000b0]",
        className,
      )}
    >
      {children}
    </motion.div>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <motion.span variants={rise} className="inline-flex items-center gap-2 rounded-full bg-primary-100 px-3.5 py-1 text-[13px] font-semibold text-primary dark:bg-primary/20 dark:text-primary-300">
      <span className="size-1.5 rounded-full bg-primary" />
      {children}
    </motion.span>
  );
}

function Headline({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.h2 variants={rise} className={cx("text-balance text-[52px] font-semibold leading-[1.08] tracking-[-1.6px] text-ink", className)}>
      {children}
    </motion.h2>
  );
}

function Lead({ children }: { children: ReactNode }) {
  return (
    <motion.p variants={rise} className="max-w-[760px] text-balance text-[20px] leading-[1.45] text-ink-3">
      {children}
    </motion.p>
  );
}

function Frame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className={cx("relative flex w-full max-w-[1180px] flex-col items-center gap-6 text-center", className)}>
      {children}
    </motion.div>
  );
}

function CountStat({ value, decimals = 0, prefix = "", suffix = "", label, sub }: { value: number; decimals?: number; prefix?: string; suffix?: string; label: string; sub: string }) {
  const shown = useCountUp(value, decimals);
  const text = (shown ?? value).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return (
    <Glass className="flex min-w-0 flex-1 flex-col items-start gap-2 text-left">
      <span className="text-[14px] font-medium text-muted">{label}</span>
      <span className="text-gradient text-[46px] font-semibold leading-none tracking-[-1.4px] tabular-nums">
        {prefix}
        {text}
        {suffix}
      </span>
      <span className="text-[14px] leading-snug text-ink-3">{sub}</span>
    </Glass>
  );
}

const Check = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

// ---------------------------------------------------------------- the cards
const STEPS = ["Inspection", "Grounds", "Re-Key", "Flooring", "Cleaning", "Final QA"];

export const SCENES: Scene[] = [
  // ------------------------------------------------------------ chapter 1: problem and user
  {
    id: "title",
    chapter: 1,
    title: "TurnOps",
    seconds: 12,
    notes:
      "Every time a family moves out, the home is turned: inspected, repaired, painted, cleaned and checked. Every day that takes is rent we never get back. This is TurnOps.",
    render: () => (
      <Frame>
        <motion.img variants={rise} src={turnopsTile} alt="TurnOps logo" width={132} height={132} className="size-[132px] shadow-[0_22px_48px_-12px_#2663eb80]" />
        <Headline className="text-[68px] tracking-[-2.2px]">
          Every lost day of a turn,
          <br />
          <span className="text-gradient">found and notified.</span>
        </Headline>
        <motion.p variants={rise} className="text-[15px] text-muted">
          Hunt · Operations · Hackathon 2026
        </motion.p>
        <motion.span variants={rise} className="mt-6 inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-4 py-1.5 text-[12px] text-muted backdrop-blur">
          Synthetic data, seeded and calibrated to HMC's COM and Occupancy KPI reports · click to begin
        </motion.span>
      </Frame>
    ),
  },
  {
    id: "user",
    chapter: 1,
    title: "Who has the problem",
    seconds: 15,
    notes:
      "Managers live with this every day. They assign every step and chase late starts and slow work. They compare neighborhoods, decide where crews go, and answer for move-in dates, vacancy and lost rent. They see each step; nobody sees the whole turn.",
    render: () => (
      <Frame>
        <Eyebrow>The people</Eyebrow>
        <Headline>Managers chase every turn</Headline>
        <Glass className="mt-4 flex w-full max-w-[860px] flex-col items-start gap-5 text-left">
          <div className="flex items-center gap-4">
            <span className="flex size-14 items-center justify-center rounded-full bg-primary-gradient text-white shadow-primary">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <circle cx="9" cy="8" r="3.2" />
                <path d="M3.5 19c.6-3.2 3-5 5.5-5s4.9 1.8 5.5 5" />
                <circle cx="17" cy="9" r="2.4" />
                <path d="M15.5 14.3c2.4-.4 4.5 1.1 5 4.2" />
              </svg>
            </span>
            <span className="flex flex-col">
              <span className="text-[24px] font-semibold text-ink">Managers</span>
              <span className="text-[14px] text-muted">Property, maintenance and regional</span>
            </span>
          </div>
          <ul className="grid w-full grid-cols-2 gap-x-8 gap-y-3">
            {[
              "Assign every step to a technician or vendor",
              "Compare neighborhoods and properties",
              "Chase late starts and slow work",
              "Decide where crews and vendors go",
              "Answer for each home's move-in date",
              "Answer for vacancy and lost rent",
            ].map((d) => (
              <li key={d} className="flex items-center gap-2.5 text-[17px] text-ink-2">
                <span className="size-2 shrink-0 rounded-full bg-primary" />
                {d}
              </li>
            ))}
          </ul>
        </Glass>
      </Frame>
    ),
  },
  {
    id: "problem",
    chapter: 1,
    title: "The problem",
    seconds: 15,
    notes:
      "That's the problem. A turn is six steps, each assigned and tracked on its own. The days lost between them, waiting to assign, waiting to start, running over, belong to nobody until the home is already late.",
    render: () => (
      <Frame>
        <Eyebrow>The problem</Eyebrow>
        <Headline>
          The days are lost <span className="text-gradient">between</span> the steps
        </Headline>
        <motion.div variants={stagger} className="mt-6 flex w-full items-center justify-center">
          {STEPS.map((s, i) => (
            <motion.div key={s} variants={rise} className="flex items-center">
              <span className="rounded-2xl border border-white/90 bg-white/80 px-5 py-4 text-[17px] font-semibold text-ink shadow-[0_16px_34px_-16px_#0f172950] backdrop-blur dark:border-white/10 dark:bg-[#161924]/80">{s}</span>
              {i < STEPS.length - 1 && (
                <motion.span
                  className="mx-2 flex h-11 w-16 items-center justify-center rounded-full text-[13px] font-semibold"
                  style={{ color: componentColor.late_start }}
                  initial={{ opacity: 0, scale: 0.4 }}
                  animate={{ opacity: [0, 1, 0.75, 1], scale: [0.4, 1.12, 1] }}
                  transition={{ delay: 1.1 + i * 0.18, duration: 0.7 }}
                >
                  <span className="rounded-full bg-[color-mix(in_oklab,var(--color-amber)_18%,transparent)] px-2.5 py-1 shadow-[0_0_24px_4px_color-mix(in_oklab,var(--color-amber)_35%,transparent)]">+? d</span>
                </motion.span>
              )}
            </motion.div>
          ))}
        </motion.div>
        <Lead>Each step is assigned and tracked on its own, so the days lost between steps stay invisible until the home is already late.</Lead>
      </Frame>
    ),
  },
  {
    id: "matters",
    chapter: 1,
    title: "Why it matters",
    seconds: 18,
    notes:
      "And it's expensive. Make-ready takes about 17 days, yet homes sit vacant 33 to 39. Buckley turns about 142 homes a year, so one day saved per turn is worth about 8,500 dollars a year there. Now imagine, across the whole portfolio, how much is being lost.",
    render: () => (
      <Frame>
        <Eyebrow>Why it matters</Eyebrow>
        <Headline>Every day per turn adds up</Headline>
        <motion.div variants={stagger} className="mt-4 flex w-full gap-5">
          <CountStat value={17} label="Make-ready" suffix=" days" sub="but homes sit vacant 33 to 39 days" />
          <CountStat value={142} label="Turns a year" sub="at Buckley alone" />
          <CountStat value={8520} prefix="$" label="One day saved per turn" sub="a year at Buckley, at $60 a day" />
          {/* Left as a question on purpose: the speaker asks the room to picture the whole portfolio. */}
          <Glass className="flex min-w-0 flex-1 flex-col items-start gap-2 text-left">
            <span className="text-[14px] font-medium text-muted">Across the portfolio</span>
            <motion.span
              className="text-gradient text-[46px] font-semibold leading-none tracking-[-1.4px]"
              animate={{ opacity: [0.55, 1, 0.55] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
            >
              $ ?
            </motion.span>
            <span className="text-[14px] leading-snug text-ink-3">every property, every turn, every year</span>
          </Glass>
        </motion.div>
        <motion.p variants={rise} className="text-[13px] text-muted">
          Volumes and cycle times from HMC's COM and Occupancy KPI reports; rent per vacant day is the One Pager's $60 assumption.
        </motion.p>
      </Frame>
    ),
  },

  // ------------------------------------------------------------ chapter 2: how we built it
  {
    id: "data",
    chapter: 2,
    title: "The data, honestly",
    seconds: 20,
    notes:
      "How we built it, starting with the data, honestly: it's synthetic. A seeded generator writes csp-be-shaped tables, 424 turns at Buckley over three years, calibrated to HMC's COM and Occupancy KPI reports. We planted known delays in it on purpose, so we can prove the app finds every one.",
    render: () => (
      <Frame>
        <Eyebrow>The data, honestly</Eyebrow>
        <Headline>Synthetic, but shaped like the real thing</Headline>
        <div className="mt-2 grid w-full grid-cols-3 gap-5 text-left">
          <Glass className="flex flex-col gap-3">
            <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-primary">Generated</span>
            <span className="text-[26px] font-semibold leading-tight text-ink">csp-be-shaped tables</span>
            <span className="text-[16px] leading-snug text-ink-3">Seed 42 · 36 months · Buckley · 424 turns, with work orders, appointments, offers, holidays and hours.</span>
          </Glass>
          <Glass className="flex flex-col gap-3">
            <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-primary">Calibrated</span>
            <span className="text-[26px] font-semibold leading-tight text-ink">HMC COM and Occupancy KPIs</span>
            <span className="text-[16px] leading-snug text-ink-3">Per-property volumes, cycle times and seasonality from the KPI reports, Sep 2025 to Nov 2026.</span>
          </Glass>
          <Glass className="flex flex-col gap-3">
            <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-primary">Planted</span>
            <span className="text-[26px] font-semibold leading-tight text-ink">Delays to find</span>
            <span className="text-[16px] leading-snug text-ink-3">Known delays are planted on purpose, so we can check that the app finds every one.</span>
          </Glass>
        </div>
        <motion.span variants={rise} className="inline-flex items-center gap-2 rounded-full bg-ok-bg px-4 py-1.5 text-[14px] font-semibold text-ok">
          <Check /> Synthetic data · no resident data · nothing copied from production
        </motion.span>
      </Frame>
    ),
  },
  {
    id: "breakdown",
    chapter: 2,
    title: "Decision: a breakdown that adds up",
    seconds: 22,
    notes:
      "Our biggest decision: one breakdown that adds up exactly. Every late day splits into late assignment, late start, overrun, or days carried over from an earlier step, traced to its root. Here, five days late: half a day to assign the inspection, a day and a half to start it, three days of flooring overrun.",
    render: () => {
      const parts = [
        { label: "Late assignment", days: 0.5, color: componentColor.late_assignment, step: "Inspection" },
        { label: "Late start", days: 1.5, color: componentColor.late_start, step: "Inspection" },
        { label: "Overrun", days: 3.0, color: componentColor.overrun, step: "Flooring · Summit Floors" },
      ];
      return (
        <Frame>
          <Eyebrow>Key decision</Eyebrow>
          <Headline>Every late day, split into parts that add up</Headline>
          <Glass className="mt-2 flex w-full flex-col gap-6 text-left">
            <div className="flex items-baseline justify-between">
              <span className="text-[18px] font-semibold text-ink">A Lakeside turn, planned Fri 11 Dec, predicted Fri 18 Dec</span>
              <span className="text-[15px] text-muted">Worked example</span>
            </div>
            <div className="flex h-14 w-full gap-1.5 overflow-hidden rounded-2xl">
              {parts.map((p, i) => (
                <motion.div
                  key={p.label}
                  className="flex h-full items-center justify-center text-[15px] font-semibold text-white"
                  style={{ background: p.color, flexBasis: `${(p.days / 5) * 100}%`, transformOrigin: "left" }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ delay: 0.7 + i * 0.45, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                >
                  {p.days.toFixed(1)} d
                </motion.div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-4">
              {parts.map((p) => (
                <div key={p.label} className="flex items-start gap-3">
                  <span className="mt-1.5 size-3 shrink-0 rounded-full" style={{ background: p.color }} />
                  <span className="flex flex-col">
                    <span className="text-[17px] font-semibold text-ink">{p.label}</span>
                    <span className="text-[14px] text-muted">{p.step}</span>
                  </span>
                </div>
              ))}
            </div>
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.3, duration: 0.5 }} className="flex items-center justify-between border-t border-line pt-4">
              <span className="text-[16px] text-ink-3">Carried-over days are traced to their root step; recovered days show as negative.</span>
              <span className="text-[24px] font-semibold text-ink">= 5.0 working days late, exactly</span>
            </motion.div>
          </Glass>
        </Frame>
      );
    },
  },
  {
    id: "fair",
    chapter: 2,
    title: "Decision: judge fairly",
    seconds: 20,
    notes:
      "We also made it fair. Time runs on each property's working hours and holidays. Typical step times alone made 77 percent of turns late, so each plan carries an allowance, and the true late share is 34 percent. And rent counts calendar days, at each unit's own rent.",
    render: () => (
      <Frame>
        <Eyebrow>Key decisions</Eyebrow>
        <Headline>Fair to the people being measured</Headline>
        <div className="mt-2 grid w-full grid-cols-4 gap-4 text-left">
          {[
            { big: "Working days", head: "Real calendars", sub: "Each property's hours and holidays; a weekend never counts as a late start." },
            { big: "77% → 34%", head: "A plan allowance", sub: "Typical step times alone made 77% of turns late by design." },
            { big: "> 2 hours", head: "Causes named fairly", sub: "No resource is blamed for a few minutes of noise." },
            { big: "Calendar days", head: "Rent per unit", sub: "Rent is paid every day, at each unit's own rent." },
          ].map((d) => (
            <Glass key={d.head} className="flex flex-col gap-3 p-5">
              <span className="text-gradient text-[28px] font-semibold leading-tight tracking-[-0.8px]">{d.big}</span>
              <span className="text-[17px] font-semibold text-ink">{d.head}</span>
              <span className="text-[14px] leading-snug text-ink-3">{d.sub}</span>
            </Glass>
          ))}
        </div>
        <motion.p variants={rise} className="text-[14px] text-muted">
          47 decisions, each recorded with its reason in the decision log.
        </motion.p>
      </Frame>
    ),
  },
  {
    id: "product",
    chapter: 2,
    title: "The product",
    seconds: 17,
    notes:
      "One engine derives all of this once, and every screen only reads it: the dashboard shows where the days go, the turn page each step against its plan, resources who starts late or overruns, and Impact prices it in rent.",
    render: ({ dark }) => (
      <div className="relative h-[640px] w-full max-w-[1320px]">
        <motion.div variants={stagger} initial="hidden" animate="show" className="absolute inset-x-0 top-[34%] z-10 mx-auto flex max-w-[460px] flex-col items-center gap-4 text-center">
          <Eyebrow>The product</Eyebrow>
          <Headline className="text-[44px]">One engine. Every screen reads it.</Headline>
        </motion.div>
        {[
          { label: "Dashboard", light: dashboardLight, dark: dashboardDark, width: 250, rotate: -3, side: "left" as const, cls: "left-[2%] top-[4%]", metrics: [{ value: "280 d", label: "own days lost" }] },
          { label: "Turn page", light: turnLight, dark: turnDark, width: 440, rotate: 3, side: "right" as const, cls: "right-[1%] top-[0%]", metrics: [{ value: "+25.9 d", label: "predicted slip" }] },
          { label: "Resources", light: resourcesLight, dark: resourcesDark, width: 430, rotate: 2, side: "left" as const, cls: "left-[1%] bottom-[0%]", metrics: [{ value: "1.9 d", label: "lost per job" }] },
          { label: "Impact", light: impactLight, dark: impactDark, width: 410, rotate: -2, side: "right" as const, cls: "right-[3%] bottom-[8%]", metrics: [{ value: "$7,120", label: "rent lost" }] },
        ].map((p, i) => (
          <motion.div
            key={p.label}
            className="absolute inset-0"
            initial={{ opacity: 0, scale: 0.92, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ delay: 0.3 + i * 0.22, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <ScreenPreview label={p.label} light={p.light} dark={p.dark} isDark={dark} width={p.width} rotate={p.rotate} delay={i * 2} side={p.side} metrics={p.metrics} className={p.cls} />
          </motion.div>
        ))}
      </div>
    ),
  },
  {
    id: "proof",
    chapter: 2,
    title: "Proof it's right",
    seconds: 23,
    notes:
      "How do we know it's right? We planted the answers. A separate scorer reads the hidden planted delays the engine never sees. Component error is a third of a day, under our half-day target. Root step matches 85 percent, and the sum is exact every time. Primary cause is 83, two points short, and we say so.",
    render: () => {
      const rows = [
        { m: "Component error, derived vs planted", r: "0.34 days", t: "0.5 or less", ok: true },
        { m: "Root step match", r: "85%", t: "85% or more", ok: true },
        { m: "Breakdown sum check", r: "100%", t: "100%", ok: true },
        { m: "Primary cause match", r: "83%", t: "85% or more", ok: false },
        { m: "Planned-date backtest, median error", r: "3.89 days", t: "4 is the honest floor", ok: true },
      ];
      return (
        <Frame>
          <Eyebrow>Proof</Eyebrow>
          <Headline>We planted the answers, then checked</Headline>
          <Glass className="mt-2 w-full max-w-[920px] p-3 text-left">
            {rows.map((row, i) => (
              <motion.div
                key={row.m}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.5 + i * 0.18, duration: 0.45 }}
                className="grid grid-cols-[1fr_170px_210px_44px] items-center gap-4 rounded-2xl px-4 py-3.5 not-last:border-b not-last:border-line-soft"
              >
                <span className="text-[18px] text-ink-2">{row.m}</span>
                <span className="text-right text-[24px] font-semibold tabular-nums text-ink">{row.r}</span>
                <span className="text-right text-[14px] text-muted">target {row.t}</span>
                <span className={cx("flex size-8 items-center justify-center rounded-full", row.ok ? "bg-ok-bg text-ok" : "bg-risk-bg text-risk")}>
                  {row.ok ? <Check /> : <span className="text-[16px] font-bold" aria-label="2 points under target">!</span>}
                </span>
              </motion.div>
            ))}
          </Glass>
          <motion.p variants={rise} className="text-[14px] text-muted">
            The scorer is the only code that may read the planted answers; the engine never sees them.
          </motion.p>
        </Frame>
      );
    },
  },
  {
    id: "ai",
    chapter: 2,
    title: "How we used AI",
    seconds: 18,
    notes:
      "AI was with us throughout. We used it to challenge our spec, draft after draft, and recorded 47 decisions along the way. We built with Claude Code and our team's skills, checking every change in a browser. [Add one example of your own here.] One rule held: AI never calculates. Every number comes from the engine.",
    render: () => (
      <Frame>
        <Eyebrow>How we used AI</Eyebrow>
        <Headline>AI wrote with us, never for the numbers</Headline>
        <div className="mt-2 grid w-full grid-cols-3 gap-5 text-left">
          {[
            { n: "01", head: "Plan with it", sub: "Our spec was challenged draft after draft until it held; every choice became one of 47 recorded decisions." },
            { n: "02", head: "Build with it", sub: "Claude Code with the team's skills: test-first engine, code review, design, and every change checked in a real browser." },
            { n: "03", head: "Never let it calculate", sub: "Every number on screen comes from the engine's rules, so each one can be traced and tested." },
          ].map((c) => (
            <Glass key={c.n} className="flex flex-col gap-3">
              <span className="text-gradient text-[40px] font-semibold leading-none">{c.n}</span>
              <span className="text-[22px] font-semibold text-ink">{c.head}</span>
              <span className="text-[16px] leading-snug text-ink-3">{c.sub}</span>
            </Glass>
          ))}
        </div>
      </Frame>
    ),
  },

  // ------------------------------------------------------------ chapter 3: cut and next
  {
    id: "cut",
    chapter: 3,
    title: "What we cut",
    seconds: 18,
    notes:
      "We cut on purpose. The portfolio view, since the demo runs on one property. Machine-learning prediction, because the rule-based one already works. And what-if and live updates, parked until the core is proven.",
    render: () => (
      <Frame>
        <Eyebrow>What we cut</Eyebrow>
        <Headline>We cut on purpose, to keep the core true</Headline>
        <div className="mt-2 grid w-full grid-cols-3 gap-4 text-left">
          {[
            { head: "Portfolio view", why: "The demo runs on one property, Buckley" },
            { head: "ML prediction", why: "The rule-based prediction carries the demo" },
            { head: "What-if and live updates", why: "Parked until the core is proven" },
          ].map((c, i) => (
            <Glass key={c.head} className="flex flex-col gap-2 p-5">
              <motion.span
                className="w-fit text-[20px] font-semibold text-ink line-through decoration-2"
                initial={{ opacity: 1, textDecorationColor: "rgba(100,116,139,0)" }}
                animate={{ opacity: 0.55, textDecorationColor: "rgba(100,116,139,1)" }}
                transition={{ delay: 1.2 + i * 0.25, duration: 0.45 }}
              >
                {c.head}
              </motion.span>
              <span className="text-[15px] leading-snug text-ink-3">{c.why}</span>
            </Glass>
          ))}
        </div>
      </Frame>
    ),
  },
  {
    id: "next",
    chapter: 3,
    title: "What's next",
    seconds: 42,
    notes:
      "What's next starts with an AI assistant that explains any turn and answers questions, using only the engine's numbers. Then Yardi's notice date, to show risk before move-out, and follow-up work orders, to show quality escapes. Then auto-dispatch, and a Monday email digest of at-risk turns. TurnOps: every lost day of a turn, found and notified. Let me show you.",
    render: ({ onOpenApp }) => (
      <Frame>
        <Eyebrow>What's next</Eyebrow>
        <Headline>The next days we can win back</Headline>
        <div className="mt-2 grid w-full grid-cols-3 gap-4 text-left">
          {[
            { head: "AI assistant", src: "Explains any turn and answers questions, using only the engine's numbers", wide: true },
            { head: "Risk before move-out", src: "Yardi notice date" },
            { head: "Quality escapes", src: "Work orders after move-in" },
            { head: "Auto-dispatch", src: "Breakdown, capacity and skills together" },
            { head: "Monday digest", src: "Email summary of at-risk turns" },
          ].map((v: { head: string; src: string; wide?: boolean }) => (
            <Glass key={v.head} className={cx("flex items-center gap-4 p-5", v.wide && "col-span-2")}>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary dark:bg-primary/20 dark:text-primary-300">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </span>
              <span className="flex flex-col">
                <span className="text-[18px] font-semibold text-ink">{v.head}</span>
                <span className="text-[14px] text-muted">{v.src}</span>
              </span>
            </Glass>
          ))}
        </div>
        <motion.div variants={rise} className="mt-4 flex flex-col items-center gap-5">
          <span className="text-[30px] font-semibold tracking-[-0.8px] text-ink">
            Every lost day of a turn, <span className="text-gradient">found and notified.</span>
          </span>
          <button
            type="button"
            data-story-ignore
            onClick={onOpenApp}
            className="rounded-full bg-primary-gradient px-7 py-3 text-[16px] font-semibold text-white shadow-[0_18px_40px_-6px_rgba(15,23,42,0.6)] transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary-300 dark:shadow-[0_0_24px_2px_rgba(255,255,255,0.16)]"
          >
            Open the live app
          </button>
        </motion.div>
      </Frame>
    ),
  },
];

export const TOTAL_SECONDS = SCENES.reduce((s, x) => s + x.seconds, 0);
