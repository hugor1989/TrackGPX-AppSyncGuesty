// Peticiones a la API de Laravel con sesión por cookie (Sanctum SPA).
// El navegador habla siempre con el mismo origen; Next reenvía /api y /sanctum a Laravel.

function readXsrfToken(): string | null {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export async function ensureCsrf(force = false): Promise<void> {
  if (!force && readXsrfToken()) return;
  await fetch("/sanctum/csrf-cookie", { credentials: "same-origin" });
}

export async function apiRequest(url: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("X-Requested-With", "XMLHttpRequest");

  if (method !== "GET") {
    await ensureCsrf();
    const token = readXsrfToken();
    if (token) headers.set("X-XSRF-TOKEN", token);
    if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, { ...init, headers, credentials: "same-origin" });

  // Sesión vencida: avisa al contexto de autenticación para que mande al login.
  if (response.status === 401 && !url.startsWith("/api/login") && !url.startsWith("/api/user")) {
    window.dispatchEvent(new Event("auth:expired"));
  }

  return response;
}
