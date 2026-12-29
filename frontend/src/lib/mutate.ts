import { apiRequest } from "@/lib/http";

export type FieldErrors = Record<string, string>;

export type MutationResult<T> = {
  ok: boolean;
  status: number;
  data: T | null;
  /** Mensaje general que devuelve la API (en español). */
  message: string | null;
  /** Código de negocio, por ejemplo "possible_duplicate" o "in_use". */
  code: string | null;
  /** Primer error de cada campo, listo para mostrarse debajo del campo. */
  errors: FieldErrors;
};

async function parse<T>(res: Response): Promise<MutationResult<T>> {
  let body: Record<string, unknown> | null = null;
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    body = null;
  }

  const errors: FieldErrors = {};
  const raw = body?.errors as Record<string, string[]> | undefined;
  if (raw) {
    for (const [field, list] of Object.entries(raw)) errors[field] = list[0] ?? "Dato no válido";
  }

  let message = typeof body?.message === "string" ? body.message : null;
  if (!res.ok && !message) message = `No se pudo completar la acción (error ${res.status}).`;

  return {
    ok: res.ok,
    status: res.status,
    data: res.ok ? ((body as T | null) ?? null) : null,
    message,
    code: typeof body?.code === "string" ? body.code : null,
    errors,
  };
}

function networkFailure<T>(): MutationResult<T> {
  return {
    ok: false,
    status: 0,
    data: null,
    message: "No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.",
    code: null,
    errors: {},
  };
}

export async function sendJson<T = unknown>(
  method: "POST" | "PUT" | "DELETE",
  url: string,
  body?: unknown,
): Promise<MutationResult<T>> {
  try {
    const res = await apiRequest(url, { method, body: body === undefined ? undefined : JSON.stringify(body) });
    return await parse<T>(res);
  } catch {
    return networkFailure<T>();
  }
}

export async function sendFile<T = unknown>(url: string, file: File): Promise<MutationResult<T>> {
  const form = new FormData();
  form.append("file", file);
  try {
    // Sin Content-Type: el navegador agrega el límite del formulario.
    const res = await apiRequest(url, { method: "POST", body: form });
    return await parse<T>(res);
  } catch {
    return networkFailure<T>();
  }
}
