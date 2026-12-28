"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { Sidebar } from "@/components/Sidebar";
import { IconMenu } from "@/components/icons";

/** Marco de la aplicación: protege las pantallas y muestra el menú solo con sesión. */
export function Shell({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const isLogin = pathname === "/login";

  useEffect(() => {
    if (status === "guest" && !isLogin) router.replace("/login");
    if (status === "authed" && isLogin) router.replace("/");
  }, [status, isLogin, router]);

  if (status === "loading") {
    return <div className="p-9 text-sm text-muted">Cargando…</div>;
  }

  if (isLogin) {
    return status === "guest" ? <>{children}</> : null;
  }

  if (status !== "authed") return null;

  return (
    <div className="flex min-h-screen">
      <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-line bg-white px-4 py-3 md:hidden">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir menú"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-line"
          >
            <IconMenu />
          </button>
          <span className="font-bold tracking-wide text-brand">TRACK GPX</span>
        </div>
        <main className="mx-auto w-full max-w-[1400px] flex-1 p-5 md:p-8">{children}</main>
      </div>
    </div>
  );
}
