"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApi, type Channel, type ReservationPage } from "@/lib/api";
import { formatDate, formatMXN, formatMXN0, monthLabel } from "@/lib/format";
import { Card, ChannelBadge, ErrorBanner, PageHeader, Skeleton } from "@/components/ui";
import { ReservationDrawer } from "@/components/ReservationDrawer";

const CHANNELS: { value: "" | Channel; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "airbnb", label: "Airbnb" },
  { value: "booking", label: "Booking" },
  { value: "vrbo", label: "Vrbo" },
  { value: "direct", label: "Directas" },
];

export default function ReservasPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Reservas />
    </Suspense>
  );
}

function Reservas() {
  const initial = useSearchParams();

  // "" = mes en curso (lo resuelve la API), "all" = todos los meses.
  const [month, setMonth] = useState(initial.get("month") ?? "");
  const [channel, setChannel] = useState<"" | Channel>("");
  const [search, setSearch] = useState("");
  const [onlyReview, setOnlyReview] = useState(initial.get("review") === "1");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<number | null>(null);

  const params = new URLSearchParams({ page: String(page) });
  if (month) params.set("month", month);
  if (channel) params.set("channel", channel);
  if (search.trim()) params.set("q", search.trim());
  if (onlyReview) params.set("review", "1");

  const { data, error, loading } = useApi<ReservationPage>(`/api/reservations?${params}`);

  // La exportación lleva los mismos filtros, sin paginar.
  const exportQuery = new URLSearchParams(params);
  exportQuery.delete("page");
  const exportParams = exportQuery.toString();

  const effectiveMonth = data?.meta.month ?? (month || null);
  const allMonths = month === "all";

  function reset<T>(setter: (v: T) => void) {
    return (value: T) => {
      setter(value);
      setPage(1);
    };
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Reservas"
        description={
          allMonths
            ? "Todas las reservas sincronizadas desde Guesty."
            : effectiveMonth
              ? `Reservas con entrada en ${monthLabel(effectiveMonth)}. Toca una para ver su desglose.`
              : "Toca una reserva para ver su desglose."
        }
      />

      <Card className="[&>div]:py-4">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <fieldset>
            <legend className="mb-1.5 text-xs font-medium text-muted">Canal</legend>
            <div className="flex flex-wrap gap-1.5">
              {CHANNELS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  aria-pressed={channel === c.value}
                  onClick={() => reset(setChannel)(c.value)}
                  className={`min-h-11 rounded-lg px-4 text-sm ${
                    channel === c.value
                      ? "bg-brand font-semibold text-white"
                      : "border border-line bg-white hover:bg-slate-50"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="mes" className="mb-1.5 block text-xs font-medium text-muted">
              Mes de entrada
            </label>
            <div className="flex items-center gap-3">
              <input
                id="mes"
                type="month"
                disabled={allMonths}
                value={allMonths ? "" : (month || effectiveMonth || "")}
                onChange={(e) => reset(setMonth)(e.target.value)}
                className="h-11 rounded-lg border border-line bg-white px-3 text-sm disabled:opacity-50"
              />
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={allMonths}
                  onChange={(e) => reset(setMonth)(e.target.checked ? "all" : "")}
                  className="h-4 w-4"
                />
                Todos los meses
              </label>
            </div>
          </div>

          <div>
            <label htmlFor="buscar" className="mb-1.5 block text-xs font-medium text-muted">
              Buscar
            </label>
            <input
              id="buscar"
              type="search"
              value={search}
              onChange={(e) => reset(setSearch)(e.target.value)}
              placeholder="Código de reserva"
              className="h-11 w-52 rounded-lg border border-line bg-white px-3 text-sm"
            />
          </div>

          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={onlyReview}
              onChange={(e) => reset(setOnlyReview)(e.target.checked)}
              className="h-4 w-4"
            />
            Solo con avisos
          </label>
        </div>
      </Card>

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <div className="-mb-3 flex justify-end">
        <a
          href={`/api/reservations/export?${exportParams}`}
          download
          className="inline-flex min-h-11 items-center rounded-lg border border-line bg-white px-4 text-sm font-medium hover:bg-slate-50"
        >
          Exportar a CSV
        </a>
      </div>

      {/* Totales del filtro */}
      <section aria-label="Totales del filtro" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Total label="Reservas" value={data ? `${data.totals.reservations} · ${data.totals.nights} noches` : null} />
        <Total label="Importe bruto" value={data ? formatMXN0(data.totals.gross) : null} />
        <Total label="Comisiones" value={data ? `−${formatMXN0(data.totals.fees)}` : null} />
        <Total label="Depósito neto" value={data ? formatMXN0(data.totals.net) : null} strong />
      </section>

      <Card className="[&>div]:p-0 [&>div]:pb-2">
        <div className="overflow-x-auto px-5">
          <table className="num w-full min-w-[52rem] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="py-3 font-medium">Reserva</th>
                <th className="py-3 font-medium">Canal</th>
                <th className="py-3 font-medium">Propiedad</th>
                <th className="py-3 font-medium">Estancia</th>
                <th className="py-3 text-right font-medium">Bruto</th>
                <th className="py-3 text-right font-medium">Comisiones</th>
                <th className="py-3 text-right font-medium">Depósito neto</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                [0, 1, 2, 3, 4, 5].map((i) => (
                  <tr key={i}>
                    <td colSpan={7} className="py-2">
                      <Skeleton className="h-9" />
                    </td>
                  </tr>
                ))}
              {data?.data.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => setOpenId(r.id)}
                  className="cursor-pointer border-b border-line/70 hover:bg-canvas"
                >
                  <td className="py-3 font-semibold">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenId(r.id);
                      }}
                      className="text-left underline-offset-2 hover:underline"
                    >
                      {r.confirmation_code}
                    </button>
                    {r.warnings.length > 0 && (
                      <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
                        Revisar
                      </span>
                    )}
                  </td>
                  <td className="py-3">
                    <ChannelBadge channel={r.channel} label={r.channel_label} />
                  </td>
                  <td className="py-3">{r.property ?? "—"}</td>
                  <td className="py-3 text-muted">
                    {formatDate(r.check_in)} · {r.nights} {r.nights === 1 ? "noche" : "noches"}
                  </td>
                  <td className="py-3 text-right">{formatMXN(r.gross)}</td>
                  <td className="py-3 text-right text-red-800">
                    {Number(r.host_fee) + Number(r.payment_fee) > 0
                      ? `−${formatMXN(Number(r.host_fee) + Number(r.payment_fee))}`
                      : "—"}
                  </td>
                  <td className="py-3 text-right font-semibold">{formatMXN(r.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data && data.data.length === 0 && (
            <p className="py-10 text-center text-sm text-muted">No hay reservas con estos filtros.</p>
          )}
        </div>

        {data && data.meta.last_page > 1 && (
          <div className="flex items-center justify-between px-5 pt-3 text-sm">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="min-h-11 rounded-lg border border-line px-4 disabled:opacity-40"
            >
              Anterior
            </button>
            <span className="text-muted">
              Página {data.meta.current_page} de {data.meta.last_page} · {data.meta.total} reservas
            </span>
            <button
              type="button"
              disabled={page >= data.meta.last_page}
              onClick={() => setPage((p) => p + 1)}
              className="min-h-11 rounded-lg border border-line px-4 disabled:opacity-40"
            >
              Siguiente
            </button>
          </div>
        )}
      </Card>

      {openId !== null && <ReservationDrawer id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function Total({ label, value, strong = false }: { label: string; value: string | null; strong?: boolean }) {
  return (
    <div className={`rounded-xl border px-4 py-3 ${strong ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
      <div className={`text-xs ${strong ? "text-white/80" : "text-muted"}`}>{label}</div>
      {value === null ? (
        <Skeleton className="mt-1 h-6 w-24" />
      ) : (
        <div className="num mt-0.5 text-lg font-bold">{value}</div>
      )}
    </div>
  );
}
