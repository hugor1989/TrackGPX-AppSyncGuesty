"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/http";

export type Channel = "airbnb" | "booking" | "vrbo" | "direct";

export type ChannelRow = {
  channel: Channel;
  label: string;
  reservations: number;
  nights: number;
  gross: string;
  host_fee: string;
  payment_fee: string;
  taxes: string;
  net: string;
};

export type Summary = {
  month: string;
  totals: {
    reservations: number;
    nights: number;
    gross: string;
    host_fee: string;
    payment_fee: string;
    taxes: string;
    net: string;
    expenses: string;
    profit: string;
    unassigned_expenses: string;
  };
  by_channel: ChannelRow[];
  by_property: {
    property_id: number | null;
    name: string;
    reservations: number;
    nights: number;
    gross: string;
    fees: string;
    net: string;
    expenses: string;
    profit: string;
  }[];
  by_month: { month: string; net: string; expenses: string; reservations: number }[];
  needs_review: number;
};

export type Reservation = {
  id: number;
  confirmation_code: string;
  channel: Channel;
  channel_label: string;
  status: string;
  property: string | null;
  check_in: string;
  check_out: string | null;
  nights: number;
  currency: string;
  gross: string;
  host_fee: string;
  payment_fee: string;
  taxes: string;
  net: string;
  warnings: string[];
};

export type ReservationPage = {
  data: Reservation[];
  meta: { month: string; current_page: number; last_page: number; total: number; per_page: number };
  totals: { reservations: number; nights: number; gross: string; fees: string; net: string };
};

export type BreakdownStep = {
  kind: "plus" | "minus" | "total";
  label: string;
  amount: string;
  note: string | null;
};

export type BreakdownItem = { title: string; type: string | null; amount: string };

export type ReservationDetail = Reservation & {
  synced_at: string | null;
  breakdown: {
    steps: BreakdownStep[];
    guesty_items: BreakdownItem[];
    channel_items: BreakdownItem[];
    payments: { paid: string | null; balance: string | null };
    raw_fields: { key: string; value: string }[];
  };
};

export const CHANNEL_COLORS: Record<Channel, string> = {
  airbnb: "#b83a1d",
  booking: "#1d4ed8",
  vrbo: "#0e7490",
  direct: "#475569",
};

export const STATUS_LABELS: Record<string, string> = {
  confirmed: "Confirmada",
  closed: "Cerrada",
  checked_in: "Hospedado",
  checked_out: "Salió",
  canceled: "Cancelada",
  inquiry: "Consulta",
  reserved: "Reservada",
};

type State<T> = { url: string; data: T | null; error: string | null };

/** Carga un recurso de la API de Laravel y reacciona a cambios de URL. */
export function useApi<T>(url: string | null) {
  const [state, setState] = useState<State<T>>({ url: "", data: null, error: null });

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();

    apiRequest(url, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`La API respondió ${res.status}`);
        return (await res.json()) as T;
      })
      .then((data) => setState({ url, data, error: null }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setState({
          url,
          data: null,
          error: err instanceof Error ? err.message : "No se pudo cargar la información",
        });
      });

    return () => controller.abort();
  }, [url]);

  const loading = url !== null && state.url !== url;
  const current = !loading && state.url === url;
  return { data: current ? state.data : null, error: current ? state.error : null, loading };
}
