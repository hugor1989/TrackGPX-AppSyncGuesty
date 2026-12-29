"use client";

import { useState } from "react";
import { useApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { PAYER_KIND_LABELS, TYPE_LABELS, type CatalogKey, type CatalogRow } from "@/lib/expenses";
import { sendJson } from "@/lib/mutate";
import { Card, ErrorBanner, PageHeader, Skeleton } from "@/components/ui";
import { CatalogPanel } from "@/components/CatalogPanel";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Notice, PrimaryButton } from "@/components/form";
import { IconPlus } from "@/components/icons";

const TABS: { key: CatalogKey; label: string; description: string }[] = [
  { key: "categories", label: "Categorías", description: "Clasifican los gastos y los separan en fijos y variables." },
  { key: "payers", label: "Quién pagó", description: "Socios o la empresa. Sirve para saber cuánto adelantó cada quien." },
  { key: "payment-methods", label: "Formas de pago", description: "Efectivo, transferencia, tarjeta…" },
  { key: "vendors", label: "Proveedores", description: "A quién se le compra o se le paga." },
];

export default function CatalogosPage() {
  const { user } = useAuth();
  const canEdit = user?.role === "admin";

  const [tab, setTab] = useState<CatalogKey>("categories");
  const [version, setVersion] = useState(0);
  const [panel, setPanel] = useState<{ row: CatalogRow | null } | null>(null);
  const [toDelete, setToDelete] = useState<CatalogRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error" | "warning"; text: string } | null>(null);

  const { data, error, loading } = useApi<{ data: CatalogRow[] }>(`/api/catalogs/${tab}?v=${version}`);
  const rows = data?.data ?? [];
  const current = TABS.find((t) => t.key === tab)!;

  const reload = () => setVersion((v) => v + 1);

  async function toggleActive(row: CatalogRow) {
    setMessage(null);
    // La API valida igual que al crear, así que se manda el registro completo.
    const body: Record<string, unknown> = { name: row.name, active: !row.active };
    if (tab === "categories") body.type = row.type;
    if (tab === "payers") body.kind = row.kind;
    if (tab === "vendors") Object.assign(body, { tax_id: row.tax_id, phone: row.phone, email: row.email, notes: row.notes });

    const result = await sendJson("PUT", `/api/catalogs/${tab}/${row.id}`, body);
    if (!result.ok) {
      setMessage({ tone: "error", text: result.message ?? "No se pudo actualizar." });
      return;
    }
    reload();
  }

  async function remove() {
    if (!toDelete) return;
    setBusy(true);
    const result = await sendJson("DELETE", `/api/catalogs/${tab}/${toDelete.id}`);
    setBusy(false);
    const name = toDelete.name;
    setToDelete(null);
    if (!result.ok) {
      setMessage({ tone: result.code === "in_use" ? "warning" : "error", text: result.message ?? "No se pudo eliminar." });
      return;
    }
    setMessage({ tone: "success", text: `"${name}" se eliminó.` });
    reload();
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Catálogos"
        description="Las listas que se usan al capturar gastos. Lo que ya se usó no se borra: se desactiva."
        actions={
          canEdit && (
            <PrimaryButton onClick={() => setPanel({ row: null })}>
              <IconPlus className="h-4 w-4" />
              Agregar
            </PrimaryButton>
          )
        }
      />

      {!canEdit && <Notice tone="warning">Tu usuario solo puede consultar los catálogos.</Notice>}

      <div role="tablist" aria-label="Catálogos" className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => {
              setTab(t.key);
              setMessage(null);
            }}
            className={`min-h-11 rounded-lg px-4 text-sm ${
              tab === t.key ? "bg-brand font-semibold text-white" : "border border-line bg-white hover:bg-slate-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {error && <ErrorBanner>{error}</ErrorBanner>}

      <Card title={current.label} description={current.description}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="pb-2.5 font-medium">Nombre</th>
                {tab === "categories" && <th className="pb-2.5 font-medium">Tipo</th>}
                {tab === "payers" && <th className="pb-2.5 font-medium">Es</th>}
                {tab === "vendors" && <th className="pb-2.5 font-medium">RFC</th>}
                {tab === "vendors" && <th className="pb-2.5 font-medium">Contacto</th>}
                <th className="num pb-2.5 text-right font-medium">Usos</th>
                <th className="pb-2.5 pl-4 font-medium">Estado</th>
                {canEdit && <th className="pb-2.5 text-right font-medium">Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {loading &&
                [0, 1, 2, 3].map((i) => (
                  <tr key={i}>
                    <td colSpan={7} className="py-2">
                      <Skeleton className="h-9" />
                    </td>
                  </tr>
                ))}
              {rows.map((r) => (
                <tr key={r.id} className={`border-b border-line/70 ${r.active ? "" : "text-muted"}`}>
                  <td className="py-3 pr-3 font-semibold">{r.name}</td>
                  {tab === "categories" && <td className="py-3 pr-3">{r.type ? TYPE_LABELS[r.type] : ""}</td>}
                  {tab === "payers" && <td className="py-3 pr-3">{r.kind ? PAYER_KIND_LABELS[r.kind] : ""}</td>}
                  {tab === "vendors" && <td className="py-3 pr-3">{r.tax_id ?? "—"}</td>}
                  {tab === "vendors" && (
                    <td className="py-3 pr-3 text-xs">
                      {[r.phone, r.email].filter(Boolean).join(" · ") || "—"}
                    </td>
                  )}
                  <td className="num py-3 text-right">{r.usage}</td>
                  <td className="py-3 pl-4">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        r.active ? "bg-emerald-100 text-emerald-900" : "bg-slate-100 text-muted"
                      }`}
                    >
                      {r.active ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  {canEdit && (
                    <td className="py-1.5 text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setPanel({ row: r })}
                          className="min-h-11 rounded-lg px-3 text-sm font-medium hover:bg-slate-100"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleActive(r)}
                          className="min-h-11 rounded-lg px-3 text-sm font-medium hover:bg-slate-100"
                        >
                          {r.active ? "Desactivar" : "Activar"}
                        </button>
                        {r.usage === 0 && (
                          <button
                            type="button"
                            onClick={() => setToDelete(r)}
                            className="min-h-11 rounded-lg px-3 text-sm font-medium text-red-700 hover:bg-red-50"
                          >
                            Eliminar
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data && rows.length === 0 && <p className="py-8 text-center text-sm text-muted">Aún no hay registros.</p>}
      </Card>

      {panel && (
        <CatalogPanel
          key={`${tab}-${panel.row?.id ?? "new"}`}
          catalog={tab}
          row={panel.row}
          onClose={() => setPanel(null)}
          onChanged={reload}
        />
      )}

      {toDelete && (
        <ConfirmDialog
          title={`¿Eliminar "${toDelete.name}"?`}
          message="Nadie lo está usando todavía, así que se puede borrar sin afectar el historial."
          confirmLabel="Sí, eliminar"
          danger
          busy={busy}
          onConfirm={() => void remove()}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  );
}
