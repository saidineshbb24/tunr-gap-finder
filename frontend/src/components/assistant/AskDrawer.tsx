// O4b Ask Turn Gap Finder (TRD 12.2). Built from Figma frame "05 · Property dashboard · Ask drawer".
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import arrowMuted from "@/assets/assistant/arrow-up-right-muted.svg";
import arrowWhite from "@/assets/assistant/arrow-up-right-white.svg";
import checkCircle from "@/assets/assistant/check-circle.svg";
import sparkWhite from "@/assets/assistant/spark-white.svg";
import { useAskAssistant } from "@/api/assistant";
import { useProperties } from "@/api/property";
import { Icon } from "@/components/ui/IconCircle";
import { cx } from "@/components/ui/cx";
import { ApiError } from "@/types/apiResponse.type";
import type { AskResponse, AssistantLink } from "@/types/assistant.type";
import { AnswerCard } from "./AnswerCard";
import { useAsk } from "./AskContext";

/** Starter questions (TRD 12.2), each with the screen that answers it if the assistant is unavailable. */
const STARTERS: { q: string; fallback: string; needsTwoProperties?: boolean }[] = [
  { q: "Which vendor lost Lakeside the most days last quarter?", fallback: "/resources" },
  { q: "Why were August to October turns slower?", fallback: "/" },
  { q: "Which step is most often the root step?", fallback: "/" },
  { q: "How many turns are at risk this week, and why?", fallback: "/#turns" },
  { q: "Compare Buckley and Cottonwood per 100 units", fallback: "/neighborhoods", needsTwoProperties: true },
];
const MAX_STARTERS = 4;
/** A question plus one follow-up per conversation (TRD 12.2 guardrail). */
const MAX_TURNS = 2;

interface Turn {
  id: number;
  question: string;
  status: "pending" | "done" | "error";
  response?: AskResponse;
  error?: unknown;
}

