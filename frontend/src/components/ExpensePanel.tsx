"use client";

import { useRef, useState } from "react";
import {
  formatBytes,
  validateAmount,
  type Attachment,
  type Expense,
  type Lookups,
} from "@/lib/expenses";
import { sendFile, sendJson, type FieldErrors } from "@/lib/mutate";
import { SidePanel } from "@/components/SidePanel";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Field, Notice, PrimaryButton, SecondaryButton, inputClass, textareaClass } from "@/components/form";
import { IconDownload, IconPaperclip } from "@/components/icons";

type FormState = {
  expense_date: string;
  category_id: string;
  property_id: string;
  vendor_id: string;
  payer_id: string;
  payment_method_id: string;
  concept: string;
  amount: string;
  invoice_folio: string;
  invoiced: boolean;
  notes: string;
};

function toForm(e: Expense | null, defaultDate: string, lookups: Lookups): FormState {
  if (e) {
    return {
      expense_date: e.expense_date,
      category_id: String(e.category_id),
      property_id: e.property_id ? String(e.property_id) : "",
      vendor_id: e.vendor_id ? String(e.vendor_id) : "",
      payer_id: String(e.payer_id),
      payment_method_id: e.payment_method_id ? String(e.payment_method_id) : "",
      concept: e.concept,
      amount: e.amount,
      invoice_folio: e.invoice_folio ?? "",
      invoiced: e.invoiced,
      notes: e.notes ?? "",
    };
  }
  // Si solo hay una opción activa para quien paga (la empresa), ya viene elegida.
  const activePayers = lookups.payers.filter((p) => p.active);
  return {
    expense_date: defaultDate,
    category_id: "",
    property_id: "",
    vendor_id: "",
    payer_id: activePayers.length === 1 ? String(activePayers[0].id) : "",
    payment_method_id: "",
    concept: "",
    amount: "",
    invoice_folio: "",
    invoiced: false,
    notes: "",
  };
}

type Option = { id: number; name: string; active?: boolean };

/** Opciones activas, más la que ya tiene el gasto aunque se haya desactivado después. */
function options(list: Option[], selected: string): Option[] {
  return list.filter((o) => o.active !== false || String(o.id) === selected);
}

