import { Pagination, type TablePaginationConfig } from "antd";
import { useState } from "react";

/** Rows per page on every table. */
export const TABLE_PAGE_SIZE = 10;
/** Rows per page on the dashboard's "Turns that need action" table. */
export const DASHBOARD_PAGE_SIZE = 5;

const rangeText = (total: number, [from, to]: [number, number]) => `${from}-${to} of ${total}`;

/** Shared antd Table pagination: fixed page size, "1-10 of 37", hidden when everything fits on one page. */
export function tablePagination(pageSize = TABLE_PAGE_SIZE, extra: TablePaginationConfig = {}): TablePaginationConfig {
  return { pageSize, showSizeChanger: false, hideOnSinglePage: true, showTotal: rangeText, size: "small", ...extra };
}

/**
 * Client-side paging for plain HTML tables. The page is clamped when the rows shrink (a filter or a new answer),
 * so the table never shows an empty page.
 */
export function usePagedRows<T>(rows: readonly T[], pageSize = TABLE_PAGE_SIZE) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages);
  const start = (current - 1) * pageSize;
  return { pageRows: rows.slice(start, start + pageSize), page: current, setPage, total: rows.length, pageSize };
}

/** The pager under a plain HTML table, matching the antd tables. Renders nothing when there is only one page. */
export function TablePager({ page, setPage, total, pageSize, className }: { page: number; setPage: (p: number) => void; total: number; pageSize: number; className?: string }) {
  if (total <= pageSize) return null;
  return (
    <div className={className ?? "flex justify-end pt-3"}>
      <Pagination size="small" current={page} pageSize={pageSize} total={total} onChange={setPage} showSizeChanger={false} showTotal={rangeText} />
    </div>
  );
}
