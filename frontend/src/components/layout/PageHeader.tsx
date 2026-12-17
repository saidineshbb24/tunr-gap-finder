import type { ReactNode } from "react";

/** Screen title row: 36px title, 15px subtitle, actions on the right, aligned to the bottom. */
export function PageHeader({ title, subtitle, actions, above }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; above?: ReactNode }) {
  return (
    <header className="flex w-full items-end gap-4 pt-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {above}
        <h1 className="text-[36px] font-semibold leading-tight tracking-[-1.08px] text-ink">{title}</h1>
        {subtitle && <p className="text-[15px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2.5">{actions}</div>}
    </header>
  );
}
