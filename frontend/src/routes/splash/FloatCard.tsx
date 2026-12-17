import { Icon } from "@/components/ui/IconCircle";
import { cx } from "@/components/ui/cx";

/** Tilted glass card floating around the splash hero. Purely decorative sample content. */
export function FloatCard({ className, rotate, circle, icon, title, detail }: { className: string; rotate: number; circle: string; icon: string; title: string; detail: string }) {
  return (
    <div
      className={cx(
        "absolute flex items-center gap-3 rounded-[20px] border border-white/90 bg-white/72 dark:border-white/10 dark:bg-[#161924]/80 py-3 pl-3 pr-[18px] shadow-[0_16px_36px_-8px_#0f172914] backdrop-blur-[10px]",
        className,
      )}
      style={{ transform: `rotate(${rotate}deg)` }}
    >
      <span className={cx("inline-flex size-10 shrink-0 items-center justify-center rounded-full", circle)}>
        <Icon src={icon} size={18} />
      </span>
      <span className="flex flex-col gap-px whitespace-nowrap text-left">
        <span className="text-[15px] font-semibold text-ink">{title}</span>
        <span className="text-xs text-muted">{detail}</span>
      </span>
    </div>
  );
}
