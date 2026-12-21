"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type DispatchItem = {
  order_item_id: string;
  product_name: string;
  quantity: number;
  received_quantity: number;
};

type DispatchDocument = {
  id: string;
  document_type: string;
  document_number: string | null;
  document_date: string | null;
  file_name: string;
};

type DispatchRecord = {
  id: string;
  dispatch_date: string;
  carrier: string | null;
  tracking_number: string | null;
  destination: string | null;
  observations: string | null;
  status: string;
  confirmed_at: string | null;
  items: DispatchItem[];
  documents: DispatchDocument[];
};

type Balance = {
  order_item_id: string;
  product_name: string;
  production_unit: string;
  requested: number;
  dispatched: number;
  received: number;
  pending: number;
};

type DispatchResponse = {
  summary: {
    requested: number;
    dispatched: number;
    received: number;
    pending: number;
    progress_percent: number;
  };
  balance: Balance[];
  history: DispatchRecord[];
};

const number = (value: number) =>
  new Intl.NumberFormat("es-CO", {
    maximumFractionDigits: 2,
  }).format(value);

function dateText(value: string | null | undefined) {
  if (!value) return "—";
  const match = value.match(/^\d{4}-\d{2}-\d{2}/);
  if (!match) return value;
  const [year, month, day] = match[0].split("-");
  return `${day}/${month}/${year}`;
}

export default function PedidoDespachos({
  orderId,
}: {
  orderId: string;
}) {
  const [data, setData] = useState<DispatchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const { data: sessionData } =
          await supabase.auth.getSession();

        const token = sessionData.session?.access_token;
        if (!token) throw new Error("Debes iniciar sesión.");

        const response = await fetch(
          `/api/comercial/pedidos/${orderId}/despachos`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            cache: "no-store",
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "No fue posible consultar los despachos."
          );
        }

        if (!cancelled) {
          setData(result as DispatchResponse);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Error consultando despachos."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  async function downloadDocument(documentId: string) {
    setDownloadError("");

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      if (!token) throw new Error("Debes iniciar sesión.");

      const response = await fetch(
        `/api/logistica/despachos/${orderId}/documentos/${documentId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || "No fue posible descargar.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const filename = data?.history
        .flatMap((dispatch) => dispatch.documents)
        .find((doc) => doc.id === documentId)?.file_name || "documento";

      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setDownloadError(
        cause instanceof Error ? cause.message : "Error de descarga."
      );
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#07076b]">
            Seguimiento de despachos
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Despachos confirmados, saldos y documentos asociados.
          </p>
        </div>
        {data && (
          <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
            {data.summary.dispatched === 0
              ? "Sin despachar"
              : data.summary.pending <= 0
                ? "Despacho completo"
                : "Despacho parcial"}
          </span>
        )}
      </div>

      {loading && (
        <p className="text-sm text-gray-500">
          Cargando información de despachos...
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      )}

      {downloadError && (
        <p role="alert" className="text-sm text-red-700">
          {downloadError}
        </p>
      )}

      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Solicitado", data.summary.requested, "UND"],
              ["Despachado", data.summary.dispatched, "UND"],
              ["Pendiente", data.summary.pending, "UND"],
              ["Avance", data.summary.progress_percent, "%"],
            ].map(([label, value, unit]) => (
              <div
                key={label}
                className="rounded-xl border border-gray-100 bg-gray-50 p-4"
              >
                <p className="text-xs text-gray-500">{label}</p>
                <p className="mt-2 text-xl font-bold text-[#07076b]">
                  {number(Number(value))}
                  <span className="ml-1 text-xs font-normal text-gray-500">
                    {unit}
                  </span>
                </p>
              </div>
            ))}
          </div>

          <div>
            <div className="h-2 overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-[#07076b] transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(0, data.summary.progress_percent)
                  )}%`,
                }}
              />
            </div>
            <p className="mt-2 text-right text-xs text-gray-500">
              {number(data.summary.progress_percent)} % despachado
            </p>
          </div>

          <div>
            <h3 className="mb-3 font-bold text-[#07076b]">
              Saldo por producto
            </h3>
            <div className="overflow-x-auto rounded-xl bg-white">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-slate-50/80 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-xs font-semibold">Producto</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold">Solicitado</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold">Despachado</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold">Recibido</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold">Pendiente</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.balance.map((item) => (
                    <tr key={item.order_item_id} className="transition-colors hover:bg-slate-50/60">
                      <td className="px-4 py-4">{item.product_name}</td>
                      <td className="px-4 py-4 text-right">
                        {number(item.requested)} {item.production_unit}
                      </td>
                      <td className="px-4 py-4 text-right">
                        {number(item.dispatched)}
                      </td>
                      <td className="px-4 py-4 text-right">
                        {number(item.received)}
                      </td>
                      <td className="px-4 py-4 text-right font-semibold text-[#07076b]">
                        {number(item.pending)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h3 className="mb-3 font-bold text-[#07076b]">
              Historial de despachos
            </h3>

            {data.history.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center text-sm text-gray-500">
                Todavía no hay despachos confirmados para este pedido.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl bg-white">
                {data.history.map((dispatch) => (
                  <div
                    key={dispatch.id}
                    className="border-b border-slate-100 px-4 py-5 transition-colors last:border-b-0 hover:bg-slate-50/60"
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <p className="font-semibold text-[#07076b]">
                        Despacho del {dateText(dispatch.dispatch_date)}
                      </p>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                        {dispatch.status}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-gray-600">
                      Transporte: {dispatch.carrier || "—"}
                      {" · "}Guía: {dispatch.tracking_number || "—"}
                    </p>

                    <div className="mt-3 space-y-1">
                      {dispatch.items.map((item) => (
                        <p key={item.order_item_id} className="text-sm">
                          {item.product_name}: {number(item.quantity)} despachadas
                          {" · "}{number(item.received_quantity)} recibidas
                        </p>
                      ))}
                    </div>

                    <div className="mt-4 rounded-lg bg-slate-50/70 px-3 py-3">
                      <p className="mb-2 text-xs font-semibold text-slate-600">
                        Documentos asociados
                      </p>
                      {dispatch.documents.length === 0 ? (
                        <p className="text-xs text-gray-500">
                          Sin documentos asociados.
                        </p>
                      ) : (
                        dispatch.documents.map((document) => (
  <div key={document.id} className="flex flex-wrap items-center justify-between gap-3 py-1.5 text-sm">
    <span>
      {document.document_type}
      {document.document_number ? ` ${document.document_number}` : ""}
      {" · "}{document.file_name}
    </span>
    <button
      type="button"
      onClick={() => void downloadDocument(document.id)}
      className="rounded-lg border border-[#07076b] px-3 py-1 text-xs font-semibold text-[#07076b]"
    >
      Descargar
    </button>
  </div>
))
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