export default function AskDrawer() {
  const { open, setOpen, pendingQuestion, clearPending } = useAsk();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: props } = useProperties();
  const { mutate } = useAskAssistant();

  const [turns, setTurns] = useState<Turn[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [draft, setDraft] = useState("");
  const nextId = useRef(1);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const handledPending = useRef<string | null>(null);

  const busy = turns.some((t) => t.status === "pending");
  const answered = turns.filter((t) => t.status === "done").length;
  const atLimit = answered >= MAX_TURNS;

  const run = useCallback(
    (id: number, question: string, convId: string | undefined) => {
      mutate(
        { question, conversation_id: convId },
        {
          onSuccess: (res) => {
            setTurns((ts) => ts.map((t) => (t.id === id ? { ...t, status: "done", response: res, error: undefined } : t)));
            if (res.conversation_id) setConversationId(res.conversation_id);
          },
          onError: (error) => {
            console.error("[assistant] ask failed", error);
            setTurns((ts) => ts.map((t) => (t.id === id ? { ...t, status: "error", error } : t)));
          },
        },
      );
    },
    [mutate],
  );

  const send = useCallback(
    (raw: string) => {
      const question = raw.trim();
      if (!question || busy) return;
      const id = nextId.current++;
      const turn: Turn = { id, question, status: "pending" };
      if (atLimit) {
        // The follow-up allowance is used up: start a new conversation.
        setTurns([turn]);
        setConversationId(undefined);
        run(id, question, undefined);
      } else {
        setTurns((ts) => [...ts, turn]);
        run(id, question, conversationId);
      }
      setDraft("");
    },
    [busy, atLimit, run, conversationId],
  );

  const retry = (t: Turn) => {
    if (busy) return;
    setTurns((ts) => ts.map((x) => (x.id === t.id ? { ...x, status: "pending", error: undefined } : x)));
    run(t.id, t.question, conversationId);
  };

  // A question passed with ask(question) is sent once when the drawer opens.
  useEffect(() => {
    if (!pendingQuestion) {
      handledPending.current = null;
      return;
    }
    // Wait while another question is still being answered, so the passed question is never dropped.
    if (!open || busy || handledPending.current === pendingQuestion) return;
    handledPending.current = pendingQuestion;
    send(pendingQuestion);
    clearPending();
  }, [open, busy, pendingQuestion, send, clearPending]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns]);

  /** Go to the screen behind a number. Keeps the property and range the manager is looking at unless the link sets them. */
  const openLink = (l: AssistantLink) => {
    const [pathAndQuery, hash] = l.path.split("#");
    const [pathname, query = ""] = pathAndQuery.split("?");
    const next = new URLSearchParams(query);
    const current = new URLSearchParams(location.search);
    for (const k of ["property", "range"]) if (!next.has(k) && current.get(k)) next.set(k, current.get(k)!);
    const qs = next.toString();
    navigate(`${pathname || "/"}${qs ? `?${qs}` : ""}${hash ? `#${hash}` : ""}`);
    setOpen(false);
  };

  const asked = new Set(turns.map((t) => t.question));
  const starters = STARTERS.filter((s) => !asked.has(s.q) && (!s.needsTwoProperties || (props?.properties.length ?? 0) >= 2)).slice(0, MAX_STARTERS);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(draft);
  };

  return (
    <>
      <div
        aria-hidden
        onClick={() => setOpen(false)}
        className={cx("fixed inset-0 z-[1000] bg-[#0f172a47] backdrop-blur-[2px] transition-opacity duration-200", open ? "opacity-100" : "pointer-events-none opacity-0")}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="ask-title"
        inert={!open}
        className={cx(
          "fixed bottom-4 right-4 top-4 z-[1001] flex w-[min(480px,calc(100vw-32px))] flex-col gap-[18px] rounded-[28px] bg-surface p-6 shadow-[0px_24px_60px_-12px_#0f17292e] transition duration-200",
          open ? "translate-x-0 opacity-100" : "pointer-events-none translate-x-[calc(100%+32px)] opacity-0",
        )}
      >
        <header className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-icon-gradient">
            <Icon src={sparkWhite} size={20} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 id="ask-title" className="text-lg font-semibold text-ink">
              Ask Turn Gap Finder
            </h2>
            <p className="text-xs leading-4 text-muted">Answers come from the engine. Every number links to its screen.</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close the assistant"
            className="flex h-8 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-canvas text-[11px] font-semibold text-ink-2 hover:bg-line"
          >
            Esc
          </button>
        </header>
        <div className="h-px shrink-0 bg-line-soft" />

        <div className="-mx-2 flex min-h-0 flex-1 flex-col overflow-y-auto px-2">
          <div className="flex min-h-full flex-col gap-[18px]" aria-live="polite">
            {turns.map((t) => (
              <TurnView key={t.id} turn={t} onRetry={() => retry(t)} onOpenLink={openLink} busy={busy} />
            ))}
            <div className="flex-1" />
            {starters.length > 0 && (
              <div className="flex flex-col gap-[18px]">
                <p className="text-[13px] font-semibold text-ink">Try asking</p>
                <div className="flex flex-col gap-2">
                  {starters.map((s) => (
                    <button
                      key={s.q}
                      type="button"
                      disabled={busy}
                      onClick={() => send(s.q)}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-[14px] border border-line py-2.5 pl-3.5 pr-3 text-left hover:bg-well disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span className="min-w-0 flex-1 text-[13px] font-medium text-ink-2">{s.q}</span>
                      <Icon src={arrowMuted} size={13} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        </div>

        <form onSubmit={onSubmit} className="flex shrink-0 items-center gap-2.5 rounded-full border-[1.5px] border-primary-200 bg-canvas py-1.5 pl-[18px] pr-1.5 focus-within:border-primary-300">
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={turns.length === 0 ? "Ask a question…" : atLimit ? "Ask a new question…" : "Ask a follow-up…"}
            aria-label="Question for the assistant"
            maxLength={500}
            className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-subtle"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            aria-label="Send question"
            className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary-gradient disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon src={arrowWhite} size={18} />
          </button>
        </form>
        <p className="-mt-1 shrink-0 text-[11px] text-subtle">
          {atLimit ? "Follow-up used. A new question starts a new conversation." : "Up to 4 lookups and 1 follow-up per question. It never estimates missing data."}
        </p>
      </aside>
    </>
  );
}

function TurnView({ turn, onRetry, onOpenLink, busy }: { turn: Turn; onRetry: () => void; onOpenLink: (l: AssistantLink) => void; busy: boolean }) {
  const calls = turn.response?.tool_calls ?? [];
  const fallback = STARTERS.find((s) => s.q === turn.question)?.fallback;
  return (
    <div className="flex flex-col gap-[18px]">
      <div className="flex justify-end">
        <p className="max-w-[342px] whitespace-pre-wrap break-words rounded-[20px] rounded-br-md bg-primary-gradient px-4 py-3 text-sm font-medium leading-5 text-white">{turn.question}</p>
      </div>

      {turn.status === "pending" && (
        <div className="flex items-center gap-1.5 self-start rounded-[22px] rounded-tl-md bg-well px-[18px] py-4" role="status">
          {[0, 150, 300].map((d) => (
            <span key={d} className="size-2 animate-bounce rounded-full bg-subtle" style={{ animationDelay: `${d}ms` }} aria-hidden />
          ))}
          <span className="sr-only">Looking up the answer</span>
        </div>
      )}

      {turn.status === "error" && (
        <div role="alert" className="flex flex-col gap-2 rounded-[22px] rounded-tl-md bg-late-bg/60 p-[18px]">
          <p className="text-sm font-semibold text-late">The assistant is unavailable</p>
          <p className="text-[13px] text-ink-2">
            {turn.error instanceof Error ? turn.error.message : "The question could not be answered."}
            {turn.error instanceof ApiError && turn.error.requestId && <span className="mt-1 block font-mono text-xs text-muted">request_id {turn.error.requestId}</span>}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRetry}
              disabled={busy}
              className="cursor-pointer rounded-full border border-line bg-surface px-3.5 py-[7px] text-xs font-semibold text-ink hover:bg-well disabled:cursor-not-allowed disabled:opacity-50"
            >
              Try again
            </button>
            {fallback && (
              <button
                type="button"
                onClick={() => onOpenLink({ id: "fallback", label: "Open the screen", path: fallback })}
                className="cursor-pointer rounded-full border border-primary-200 bg-surface px-3.5 py-[7px] text-xs font-semibold text-primary hover:bg-primary-100/40"
              >
                Open the screen that answers this
              </button>
            )}
          </div>
        </div>
      )}

      {turn.status === "done" && turn.response && (
        <>
          {calls.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Icon src={checkCircle} size={14} />
              <span className="text-xs text-muted">Looked up</span>
              {calls.map((c, i) => (
                <span key={i} className="rounded-full bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink-2">
                  {c.label}
                </span>
              ))}
            </div>
          )}
          <AnswerCard res={turn.response} onOpenLink={onOpenLink} />
        </>
      )}
    </div>
  );
}
