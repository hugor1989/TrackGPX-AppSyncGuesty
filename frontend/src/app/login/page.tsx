"use client";

import { useState } from "react";
import { useAuth } from "@/lib/auth";

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const message = await login(email.trim(), password);
    if (message) {
      setError(message);
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-5">
      <form
        onSubmit={onSubmit}
        className="flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm"
      >
        <div>
          <div className="text-lg font-bold tracking-wide text-[#12305a]">TRACK GPX</div>
          <h1 className="mt-3 text-2xl font-bold">Iniciar sesión</h1>
          <p className="mt-1 text-sm text-slate-600">Control financiero de reservas</p>
        </div>

        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Correo
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Contraseña
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal"
          />
        </label>

        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="min-h-11 rounded-lg bg-[#0f6e70] px-4 text-sm font-semibold text-white disabled:opacity-60"
        >
          {submitting ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </div>
  );
}
