import { Skeleton } from "antd";

/** Skeleton blocks in the shape of S3 (TRD 11.7). */
export function TurnDetailSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading turn">
      <div className="flex flex-col gap-3 pt-3">
        <Skeleton.Input active size="small" style={{ width: 220 }} />
        <Skeleton.Input active size="large" style={{ width: 320, height: 44 }} />
        <Skeleton.Input active size="small" style={{ width: 380 }} />
      </div>
      <div className="flex gap-4">
        <div className="h-[178px] w-[460px] shrink-0 animate-pulse rounded-3xl bg-primary-100" />
        <div className="flex-1 rounded-3xl bg-surface p-5 shadow-card">
          <Skeleton active paragraph={{ rows: 2 }} />
        </div>
        <div className="flex-1 rounded-3xl bg-surface p-5 shadow-card">
          <Skeleton active paragraph={{ rows: 2 }} />
        </div>
      </div>
      <div className="rounded-3xl bg-surface p-6 shadow-card">
        <Skeleton active paragraph={{ rows: 4 }} />
      </div>
      <div className="flex gap-4">
        <div className="flex-[820] rounded-3xl bg-surface p-6 shadow-card">
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
        <div className="flex-[476] animate-pulse rounded-[26px] bg-primary-100" />
      </div>
      <div className="rounded-3xl bg-surface p-6 shadow-card">
        <Skeleton active paragraph={{ rows: 6 }} />
      </div>
    </div>
  );
}
