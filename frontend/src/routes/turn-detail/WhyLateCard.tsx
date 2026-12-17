import { forwardRef } from "react";
import sparkleBlue from "@/assets/turn-detail/sparkle-blue.svg";
import { useAsk } from "@/components/assistant/AskContext";
import { Icon, IconCircle } from "@/components/ui/IconCircle";
import type { TurnDetail } from "@/types/turn.type";
import { explain, nextStep, pastTurns } from "./model";

/**
 * Past turns card. The days-lost card already says where this turn lost its days, so this one adds what the unit's
 * earlier turns show (design extension `unit_history`, built from engine counts only). If the backend does not send a
 * history yet, it falls back to the "Why is this late?" template text (TRD 12.2 O4a). Not labelled as AI output.
 */
export const WhyLateCard = forwardRef<HTMLElement, { turn: TurnDetail }>(function WhyLateCard({ turn }, ref) {
  const { ask } = useAsk();
  const history = pastTurns(turn);
  const { summary, action } = history ?? explain(turn);
  const source = history?.source ?? "Uses only this turn's engine numbers";
  const next = nextStep(turn);
  const contact = next?.resource_name;
  return (
    <section
      ref={ref}
      tabIndex={-1}
      className="flex min-w-0 flex-[476_1_0] flex-col gap-4 self-stretch rounded-[26px] bg-insight-gradient px-6 py-[22px] shadow-primary-lg outline-none"
    >
      <div className="flex items-center">
        <IconCircle size={42} variant="white">
          <Icon src={sparkleBlue} size={20} />
        </IconCircle>
        <span className="flex-1" />
        <span className="rounded-full bg-surface px-3.5 py-[7px] text-xs font-semibold text-primary" title="Template text from the engine numbers. The AI explainer is not connected yet.">
          {history ? "History" : "Summary"}
        </span>
      </div>
      <h2 className="text-xl font-semibold text-white">{history ? "What past turns show" : "Why is this late?"}</h2>
      <p className="text-sm leading-[22px] text-[#eff6ff]">{summary}</p>
      {action && (
        <div className="flex flex-col gap-1 rounded-2xl border border-white/30 bg-white/16 px-4 py-3 font-semibold">
          <span className="text-[11px] uppercase text-primary-100">Next action</span>
          <span className="text-sm leading-5 text-white">{action}</span>
        </div>
      )}
      <div className="mt-auto flex items-center gap-3">
        <p className="flex-1 text-xs text-primary-100">{source}</p>
        {contact && next ? (
          <button
            type="button"
            onClick={() => ask(`Draft a message to ${contact} about ${next.step} on ${turn.unit_code}.`)}
            className="shrink-0 cursor-pointer rounded-full bg-surface px-4 py-2 text-[13px] font-semibold text-primary hover:bg-primary-100"
          >
            Message {contact}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => ask(`Why is ${turn.unit_code} late?`)}
            className="shrink-0 cursor-pointer rounded-full bg-surface px-4 py-2 text-[13px] font-semibold text-primary hover:bg-primary-100"
          >
            Ask about this turn
          </button>
        )}
      </div>
    </section>
  );
});
