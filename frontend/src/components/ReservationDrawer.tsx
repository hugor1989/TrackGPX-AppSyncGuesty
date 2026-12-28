"use client";

import { useEffect, useRef } from "react";
import { STATUS_LABELS, useApi, type BreakdownItem, type ReservationDetail } from "@/lib/api";
import { formatDate, formatMXN } from "@/lib/format";
import { ChannelBadge, ErrorBanner, Skeleton } from "@/components/ui";
import { IconClose } from "@/components/icons";

export function ReservationDrawer({ id, onClose }: { id: number; onClose: () => void }) {
  const { data, error, loading } = useApi<{ data: ReservationDetail }>(`/api/reservations/${id}`);
  const closeRef = useRef<HTMLButtonElement>(null);
  const r = data?.data;

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Cerrar detalle" onClick={onClose} className="absolute inset-0 bg-black/40" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Detalle de la reserva"
        className="relative flex h-full w-full max-w-lg flex-col overflow-y-auto bg-white shadow-2xl"
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-line bg-white px-6 py-5">
          <div className="min-w-0">
            {r ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <ChannelBadge channel={r.channel} label={r.channel_label} />
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-muted">
                    {STATUS_LABELS[r.status] ?? r.status}
                  </span>
                </div>
                <h2 className="mt-2 truncate text-xl font-bold">{r.confirmation_code}</h2>
                <p className="mt-0.5 text-sm text-muted">
                  {r.property ?? "Sin propiedad"} · {formatDate(r.check_in)} → {formatDate(r.check_out)} · {r.nights}{" "}
                  {r.nights === 1 ? "noche" : "noches"}
                </p>
              </>
            ) : (
              <Skeleton className="h-16 w-64" />
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line hover:bg-slate-50"
          >
            <IconClose />
          </button>
        </header>

        <div className="flex flex-col gap-7 px-6 py-6">
          {error && <ErrorBanner>{error}</ErrorBanner>}
          {loading && <Skeleton className="h-64" />}

          {r && (
            <>
              <section aria-labelledby="calc-title">
                <h3 id="calc-title" className="text-sm font-semibold">
                  Cómo se llega al depósito esperado
                </h3>
                <ol className="mt-3 flex flex-col gap-1">
                  {r.breakdown.steps.map((step) => (
                    <li
                      key={step.label}
                      className={`rounded-xl px-4 py-3 ${step.kind === "total" ? "bg-brand text-white" : "bg-canvas"}`}
                    >
                      <div className="flex items-baseline justify-between gap-4">
                        <span className={`text-sm ${step.kind === "total" ? "font-bold" : "font-medium"}`}>
                          {step.kind === "minus" && <span aria-hidden="true">− </span>}
                          {step.kind === "plus" && <span aria-hidden="true">+ </span>}
                          {step.kind === "total" && <span aria-hidden="true">= </span>}
                          {step.label}
                        </span>
                        <span
                          className={`num whitespace-nowrap text-base font-semibold ${
                            step.kind === "minus" ? "text-red-800" : ""
                          }`}
                        >
                          {step.kind === "minus" ? "−" : ""}
                          {formatMXN(step.amount)}
                        </span>
                      </div>
                      {step.note && (
                        <p className={`mt-1 text-xs ${step.kind === "total" ? "text-white/80" : "text-muted"}`}>
                          {step.note}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
                {Number(r.taxes) > 0 && (
                  <p className="mt-3 text-xs text-muted">
                    Impuestos reportados en la reserva: {formatMXN(r.taxes)}. Ya vienen incluidos en los importes de
                    arriba; no se suman otra vez.
                  </p>
                )}
              </section>

              {r.warnings.length > 0 && (
                <section aria-labelledby="warn-title" className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <h3 id="warn-title" className="text-sm font-semibold text-amber-900">
                    Revisar esta reserva
                  </h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">
                    {r.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </section>
              )}

              <ItemsTable title="Conceptos que reporta Guesty" items={r.breakdown.guesty_items} />
              <ItemsTable title="Conceptos que reporta el canal" items={r.breakdown.channel_items} />

              <section aria-labelledby="pay-title">
                <h3 id="pay-title" className="text-sm font-semibold">
                  Pagos registrados en Guesty
                </h3>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-canvas p-3">
                    <dt className="text-xs text-muted">Pagado</dt>
                    <dd className="num mt-0.5 font-semibold">
                      {r.breakdown.payments.paid !== null ? formatMXN(r.breakdown.payments.paid) : "—"}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-canvas p-3">
                    <dt className="text-xs text-muted">Saldo pendiente</dt>
                    <dd className="num mt-0.5 font-semibold">
                      {r.breakdown.payments.balance !== null ? formatMXN(r.breakdown.payments.balance) : "—"}
                    </dd>
                  </div>
                </dl>
                {(r.channel === "booking" || r.channel === "airbnb") && (
                  <p className="mt-2 text-xs text-muted">
                    {r.channel_label} no marca el pago en Guesty, por eso aparece en cero. El cobro real se confirma
                    contra el depósito del banco (conciliación bancaria).
                  </p>
                )}
              </section>

              <details className="rounded-xl border border-line">
                <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
                  Campos de Guesty usados en el cálculo
                </summary>
                <div className="border-t border-line px-4 py-3">
                  <table className="w-full text-xs">
                    <tbody>
                      {r.breakdown.raw_fields.map((f) => (
                        <tr key={f.key} className="border-b border-line/60 last:border-0">
                          <td className="py-1.5 pr-3 font-mono text-muted">{f.key}</td>
                          <td className="num py-1.5 text-right font-mono">{f.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

function ItemsTable({ title, items }: { title: string; items: BreakdownItem[] }) {
  if (items.length === 0) return null;

  return (
    <section>
      <h3 className="text-sm font-semibold">{title}</h3>
      <table className="num mt-3 w-full text-sm">
        <tbody>
          {items.map((item, i) => (
            <tr key={`${item.title}-${i}`} className="border-b border-line/70 last:border-0">
              <td className="py-2 pr-3">
                {item.title}
                {item.type && item.type !== item.title && (
                  <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                    {item.type}
                  </span>
                )}
              </td>
              <td className="py-2 text-right font-medium">{formatMXN(item.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
