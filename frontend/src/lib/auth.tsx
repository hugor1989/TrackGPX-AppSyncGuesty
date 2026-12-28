"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiRequest, ensureCsrf } from "@/lib/http";

export type User = { id: number; name: string; email: string; role: "admin" | "accountant" };

type Status = "loading" | "authed" | "guest";

type AuthContextValue = {
  status: Status;
  user: User | null;
  /** Devuelve un mensaje de error, o null si el acceso fue correcto. */
  login: (email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    let cancelled = false;

    apiRequest("/api/user")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          setUser((await res.json()).data as User);
          setStatus("authed");
        } else {
          setStatus("guest");
        }
      })
      .catch(() => {
        if (!cancelled) setStatus("guest");
      });

    const onExpired = () => {
      setUser(null);
      setStatus("guest");
    };
    window.addEventListener("auth:expired", onExpired);

    return () => {
      cancelled = true;
      window.removeEventListener("auth:expired", onExpired);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    try {
      await ensureCsrf(true);
      const res = await apiRequest("/api/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      if (res.ok) {
        setUser((await res.json()).data as User);
        setStatus("authed");
        return null;
      }

      if (res.status === 422) {
        const body = await res.json();
        const first = Object.values(body.errors ?? {})[0] as string[] | undefined;
        return first?.[0] ?? "Revisa tus datos.";
      }
      if (res.status === 429) return "Demasiados intentos. Espera un minuto.";
      return "No se pudo iniciar sesión. Intenta de nuevo.";
    } catch {
      return "No hay conexión con el servidor.";
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest("/api/logout", { method: "POST" });
    } finally {
      setUser(null);
      setStatus("guest");
    }
  }, []);

  const value = useMemo(() => ({ status, user, login, logout }), [status, user, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return ctx;
}
