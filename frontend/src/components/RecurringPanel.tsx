"use client";

import { useState } from "react";
import { validateAmount, type Lookups, type RecurringExpense } from "@/lib/expenses";
import { sendJson, type FieldErrors } from "@/lib/mutate";
import { SidePanel } from "@/components/SidePanel";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Field, Notice, PrimaryButton, SecondaryButton, inputClass, textareaClass } from "@/components/form";

type FormState = {
  concept: string;
  amount: string;
  day_of_month: string;
  starts_on: string;
  ends_on: string;
  category_id: string;
  property_id: string;
  vendor_id: string;
  payer_id: string;
  payment_method_id: string;
  active: boolean;
  notes: string;
};

function toForm(r: RecurringExpense | null, defaultDate: string, lookups: Lookups): FormState {
  if (r) {
    return {
      concept: r.concept,
      amount: r.amount,
      day_of_month: String(r.day_of_month),
      starts_on: r.starts_on,
      ends_on: r.ends_on ?? "",
      category_id: String(r.category_id),
      property_id: r.property_id ? String(r.property_id) : "",
      vendor_id: r.vendor_id ? String(r.vendor_id) : "",
      payer_id: String(r.payer_id),
      payment_method_id: r.payment_method_id ? String(r.payment_method_id) : "",
      active: r.active,
      notes: r.notes ?? "",
    };
  }
  const activePayers = lookups.payers.filter((p) => p.active);
  return {
    concept: "",
    amount: "",
    day_of_month: "1",
    starts_on: defaultDate.slice(0, 8) + "01",
    ends_on: "",
    category_id: "",
    property_id: "",
    vendor_id: "",
    payer_id: activePayers.length === 1 ? String(activePayers[0].id) : "",
    payment_method_id: "",
    active: true,
    notes: "",
  };
}

type Option = { id: number; name: string; active?: boolean };
const options = (list: Option[], selected: string) => list.filter((o) => o.active !== false || String(o.id) === selected);

