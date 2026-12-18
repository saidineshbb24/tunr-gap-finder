// The TurnOps story: a 4-minute pitch in the launch screen's style (Heatwave, glass cards, the same drift and pop motion).
// Click, → or Space moves on; ← goes back; Home restarts; F is full screen; N shows the speaker notes. /story?presenter opens
// a notes window that stays on the same card. Outside the app shell, like /welcome. All figures are synthetic demo data.
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { GlowBackdrop } from "@/components/loading/GlowBackdrop";
import Heatwave from "@/components/loading/Heatwave";
import { cx } from "@/components/ui/cx";
import { useTheme } from "@/hooks/useTheme";
import { CHANNEL, NotesPanel, PresenterView, type StoryMessage } from "./story/Presenter";
import { CHAPTERS, type Chapter, SCENES } from "./story/scenes";

// Same brand colours as the launch screen.
const HEAT_LIGHT = ["#DBEAFE", "#93C5FD", "#60A5FA", "#2563EB", "#1D4ED8"];
const HEAT_DARK = ["#1E1B4B", "#3B3F9A", "#5B6CF0", "#8B7CF6", "#C7D2FE"];

function ChapterBar({ index }: { index: number }) {
  const chapters = [1, 2, 3] as Chapter[];
  return (
    <div data-story-ignore className="pointer-events-none fixed inset-x-0 top-5 z-30 mx-auto flex w-[min(880px,calc(100%-48px))] items-center gap-4 rounded-2xl border border-white/80 bg-white/75 px-5 py-3 shadow-[0_16px_40px_-20px_#0f172966] backdrop-blur-xl dark:border-white/10 dark:bg-[#11131c]/75">
      {chapters.map((c) => {
        const ids = SCENES.map((s, i) => (s.chapter === c ? i : -1)).filter((i) => i >= 0);
        const done = ids.filter((i) => i <= index).length;
        const active = SCENES[index].chapter === c;
        return (
          <div key={c} className="flex flex-1 flex-col gap-1.5">
            <span className={cx("text-[12px] font-semibold transition-colors", active ? "text-primary" : "text-muted")}>
              {c} · {CHAPTERS[c]}
            </span>
            <span className="block h-1 overflow-hidden rounded-full bg-primary-300/25">
              <motion.span className="block h-full rounded-full bg-primary" animate={{ width: `${(done / ids.length) * 100}%` }} transition={{ duration: 0.5, ease: "easeOut" }} />
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Design width of every card. Each card is scaled up (or down) to fill the screen below the chapter bar. */
const STAGE_W = 1100;

/**
 * Scales a card to fit the screen: as large as the width and height allow (up to 1.7x), never cut off. The card's own
 * layout size is measured (a transform does not change it), so this works for every card's height.
 */
function FitStage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w || !h) return;
      const availW = window.innerWidth - 96;
      const availH = window.innerHeight - 190; // the chapter bar above, the counter and some air below
      setScale(Math.max(0.6, Math.min(1.7, availW / w, availH / h)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);
  return (
    <div ref={ref} className="flex shrink-0 justify-center" style={{ width: STAGE_W, transform: `scale(${scale})`, transformOrigin: "center" }}>
      {children}
    </div>
  );
}

function StoryStage() {
  const dark = useTheme().mode === "dark";
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [notes, setNotes] = useState(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const state = useRef({ index, startedAt });
  state.current = { index, startedAt };

  const go = useCallback((next: number, broadcast = true) => {
    const i = Math.max(0, Math.min(SCENES.length - 1, next));
    const started = state.current.startedAt ?? (i > 0 ? Date.now() : null);
    setIndex(i);
    setStartedAt(started);
    if (broadcast) channel.current?.postMessage({ type: "go", index: i, startedAt: started } satisfies StoryMessage);
  }, []);

  // Keep a presenter window on the same card, and follow it when it moves the story.
  useEffect(() => {
    const ch = new BroadcastChannel(CHANNEL);
    channel.current = ch;
    ch.onmessage = (e: MessageEvent<StoryMessage>) => {
      if (e.data.type === "hello") ch.postMessage({ type: "go", ...state.current } satisfies StoryMessage);
      else {
        setIndex(e.data.index);
        setStartedAt(e.data.startedAt);
      }
    };
    return () => ch.close();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (["ArrowRight", " ", "PageDown", "Enter"].includes(e.key)) {
        if (e.key === "Enter" && (e.target as HTMLElement).closest("button, a")) return; // Enter on a button presses it
        e.preventDefault();
        go(state.current.index + 1);
      } else if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        go(state.current.index - 1);
      } else if (e.key === "Home") go(0);
      else if (e.key.toLowerCase() === "n") setNotes((v) => !v);
      else if (e.key.toLowerCase() === "f") {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen?.().catch(() => undefined);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  // The live app starts at the launch page, as it does for anyone opening it fresh.
  const onOpenApp = () => navigate("/welcome");

  const scene = SCENES[index];
  return (
    <div
      className="relative isolate flex min-h-screen cursor-pointer select-none flex-col items-center justify-center overflow-hidden px-10 py-24"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("[data-story-ignore], button, a")) return;
        go(index + 1);
      }}
      role="region"
      aria-roledescription="presentation"
      aria-label={`TurnOps story, card ${index + 1} of ${SCENES.length}: ${scene.title}`}
    >
      <GlowBackdrop />
      {/* The Heatwave sends a light wave on every click, so each step of the story lands. */}
      <Heatwave
        aria-hidden
        className="pointer-events-none !absolute inset-0"
        colors={dark ? HEAT_DARK : HEAT_LIGHT}
        source="bottom"
        fill={dark ? 0.2 : 0.14}
        haze={dark ? 0.28 : 0.18}
        heat={dark ? 1.0 : 0.85}
        opacity={dark ? 0.85 : 0.6}
      />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_55%_at_50%_50%,#f8faffd9,#f8faff66_60%,transparent)] dark:bg-[radial-gradient(60%_55%_at_50%_50%,#0b0d14cc,#0b0d1466_60%,transparent)]" />

      <ChapterBar index={index} />

      <AnimatePresence mode="wait">
        <motion.div
          key={scene.id}
          className="relative z-10 flex w-full justify-center"
          initial={{ opacity: 0, y: 40, scale: 0.97, filter: "blur(10px)" }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -30, scale: 1.02, filter: "blur(10px)" }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <FitStage>{scene.render({ dark, onOpenApp })}</FitStage>
        </motion.div>
      </AnimatePresence>

      <div data-story-ignore className="pointer-events-none fixed bottom-6 right-8 z-30 text-[13px] font-medium tabular-nums text-muted">
        {index + 1} / {SCENES.length}
      </div>
      {notes && <NotesPanel index={index} startedAt={startedAt} />}
    </div>
  );
}

export default function Story() {
  const [params] = useSearchParams();
  // reducedMotion="user": movement turns into plain fades for people who ask for less motion.
  return <MotionConfig reducedMotion="user">{params.has("presenter") ? <PresenterView /> : <StoryStage />}</MotionConfig>;
}
