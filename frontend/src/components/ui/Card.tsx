import type { ComponentPropsWithRef, ReactNode } from "react";
import { cx } from "./cx";

/** White rounded panel with the soft card shadow used on every screen. */
export function Card({ className, ...rest }: ComponentPropsWithRef<"section">) {
  return <section className={cx("rounded-3xl bg-surface shadow-card", className)} {...rest} />;
}

/** Title (20 semibold) and subtitle (13 muted) with an optional right slot. */
export function CardHeader({ title, subtitle, right, className }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-center gap-2.5", className)}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="text-xl font-semibold text-ink">{title}</h2>
        {subtitle && <p className="text-[13px] text-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}
