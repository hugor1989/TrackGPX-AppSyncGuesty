"use client";

import { useState } from "react";
import { useApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  TYPE_LABELS,
  todayIso,
  type CategoryType,
  type Expense,
  type ExpensePage,
  type ExpenseSummary,
  type Lookups,
} from "@/lib/expenses";
import { formatDate, formatMXN, formatMXN0, formatPct, monthLabel, shiftMonth } from "@/lib/format";
import { Card, ErrorBanner, PageHeader, Skeleton } from "@/components/ui";
import { ExpensePanel } from "@/components/ExpensePanel";
import { PrimaryButton, SecondaryButton, inputClass } from "@/components/form";
import { IconChevron, IconDownload, IconPaperclip, IconPlus } from "@/components/icons";

type Filters = {
  type: "" | CategoryType;
  category_id: string;
  property_id: string;
  payer_id: string;
  invoiced: "" | "1" | "0";
  q: string;
};

const NO_FILTERS: Filters = { type: "", category_id: "", property_id: "", payer_id: "", invoiced: "", q: "" };

export default function GastosPage() {
  const { user } = useAuth();
  const canEdit = user?.role === "admin";

  // "" = mes en curso (lo resuelve la API), "all" = todos los meses.
  const [month, setMonth] = useState("");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [panel, setPanel] = useState<{ expense: Expense | null; defaultDate: string } | null>(null);

  const params = new URLSearchParams();
  if (month) params.set("month", month);
  if (filters.type) params.set("type", filters.type);
  if (filters.category_id) params.set("category_id", filters.category_id);
  if (filters.property_id) params.set("property_id", filters.property_id);
  if (filters.payer_id) params.set("payer_id", filters.payer_id);
  if (filters.invoiced) params.set("invoiced", filters.invoiced);
  if (filters.q.trim()) params.set("q", filters.q.trim());
  const exportParams = params.toString();

  const listParams = new URLSearchParams(params);
  listParams.set("page", String(page));
  listParams.set("v", String(version));

  const list = useApi<ExpensePage>(`/api/expenses?${listParams}`);
  const summary = useApi<ExpenseSummary>(
    `/api/expenses/summary?${new URLSearchParams({ ...(month && month !== "all" ? { month } : {}), v: String(version) })}`,
  );
  const lookups = useApi<Lookups>(`/api/lookups?v=${version}`);

  const effectiveMonth = list.data?.meta.month ?? (month || null);
  const allMonths = month === "all";
  const t = summary.data?.totals;

  function changeFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  }

  function reload() {
    setVersion((v) => v + 1);
  }

  const filtersActive = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Gastos"
        description={
          allMonths
            ? "Todos los gastos registrados."
            : effectiveMonth
              ? `Gastos de ${monthLabel(effectiveMonth)}, según la fecha en que se hicieron.`
              : "Gastos fijos y variables del negocio."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!allMonths && effectiveMonth && (
              <div className="flex items-center gap-1.5" role="group" aria-label="Mes">
                <button
                  type="button"
                  onClick={() => {
                    setMonth(shiftMonth(effectiveMonth, -1));
                    setPage(1);
                  }}
                  aria-label="Mes anterior"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-white hover:bg-slate-50"
                >
                  <IconChevron direction="left" className="h-4 w-4" />
                </button>
                <input
                  type="month"
                  value={effectiveMonth}
                  onChange={(e) => {
                    if (e.target.value) {
                      setMonth(e.target.value);
                      setPage(1);
                    }
                  }}
                  aria-label="Elegir mes"
                  className="h-11 rounded-lg border border-line bg-white px-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    setMonth(shiftMonth(effectiveMonth, 1));
                    setPage(1);
                  }}
                  aria-label="Mes siguiente"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-white hover:bg-slate-50"
                >
                  <IconChevron direction="right" className="h-4 w-4" />
                </button>
              </div>
            )}
            <label className="flex min-h-11 items-center gap-2 rounded-lg border border-line bg-white px-3 text-sm">
              <input
                type="checkbox"
                checked={allMonths}
                onChange={(e) => {
                  setMonth(e.target.checked ? "all" : "");
                  setPage(1);
                }}
                className="h-4 w-4"
              />
              Todos los meses
            </label>
            {canEdit && lookups.data && (
              <PrimaryButton onClick={() => setPanel({ expense: null, defaultDate: todayIso() })}>
                <IconPlus className="h-4 w-4" />
                Nuevo gasto
              </PrimaryButton>
            )}
          </div>
        }
      />

      {(list.error || summary.error) && (
        <ErrorBanner>
          {list.error ?? summary.error}. Revisa que el backend esté en línea y que ya se hayan corrido las migraciones de
          gastos.
        </ErrorBanner>
      )}

      {/* Indicadores del mes */}
      {!allMonths && (
        <section aria-label="Indicadores" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Kpi label="Total de gastos" value={t ? formatMXN0(t.total) : null} sub={t ? `${t.count} movimientos` : ""} highlight />
          <Kpi
            label="Gastos fijos"
            value={t ? formatMXN0(t.fixed) : null}
            sub={t ? `${formatPct(Number(t.fixed), Number(t.total))} del total` : ""}
          />
          <Kpi
            label="Gastos variables"
            value={t ? formatMXN0(t.variable) : null}
            sub={t ? `${formatPct(Number(t.variable), Number(t.total))} del total` : ""}
          />
          <Kpi
            label="Sin factura"
            value={t ? formatMXN0(t.not_invoiced) : null}
            sub={t ? `${formatMXN0(t.invoiced)} sí tiene factura` : ""}
          />
        </section>
      )}

      {/* Desgloses */}
      {!allMonths && (
        <section className="grid gap-6 lg:grid-cols-3">
          <Card title="Por categoría" description="Dónde se va el dinero.">
            <Breakdown
              loading={summary.loading}
              rows={summary.data?.by_category.map((c) => ({
                key: String(c.id),
                label: c.name,
                badge: TYPE_LABELS[c.type],
                total: c.total,
              }))}
              total={t?.total}
            />
          </Card>
          <Card title="Por propiedad" description="Los generales no se asignan a una propiedad.">
            <Breakdown
              loading={summary.loading}
              rows={summary.data?.by_property.map((p) => ({
                key: String(p.property_id ?? "none"),
                label: p.name,
                total: p.total,
              }))}
              total={t?.total}
            />
          </Card>
          <Card title="Quién pagó" description="Útil para saber cuánto adelantó cada socio.">
            <Breakdown
              loading={summary.loading}
              rows={summary.data?.by_payer.map((p) => ({ key: String(p.id), label: p.name, total: p.total }))}
              total={t?.total}
            />
          </Card>
        </section>
      )}

      {/* Filtros */}
      <Card className="[&>div]:py-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <FilterSelect
            id="f-type"
            label="Tipo"
            value={filters.type}
            onChange={(v) => changeFilter("type", v as Filters["type"])}
            options={[
              { value: "", label: "Todos" },
              { value: "fixed", label: "Fijos" },
              { value: "variable", label: "Variables" },
            ]}
          />
          <FilterSelect
            id="f-category"
            label="Categoría"
            value={filters.category_id}
            onChange={(v) => changeFilter("category_id", v)}
            options={[
              { value: "", label: "Todas" },
              ...(lookups.data?.categories.map((c) => ({ value: String(c.id), label: c.name })) ?? []),
            ]}
          />
          <FilterSelect
            id="f-property"
            label="Propiedad"
            value={filters.property_id}
            onChange={(v) => changeFilter("property_id", v)}
            options={[
              { value: "", label: "Todas" },
              { value: "none", label: "Generales (sin propiedad)" },
              ...(lookups.data?.properties.map((p) => ({ value: String(p.id), label: p.name })) ?? []),
            ]}
          />
          <FilterSelect
            id="f-payer"
            label="Quién pagó"
            value={filters.payer_id}
            onChange={(v) => changeFilter("payer_id", v)}
            options={[
              { value: "", label: "Todos" },
              ...(lookups.data?.payers.map((p) => ({ value: String(p.id), label: p.name })) ?? []),
            ]}
          />
          <FilterSelect
            id="f-invoiced"
            label="Factura"
            value={filters.invoiced}
            onChange={(v) => changeFilter("invoiced", v as Filters["invoiced"])}
            options={[
              { value: "", label: "Todos" },
              { value: "1", label: "Con factura" },
              { value: "0", label: "Sin factura" },
            ]}
          />
          <div>
            <label htmlFor="f-q" className="mb-1.5 block text-xs font-medium text-muted">
              Buscar
            </label>
            <input
              id="f-q"
              type="search"
              value={filters.q}
              onChange={(e) => changeFilter("q", e.target.value)}
              placeholder="Concepto o folio"
              className={inputClass}
            />
          </div>
        </div>
        {filtersActive && (
          <button
            type="button"
            onClick={() => {
              setFilters(NO_FILTERS);
              setPage(1);
            }}
            className="mt-3 min-h-11 text-sm font-medium text-accent underline"
          >
            Quitar filtros
          </button>
        )}
      </Card>

      {/* Lista */}
      <Card
        title="Movimientos"
        description={
          list.data
            ? `${list.data.totals.count} gastos · ${formatMXN(list.data.totals.amount)}${filtersActive ? " con los filtros aplicados" : ""}`
            : undefined
        }
        actions={
          <a
            href={`/api/expenses/export${exportParams ? `?${exportParams}` : ""}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium hover:bg-slate-50"
          >
            <IconDownload className="h-4 w-4" />
            Exportar a CSV
          </a>
        }
      >
        <div className="overflow-x-auto">
          <table className="num w-full min-w-[56rem] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="pb-2.5 font-medium">Fecha</th>
                <th className="pb-2.5 font-medium">Concepto</th>
                <th className="pb-2.5 font-medium">Categoría</th>
                <th className="pb-2.5 font-medium">Propiedad</th>
                <th className="pb-2.5 font-medium">Pagó</th>
                <th className="pb-2.5 text-center font-medium">Factura</th>
                <th className="pb-2.5 text-right font-medium">Importe</th>
              </tr>
            </thead>
            <tbody>
              {list.loading &&
                [0, 1, 2, 3, 4].map((i) => (
                  <tr key={i}>
                    <td colSpan={7} className="py-2">
                      <Skeleton className="h-9" />
                    </td>
                  </tr>
                ))}
              {list.data?.data.map((e) => (
                <tr key={e.id} className="border-b border-line/70 hover:bg-slate-50">
                  <td className="whitespace-nowrap py-3 pr-3">{formatDate(e.expense_date)}</td>
                  <td className="py-3 pr-3">
                    <button
                      type="button"
                      onClick={() => setPanel({ expense: e, defaultDate: todayIso() })}
                      className="flex min-h-11 flex-col justify-center text-left"
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        {e.concept}
                        {e.attachments_count > 0 && (
                          <span className="text-muted" title={`${e.attachments_count} archivo(s)`}>
                            <IconPaperclip className="h-4 w-4" />
                            <span className="sr-only">{e.attachments_count} archivo(s) adjunto(s)</span>
                          </span>
                        )}
                        {e.recurring && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-muted">
                            Recurrente
                          </span>
                        )}
                      </span>
                      {e.vendor && <span className="text-xs font-normal text-muted">{e.vendor}</span>}
                    </button>
                  </td>
                  <td className="py-3 pr-3">
                    <div>{e.category}</div>
                    {e.category_type && <div className="text-xs text-muted">{TYPE_LABELS[e.category_type]}</div>}
                  </td>
                  <td className="py-3 pr-3">{e.property ?? <span className="text-muted">General</span>}</td>
                  <td className="py-3 pr-3">{e.payer}</td>
                  <td className="py-3 text-center">
                    {e.invoiced ? (
                      <span className="font-medium text-emerald-800">Sí</span>
                    ) : (
                      <span className="text-muted">No</span>
                    )}
                  </td>
                  <td className="py-3 text-right font-semibold">{formatMXN(e.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {list.data && list.data.data.length === 0 && (
          <div className="py-10 text-center">
            <p className="text-sm text-muted">
              {filtersActive ? "No hay gastos con esos filtros." : "Todavía no hay gastos en este periodo."}
            </p>
            {canEdit && !filtersActive && lookups.data && (
              <SecondaryButton className="mt-4" onClick={() => setPanel({ expense: null, defaultDate: todayIso() })}>
                Registrar el primer gasto
              </SecondaryButton>
            )}
          </div>
        )}

        {list.data && list.data.meta.last_page > 1 && (
          <div className="mt-4 flex items-center justify-between gap-3">
            <SecondaryButton disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Anterior
            </SecondaryButton>
            <span className="text-sm text-muted">
              Página {list.data.meta.current_page} de {list.data.meta.last_page}
            </span>
            <SecondaryButton disabled={page >= list.data.meta.last_page} onClick={() => setPage((p) => p + 1)}>
              Siguiente
            </SecondaryButton>
          </div>
        )}
      </Card>

      {panel && lookups.data && (
        <ExpensePanel
          key={panel.expense?.id ?? "new"}
          expense={panel.expense}
          lookups={lookups.data}
          canEdit={canEdit}
          defaultDate={panel.defaultDate}
          onClose={() => setPanel(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  sub,
  highlight = false,
}: {
  label: string;
  value: string | null;
  sub: string;
  highlight?: boolean;
}) {
  return (
    <div className={`rounded-2xl border p-4 ${highlight ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
      <div className={`text-sm ${highlight ? "text-white/80" : "text-muted"}`}>{label}</div>
      {value === null ? <Skeleton className="mt-2 h-8 w-28" /> : <div className="num mt-1 text-2xl font-bold">{value}</div>}
      <div className={`mt-1 text-xs ${highlight ? "text-white/75" : "text-muted"}`}>{sub}</div>
    </div>
  );
}

function Breakdown({
  rows,
  total,
  loading,
}: {
  rows?: { key: string; label: string; badge?: string; total: string }[];
  total?: string;
  loading: boolean;
}) {
  if (loading || !rows) return <Skeleton className="h-32" />;
  if (rows.length === 0) return <p className="text-sm text-muted">Sin gastos en este mes.</p>;

  const whole = Number(total) || 1;
  return (
    <ul className="flex flex-col gap-3">
      {rows.slice(0, 8).map((r) => {
        const share = (Number(r.total) / whole) * 100;
        return (
          <li key={r.key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">
                {r.label}
                {r.badge && <span className="ml-2 text-xs text-muted">{r.badge}</span>}
              </span>
              <span className="num shrink-0 font-semibold">{formatMXN0(r.total)}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-slate-200">
              <div className="h-1.5 rounded-full bg-accent" style={{ width: `${Math.max(share, 1)}%` }} />
            </div>
          </li>
        );
      })}
      {rows.length > 8 && <li className="text-xs text-muted">y {rows.length - 8} más en la lista de abajo</li>}
    </ul>
  );
}

function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-muted">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
