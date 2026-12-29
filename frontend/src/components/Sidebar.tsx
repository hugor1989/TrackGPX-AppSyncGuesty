"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import {
  IconBank,
  IconCalendar,
  IconChart,
  IconClose,
  IconHome,
  IconLogout,
  IconReceipt,
  IconRepeat,
  IconTag,
  IconWallet,
} from "@/components/icons";

type NavItem = {
  label: string;
  hint: string;
  href?: string;
  icon: (p: { className?: string }) => React.JSX.Element;
};

type NavGroup = { title: string; items: NavItem[] };

const groups: NavGroup[] = [
  {
    title: "Panel",
    items: [{ label: "Resumen", hint: "Ingresos del mes", href: "/", icon: IconHome }],
  },
  {
    title: "Ingresos",
    items: [{ label: "Reservas", hint: "Lista y desglose por reserva", href: "/reservas", icon: IconCalendar }],
  },
  {
    title: "Gastos",
    items: [
      { label: "Gastos", hint: "Fijos y variables del mes", href: "/gastos", icon: IconWallet },
      { label: "Recurrentes", hint: "Renta, luz, nómina…", href: "/gastos/recurrentes", icon: IconRepeat },
    ],
  },
  {
    title: "Configuración",
    items: [{ label: "Catálogos", hint: "Categorías, proveedores…", href: "/catalogos", icon: IconTag }],
  },
  {
    title: "Próximamente",
    items: [
      { label: "Conciliación bancaria", hint: "Depósitos contra reservas", icon: IconBank },
      { label: "Facturación", hint: "CFDI 4.0", icon: IconReceipt },
      { label: "Reportes", hint: "Rentabilidad y exportación", icon: IconChart },
    ],
  },
];

const ROLE_LABELS = { admin: "Administrador", accountant: "Contador" } as const;

export function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  // La ruta más específica gana: /gastos/recurrentes no enciende también /gastos.
  const hrefs = groups.flatMap((g) => g.items.map((i) => i.href)).filter((h): h is string => Boolean(h));
  const activeHref = hrefs
    .filter((h) => (h === "/" ? pathname === "/" : pathname === h || pathname.startsWith(`${h}/`)))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Cerrar menú"
          onClick={onNavigate}
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col bg-brand text-white transition-transform md:sticky md:top-0 md:h-screen md:w-64 md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-5 pb-4 pt-6">
          <div>
            <div className="text-lg font-bold tracking-wide">TRACK GPX</div>
            <div className="text-xs text-white/70">Control financiero</div>
          </div>
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Cerrar menú"
            className="rounded-lg p-2 hover:bg-white/10 md:hidden"
          >
            <IconClose />
          </button>
        </div>

        <nav aria-label="Principal" className="flex-1 overflow-y-auto px-3 pb-4">
          {groups.map((group) => (
            <div key={group.title} className="mt-4">
              <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/60">
                {group.title}
              </div>
              <ul className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;

                  if (!item.href) {
                    return (
                      <li key={item.label}>
                        <div
                          aria-disabled="true"
                          title="Se agrega en la siguiente etapa"
                          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-white/55"
                        >
                          <Icon />
                          <span className="flex-1">{item.label}</span>
                          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium">Pronto</span>
                        </div>
                      </li>
                    );
                  }

                  const active = item.href === activeHref;
                  return (
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                          active ? "bg-white/15 font-semibold" : "text-white/85 hover:bg-white/10"
                        }`}
                      >
                        <Icon />
                        <span className="flex flex-col leading-tight">
                          {item.label}
                          <span className="text-[11px] font-normal text-white/65">{item.hint}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/15 p-4">
          {user && (
            <div className="mb-3 flex items-center gap-3">
              <div
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-sm font-semibold"
              >
                {user.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 text-sm">
                <div className="truncate font-semibold">{user.name}</div>
                <div className="text-xs text-white/70">{ROLE_LABELS[user.role]}</div>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-white/25 px-3 text-sm hover:bg-white/10"
          >
            <IconLogout className="h-4 w-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>
    </>
  );
}
