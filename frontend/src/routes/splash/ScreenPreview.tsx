import { type CSSProperties, useState } from "react";
import { cx } from "@/components/ui/cx";

export interface PreviewMetric {
  label: string;
  value: string;
  /** Dot colour, a CSS colour or variable. Defaults to the primary colour. */
  tone?: string;
}

/** Where a popup can sit: always fully outside the card, so it never covers the screen inside it. */
type Slot = "top-start" | "top-end" | "bottom-start" | "bottom-end" | "inner";

const GAP = 14; // px between the card edge and a popup

const SLOT_STYLE: Record<Slot, (side: "left" | "right") => CSSProperties> = {
  "top-start": () => ({ bottom: `calc(100% + ${GAP}px)`, left: 20 }),
  "top-end": () => ({ bottom: `calc(100% + ${GAP}px)`, right: 20 }),
  "bottom-start": () => ({ top: `calc(100% + ${GAP}px)`, left: 20 }),
  "bottom-end": () => ({ top: `calc(100% + ${GAP}px)`, right: 20 }),
  // Beside the card, on the headline's side (never toward the screen edge).
  inner: (side) => (side === "left" ? { left: `calc(100% + ${GAP}px)`, top: "38%" } : { right: `calc(100% + ${GAP}px)`, top: "38%" }),
};

/** Which way the popup's tail points (toward the card) and where it starts growing from. */
const TAIL: Record<Slot, (side: "left" | "right") => { tail: string; origin: string; from: string }> = {
  "top-start": () => ({ tail: "left-6 -bottom-1.5 border-b border-r", origin: "origin-bottom-left", from: "translate-y-3" }),
  "top-end": () => ({ tail: "right-6 -bottom-1.5 border-b border-r", origin: "origin-bottom-right", from: "translate-y-3" }),
  "bottom-start": () => ({ tail: "left-6 -top-1.5 border-l border-t", origin: "origin-top-left", from: "-translate-y-3" }),
  "bottom-end": () => ({ tail: "right-6 -top-1.5 border-l border-t", origin: "origin-top-right", from: "-translate-y-3" }),
  inner: (side) =>
    side === "left"
      ? { tail: "-left-1.5 top-1/2 -translate-y-1/2 border-b border-l", origin: "origin-left", from: "-translate-x-3" }
      : { tail: "-right-1.5 top-1/2 -translate-y-1/2 border-r border-t", origin: "origin-right", from: "translate-x-3" },
};

/** A fresh random set of distinct slots, one per metric. */
function pickSlots(n: number): Slot[] {
  const all: Slot[] = ["top-start", "top-end", "bottom-start", "bottom-end", "inner"];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, n);
}

/**
 * A tilted glass frame around a crop of a real screen, floating around the launch-screen hero. Decorative only: the crops
 * are synthetic demo data, taken from the running app in both themes at 2x (re-take them when those screens change).
 * The frame drifts slowly; reduced motion keeps it still. On hover it grows a little and straightens, and sample metrics
 * pop out as message bubbles at random spots outside the card (a new set on every hover), each tail pointing back at it.
 * Not focusable and hidden from screen readers, so it never gets in the way.
 */
export function ScreenPreview({
  label,
  light,
  dark,
  isDark,
  width,
  rotate,
  delay = 0,
  metrics = [],
  side,
  className,
}: {
  label: string;
  light: string;
  dark: string;
  isDark: boolean;
  /** Frame width in px; the height follows the crop. */
  width: number;
  rotate: number;
  /** Drift phase in seconds, so the four frames never move together. */
  delay?: number;
  /** Sample figures shown on hover. */
  metrics?: PreviewMetric[];
  /** Which side of the headline the frame sits on; side popups only open toward the headline. */
  side: "left" | "right";
  className: string;
}) {
  const [slots, setSlots] = useState<Slot[]>(() => pickSlots(metrics.length));

  return (
    <div
      className={cx("group pointer-events-auto absolute hover:z-10", className)}
      style={{ width }}
      onPointerEnter={() => setSlots(pickSlots(metrics.length))}
    >
      <div className="animate-[preview-drift_9s_ease-in-out_infinite] group-hover:[animation-play-state:paused] motion-reduce:animate-none" style={{ animationDelay: `${-delay}s` }}>
        <div
          className="relative rounded-[22px] border border-white/90 bg-white/60 p-2 shadow-[0_28px_60px_-18px_#0f172940] backdrop-blur-[12px] transition-[transform,box-shadow] duration-300 ease-out [transform:rotate(var(--tilt))] group-hover:[transform:rotate(0deg)_scale(1.06)] group-hover:shadow-[0_36px_80px_-20px_#2563eb59] motion-reduce:transition-none dark:border-white/10 dark:bg-[#161924]/70 dark:shadow-[0_28px_60px_-18px_#000000a0] dark:group-hover:shadow-[0_36px_80px_-20px_#5b6cf080]"
          style={{ "--tilt": `${rotate}deg` } as CSSProperties}
        >
          <span className="mb-2 ml-1 mt-0.5 inline-flex items-center gap-1.5 rounded-full bg-primary-100 px-2.5 py-0.5 text-[11px] font-semibold text-primary dark:bg-primary/20 dark:text-primary-300">
            <span className="size-1.5 rounded-full bg-primary" />
            {label}
          </span>
          <img src={isDark ? dark : light} alt="" draggable={false} className="block w-full rounded-[14px] select-none" />
          {metrics.map((m, i) => {
            const slot = slots[i] ?? "inner";
            const t = TAIL[slot](side);
            return (
              <span
                key={m.label}
                className={cx(
                  "pointer-events-none absolute inline-flex scale-75 items-center gap-2.5 whitespace-nowrap rounded-2xl border border-white/80 bg-white/95 py-2 pl-3 pr-4 opacity-0 shadow-[0_18px_40px_-12px_#0f172980] backdrop-blur-md transition-[opacity,translate,scale] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:translate-x-0 group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100 motion-reduce:transition-none dark:border-white/10 dark:bg-[#1b1f2e]/95 dark:shadow-[0_18px_40px_-12px_#000000b0]",
                  t.origin,
                  t.from,
                )}
                style={{ ...SLOT_STYLE[slot](side), transitionDelay: `${120 + i * 120}ms` }}
              >
                {/* The tail points back at the card the figure came from. */}
                <span aria-hidden className={cx("absolute size-3 rotate-45 border-white/80 bg-white/95 dark:border-white/10 dark:bg-[#1b1f2e]", t.tail)} />
                <span className="relative size-2.5 shrink-0 rounded-full" style={{ background: m.tone ?? "var(--color-primary)" }} />
                <span className="relative text-[15px] font-semibold tabular-nums text-ink">{m.value}</span>
                <span className="relative text-[12px] text-muted">{m.label}</span>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
