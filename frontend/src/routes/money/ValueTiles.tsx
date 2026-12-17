import home4 from "@/assets/money/home-4-line.svg";
import pin from "@/assets/money/map-pin-line.svg";
import moneyBlue from "@/assets/money/money-circle-blue.svg";
import { cx } from "@/components/ui/cx";
import { Icon, IconCircle } from "@/components/ui/IconCircle";
import { compactMoney } from "./rent";

export interface ValueTile {
  key: string;
  name: string;
  turnsPerYear: number;
  /** "~15,700" when the count is an estimate. */
  estimate?: boolean;
  kind: "current" | "other" | "portfolio";
}

/** "Value of one day" (TRD 11.5): turns per year x rent per day, one tile per property plus the portfolio. */
export function ValueTiles({ tiles, rent }: { tiles: ValueTile[]; rent: number }) {
  if (tiles.length === 0) return null;
  return (
    <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-3">
      {tiles.map((t) => {
        const hero = t.kind === "portfolio";
        return (
          <section
            key={t.key}
            className={cx("flex min-w-0 flex-col gap-[18px] rounded-3xl px-6 py-[22px]", hero ? "bg-insight-gradient shadow-primary-lg" : "bg-surface shadow-card")}
          >
            <div className="flex items-center gap-3">
              <IconCircle size={40} variant={hero ? "white" : "well"}>
                <Icon src={hero ? moneyBlue : t.kind === "current" ? home4 : pin} size={18} />
              </IconCircle>
              <div className="flex min-w-0 flex-col gap-px">
                <span className={cx("text-xs", hero ? "text-primary-100" : "text-muted")}>One day saved per turn</span>
                <span className={cx("truncate text-[15px] font-semibold", hero ? "text-white" : "text-ink")}>{t.name}</span>
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className={cx("text-[40px] font-semibold leading-[44px] tracking-[-1px]", hero ? "text-white" : "text-ink")}>{compactMoney(t.turnsPerYear * rent)}</span>
              <span className={cx("text-sm font-medium", hero ? "text-primary-100" : "text-muted")}>a year</span>
            </div>
            <p className={cx("text-[13px]", hero ? "text-primary-100" : "text-muted")}>
              {t.estimate ? "~" : ""}
              {t.turnsPerYear.toLocaleString("en-US")} turns a year × ${rent}
            </p>
          </section>
        );
      })}
    </div>
  );
}
