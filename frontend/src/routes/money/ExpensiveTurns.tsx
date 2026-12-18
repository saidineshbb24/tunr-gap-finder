// "Most expensive turns" on S5: the late and at-risk turns whose slip costs the most rent (D47): calendar days of slip x
// that unit's daily rent. One call to the turns list, sorted by money on the server, so the card never pages through rows itself.
import { Skeleton } from "antd";
import { useNavigate } from "react-router-dom";
import { usePropertyTurns } from "@/api/property";
import { EnterItem } from "@/components/ui/EnterItem";
import { InlineError } from "@/components/ui/States";
import { type Filters, useFilterSearch } from "@/hooks/useFilters";
import { STATUS_LABEL, formatMoney, formatSlip } from "@/utils/format";

const TOP_N = 4;

export function ExpensiveTurns({ filters }: { filters: Filters }) {
  const q = usePropertyTurns(filters, { status: ["late", "at_risk"], sort: "money_desc", page: 1, size: TOP_N });
  const navigate = useNavigate();
  const keep = useFilterSearch();
  // Messy data: a turn with no slip costs nothing, so it never ranks here.
  const turns = q.data?.data.turns.filter((t) => (t.money_at_stake ?? 0) > 0).slice(0, TOP_N);

  return (
    <section className="glow flex w-full flex-col gap-4 rounded-3xl bg-surface px-6 py-[22px] shadow-card lg:w-[460px] lg:shrink-0">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold text-ink">Most expensive turns</h2>
        <p className="text-[13px] text-muted">Calendar days of slip × each unit's rent</p>
      </div>
      {q.error && <InlineError error={q.error} />}
      {!turns ? (
        !q.error && <Skeleton active paragraph={{ rows: 4 }} />
      ) : turns.length === 0 ? (
        <p className="text-[13px] text-muted">No turns needing attention or at risk in this range.</p>
      ) : (
        <ol className="flex flex-col">
          {turns.map((t, i) => (
            <li key={t.turn_id} className="border-line-soft not-last:border-b">
              <EnterItem index={i}>
                <button
                  type="button"
                  onClick={() => navigate(`/turns/${encodeURIComponent(t.turn_id)}${keep}`)}
                  className="flex w-full cursor-pointer items-center gap-4 rounded-xl py-4 text-left transition-colors hover:bg-well focus-visible:outline-2 focus-visible:outline-primary"
                  aria-label={`Open turn ${t.unit_code}, ${formatSlip(t.slip_days)} slip, ${formatMoney(t.money_at_stake ?? 0)}`}
                >
                  <span className="w-4 shrink-0 text-center text-[15px] font-medium text-subtle">{i + 1}</span>
                  <span className="flex min-w-0 flex-1 flex-col gap-px">
                    <span className="truncate text-[15px] font-semibold text-ink">{t.unit_code}</span>
                    <span className="truncate text-[13px] text-muted">
                      {t.neighborhood_name} · {STATUS_LABEL[t.status].toLowerCase()}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-medium text-late">{formatSlip(t.slip_days)}</span>
                  <span className="w-16 shrink-0 text-right text-base font-semibold text-ink">{formatMoney(t.money_at_stake ?? 0)}</span>
                </button>
              </EnterItem>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
