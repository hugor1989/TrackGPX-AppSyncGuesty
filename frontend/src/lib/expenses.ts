export type CategoryType = "fixed" | "variable";

export type Lookups = {
  categories: { id: number; name: string; type: CategoryType; active: boolean }[];
  payers: { id: number; name: string; kind: "partner" | "company"; active: boolean }[];
  payment_methods: { id: number; name: string; active: boolean }[];
  vendors: { id: number; name: string; active: boolean }[];
  properties: { id: number; name: string }[];
};

export type Attachment = { id: number; name: string; mime: string; size: number };

export type Expense = {
  id: number;
  expense_date: string;
  concept: string;
  amount: string;
  category_id: number;
  category: string | null;
  category_type: CategoryType | null;
  property_id: number | null;
  property: string | null;
  vendor_id: number | null;
  vendor: string | null;
  payer_id: number;
  payer: string | null;
  payment_method_id: number | null;
  payment_method: string | null;
  invoiced: boolean;
  invoice_folio: string | null;
  notes: string | null;
  recurring: boolean;
  attachments_count: number;
  attachments?: Attachment[];
};

export type ExpensePage = {
  data: Expense[];
  meta: { month: string; current_page: number; last_page: number; total: number; per_page: number };
  totals: { count: number; amount: string };
};

export type ExpenseSummary = {
  month: string;
  totals: {
    count: number;
    total: string;
    fixed: string;
    variable: string;
    invoiced: string;
    not_invoiced: string;
  };
  by_category: { id: number; name: string; type: CategoryType; count: number; total: string }[];
  by_property: { property_id: number | null; name: string; count: number; total: string }[];
  by_payer: { id: number; name: string; count: number; total: string }[];
  by_month: { month: string; total: string }[];
};

export type RecurringExpense = {
  id: number;
  concept: string;
  amount: string;
  day_of_month: number;
  starts_on: string;
  ends_on: string | null;
  active: boolean;
  notes: string | null;
  category_id: number;
  category: string | null;
  category_type: CategoryType | null;
  property_id: number | null;
  property: string | null;
  vendor_id: number | null;
  vendor: string | null;
  payer_id: number;
  payer: string | null;
  payment_method_id: number | null;
  payment_method: string | null;
};

export type CatalogKey = "categories" | "payers" | "payment-methods" | "vendors";

export type CatalogRow = {
  id: number;
  name: string;
  active: boolean;
  usage: number;
  type?: CategoryType;
  kind?: "partner" | "company";
  tax_id?: string | null;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
};

export const TYPE_LABELS: Record<CategoryType, string> = { fixed: "Fijo", variable: "Variable" };

export const PAYER_KIND_LABELS = { partner: "Socio", company: "Empresa" } as const;

export function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

/** Hoy en formato AAAA-MM-DD. Solo llamar desde eventos del usuario, nunca al renderizar. */
export function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Valida un importe escrito a mano. Devuelve el mensaje de error o null. */
export function validateAmount(raw: string): string | null {
  const value = raw.trim().replace(/,/g, "");
  if (!value) return "Escribe el importe.";
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return "Usa solo números, con máximo 2 decimales.";
  if (Number(value) <= 0) return "El importe debe ser mayor a cero.";
  if (Number(value) > 99999999.99) return "El importe es demasiado grande.";
  return null;
}
