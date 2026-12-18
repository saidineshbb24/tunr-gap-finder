// Speaker notes for the story: a panel on the main screen (press N) and a presenter window (/story?presenter) that follows the
// main window through a BroadcastChannel. Either window can move the story; both stay on the same card.
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/cx";
import { CHAPTERS, SCENES, TOTAL_SECONDS } from "./scenes";

export const CHANNEL = "turnops-story";
export type StoryMessage = { type: "go"; index: number; startedAt: number | null } | { type: "hello" };

const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;

/** Seconds since the talk started, ticking once a second; null before the first click. */
export function useElapsed(startedAt: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt == null) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);
  return startedAt == null ? null : (now - startedAt) / 1000;
}

/** Where the talk should be by the start of this card, from the cards' target times. */
const targetAt = (index: number) => SCENES.slice(0, index).reduce((s, x) => s + x.seconds, 0);

function Clock({ index, startedAt }: { index: number; startedAt: number | null }) {
  const elapsed = useElapsed(startedAt);
  const target = targetAt(index);
  const behind = elapsed != null && elapsed > target + SCENES[index].seconds;
  return (
    <span className="flex items-baseline gap-2 tabular-nums">
      <span className={cx("text-[22px] font-semibold", behind ? "text-risk" : "text-ink")}>{elapsed == null ? "0:00" : mmss(elapsed)}</span>
      <span className="text-[13px] text-muted">
        of {mmss(TOTAL_SECONDS)} · this card {mmss(target)} to {mmss(target + SCENES[index].seconds)}
      </span>
    </span>
  );
}

/** The bottom panel on the main screen. */
export function NotesPanel({ index, startedAt }: { index: number; startedAt: number | null }) {
  const scene = SCENES[index];
  return (
    <div data-story-ignore className="fixed inset-x-6 bottom-6 z-40 rounded-[22px] border border-line bg-surface/95 p-5 shadow-[0_24px_60px_-20px_#0f172980] backdrop-blur-xl">
      <div className="mb-2 flex items-center justify-between gap-4">
        <span className="text-[13px] font-semibold text-primary">
          {index + 1} / {SCENES.length} · {CHAPTERS[scene.chapter]} · {scene.title} · about {scene.seconds} s
        </span>
        <Clock index={index} startedAt={startedAt} />
      </div>
      <p className="text-[17px] leading-relaxed text-ink-2">{scene.notes}</p>
      <p className="mt-2 text-[12px] text-subtle">N hides the notes · ← → or Space move · Home restarts · F full screen · /story?presenter opens a notes window</p>
    </div>
  );
}

/** The presenter window: this card's notes, the next card, and the clock. Arrow keys here move the main screen too. */
export function PresenterView() {
  const [index, setIndex] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    const ch = new BroadcastChannel(CHANNEL);
    channel.current = ch;
    ch.onmessage = (e: MessageEvent<StoryMessage>) => {
      if (e.data.type === "go") {
        setIndex(e.data.index);
        setStartedAt(e.data.startedAt);
      }
    };
    ch.postMessage({ type: "hello" } satisfies StoryMessage);
    return () => ch.close();
  }, []);

  useEffect(() => {
    const go = (next: number) => {
      const i = Math.max(0, Math.min(SCENES.length - 1, next));
      const started = startedAt ?? (i > 0 ? Date.now() : null);
      setIndex(i);
      setStartedAt(started);
      channel.current?.postMessage({ type: "go", index: i, startedAt: started } satisfies StoryMessage);
    };
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", " ", "PageDown"].includes(e.key)) {
        e.preventDefault();
        go(index + 1);
      } else if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        go(index - 1);
      } else if (e.key === "Home") go(0);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, startedAt]);

  const scene = SCENES[index];
  const next = SCENES[index + 1];
  return (
    <main className="flex min-h-screen flex-col gap-6 bg-canvas p-10 text-ink">
      <header className="flex items-center justify-between">
        <span className="text-[15px] font-semibold text-primary">
          Presenter · {index + 1} / {SCENES.length} · {CHAPTERS[scene.chapter]}
        </span>
        <Clock index={index} startedAt={startedAt} />
      </header>
      <section className="rounded-3xl bg-surface p-8 shadow-card">
        <h1 className="mb-4 text-[30px] font-semibold">{scene.title}</h1>
        <p className="text-[24px] leading-relaxed text-ink-2">{scene.notes}</p>
        <p className="mt-4 text-[14px] text-muted">About {scene.seconds} seconds</p>
      </section>
      <section className="rounded-3xl bg-surface/60 p-6 shadow-card">
        <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Next</span>
        <p className="mt-1 text-[20px] font-semibold">{next ? `${next.title} · ${CHAPTERS[next.chapter]}` : "End: open the live app"}</p>
      </section>
      <p className="text-[13px] text-muted">← → or Space move both windows · Home restarts. Keep the story open in another window on the same browser.</p>
    </main>
  );
}