export function ExpensePanel({
  expense,
  lookups,
  canEdit,
  defaultDate,
  onClose,
  onChanged,
}: {
  expense: Expense | null;
  lookups: Lookups;
  canEdit: boolean;
  defaultDate: string;
  onClose: () => void;
  /** Avisa que hubo un cambio para recargar la lista. */
  onChanged: () => void;
}) {
  const [current, setCurrent] = useState<Expense | null>(expense);
  const [form, setForm] = useState<FormState>(() => toForm(expense, defaultDate, lookups));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [removing, setRemoving] = useState<Attachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const readOnly = !canEdit;
  const attachments = current?.attachments ?? [];

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => {
      if (!e[key]) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });
    setSaved(null);
    setDuplicate(null);
  }

  function validate(): FieldErrors {
    const found: FieldErrors = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.expense_date)) found.expense_date = "Elige la fecha del gasto.";
    if (!form.category_id) found.category_id = "Elige una categoría.";
    if (!form.payer_id) found.payer_id = "Indica quién pagó.";
    if (!form.concept.trim()) found.concept = "Describe el gasto.";
    const amountError = validateAmount(form.amount);
    if (amountError) found.amount = amountError;
    return found;
  }

  async function save(confirmDuplicate = false) {
    const found = validate();
    setErrors(found);
    setGeneral(null);
    if (Object.keys(found).length > 0) {
      setGeneral("Revisa los campos marcados.");
      return;
    }

    setBusy(true);
    const body = {
      expense_date: form.expense_date,
      category_id: Number(form.category_id),
      property_id: form.property_id ? Number(form.property_id) : null,
      vendor_id: form.vendor_id ? Number(form.vendor_id) : null,
      payer_id: Number(form.payer_id),
      payment_method_id: form.payment_method_id ? Number(form.payment_method_id) : null,
      concept: form.concept.trim(),
      amount: form.amount.trim().replace(/,/g, ""),
      invoiced: form.invoiced,
      invoice_folio: form.invoice_folio.trim() || null,
      notes: form.notes.trim() || null,
      confirm_duplicate: confirmDuplicate,
    };

    const result = current
      ? await sendJson<{ data: Expense }>("PUT", `/api/expenses/${current.id}`, body)
      : await sendJson<{ data: Expense }>("POST", "/api/expenses", body);
    setBusy(false);

    if (result.status === 409 && result.code === "possible_duplicate") {
      setDuplicate(result.message);
      return;
    }
    if (!result.ok || !result.data) {
      setErrors(result.errors);
      setGeneral(Object.keys(result.errors).length > 0 ? "Revisa los campos marcados." : result.message);
      return;
    }

    const wasNew = current === null;
    setCurrent(result.data.data);
    setForm(toForm(result.data.data, defaultDate, lookups));
    setDuplicate(null);
    setSaved(wasNew ? "Gasto guardado. Si tienes la factura o el ticket, adjúntalo aquí abajo." : "Cambios guardados.");
    onChanged();
  }

  async function remove() {
    if (!current) return;
    setBusy(true);
    const result = await sendJson("DELETE", `/api/expenses/${current.id}`);
    setBusy(false);
    setAskDelete(false);
    if (!result.ok) {
      setGeneral(result.message);
      return;
    }
    onChanged();
    onClose();
  }

  async function upload(file: File | undefined) {
    if (!file || !current) return;
    setFileError(null);
    setUploading(true);
    const result = await sendFile<{ data: Attachment }>(`/api/expenses/${current.id}/attachments`, file);
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";

    if (!result.ok || !result.data) {
      setFileError(result.errors.file ?? result.message ?? "No se pudo subir el archivo.");
      return;
    }
    const added = result.data.data;
    setCurrent((c) => (c ? { ...c, attachments: [...(c.attachments ?? []), added] } : c));
    onChanged();
  }

  async function removeAttachment() {
    if (!removing) return;
    setBusy(true);
    const result = await sendJson("DELETE", `/api/expense-attachments/${removing.id}`);
    setBusy(false);
    if (!result.ok) {
      setFileError(result.message);
      setRemoving(null);
      return;
    }
    const gone = removing.id;
    setCurrent((c) => (c ? { ...c, attachments: (c.attachments ?? []).filter((a) => a.id !== gone) } : c));
    setRemoving(null);
    onChanged();
  }

  const title = readOnly ? "Detalle del gasto" : current ? "Editar gasto" : "Nuevo gasto";

  return (
    <>
      <SidePanel
        title={title}
        subtitle={current?.recurring ? "Generado desde un gasto recurrente" : undefined}
        onClose={onClose}
        footer={
          readOnly ? (
            <SecondaryButton onClick={onClose}>Cerrar</SecondaryButton>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {current ? (
                <button
                  type="button"
                  onClick={() => setAskDelete(true)}
                  className="min-h-11 rounded-lg px-3 text-sm font-medium text-red-700 hover:bg-red-50"
                >
                  Eliminar gasto
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <SecondaryButton onClick={onClose}>{current ? "Cerrar" : "Cancelar"}</SecondaryButton>
                <PrimaryButton busy={busy} onClick={() => void save(false)}>
                  {current ? "Guardar cambios" : "Guardar gasto"}
                </PrimaryButton>
              </div>
            </div>
          )
        }
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!readOnly) void save(false);
          }}
          className="flex flex-col gap-5"
        >
          {general && <Notice tone="error">{general}</Notice>}
          {saved && <Notice tone="success">{saved}</Notice>}
          {duplicate && (
            <Notice tone="warning">
              <p>{duplicate}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void save(true)}
                  className="min-h-11 rounded-lg bg-amber-800 px-4 text-sm font-semibold text-white hover:bg-amber-900"
                >
                  Sí, es otro gasto
                </button>
                <SecondaryButton onClick={() => setDuplicate(null)}>Revisar</SecondaryButton>
              </div>
            </Notice>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="exp-date" label="Fecha del gasto" required error={errors.expense_date}>
              <input
                id="exp-date"
                type="date"
                value={form.expense_date}
                disabled={readOnly}
                aria-invalid={!!errors.expense_date}
                onChange={(e) => set("expense_date", e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field id="exp-amount" label="Importe (MXN)" required error={errors.amount}>
              <input
                id="exp-amount"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={form.amount}
                disabled={readOnly}
                aria-invalid={!!errors.amount}
                onChange={(e) => set("amount", e.target.value)}
                className={`${inputClass} num`}
              />
            </Field>
          </div>

          <Field id="exp-concept" label="Concepto" required error={errors.concept} hint="Qué se pagó, en pocas palabras.">
            <input
              id="exp-concept"
              type="text"
              maxLength={255}
              value={form.concept}
              disabled={readOnly}
              aria-invalid={!!errors.concept}
              onChange={(e) => set("concept", e.target.value)}
              className={inputClass}
            />
          </Field>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="exp-category" label="Categoría" required error={errors.category_id}>
              <select
                id="exp-category"
                value={form.category_id}
                disabled={readOnly}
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
            <Field
              id="exp-property"
              label="Propiedad"
              error={errors.property_id}
              hint="Déjalo en general si aplica a todo el negocio."
            >
              <select
                id="exp-property"
                value={form.property_id}
                disabled={readOnly}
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
            <Field id="exp-payer" label="Quién pagó" required error={errors.payer_id}>
              <select
                id="exp-payer"
                value={form.payer_id}
                disabled={readOnly}
                aria-invalid={!!errors.payer_id}
                onChange={(e) => set("payer_id", e.target.value)}
                className={inputClass}
              >
                <option value="">Elige quién pagó</option>
                {options(lookups.payers, form.payer_id).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="exp-method" label="Forma de pago" error={errors.payment_method_id}>
              <select
                id="exp-method"
                value={form.payment_method_id}
                disabled={readOnly}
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

          <Field id="exp-vendor" label="Proveedor" error={errors.vendor_id}>
            <select
              id="exp-vendor"
              value={form.vendor_id}
              disabled={readOnly}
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

          <fieldset className="rounded-xl border border-line p-4">
            <legend className="px-1 text-sm font-medium">Factura</legend>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.invoiced}
                disabled={readOnly || form.invoice_folio.trim() !== ""}
                onChange={(e) => set("invoiced", e.target.checked)}
                className="h-4 w-4"
              />
              Este gasto tiene factura
            </label>
            <div className="mt-3">
              <Field id="exp-folio" label="Folio o UUID de la factura" error={errors.invoice_folio}>
                <input
                  id="exp-folio"
                  type="text"
                  maxLength={100}
                  value={form.invoice_folio}
                  disabled={readOnly}
                  onChange={(e) => {
                    set("invoice_folio", e.target.value);
                    if (e.target.value.trim()) set("invoiced", true);
                  }}
                  className={inputClass}
                />
              </Field>
            </div>
          </fieldset>

          <Field id="exp-notes" label="Notas" error={errors.notes}>
            <textarea
              id="exp-notes"
              rows={3}
              maxLength={2000}
              value={form.notes}
              disabled={readOnly}
              onChange={(e) => set("notes", e.target.value)}
              className={textareaClass}
            />
          </Field>

          <section aria-labelledby="att-title" className="rounded-xl border border-line p-4">
            <h3 id="att-title" className="flex items-center gap-2 text-sm font-semibold">
              <IconPaperclip className="h-4 w-4" />
              Comprobantes
            </h3>
            {!current ? (
              <p className="mt-2 text-sm text-muted">Guarda el gasto para poder adjuntar facturas o tickets.</p>
            ) : (
              <>
                {attachments.length === 0 && <p className="mt-2 text-sm text-muted">Sin archivos adjuntos.</p>}
                <ul className="mt-2 flex flex-col divide-y divide-line">
                  {attachments.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{a.name}</div>
                        <div className="text-xs text-muted">{formatBytes(a.size)}</div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <a
                          href={`/api/expense-attachments/${a.id}`}
                          aria-label={`Descargar ${a.name}`}
                          className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-slate-100"
                        >
                          <IconDownload className="h-5 w-5" />
                        </a>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setRemoving(a)}
                            className="min-h-11 rounded-lg px-3 text-sm text-red-700 hover:bg-red-50"
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                {canEdit && (
                  <div className="mt-3">
                    <input
                      ref={fileRef}
                      id="exp-file"
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.xml"
                      disabled={uploading || attachments.length >= 5}
                      onChange={(e) => void upload(e.target.files?.[0])}
                      className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-lg file:border file:border-line file:bg-white file:px-4 file:text-sm file:font-medium hover:file:bg-slate-50"
                    />
                    <p className="mt-1.5 text-xs text-muted">
                      {uploading
                        ? "Subiendo archivo…"
                        : attachments.length >= 5
                          ? "Ya llegaste al máximo de 5 archivos."
                          : "PDF, JPG, PNG o XML, hasta 5 MB. Máximo 5 archivos."}
                    </p>
                    {fileError && (
                      <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">
                        {fileError}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </form>
      </SidePanel>

      {askDelete && (
        <ConfirmDialog
          title="¿Eliminar este gasto?"
          message="Dejará de contar en los totales del mes. Esta acción no se puede deshacer desde la pantalla."
          confirmLabel="Sí, eliminar"
          danger
          busy={busy}
          onConfirm={() => void remove()}
          onCancel={() => setAskDelete(false)}
        />
      )}
      {removing && (
        <ConfirmDialog
          title="¿Quitar este archivo?"
          message={`Se borrará "${removing.name}" del gasto.`}
          confirmLabel="Sí, quitar"
          danger
          busy={busy}
          onConfirm={() => void removeAttachment()}
          onCancel={() => setRemoving(null)}
        />
      )}
    </>
  );
}
