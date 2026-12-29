"use client";

import { useState } from "react";
import { useApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { TYPE_LABELS, todayIso, type ExpenseSummary, type Lookups, type RecurringExpense } from "@/lib/expenses";
import { formatDate, formatMXN, monthLabel } from "@/lib/format";
import { sendJson } from "@/lib/mutate";
import { Card, ErrorBanner, PageHeader, Skeleton } from "@/components/ui";
import { RecurringPanel } from "@/components/RecurringPanel";
import { Notice, PrimaryButton, SecondaryButton, inputClass } from "@/components/form";
import { IconPlus } from "@/components/icons";

export default function RecurrentesPage() {
  const { user } = useAuth();
  const canEdit = user?.role === "admin";

  const [version, setVersion] = useState(0);
  const [panel, setPanel] = useState<{ template: RecurringExpense | null; defaultDate: string } | null>(null);
  const [genMonth, setGenMonth] = useState("");
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const list = useApi<{ data: RecurringExpense[] }>(`/api/recurring-expenses?v=${version}`);
  const lookups = useApi<Lookups>("/api/lookups");
  // Solo para saber cuál es el mes en curso según el servidor.
  const current = useApi<ExpenseSummary>("/api/expenses/summary");

  const month = genMonth || current.data?.month || "";
  const rows = list.data?.data ?? [];
  const monthlyTotal = rows.filter((r) => r.active).reduce((sum, r) => sum + Number(r.amount), 0);

  async function generate() {
    if (!month) {
      setResult({ tone: "error", text: "Elige el mes que quieres generar." });
      return;
    }
    setGenerating(true);
    setResult(null);
    const res = await sendJson<{ created: number; message: string }>("POST", "/api/recurring-expenses/generate", { month });
    setGenerating(false);
    if (!res.ok || !res.data) {
      setResult({ tone: "error", text: res.errors.month ?? res.message ?? "No se pudo generar." });
      return;
    }
    setResult({ tone: "success", text: res.data.message });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Gastos recurrentes"
        description="Renta, luz, nómina y todo lo que se paga cada mes. Se crean solos y no se duplican."
        actions={
          canEdit &&
          lookups.data && (
            <PrimaryButton onClick={() => setPanel({ template: null, defaultDate: todayIso() })}>
              <IconPlus className="h-4 w-4" />
              Nuevo recurrente
            </PrimaryButton>
          )
        }
      />

      {list.error && <ErrorBanner>{list.error}</ErrorBanner>}

      {canEdit && (
        <Card
          title="Generar los gastos de un mes"
          description="El sistema lo hace solo cada día a las 6:00. Úsalo si necesitas adelantarlo o regenerar un mes."
        >
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="gen-month" className="mb-1.5 block text-xs font-medium text-muted">
                Mes
              </label>
              <input
                id="gen-month"
                type="month"
                value={month}
                onChange={(e) => setGenMonth(e.target.value)}
                className={`${inputClass} w-48`}
              />
            </div>
            <SecondaryButton disabled={generating} onClick={() => void generate()}>
              {generating ? "Generando…" : month ? `Generar ${monthLabel(month)}` : "Generar mes"}
            </SecondaryButton>
          </div>
          {result && (
            <div className="mt-4">
              <Notice tone={result.tone}>{result.text}</Notice>
            </div>
          )}
        </Card>
      )}

      <Card
        title="Plantillas"
        description={rows.length > 0 ? `${formatMXN(monthlyTotal)} al mes entre las plantillas activas.` : undefined}
      >
        <div className="overflow-x-auto">
          <table className="num w-full min-w-[52rem] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="pb-2.5 font-medium">Concepto</th>
                <th className="pb-2.5 font-medium">Categoría</th>
                <th className="pb-2.5 font-medium">Propiedad</th>
                <th className="pb-2.5 font-medium">Pagó</th>
                <th className="pb-2.5 text-center font-medium">Día</th>
                <th className="pb-2.5 font-medium">Vigencia</th>
                <th className="pb-2.5 text-right font-medium">Importe</th>
                <th className="pb-2.5 pl-4 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody>
              {list.loading &&
                [0, 1, 2].map((i) => (
                  <tr key={i}>
                    <td colSpan={8} className="py-2">
                      <Skeleton className="h-9" />
                    </td>
                  </tr>
                ))}
              {rows.map((r) => (
                <tr key={r.id} className={`border-b border-line/70 hover:bg-slate-50 ${r.active ? "" : "text-muted"}`}>
                  <td className="py-3 pr-3">
                    <button
                      type="button"
                      disabled={!canEdit || !lookups.data}
                      onClick={() => setPanel({ template: r, defaultDate: todayIso() })}
                      className="min-h-11 text-left font-semibold disabled:cursor-default"
                    >
                      {r.concept}
                    </button>
                    {r.vendor && <div className="text-xs font-normal text-muted">{r.vendor}</div>}
                  </td>
                  <td className="py-3 pr-3">
                    {r.category}
                    {r.category_type && <div className="text-xs text-muted">{TYPE_LABELS[r.category_type]}</div>}
                  </td>
                  <td className="py-3 pr-3">{r.property ?? "General"}</td>
                  <td className="py-3 pr-3">{r.payer}</td>
                  <td className="py-3 text-center">{r.day_of_month}</td>
                  <td className="py-3 pr-3 text-xs">
                    {formatDate(r.starts_on)} → {r.ends_on ? formatDate(r.ends_on) : "sin fin"}
                  </td>
                  <td className="py-3 text-right font-semibold">{formatMXN(r.amount)}</td>
                  <td className="py-3 pl-4">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        r.active ? "bg-emerald-100 text-emerald-900" : "bg-slate-100 text-muted"
                      }`}
                    >
                      {r.active ? "Activa" : "Pausada"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {list.data && rows.length === 0 && (
          <p className="py-8 text-center text-sm text-muted">
            Aún no hay plantillas. {canEdit ? "Crea una para la renta, la luz o la nómina." : ""}
          </p>
        )}
      </Card>

      {panel && lookups.data && (
        <RecurringPanel
          key={panel.template?.id ?? "new"}
          template={panel.template}
          lookups={lookups.data}
          defaultDate={panel.defaultDate}
          onClose={() => setPanel(null)}
          onChanged={() => setVersion((v) => v + 1)}
        />
      )}
    </div>
  );
}
