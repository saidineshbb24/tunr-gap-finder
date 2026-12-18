// The metric strip on the right of the welcome banner: the few numbers worth seeing first, one at a time, each with its own
// small chart. It moves on every 3.5 seconds. It pauses only while the pointer is over it, while keyboard focus is inside it,
// while the tab is hidden, or when the pause button is pressed (WCAG 2.2.2). A mouse click does not pause it. Under reduced
// motion it still changes, with a plain fade instead of a slide. The active dot fills over the 3.5 seconds, so it is clear
// that the strip is moving. Metrics whose data is missing are left out by the caller, never guessed. It sits in its own solid
// card inside the banner, with no glow of its own: the banner glows behind and around it, never over the figures.
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { cx } from "@/components/ui/cx";

export interface BannerMetric {
  key: string;
  label: string;
  value: string;
  detail: string;
  /** Small chart for the metric (MetricIcons.tsx, or the KPI Sparkline). Null when its series is too short. */
  icon: ReactNode;
  /** Where the metric opens: a link, or an action on this page (the dashboard's own table). */
  to?: { pathname: string; search: string };
  onClick?: () => void;
  action: string;
}

export const ROTATE_MS = 3500;

function Body({ m }: { m: BannerMetric }) {
  return (
    <span className="flex w-full items-center gap-6 md:justify-end">
      {m.icon && <span className="hidden shrink-0 opacity-90 lg:block">{m.icon}</span>}
      <span className="flex min-w-0 flex-col items-start gap-1 text-left md:items-end md:text-right">
        <span className="text-[13px] leading-snug text-muted">{m.label}</span>
        <span className="text-gradient text-[38px] font-semibold leading-none tracking-[-1.2px] tabular-nums">{m.value}</span>
        <span className="text-[13px] leading-snug text-ink-3">{m.detail}</span>
        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          {m.action}
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
            <path d="M7 17 17 7M8 7h9v9" />
          </svg>
        </span>
      </span>
    </span>
  );
}

export function BannerMetrics({ metrics }: { metrics: BannerMetric[] }) {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(() => typeof document !== "undefined" && document.hidden);
  const [picked, setPicked] = useState(false); // announce only changes the user asked for
  const count = metrics.length;
  const at = count ? Math.min(index, count - 1) : 0;
  const current = count ? metrics[at] : null;
  const running = !paused && !hovered && !keyboardFocus && !hidden && count > 1;

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // A fresh 3.5 s for every metric, and again whenever the strip starts running after a pause.
  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => {
      setPicked(false);
      setIndex((i) => (i + 1) % count);
    }, ROTATE_MS);
    return () => window.clearTimeout(id);
  }, [running, count, at]);

  if (!current) return null;
  const cls = "group flex w-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary-300";

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Key metrics"
      onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={(e) => setKeyboardFocus(e.target.matches(":focus-visible"))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setKeyboardFocus(false);
      }}
      className="relative flex w-full shrink-0 flex-col items-start justify-center rounded-[22px] border border-line-soft bg-surface px-6 py-5 shadow-[0_12px_30px_-16px_#0f172940] md:w-[420px] md:items-end lg:w-[500px] dark:border-white/10 dark:bg-[#1b1f47] dark:shadow-[0_12px_30px_-14px_#00000080]"
    >
      <div className="relative min-h-[124px] w-full" aria-live={picked ? "polite" : "off"} aria-atomic="true">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={current.key}
            role="group"
            aria-roledescription="slide"
            aria-label={`${at + 1} of ${count}: ${current.label}`}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
            transition={{ duration: reduce ? 0.15 : 0.3, ease: "easeOut" }}
            className="flex h-full items-center"
          >
            {current.to ? (
              <Link to={current.to} className={cls}>
                <Body m={current} />
              </Link>
            ) : (
              <button type="button" onClick={current.onClick} className={cx(cls, "cursor-pointer")}>
                <Body m={current} />
              </button>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      {count > 1 && (
        <div className="relative mt-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play the metrics" : "Pause the metrics"}
            aria-pressed={paused}
            className="mr-1 flex size-6 cursor-pointer items-center justify-center rounded-full text-primary outline-none hover:bg-primary-100/60 focus-visible:ring-2 focus-visible:ring-primary-300 dark:hover:bg-white/10"
          >
            {paused ? (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
              </svg>
            ) : (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            )}
          </button>
          <div role="group" aria-label="Choose a metric" className="flex items-center gap-1.5">
            {metrics.map((m, i) => {
              const on = i === at;
              return (
                <button
                  key={m.key}
                  type="button"
                  aria-label={`Show ${m.label}`}
                  aria-current={on ? "true" : undefined}
                  onClick={() => {
                    setPicked(true);
                    setIndex(i);
                  }}
                  className="flex h-5 cursor-pointer items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
                >
                  {on ? (
                    // The active dot fills over the 3.5 s while the strip is running.
                    <span className="relative block h-1.5 w-7 overflow-hidden rounded-full bg-primary-300/40">
                      <span
                        key={`${m.key}-${running}`}
                        className="absolute inset-y-0 left-0 block rounded-full bg-primary"
                        style={running ? { animation: `banner-progress ${ROTATE_MS}ms linear forwards` } : { width: "100%" }}
                      />
                    </span>
                  ) : (
                    <span className="block h-1.5 w-1.5 rounded-full bg-primary-300/60 transition-colors hover:bg-primary-300" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
