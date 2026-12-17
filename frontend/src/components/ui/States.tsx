import { Result } from "antd";
import { ApiError } from "@/types/apiResponse.type";
import { PillButton } from "./PillButton";
import { cx } from "./cx";

/** csp-fe style error block with the request_id (TRD 11.7). Never hide a failure. */
export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  const message = error instanceof Error ? error.message : "Something went wrong";
  const requestId = error instanceof ApiError ? error.requestId : undefined;
  return (
    <div className={cx("rounded-3xl bg-surface p-6 shadow-card", className)} role="alert">
      <Result
        status="error"
        title="Could not load this view"
        subTitle={
          <span>
            {message}
            {requestId && <span className="mt-1 block font-mono text-xs text-subtle">request_id {requestId}</span>}
          </span>
        }
        extra={onRetry && <PillButton onClick={onRetry}>Try again</PillButton>}
      />
    </div>
  );
}

/** One sentence plus a reset-filters action (TRD 11.7). */
export function EmptyState({ text, onReset, className }: { text: string; onReset?: () => void; className?: string }) {
  return (
    <div className={cx("flex flex-col items-center gap-3 py-10 text-center", className)}>
      <p className="text-sm text-muted">{text}</p>
      {onReset && (
        <PillButton size="sm" variant="link" onClick={onReset}>
          Reset filters
        </PillButton>
      )}
    </div>
  );
}

/** Small inline error for a single widget, with the request_id. */
export function InlineError({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : "Failed to load";
  const requestId = error instanceof ApiError ? error.requestId : undefined;
  return (
    <p role="alert" className="text-[13px] text-late">
      {message}
      {requestId && <span className="ml-1 font-mono text-xs text-subtle">(request_id {requestId})</span>}
    </p>
  );
}