export function RecurringPanel({
  template,
  lookups,
  defaultDate,
  onClose,
  onChanged,
}: {
  template: RecurringExpense | null;
  lookups: Lookups;
  defaultDate: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(template, defaultDate, lookups));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [askDelete, setAskDelete] = useState(false);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => {
      if (!e[key]) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });
  }

  function validate(): FieldErrors {
    const found: FieldErrors = {};
    if (!form.concept.trim()) found.concept = "Describe el gasto.";
    const amountError = validateAmount(form.amount);
    if (amountError) found.amount = amountError;
    const day = Number(form.day_of_month);
    if (!Number.isInteger(day) || day < 1 || day > 31) found.day_of_month = "El día debe estar entre 1 y 31.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.starts_on)) found.starts_on = "Indica desde cuándo aplica.";
    if (form.ends_on && form.starts_on && form.ends_on < form.starts_on) {
      found.ends_on = "La fecha final no puede ser anterior al inicio.";
    }
    if (!form.category_id) found.category_id = "Elige una categoría.";
    if (!form.payer_id) found.payer_id = "Indica quién paga.";
    return found;
  }

  async function save() {
    const found = validate();
    setErrors(found);
    setGeneral(null);
    if (Object.keys(found).length > 0) {
      setGeneral("Revisa los campos marcados.");
      return;
    }

    setBusy(true);
    const body = {
      concept: form.concept.trim(),
      amount: form.amount.trim().replace(/,/g, ""),
      day_of_month: Number(form.day_of_month),
      starts_on: form.starts_on,
      ends_on: form.ends_on || null,
      category_id: Number(form.category_id),
      property_id: form.property_id ? Number(form.property_id) : null,
      vendor_id: form.vendor_id ? Number(form.vendor_id) : null,
      payer_id: Number(form.payer_id),
      payment_method_id: form.payment_method_id ? Number(form.payment_method_id) : null,
      active: form.active,
      notes: form.notes.trim() || null,
    };
    const result = template
      ? await sendJson("PUT", `/api/recurring-expenses/${template.id}`, body)
      : await sendJson("POST", "/api/recurring-expenses", body);
    setBusy(false);

    if (!result.ok) {
      setErrors(result.errors);
      setGeneral(Object.keys(result.errors).length > 0 ? "Revisa los campos marcados." : result.message);
      return;
    }
    onChanged();
    onClose();
  }

  async function remove() {
    if (!template) return;
    setBusy(true);
    const result = await sendJson("DELETE", `/api/recurring-expenses/${template.id}`);
    setBusy(false);
    setAskDelete(false);
    if (!result.ok) {
      setGeneral(result.message);
      return;
    }
    onChanged();
    onClose();
  }

  return (
    <>
      <SidePanel
        title={template ? "Editar gasto recurrente" : "Nuevo gasto recurrente"}
        subtitle="Se crea solo cada mes, en el día que indiques."
        onClose={onClose}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            {template ? (
              <button
                type="button"
                onClick={() => setAskDelete(true)}
                className="min-h-11 rounded-lg px-3 text-sm font-medium text-red-700 hover:bg-red-50"
              >
                Eliminar plantilla
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <SecondaryButton onClick={onClose}>Cancelar</SecondaryButton>
              <PrimaryButton busy={busy} onClick={() => void save()}>
                Guardar
              </PrimaryButton>
            </div>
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

          <Field id="rec-concept" label="Concepto" required error={errors.concept} hint="Por ejemplo: Renta de oficina.">
            <input
              id="rec-concept"
              type="text"
              maxLength={255}
              value={form.concept}
              aria-invalid={!!errors.concept}
              onChange={(e) => set("concept", e.target.value)}
              className={inputClass}
            />
          </Field>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="rec-amount" label="Importe mensual (MXN)" required error={errors.amount}>
              <input
                id="rec-amount"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={form.amount}
                aria-invalid={!!errors.amount}
                onChange={(e) => set("amount", e.target.value)}
                className={`${inputClass} num`}
              />
            </Field>
            <Field
              id="rec-day"
              label="Día del mes"
              required
              error={errors.day_of_month}
              hint="En meses cortos se usa el último día."
            >
              <input
                id="rec-day"
                type="number"
                min={1}
                max={31}
                value={form.day_of_month}
                aria-invalid={!!errors.day_of_month}
                onChange={(e) => set("day_of_month", e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="rec-start" label="Desde" required error={errors.starts_on}>
              <input
                id="rec-start"
                type="date"
                value={form.starts_on}
                aria-invalid={!!errors.starts_on}
                onChange={(e) => set("starts_on", e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field id="rec-end" label="Hasta" error={errors.ends_on} hint="Déjalo vacío si no termina.">
              <input
                id="rec-end"
                type="date"
                value={form.ends_on}
                aria-invalid={!!errors.ends_on}
                onChange={(e) => set("ends_on", e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="rec-category" label="Categoría" required error={errors.category_id}>
              <select
                id="rec-category"
                value={form.category_id}
                aria-invalid={!!errors.category_id}
                onChange={(e) => set("category_id", e.target.value)}
                className={inputClass}
              >
                <option value="">Elige una categoría</option>
                {(["fixed", "variable"] as const).map((type) => (
                  <optgroup key={type} label={type === "fixed" ? "Gastos fijos" : "Gastos variables"}>
                    {options(lookups.categories.filter((c) => c.type === type), form.category_id).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>
            <Field id="rec-property" label="Propiedad" error={errors.property_id}>
              <select
                id="rec-property"
                value={form.property_id}
                onChange={(e) => set("property_id", e.target.value)}
                className={inputClass}
              >
                <option value="">Gasto general (sin propiedad)</option>
                {lookups.properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="rec-payer" label="Quién paga" required error={errors.payer_id}>
              <select
                id="rec-payer"
                value={form.payer_id}
                aria-invalid={!!errors.payer_id}
                onChange={(e) => set("payer_id", e.target.value)}
                className={inputClass}
              >
                <option value="">Elige quién paga</option>
                {options(lookups.payers, form.payer_id).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="rec-method" label="Forma de pago" error={errors.payment_method_id}>
              <select
                id="rec-method"
                value={form.payment_method_id}
                onChange={(e) => set("payment_method_id", e.target.value)}
                className={inputClass}
              >
                <option value="">Sin indicar</option>
                {options(lookups.payment_methods, form.payment_method_id).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field id="rec-vendor" label="Proveedor" error={errors.vendor_id}>
            <select
              id="rec-vendor"
              value={form.vendor_id}
              onChange={(e) => set("vendor_id", e.target.value)}
              className={inputClass}
            >
              <option value="">Sin proveedor</option>
              {options(lookups.vendors, form.vendor_id).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </Field>

          <Field id="rec-notes" label="Notas" error={errors.notes}>
            <textarea
              id="rec-notes"
              rows={3}
              maxLength={2000}
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              className={textareaClass}
            />
          </Field>

          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => set("active", e.target.checked)}
              className="h-4 w-4"
            />
            Plantilla activa (si la desactivas, deja de generar gastos)
          </label>
        </form>
      </SidePanel>

      {askDelete && (
        <ConfirmDialog
          title="¿Eliminar esta plantilla?"
          message="Los gastos que ya se generaron se conservan. Solo dejará de crear gastos nuevos."
          confirmLabel="Sí, eliminar"
          danger
          busy={busy}
          onConfirm={() => void remove()}
          onCancel={() => setAskDelete(false)}
        />
      )}
    </>
  );
}
