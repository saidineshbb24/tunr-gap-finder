// Rent settings on the Impact view (decision D47): the default monthly rent, a rent per unit type, and each unit's own rent.
// Saved on the server and shared by everyone. A unit uses its own rent, else its type's rent, else the default.
import { App, Drawer, InputNumber, Skeleton } from "antd";
import { useEffect, useMemo, useState } from "react";
import searchIcon from "@/assets/icons/search.svg";
import { useRents, useSaveRents, useSaveUnitRent } from "@/api/rents";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/IconCircle";
import { TablePager, usePagedRows } from "@/components/ui/pagination";
import { PillButton } from "@/components/ui/PillButton";
import { ErrorState, InlineError } from "@/components/ui/States";
import { ApiError } from "@/types/apiResponse.type";
import type { RentSource, RentsResponse, UnitRent } from "@/types/rents.type";
import { perDay, perMonth, rentProblem } from "./rent";

function describe(e: unknown): string {
  const msg = e instanceof Error ? e.message : "Unknown error";
  const id =
    e instanceof ApiError && e.requestId ? ` (request_id ${e.requestId})` : "";
  return `${msg}${id}`;
}

const SOURCE: Record<RentSource, { label: string; className: string }> = {
  unit: {
    label: "Unit",
    className: "bg-primary-100 text-primary dark:bg-primary/20",
  },
  type: { label: "Type", className: "bg-[#7c3aed1f] text-[#7c3aed]" },
  default: { label: "Default", className: "bg-canvas text-muted" },
};

/** The number in a rent field, or null when it is empty or not a number. */
const money = (v: number | string | null) => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && v !== "" && Number.isFinite(n) ? n : null;
};

/** 1800 shows as 1,800 while typing; the commas are dropped before the number is read. */
const THOUSANDS = {
  formatter: (v: number | string | undefined) =>
    v == null || v === ""
      ? ""
      : String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ","),
  parser: (v: string | undefined) => (v ?? "").replace(/,/g, ""),
};

