import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import arrowRightUpWhite from "@/assets/icons/arrow-right-up-white.svg";
import lightbulb from "@/assets/icons/lightbulb.svg";
import { cx } from "@/components/ui/cx";
import { Icon, IconCircle } from "@/components/ui/IconCircle";
import type { Insight } from "@/types/property.type";
import { insightToRoute } from "./insightLink";

/** Insight cards (TRD 11.2, rule F25). Hidden when no rule fires. Shows one at a time with dots to switch. */
export function InsightCard({ insights }: { insights: Insight[] }) {
  const [i, setI] = useState(0);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  if (insights.length === 0) return null;
  const idx = Math.min(i, insights.length - 1);
  const ins = insights[idx];

  return (
    <section className="flex w-[340px] shrink-0 flex-col gap-3.5 self-stretch rounded-[26px] bg-insight-gradient px-6 py-[22px] shadow-[0_14px_30px_-8px_#2663eb47]" aria-roledescription="carousel">
      <div className="flex items-center">
        <IconCircle size={42} variant="white">
          <Icon src={lightbulb} size={20} />
        </IconCircle>
        <div className="flex-1" />
        <span className="rounded-full bg-surface px-3.5 py-[7px] text-xs font-semibold text-primary">
          Insight {idx + 1} of {insights.length}
        </span>
      </div>
      <p className="text-xl font-semibold leading-[26px] text-white">{ins.text}</p>
      {ins.detail && <p className="text-sm leading-[21px] text-primary-100">{ins.detail}</p>}
      <div className="mt-auto flex items-center pt-1">
        <div className="flex flex-1 gap-1.5">
          {insights.map((x, k) => (
            <button
              key={x.id}
              type="button"
              aria-label={`Show insight ${k + 1}`}
              aria-current={k === idx}
              onClick={() => setI(k)}
              className={cx("h-1 w-9 cursor-pointer rounded-sm", k === idx ? "bg-surface" : "bg-white/35 hover:bg-white/60")}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => navigate(insightToRoute(ins.link, params))}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/35 bg-white/20 py-2 pl-3.5 pr-3 text-[13px] font-semibold text-white hover:bg-white/30"
        >
          View turns
          <Icon src={arrowRightUpWhite} size={14} />
        </button>
      </div>
    </section>
  );
}
