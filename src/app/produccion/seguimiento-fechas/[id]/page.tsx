"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import PedidoFechasEstimadas from "@/components/produccion/PedidoFechasEstimadas";

type Planning = {
  estimated_production_start: string | null;
  estimated_production_end: string | null;
  estimated_warehouse_delivery: string | null;
  estimated_dispatch_date: string | null;
};

type OrderItem = {
  id: string;
  product_name: string | null;
  final_code: string | null;
  planning: Planning | null;
};

type OrderDetail = {
  order: {
    id: string;
    order_number: string;
  };
  items: OrderItem[];
};

type DateReport = {
  id: string;
  order_item_id: string;
  event_type: string;
  event_date: string;
  reference: string | null;
  observations: string | null;
  reported_by: string;
  reported_at: string;
};

const eventTypes = [
  { value: "PRODUCTION_START", label: "Inicio de fabricación" },
  { value: "PRODUCTION_END", label: "Finalización de fabricación" },
  { value: "WAREHOUSE_DELIVERY", label: "Entrega reportada a almacén" },
];

function displayDate(value: string | null | undefined) {
  if (!value) return "—";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match
    ? `${match[3]}/${match[2]}/${match[1]}`
    : value;
}

export default function SeguimientoFechasProduccion() {
  const params = useParams();
  const orderId = String(params.id ?? "");

  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [reports, setReports] = useState<DateReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [authorized, setAuthorized] = useState(false);

  const [itemId, setItemId] = useState("");
  const [eventType, setEventType] = useState("PRODUCTION_START");
  const [eventDate, setEventDate] = useState("");
  const [reference, setReference] = useState("");
  const [observations, setObservations] = useState("");

  const authenticatedFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;

      if (!token) throw new Error("Debes iniciar sesión.");

      const response = await fetch(path, {
        ...init,
        cache: "no-store",
        headers: {
          ...init?.headers,
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "No fue posible completar la operación.");
      }

      return result;
    },
    []
  );

  const loadReports = useCallback(async () => {
    const result = await authenticatedFetch(
      `/api/comercial/pedidos/${orderId}/fechas`
    );

    setReports(result.reports ?? []);
  }, [authenticatedFetch, orderId]);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        await authenticatedFetch(
          "/api/produccion/seguimiento-fechas/acceso"
        );

        if (!active) return;
        setAuthorized(true);

        const [orderResult, reportsResult] = await Promise.all([
          authenticatedFetch(`/api/comercial/pedidos/${orderId}`),
          authenticatedFetch(`/api/comercial/pedidos/${orderId}/fechas`),
        ]);

        if (!active) return;

        setDetail(orderResult as OrderDetail);
        setReports(reportsResult.reports ?? []);
        setItemId(orderResult.items?.[0]?.id ?? "");
      } catch (cause) {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "No fue posible consultar el pedido."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [authenticatedFetch, orderId]);

  const latest = useMemo(() => {
    const map = new Map<string, DateReport>();

    for (const report of [...reports].sort(
      (a, b) =>
        b.reported_at.localeCompare(a.reported_at) ||
        b.id.localeCompare(a.id)
    )) {
      const key = `${report.order_item_id}:${report.event_type}`;
      if (!map.has(key)) map.set(key, report);
    }

    return map;
  }, [reports]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving || !authorized) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await authenticatedFetch(
        `/api/comercial/pedidos/${orderId}/fechas`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            order_item_id: itemId,
            event_type: eventType,
            event_date: eventDate,
            reference,
            observations,
          }),
        }
      );

      await loadReports();

      setEventDate("");
      setReference("");
      setObservations("");
      setMessage("Fecha registrada. El historial anterior se conserva.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No fue posible guardar la fecha."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="p-6 text-sm text-gray-500">
        Cargando seguimiento...
      </main>
    );
  }

  if (!authorized || !detail) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <h1 className="text-xl font-bold text-[#07076b]">
          Seguimiento de fechas
        </h1>
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error || "No tienes acceso a esta página."}
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
<div>
        <p className="text-sm text-gray-500">
          Producción · Seguimiento operativo
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#07076b]">
          Fechas · {detail.order.order_number}
        </h1>
        <p className="mt-2 text-sm text-gray-500">
          Registro manual con trazabilidad. No genera movimientos de inventario.
        </p>
      </div>

      <PedidoFechasEstimadas
        orderId={orderId}
        items={detail.items}
        onSaved={async () => {
          const refreshed = await authenticatedFetch(
            `/api/comercial/pedidos/${orderId}`
          );
          setDetail(refreshed as OrderDetail);
        }}
      />

      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="mb-4 font-bold text-[#07076b]">
          Planeación estimada y ejecución reportada
        </h2>

        <div className="overflow-x-auto rounded-xl bg-white">
          <table className="w-full min-w-[1150px] text-left text-sm">
            <thead className="bg-slate-50/80 text-slate-500">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold">Producto</th>
                <th className="px-4 py-3 text-xs font-semibold">Inicio estimado</th>
                <th className="px-4 py-3 text-xs font-semibold">Fin estimado</th>
                <th className="px-4 py-3 text-xs font-semibold">Entrega PT estimada</th>
                <th className="px-4 py-3 text-xs font-semibold">Despacho estimado</th>
                <th className="px-4 py-3 text-xs font-semibold">Inicio reportado</th>
                <th className="px-4 py-3 text-xs font-semibold">Fin reportado</th>
                <th className="px-4 py-3 text-xs font-semibold">Entrega PT reportada</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {detail.items.map((item) => (
                <tr
                  key={item.id}
                  className="align-top transition-colors hover:bg-slate-50/60"
                >
                  <td className="px-4 py-4">
                    <p className="font-medium">{item.product_name}</p>
                    <p className="mt-1 text-xs text-gray-500">
                      {item.final_code ?? "Sin código"}
                    </p>
                  </td>

                  {[
                    item.planning?.estimated_production_start,
                    item.planning?.estimated_production_end,
                    item.planning?.estimated_warehouse_delivery,
                    item.planning?.estimated_dispatch_date,
                  ].map((date, index) => (
                    <td key={index} className="px-4 py-4">
                      {displayDate(date)}
                    </td>
                  ))}

                  {eventTypes.map(({ value }) => (
                    <td key={value} className="px-4 py-4">
                      {displayDate(
                        latest.get(`${item.id}:${value}`)?.event_date
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="font-bold text-[#07076b]">
          Registrar fecha real reportada
        </h2>

        <p className="mt-2 text-sm text-gray-500">
          Si se informa una nueva fecha del mismo tipo, el sistema conserva
          los registros anteriores. La nueva fecha será la visible en el
          seguimiento comercial.
        </p>

        <form onSubmit={save} className="mt-5 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium">Producto</span>
              <select
                required
                value={itemId}
                onChange={(e) => setItemId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
              >
                {detail.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.final_code || "Sin código"} · {item.product_name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-sm">
              <span className="font-medium">Tipo de evento</span>
              <select
                required
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
              >
                {eventTypes.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-sm">
              <span className="font-medium">Fecha reportada</span>
              <input
                required
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
              />
            </label>

            <label className="space-y-1 text-sm">
              <span className="font-medium">Referencia</span>
              <input
                value={reference}
                maxLength={200}
                onChange={(e) => setReference(e.target.value)}
                placeholder="OP, reporte o consecutivo"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
              />
            </label>
          </div>

          <label className="block space-y-1 text-sm">
            <span className="font-medium">Observaciones</span>
            <textarea
              value={observations}
              maxLength={2000}
              onChange={(e) => setObservations(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
            />
          </label>

          <button
            type="submit"
            disabled={saving || !itemId || !eventDate}
            className="rounded-lg bg-[#07076b] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {saving ? "Guardando..." : "Registrar fecha"}
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}

        {message && (
          <p role="status" className="mt-4 text-sm text-[#07076b]">
            {message}
          </p>
        )}
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="font-bold text-[#07076b]">
          Historial de fechas reportadas
        </h2>

        {reports.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">
            Aún no existen fechas reales reportadas.
          </p>
        ) : (
          <div className="mt-4 overflow-hidden rounded-xl bg-white">
            {reports.map((report) => (
              <div
                key={report.id}
                className="border-b border-slate-100 px-4 py-4 text-sm transition-colors last:border-b-0 hover:bg-slate-50/60"
              >
                <p className="font-medium">
                  {detail.items.find(
                    (item) => item.id === report.order_item_id
                  )?.product_name ?? "Producto"}
                </p>
                <p className="text-gray-600">
                  {eventTypes.find(
                    (type) => type.value === report.event_type
                  )?.label ?? report.event_type}
                  {" · "}{displayDate(report.event_date)}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Usuario: {report.reported_by}
                  {" · "}
                  Registro: {new Date(report.reported_at).toLocaleString("es-CO")}
                </p>
                {report.reference && (
                  <p className="mt-1 text-xs">
                    Referencia: {report.reference}
                  </p>
                )}
                {report.observations && (
                  <p className="mt-1 text-xs">
                    {report.observations}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
