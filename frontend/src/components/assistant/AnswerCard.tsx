import { useState } from "react";
import arrowBlue from "@/assets/assistant/arrow-up-right-blue.svg";
import { Icon } from "@/components/ui/IconCircle";
import { cx } from "@/components/ui/cx";
import { TablePager, usePagedRows } from "@/components/ui/pagination";
import type { AskResponse, AssistantLink, ToolResultTable } from "@/types/assistant.type";
import { highlightAnswer } from "./highlight";

/** The engine-grounded answer: text with highlighted numbers, the numbers used with links, and the tool results as tables. */
export function AnswerCard({ res, onOpenLink }: { res: AskResponse; onOpenLink: (l: AssistantLink) => void }) {
  const [showData, setShowData] = useState(false);
  const links = new Map((res.links ?? []).map((l) => [l.id, l]));
  const usedIds = new Set((res.numbers_used ?? []).map((n) => n.link_id).filter(Boolean));
  const extraLinks = (res.links ?? []).filter((l) => !usedIds.has(l.id));
  const tables = (res.tool_calls ?? []).filter((t) => t.result && t.result.columns.length > 0);

  return (
    <div className="flex w-full flex-col gap-4 rounded-[22px] rounded-tl-md bg-well p-[18px]">
      <p className="text-sm leading-[22px] text-ink-2">
        {highlightAnswer(res).map((s, i) =>
          s.kind === "plain" ? (
            <span key={i}>{s.text}</span>
          ) : (
            <span key={i} className={cx("font-semibold", s.kind === "number" ? "text-primary" : "text-ink")}>
              {s.text}
            </span>
          ),
        )}
      </p>

      {res.numbers_used?.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-[11px] font-semibold uppercase text-subtle">Numbers used</p>
          {res.numbers_used.map((n, i) => {
            const link = n.link_id ? links.get(n.link_id) : undefined;
            const body = (
              <>
                <span className="min-w-0 flex-1 text-left text-[13px] font-semibold text-ink">{n.label}</span>
                {link && (
                  <>
                    <span className="shrink-0 text-xs font-semibold text-primary">{link.label}</span>
                    <Icon src={arrowBlue} size={13} />
                  </>
                )}
              </>
            );
            return link ? (
              <button
                key={i}
                type="button"
                onClick={() => onOpenLink(link)}
                className="flex w-full cursor-pointer items-center gap-2 rounded-[14px] bg-surface px-3 py-[9px] hover:bg-primary-100/40"
              >
                {body}
              </button>
            ) : (
              <div key={i} className="flex w-full items-center gap-2 rounded-[14px] bg-surface px-3 py-[9px]">
                {body}
              </div>
            );
          })}
        </div>
      )}

      {extraLinks.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {extraLinks.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => onOpenLink(l)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary-200 bg-surface py-1.5 pl-3 pr-2.5 text-xs font-semibold text-primary hover:bg-primary-100/40"
            >
              {l.label}
              <Icon src={arrowBlue} size={13} />
            </button>
          ))}
        </div>
      )}

      {tables.length > 0 && (
        <button type="button" role="switch" aria-checked={showData} onClick={() => setShowData((v) => !v)} className="flex cursor-pointer items-center gap-2.5 self-start">
          <span className={cx("relative h-5 w-[34px] shrink-0 rounded-full transition-colors", showData ? "bg-primary" : "bg-[#cbd5e1] dark:bg-[#323748]")} aria-hidden>
            <span className={cx("absolute top-0.5 size-4 rounded-full bg-white shadow-[0_1px_2px_0_#0f172933] transition-[left]", showData ? "left-4" : "left-0.5")} />
          </span>
          <span className="text-[13px] font-medium text-ink-2">Show the data as a table</span>
        </button>
      )}

      {showData &&
        tables.map((t, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <p className="text-[11px] font-semibold text-muted">{t.label}</p>
            <ResultTable table={t.result!} />
          </div>
        ))}
    </div>
  );
}

/** One tool result as a table, 10 rows a page. A component of its own, so each table keeps its own page. */
function ResultTable({ table }: { table: ToolResultTable }) {
  const { pageRows, ...pager } = usePagedRows(table.rows);
  return (
    <div className="overflow-x-auto rounded-[14px] bg-surface">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="text-muted">
            {table.columns.map((c) => (
              <th key={c} scope="col" className="whitespace-nowrap px-3 py-2 font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pageRows.map((row, r) => (
            <tr key={(pager.page - 1) * pager.pageSize + r} className="border-t border-line-soft text-ink-2">
              {row.map((v, c) => (
                <td key={c} className="whitespace-nowrap px-3 py-2">
                  {v ?? "-"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <TablePager {...pager} className="flex justify-end px-3 pb-2 pt-1" />
    </div>
  );
}
