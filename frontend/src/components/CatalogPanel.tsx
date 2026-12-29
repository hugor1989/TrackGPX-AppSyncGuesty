"use client";

import { useState } from "react";
import { PAYER_KIND_LABELS, type CatalogKey, type CatalogRow } from "@/lib/expenses";
import { sendJson, type FieldErrors } from "@/lib/mutate";
import { SidePanel } from "@/components/SidePanel";
import { Field, Notice, PrimaryButton, SecondaryButton, inputClass, textareaClass } from "@/components/form";

const SINGULAR: Record<CatalogKey, string> = {
  categories: "categoría",
  payers: "pagador",
  "payment-methods": "forma de pago",
  vendors: "proveedor",
};

const NEW_LABELS: Record<CatalogKey, string> = {
  categories: "Nueva categoría",
  payers: "Nuevo pagador",
  "payment-methods": "Nueva forma de pago",
  vendors: "Nuevo proveedor",
};

type FormState = {
  name: string;
  type: "fixed" | "variable";
  kind: "partner" | "company";
  tax_id: string;
  phone: string;
  email: string;
  notes: string;
  active: boolean;
};

function toForm(row: CatalogRow | null): FormState {
  return {
    name: row?.name ?? "",
    type: row?.type ?? "variable",
    kind: row?.kind ?? "partner",
    tax_id: row?.tax_id ?? "",
    phone: row?.phone ?? "",
    email: row?.email ?? "",
    notes: row?.notes ?? "",
    active: row?.active ?? true,
  };
}

/** Datos que acepta la API según el catálogo. */
function catalogBody(catalog: CatalogKey, f: FormState): Record<string, unknown> {
  switch (catalog) {
    case "categories":
      return { name: f.name.trim(), type: f.type, active: f.active };
    case "payers":
      return { name: f.name.trim(), kind: f.kind, active: f.active };
    case "payment-methods":
      return { name: f.name.trim(), active: f.active };
    case "vendors":
      return {
        name: f.name.trim(),
        tax_id: f.tax_id.trim() || null,
        phone: f.phone.trim() || null,
        email: f.email.trim() || null,
        notes: f.notes.trim() || null,
        active: f.active,
      };
  }
}

export function CatalogPanel({
  catalog,
  row,
  onClose,
  onChanged,
}: {
  catalog: CatalogKey;
  row: CatalogRow | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(row));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => {
      if (!e[key]) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });
  }

  async function save() {
    const found: FieldErrors = {};
    if (!form.name.trim()) found.name = "Escribe un nombre.";
    if (catalog === "vendors") {
      const rfc = form.tax_id.trim();
      if (rfc && !/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/i.test(rfc)) found.tax_id = "El RFC no tiene un formato válido.";
      const mail = form.email.trim();
      if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) found.email = "El correo no es válido.";
    }
    setErrors(found);
    setGeneral(null);
    if (Object.keys(found).length > 0) {
      setGeneral("Revisa los campos marcados.");
      return;
    }

    setBusy(true);
    const body = catalogBody(catalog, form);
    const result = row
      ? await sendJson("PUT", `/api/catalogs/${catalog}/${row.id}`, body)
      : await sendJson("POST", `/api/catalogs/${catalog}`, body);
    setBusy(false);

    if (!result.ok) {
      setErrors(result.errors);
      setGeneral(Object.keys(result.errors).length > 0 ? "Revisa los campos marcados." : result.message);
      return;
    }
    onChanged();
    onClose();
  }

  const noun = SINGULAR[catalog];

  return (
    <SidePanel
      title={row ? `Editar ${noun}` : `${NEW_LABELS[catalog]}`}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>Cancelar</SecondaryButton>
          <PrimaryButton busy={busy} onClick={() => void save()}>
            Guardar
          </PrimaryButton>
        </div>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex flex-col gap-5"
      >
        {general && <Notice tone="error">{general}</Notice>}

        <Field id="cat-name" label="Nombre" required error={errors.name}>
          <input
            id="cat-name"
            type="text"
            maxLength={catalog === "vendors" ? 120 : 80}
            value={form.name}
            aria-invalid={!!errors.name}
            onChange={(e) => set("name", e.target.value)}
            className={inputClass}
          />
        </Field>

        {catalog === "categories" && (
          <Field
            id="cat-type"
            label="Tipo de gasto"
            required
            error={errors.type}
            hint="Fijo: se paga igual cada mes (renta, luz). Variable: cambia según la operación."
          >
            <select
              id="cat-type"
              value={form.type}
              onChange={(e) => set("type", e.target.value as FormState["type"])}
              className={inputClass}
            >
              <option value="fixed">Fijo</option>
              <option value="variable">Variable</option>
            </select>
          </Field>
        )}

        {catalog === "payers" && (
          <Field id="cat-kind" label="Quién es" required error={errors.kind}>
            <select
              id="cat-kind"
              value={form.kind}
              onChange={(e) => set("kind", e.target.value as FormState["kind"])}
              className={inputClass}
            >
              {(Object.keys(PAYER_KIND_LABELS) as (keyof typeof PAYER_KIND_LABELS)[]).map((k) => (
                <option key={k} value={k}>
                  {PAYER_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </Field>
        )}

        {catalog === "vendors" && (
          <>
            <Field id="cat-rfc" label="RFC" error={errors.tax_id} hint="Opcional. 12 o 13 caracteres.">
              <input
                id="cat-rfc"
                type="text"
                maxLength={13}
                value={form.tax_id}
                aria-invalid={!!errors.tax_id}
                onChange={(e) => set("tax_id", e.target.value.toUpperCase())}
                className={inputClass}
              />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="cat-phone" label="Teléfono" error={errors.phone}>
                <input
                  id="cat-phone"
                  type="tel"
                  maxLength={30}
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field id="cat-email" label="Correo" error={errors.email}>
                <input
                  id="cat-email"
                  type="email"
                  value={form.email}
                  aria-invalid={!!errors.email}
                  onChange={(e) => set("email", e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
            <Field id="cat-notes" label="Notas" error={errors.notes}>
              <textarea
                id="cat-notes"
                rows={3}
                maxLength={2000}
                value={form.notes}
                onChange={(e) => set("notes", e.target.value)}
                className={textareaClass}
              />
            </Field>
          </>
        )}

        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => set("active", e.target.checked)}
            className="h-4 w-4"
          />
          Activo (si lo desactivas ya no aparece al capturar gastos, pero se conserva el historial)
        </label>
      </form>
    </SidePanel>
  );
}
