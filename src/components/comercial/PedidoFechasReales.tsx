"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type OrderItem = {
  id: string;
  product_name: string | null;
};

type DateReport = {
  id: string;
  order_item_id: string;
  event_type: string;
  event_date: string;
  source_type: string;
  reference: string | null;
  observations: string | null;
  reported_by: string;
  reported_at: string;
  replaces_report_id: string | null;
};

const eventNames: Record<string, string> = {
  PRODUCTION_START: "Inicio de fabricación",
  PRODUCTION_END: "Finalización de fabricación",
  WAREHOUSE_DELIVERY: "Entrega a almacén",
};

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export default function PedidoFechasReales({
  orderId,
  items,
}: {
  orderId: string;
  items: OrderItem[];
}) {
  const [reports, setReports] = useState<DateReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setError("");
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;

    if (!token) throw new Error("Debes iniciar sesión.");

    const response = await fetch(
      `/api/comercial/pedidos/${orderId}/fechas`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "No se pudieron cargar las fechas.");
    }

    setReports(result.reports ?? []);
  }, [orderId]);

  useEffect(() => {
    let cancelled = false;

    async function initialLoad() {
      try {
        await load();
      } catch (cause) {
        if (!cancelled) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Error consultando las fechas."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void initialLoad();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const latestReports = useMemo(() => {
    const map = new Map<string, DateReport>();

    const ordered = [...reports].sort((a, b) => {
      const dateDiff = b.reported_at.localeCompare(a.reported_at);
      return dateDiff || b.id.localeCompare(a.id);
    });

    for (const report of ordered) {
      const key = `${report.order_item_id}:${report.event_type}`;
      if (!map.has(key)) map.set(key, report);
    }

    return map;
  }, [reports]);

  return (
    <div className="mt-7 space-y-5 border-t border-gray-100 pt-6">
      <div>
        <h3 className="font-bold text-[#07076b]">
          Fechas reales reportadas
        </h3>
        <p className="mt-1 text-sm text-gray-500">
          Información reportada por personal autorizado.
          No representa todavía una confirmación automática de producción.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500">Consultando fechas...</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="p-3">Producto</th>
                <th className="p-3">Inicio fabricación</th>
                <th className="p-3">Fin fabricación</th>
                <th className="p-3">Entrega almacén</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-t border-gray-100">
                  <td className="p-3 font-medium">
                    {item.product_name || "Producto"}
                  </td>
                  {[
                    "PRODUCTION_START",
                    "PRODUCTION_END",
                    "WAREHOUSE_DELIVERY",
                  ].map((type) => {
                    const report = latestReports.get(`${item.id}:${type}`);
                    return (
                      <td key={type} className="p-3">
                        {formatDate(report?.event_date)}
                        {report && (
                          <p className="mt-1 text-xs text-gray-400">
                            Reportada manualmente
                          </p>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {reports.length > 0 && (
        <details className="rounded-xl border border-gray-200 p-4">
          <summary className="cursor-pointer text-sm font-semibold text-[#07076b]">
            Historial de fechas ({reports.length})
          </summary>
          <div className="mt-3 space-y-2">
            {reports.map((report) => (
              <div
                key={report.id}
                className="border-b border-gray-100 pb-2 text-xs text-gray-600"
              >
                <p className="font-medium text-gray-800">
                  {items.find((item) => item.id === report.order_item_id)
                    ?.product_name || "Producto"}
                </p>
                <p>
                  {eventNames[report.event_type] || report.event_type}
                  {" · "}{formatDate(report.event_date)}
                </p>
                <p>
                  Registrado: {new Date(report.reported_at).toLocaleString("es-CO")}
                  {" · "}Usuario: {report.reported_by}
                </p>
                {report.reference && <p>Referencia: {report.reference}</p>}
                {report.observations && <p>{report.observations}</p>}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
