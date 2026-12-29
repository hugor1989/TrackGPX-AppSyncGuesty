"use client";

import Link from "next/link";
import { useState } from "react";
import { CHANNEL_COLORS, useApi, type Summary } from "@/lib/api";
import { formatMXN, formatMXN0, formatPct, monthLabel, monthShort, shiftMonth } from "@/lib/format";
import { Card, ChannelBadge, ErrorBanner, PageHeader, Skeleton } from "@/components/ui";
import { IconChevron } from "@/components/icons";

const PROPERTY_ROWS = 10;

export default function ResumenPage() {
  // Sin mes elegido, la API usa el mes en curso y lo devuelve en la respuesta.
  const [selected, setSelected] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const { data, error, loading } = useApi<Summary>(selected ? `/api/summary?month=${selected}` : "/api/summary");

  const month = selected ?? data?.month ?? null;
  const t = data?.totals;
  const fees = t ? Number(t.host_fee) + Number(t.payment_fee) : 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Resumen financiero"
        description={
          month
            ? `Ingresos de ${monthLabel(month)}, según la fecha de entrada de cada reserva.`
            : "Ingresos del mes, según la fecha de entrada de cada reserva."
        }
        actions={
          month && (
            <div className="flex items-center gap-1.5" role="group" aria-label="Mes">
              <button
                type="button"
                onClick={() => setSelected(shiftMonth(month, -1))}
                aria-label="Mes anterior"
                className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-white hover:bg-slate-50"
              >
                <IconChevron direction="left" className="h-4 w-4" />
              </button>
              <input
                type="month"
                value={month}
                onChange={(e) => e.target.value && setSelected(e.target.value)}
                aria-label="Elegir mes"
                className="h-11 rounded-lg border border-line bg-white px-3 text-sm"
              />
              <button
                type="button"
                onClick={() => setSelected(shiftMonth(month, 1))}
                aria-label="Mes siguiente"
                className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-white hover:bg-slate-50"
              >
                <IconChevron direction="right" className="h-4 w-4" />
              </button>
            </div>
          )
        }
      />

      {error && (
        <ErrorBanner>
          {error}. Revisa que el backend esté en línea y que ya se haya corrido <code>php artisan guesty:sync</code>.
        </ErrorBanner>
      )}

      {/* Indicadores */}
      <section aria-label="Indicadores" className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi
          label="Ingreso neto"
          value={t ? formatMXN0(t.net) : null}
          sub="Lo que se espera depositar"
          highlight
          loading={loading}
        />
        <Kpi
          label="Reservas"
          value={t ? String(t.reservations) : null}
          sub={t ? `${t.nights} noches vendidas` : ""}
          loading={loading}
        />
        <Kpi
          label="Gastos"
          value={t ? formatMXN0(t.expenses) : null}
          sub={
            t && Number(t.unassigned_expenses) > 0
              ? `${formatMXN0(t.unassigned_expenses)} son generales`
              : "Fijos y variables"
          }
          loading={loading}
          href="/gastos"
        />
        <Kpi
          label="Utilidad"
          value={t ? formatMXN0(t.profit) : null}
          sub="Ingreso neto menos gastos"
          loading={loading}
          tone={t ? (Number(t.profit) < 0 ? "negative" : "positive") : undefined}
        />
        <Kpi
          label="Comisiones"
          value={t ? formatMXN0(fees) : null}
          sub={t ? `${formatPct(fees, Number(t.gross))} del importe bruto` : ""}
          loading={loading}
        />
        <div className="flex flex-col justify-between rounded-2xl border border-line bg-white p-4">
          <div className="text-sm text-muted">Por revisar</div>
          {loading || !data ? (
            <Skeleton className="mt-2 h-8 w-16" />
          ) : (
            <div
              className={`num mt-1 text-2xl font-bold ${data.needs_review > 0 ? "text-amber-800" : "text-emerald-800"}`}
            >
              {data.needs_review}
            </div>
          )}
          <div className="mt-1 text-xs text-muted">
            {data && data.needs_review > 0 ? (
              <Link href={`/reservas?month=${month}&review=1`} className="font-medium text-accent underline">
                Ver reservas con avisos
              </Link>
            ) : (
              "Sin avisos en este mes"
            )}
          </div>
        </div>
      </section>

      {/* Desglose por canal */}
      <Card
        title="Desglose por canal"
        description="De cada peso que pagó el huésped, cuánto se queda el canal y cuánto llega al banco."
      >
        <div className="overflow-x-auto">
          <table className="num w-full min-w-[46rem] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="pb-2.5 font-medium">Canal</th>
                <th className="pb-2.5 text-right font-medium">Reservas</th>
                <th className="pb-2.5 text-right font-medium">Noches</th>
                <th className="pb-2.5 text-right font-medium">Importe bruto</th>
                <th className="pb-2.5 text-right font-medium">Comisión del canal</th>
                <th className="pb-2.5 text-right font-medium">Comisión por cobro</th>
                <th className="pb-2.5 text-right font-medium">Depósito neto</th>
                <th className="pb-2.5 text-right font-medium">Se queda el canal</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                [0, 1, 2].map((i) => (
                  <tr key={i}>
                    <td colSpan={8} className="py-2">
                      <Skeleton className="h-8" />
                    </td>
                  </tr>
                ))}
              {data?.by_channel.map((c) => (
                <tr key={c.channel} className="border-b border-line/70">
                  <td className="py-3">
                    <ChannelBadge channel={c.channel} label={c.label} />
                  </td>
                  <td className="py-3 text-right">{c.reservations}</td>
                  <td className="py-3 text-right">{c.nights}</td>
                  <td className="py-3 text-right">{formatMXN(c.gross)}</td>
                  <td className="py-3 text-right text-red-800">−{formatMXN(c.host_fee)}</td>
                  <td className="py-3 text-right text-red-800">−{formatMXN(c.payment_fee)}</td>
                  <td className="py-3 text-right font-semibold">{formatMXN(c.net)}</td>
                  <td className="py-3 text-right text-muted">
                    {formatPct(Number(c.host_fee) + Number(c.payment_fee), Number(c.gross))}
                  </td>
                </tr>
              ))}
            </tbody>
            {t && data && data.by_channel.length > 0 && (
              <tfoot>
                <tr className="font-semibold">
                  <td className="pt-3">Total</td>
                  <td className="pt-3 text-right">{t.reservations}</td>
                  <td className="pt-3 text-right">{t.nights}</td>
                  <td className="pt-3 text-right">{formatMXN(t.gross)}</td>
                  <td className="pt-3 text-right text-red-800">−{formatMXN(t.host_fee)}</td>
                  <td className="pt-3 text-right text-red-800">−{formatMXN(t.payment_fee)}</td>
                  <td className="pt-3 text-right">{formatMXN(t.net)}</td>
                  <td className="pt-3 text-right text-muted">{formatPct(fees, Number(t.gross))}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {data && data.by_channel.length === 0 && <Empty text="Sin reservas en este mes." />}

        {data && data.by_channel.length > 0 && t && (
          <div className="mt-5">
            <div className="mb-1.5 text-xs text-muted">Participación de cada canal en el depósito neto</div>
            <div className="flex h-3 overflow-hidden rounded-full bg-slate-200" role="img" aria-label="Participación por canal">
              {data.by_channel.map((c) => (
                <div
                  key={c.channel}
                  title={`${c.label}: ${formatPct(Number(c.net), Number(t.net))}`}
                  style={{ width: `${(Number(c.net) / Number(t.net)) * 100}%`, background: CHANNEL_COLORS[c.channel] }}
                />
              ))}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
              {data.by_channel.map((c) => (
                <li key={c.channel} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: CHANNEL_COLORS[c.channel] }} />
                  {c.label} {formatPct(Number(c.net), Number(t.net))}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {/* Tendencia anual */}
      <Card title={`Ingresos y gastos por mes${month ? `, ${month.slice(0, 4)}` : ""}`} description="Barra oscura: ingreso neto. Barra de color: gastos. Toca un mes para verlo en detalle.">
        {data ? <MonthChart data={data} selected={month} onSelect={setSelected} /> : <Skeleton className="h-48" />}
      </Card>

      {/* Propiedades */}
      <Card title="Rentabilidad por propiedad" description="Depósito neto menos los gastos asignados a cada propiedad. Ordenadas por utilidad.">
        <div className="overflow-x-auto">
          <table className="num w-full min-w-[46rem] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="pb-2.5 font-medium">Propiedad</th>
                <th className="pb-2.5 text-right font-medium">Reservas</th>
                <th className="pb-2.5 text-right font-medium">Noches</th>
                <th className="pb-2.5 text-right font-medium">Depósito neto</th>
                <th className="pb-2.5 text-right font-medium">Gastos</th>
                <th className="pb-2.5 text-right font-medium">Utilidad</th>
                <th className="w-40 pb-2.5 pl-6 font-medium">% del ingreso</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                [0, 1, 2, 3].map((i) => (
                  <tr key={i}>
                    <td colSpan={7} className="py-2">
                      <Skeleton className="h-8" />
                    </td>
                  </tr>
                ))}
              {data?.by_property.slice(0, showAll ? undefined : PROPERTY_ROWS).map((p) => {
                const share = t && Number(t.net) ? (Number(p.net) / Number(t.net)) * 100 : 0;
                return (
                  <tr key={p.property_id ?? p.name} className="border-b border-line/70">
                    <td className="py-3 font-semibold">{p.name}</td>
                    <td className="py-3 text-right">{p.reservations}</td>
                    <td className="py-3 text-right">{p.nights}</td>
                    <td className="py-3 text-right font-semibold">{formatMXN(p.net)}</td>
                    <td className="py-3 text-right text-red-800">
                      {Number(p.expenses) > 0 ? `−${formatMXN(p.expenses)}` : "—"}
                    </td>
                    <td
                      className={`py-3 text-right font-semibold ${Number(p.profit) < 0 ? "text-red-800" : "text-emerald-800"}`}
                    >
                      {formatMXN(p.profit)}
                    </td>
                    <td className="py-3 pl-6">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-slate-200">
                          <div className="h-2 rounded-full bg-accent" style={{ width: `${Math.min(share * 3, 100)}%` }} />
                        </div>
                        <span className="w-10 text-right text-xs text-muted">{share.toFixed(1)}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {data && data.by_property.length === 0 && <Empty text="Sin reservas en este mes." />}
        {t && Number(t.unassigned_expenses) > 0 && (
          <p className="mt-3 text-sm text-muted">
            Además hay {formatMXN(t.unassigned_expenses)} en gastos generales que no se asignan a una propiedad; ya
            están restados de la utilidad total del mes.
          </p>
        )}
        {data && data.by_property.length > PROPERTY_ROWS && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="mt-3 min-h-11 rounded-lg border border-line px-4 text-sm font-medium hover:bg-slate-50"
          >
            {showAll ? "Mostrar menos" : `Ver las ${data.by_property.length} propiedades`}
          </button>
        )}
      </Card>
    </div>
  );
}

function Kpi({
  label,
  value,
  sub,
  loading,
  highlight = false,
  tone,
  href,
}: {
  label: string;
  value: string | null;
  sub: string;
  loading: boolean;
  highlight?: boolean;
  tone?: "positive" | "negative";
  href?: string;
}) {
  const valueColor = tone === "negative" ? "text-red-800" : tone === "positive" ? "text-emerald-800" : "";
  const body = (
    <>
      <div className={`text-sm ${highlight ? "text-white/80" : "text-muted"}`}>{label}</div>
      {loading || value === null ? (
        <Skeleton className="mt-2 h-8 w-28" />
      ) : (
        <div className={`num mt-1 text-2xl font-bold ${valueColor}`}>{value}</div>
      )}
      <div className={`mt-1 text-xs ${highlight ? "text-white/75" : "text-muted"}`}>{sub}</div>
    </>
  );
  const cls = `block rounded-2xl border p-4 ${highlight ? "border-brand bg-brand text-white" : "border-line bg-white"}`;

  return href ? (
    <Link href={href} className={`${cls} hover:border-slate-300`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function MonthChart({
  data,
  selected,
  onSelect,
}: {
  data: Summary;
  selected: string | null;
  onSelect: (month: string) => void;
}) {
  const max = Math.max(...data.by_month.flatMap((m) => [Number(m.net), Number(m.expenses)]), 1);
  const bar = (value: number) => `${Math.max((value / max) * 100, value > 0 ? 3 : 0.5)}%`;

  return (
    <div className="flex h-56 items-end gap-1.5 sm:gap-3" role="group" aria-label="Ingreso neto y gastos por mes">
      {data.by_month.map((m) => {
        const net = Number(m.net);
        const expenses = Number(m.expenses);
        const active = m.month === selected;
        return (
          <button
            key={m.month}
            type="button"
            onClick={() => onSelect(m.month)}
            aria-label={`${monthShort(m.month)}: ingreso ${formatMXN0(net)}, gastos ${formatMXN0(expenses)}`}
            aria-pressed={active}
            className="group flex h-full min-w-0 flex-1 flex-col justify-end gap-1.5"
          >
            <span className={`num truncate text-center text-[11px] ${active ? "font-semibold" : "text-muted"}`}>
              {net > 0 ? formatMXN0(net) : ""}
            </span>
            <span className="flex w-full flex-1 items-end gap-0.5">
              <span
                className={`w-1/2 rounded-t-md transition-colors ${active ? "bg-brand" : "bg-slate-400 group-hover:bg-slate-500"}`}
                style={{ height: bar(net) }}
              />
              <span
                className={`w-1/2 rounded-t-md transition-colors ${active ? "bg-accent" : "bg-teal-300 group-hover:bg-teal-400"}`}
                style={{ height: bar(expenses) }}
              />
            </span>
            <span className={`text-center text-xs ${active ? "font-semibold" : "text-muted"}`}>
              {monthShort(m.month)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="py-6 text-sm text-muted">{text}</p>;
}