/** The default rent and the rent per unit type, saved together with one button. */
function DefaultsCard({
  property,
  data,
}: {
  property: string;
  data: RentsResponse;
}) {
  const { message } = App.useApp();
  const save = useSaveRents(property);
  const [base, setBase] = useState<number | null>(data.default_monthly);
  const [types, setTypes] = useState<Record<string, number | null>>({});

  // A fresh copy of the server's rents whenever they change (a save, or another person's save on refetch).
  useEffect(() => {
    setBase(data.default_monthly);
    setTypes(
      Object.fromEntries(data.types.map((t) => [t.unit_type, t.monthly])),
    );
  }, [data]);

  const baseProblem = rentProblem(base, data.max_monthly);
  const typeProblems = Object.fromEntries(
    Object.entries(types).map(([t, v]) => [
      t,
      v == null ? null : rentProblem(v, data.max_monthly),
    ]),
  );
  const invalid =
    Boolean(baseProblem) || Object.values(typeProblems).some(Boolean);
  const dirty =
    base !== data.default_monthly ||
    data.types.some((t) => (types[t.unit_type] ?? null) !== t.monthly);

  const onSave = () => {
    if (invalid || base == null) return;
    save.mutate(
      {
        default_monthly: base,
        by_type: Object.fromEntries(
          data.types.map((t) => [t.unit_type, types[t.unit_type] ?? null]),
        ),
      },
      {
        onSuccess: () =>
          message.success("Rents saved. Every figure now uses them."),
        onError: (e) =>
          message.error({
            content: `Could not save the rents, so nothing changed. ${describe(e)}`,
            duration: 8,
          }),
      },
    );
  };

  return (
    <section
      className="glow flex flex-col gap-4 rounded-3xl bg-surface p-5 shadow-card"
      aria-labelledby="rent-defaults"
    >
      <div className="flex flex-col gap-1">
        <h3 id="rent-defaults" className="text-base font-semibold text-ink">
          Default and unit types
        </h3>
        <p className="text-[13px] text-muted">
          A type with no rent uses the default. Daily rent is the monthly rent ÷{" "}
          {data.days_per_month}.
        </p>
      </div>

      <label className="flex flex-wrap items-center gap-3">
        <span className="min-w-[140px] text-[15px] font-semibold text-ink">
          Default rent
        </span>
        <InputNumber
          aria-label="Default monthly rent in dollars"
          prefix="$"
          {...THOUSANDS}
          suffix="/mo"
          precision={0}
          value={base}
          status={baseProblem ? "error" : undefined}
          onChange={(v) => setBase(money(v))}
          className="!w-[170px]"
        />
        {base != null && !baseProblem && (
          <span className="text-[13px] text-subtle">
            {perDay(base, data.days_per_month)}
          </span>
        )}
        {baseProblem && (
          <span role="alert" className="text-[13px] text-late">
            {baseProblem}
          </span>
        )}
      </label>

      <table className="w-full text-left text-[13px]">
        <thead className="text-subtle">
          <tr>
            <th className="py-2 font-medium">Type</th>
            <th className="py-2 font-medium">Units</th>
            <th className="py-2 font-medium">Monthly rent</th>
            <th className="py-2 text-right font-medium">Daily</th>
          </tr>
        </thead>
        <tbody>
          {data.types.map((t) => {
            const v = types[t.unit_type] ?? null;
            const problem = typeProblems[t.unit_type];
            const effective = v ?? base;
            return (
              <tr key={t.unit_type} className="border-t border-line-soft">
                <td className="py-2.5 text-[15px] font-semibold text-ink">
                  {t.unit_type}
                </td>
                <td className="py-2.5 text-muted">{t.units}</td>
                <td className="py-2.5">
                  <InputNumber
                    aria-label={`${t.unit_type} monthly rent in dollars`}
                    prefix="$"
                    {...THOUSANDS}
                    precision={0}
                    value={v}
                    placeholder={
                      base != null ? `Default ${perMonth(base)}` : "Default"
                    }
                    status={problem ? "error" : undefined}
                    onChange={(n) =>
                      setTypes((prev) => ({ ...prev, [t.unit_type]: money(n) }))
                    }
                    className="!w-[190px]"
                  />
                  {problem && (
                    <span role="alert" className="ml-2 text-late">
                      {problem}
                    </span>
                  )}
                </td>
                <td className="py-2.5 text-right text-muted">
                  {effective != null && !problem
                    ? perDay(effective, data.days_per_month)
                    : "–"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="flex items-center justify-end gap-2">
        {dirty && (
          <PillButton
            size="sm"
            variant="soft"
            onClick={() => {
              setBase(data.default_monthly);
              setTypes(
                Object.fromEntries(
                  data.types.map((t) => [t.unit_type, t.monthly]),
                ),
              );
            }}
          >
            Undo changes
          </PillButton>
        )}
        <PillButton
          size="sm"
          variant="primary"
          disabled={!dirty || invalid || save.isPending}
          onClick={onSave}
        >
          {save.isPending ? "Saving…" : "Save rents"}
        </PillButton>
      </div>
    </section>
  );
}

/** One unit's rent, edited in place. Saves on Enter or when the field loses focus; Escape puts the old value back. */
function UnitRentCell({
  unit,
  max,
  onSave,
}: {
  unit: UnitRent;
  max: number;
  onSave: (monthly: number) => void;
}) {
  const [draft, setDraft] = useState<number | null>(unit.effective_monthly);
  useEffect(() => setDraft(unit.effective_monthly), [unit.effective_monthly]);
  const problem = rentProblem(draft, max);

  const commit = () => {
    if (problem || draft == null) return;
    if (draft !== unit.effective_monthly) onSave(draft);
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <InputNumber
        aria-label={`${unit.unit_code} monthly rent in dollars`}
        prefix="$"
        {...THOUSANDS}
        precision={0}
        size="small"
        value={draft}
        status={problem ? "error" : undefined}
        onChange={(n) => setDraft(money(n))}
        onPressEnter={commit}
        onBlur={commit}
        onKeyDown={(e) => {
          // Escape undoes the typing only; it must not also close the drawer.
          if (e.key === "Escape") {
            e.stopPropagation();
            setDraft(unit.effective_monthly);
          }
        }}
        className="!w-[130px]"
      />
      {problem && (
        <span role="alert" className="text-[12px] text-late">
          {problem}
        </span>
      )}
    </span>
  );
}

function UnitsCard({
  property,
  data,
}: {
  property: string;
  data: RentsResponse;
}) {
  const { message } = App.useApp();
  const save = useSaveUnitRent(property);
  const [search, setSearch] = useState("");
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? data.units.filter(
          (u) =>
            u.unit_code.toLowerCase().includes(q) ||
            u.unit_type.toLowerCase().includes(q),
        )
      : data.units;
  }, [data.units, search]);
  const { pageRows, page, setPage, total, pageSize } = usePagedRows(rows);
  const own = data.units.filter((u) => u.source === "unit").length;

  const saveUnit = (unitCode: string, monthly: number | null) =>
    save.mutate(
      { unitCode, monthly },
      {
        onSuccess: () =>
          message.success(
            monthly == null
              ? `${unitCode} now uses its type or default rent`
              : `Rent saved for ${unitCode}`,
          ),
        onError: (e) =>
          message.error({
            content: `Could not save the rent for ${unitCode}, so it was put back. ${describe(e)}`,
            duration: 8,
          }),
      },
    );

  return (
    <section
      className="glow flex flex-col gap-4 rounded-3xl bg-surface p-5 shadow-card"
      aria-labelledby="rent-units"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3 id="rent-units" className="text-base font-semibold text-ink">
            Rent per unit
          </h3>
          <p className="text-[13px] text-muted">
            {own === 0
              ? "No unit has its own rent yet."
              : `${own} ${own === 1 ? "unit has" : "units have"} its own rent.`}{" "}
            A unit's own rent beats its type's rent.
          </p>
        </div>
        <label className="flex h-[38px] w-[220px] items-center gap-2 rounded-full border border-line bg-surface px-3.5 focus-within:border-primary-300">
          <Icon src={searchIcon} size={16} className="icon-mono" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search unit or type"
            aria-label="Search unit or type"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-subtle"
          />
        </label>
      </div>

      {rows.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-muted">
          No unit matches "{search}".
        </p>
      ) : (
        <>
          <table className="w-full text-left text-[13px]">
            <thead className="text-subtle">
              <tr>
                <th className="py-2 font-medium">Unit</th>
                <th className="py-2 font-medium">Type</th>
                <th className="py-2 font-medium">Monthly rent</th>
                <th className="py-2 font-medium">From</th>
                <th className="py-2 text-right font-medium">Daily</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((u) => (
                <tr key={u.unit_code} className="border-t border-line-soft">
                  <td className="py-2 text-[15px] font-semibold text-ink">
                    {u.unit_code}
                  </td>
                  <td className="py-2 text-muted">{u.unit_type}</td>
                  <td className="py-2">
                    <UnitRentCell
                      unit={u}
                      max={data.max_monthly}
                      onSave={(m) => saveUnit(u.unit_code, m)}
                    />
                  </td>
                  <td className="py-2">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className={cx(
                          "rounded-full px-2 py-0.5 text-[12px] font-medium",
                          SOURCE[u.source].className,
                        )}
                      >
                        {SOURCE[u.source].label}
                      </span>
                      {u.source === "unit" && (
                        <button
                          type="button"
                          onClick={() => saveUnit(u.unit_code, null)}
                          className="cursor-pointer text-[12px] font-medium text-primary hover:underline"
                          aria-label={`Reset ${u.unit_code} to its type or default rent`}
                        >
                          Reset
                        </button>
                      )}
                    </span>
                  </td>
                  <td className="py-2 text-right text-muted">
                    {perDay(u.effective_monthly, data.days_per_month)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <TablePager
            page={page}
            setPage={setPage}
            total={total}
            pageSize={pageSize}
          />
        </>
      )}
    </section>
  );
}

export function RentDrawer({
  property,
  open,
  onClose,
}: {
  property: string;
  open: boolean;
  onClose: () => void;
}) {
  const q = useRents(property, open);
  return (
    <Drawer
      open={open}
      onClose={onClose}
      width="min(720px, 100vw)"
      title="Rent"
      styles={{ body: { padding: 20, background: "var(--color-canvas)" } }}
    >
      {q.error && !q.data ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.data ? (
        <Skeleton active paragraph={{ rows: 10 }} />
      ) : (
        <div className="flex flex-col gap-4">
          {q.error && <InlineError error={q.error} />}
          <p className="text-[13px] text-muted">
            Shared with everyone who uses TurnOps. Every rent figure is priced
            with these rents.
          </p>
          <DefaultsCard property={property} data={q.data} />
          <UnitsCard property={property} data={q.data} />
        </div>
      )}
    </Drawer>
  );
}
