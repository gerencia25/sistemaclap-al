"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import PedidoDespachos from "@/components/comercial/PedidoDespachos";
import PedidoFechasReales from "@/components/comercial/PedidoFechasReales";
import { setDynamicBreadcrumbLabel } from "@/lib/dynamicBreadcrumb";

import PedidoCartera from "@/components/comercial/PedidoCartera";
import PedidoDocumentosFinancieros from "@/components/comercial/PedidoDocumentosFinancieros";

type OrderDetail = {
  id: string;
  order_number: string;
  entry_date: string | null;
  sales_advisor: string | null;
  shipping_address: string | null;
  shipping_city: string | null;
  customer_order_number: string | null;
  quotation_number: string | null;
  requested_delivery_date: string | null;
  commercial_observations: string | null;
  status: string | null;
  source: string | null;
  total: number | null;
  support_file_name: string | null;
  created_at: string | null;
};

type ItemDetail = {
  id: string;
  product_id: string | null;
  product_name: string | null;
  final_code: string | null;
  unit: string | null;
  quantity: number;
  unit_price: number | null;
  length_per_unit_m: number | null;
  total_meters: number | null;
  billing_quantity: number | null;
  billing_unit: string | null;
  billing_unit_price: number | null;
  billing_price_basis: string | null;
  production_unit: string | null;
  item_observations: string | null;
  total: number | null;
  planning: {
    estimated_production_start: string | null;
    estimated_production_end: string | null;
    estimated_warehouse_delivery: string | null;
    estimated_dispatch_date: string | null;
    planning_observations: string | null;
  } | null;
};

type DetailResponse = {
  order: OrderDetail;
  customer: {
    name: string;
    identification_number: string | null;
  };
  items: ItemDetail[];
};

const money = (value: number | null | undefined) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 2,
  }).format(Number(value ?? 0));

const moneyPerMeter = (value: number | null | undefined) =>
  value === null || value === undefined
    ? "—"
    : new Intl.NumberFormat("es-CO", {
        style: "currency",
        currency: "COP",
        maximumFractionDigits: 6,
      }).format(Number(value));

const number = (value: number | null | undefined) =>
  new Intl.NumberFormat("es-CO", {
    maximumFractionDigits: 3,
  }).format(Number(value ?? 0));

function dateText(value: string | null | undefined) {
  if (!value) return "—";

  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (!match) return value;

  return `${match[3]}/${match[2]}/${match[1]}`;
}

function Field({
  label,
  value,
}: {
  label: string;
  value: string | number | null | undefined;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="break-words text-sm font-medium text-gray-900">
        {value === null || value === undefined || value === ""
          ? "—"
          : value}
      </p>
    </div>
  );
}

export default function PedidoDetallePage() {
  const params = useParams();
  const rawId = params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;

  const [detail, setDetail] = useState<DetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "fechas" | "despacho" | "valores"
  >("fechas");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;

        if (!token) throw new Error("Debes iniciar sesión.");

        const response = await fetch(
          `/api/comercial/pedidos/${id}`,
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
            result.error || "No fue posible cargar el pedido."
          );
        }

        if (!cancelled) {
          setDetail(result as DetailResponse);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Error inesperado."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (id) void load();

    return () => {
      cancelled = true;
    };
  }, [id]);

  async function downloadPdf() {
    if (!detail || downloading) return;

    setDownloading(true);
    setError("");

    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;

      if (!token) throw new Error("Debes iniciar sesión.");

      const response = await fetch(
        `/api/comercial/pedidos/${detail.order.id}/soporte`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(
          result.error || "No fue posible descargar el PDF."
        );
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download =
        detail.order.support_file_name ||
        `${detail.order.order_number}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error descargando PDF."
      );
    } finally {
      setDownloading(false);
    }
  }

  const order = detail?.order;

  useEffect(() => {
    if (!id || !order?.order_number) return;

    setDynamicBreadcrumbLabel(
      `/comercial/pedidos/${id}`,
      order.order_number
    );
  }, [id, order?.order_number]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-400">
            Dirección Comercial · Pedido registrado
          </p>
          <h1 className="mt-2 text-3xl font-bold text-[#07076b]">
            {order?.order_number || "Detalle del pedido"}
          </h1>
          {detail && (
            <div className="mt-3">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">
                Cliente
              </p>
              <p className="mt-1 text-base font-semibold text-slate-800">
                {detail.customer.name}
              </p>
            </div>
          )}
        </div>

        <Link
          href="/comercial/pedidos"
          className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Volver a pedidos
        </Link>
      </div>

      {loading && (
        <div className="rounded-2xl border bg-white p-8 text-center text-gray-500">
          Cargando información del pedido...
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {!loading && detail && order && (
        <>
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#07076b]">
                Información comercial
              </h2>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                {order.status || "Sin estado"}
              </span>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Cliente" value={detail.customer.name} />
              <Field
                label="NIT / Identificación"
                value={detail.customer.identification_number}
              />
              <Field
                label="Origen"
                value={
                  order.source === "OC_DIRECTA"
                    ? "Orden de compra directa"
                    : order.source === "COTIZACION_ACEPTADA"
                    ? "Cotización aceptada"
                    : order.source
                }
              />
              <Field
                label="Número de OC del cliente"
                value={order.customer_order_number}
              />
              <Field
                label="Número de cotización"
                value={order.quotation_number}
              />
              <Field
                label="Fecha real de recepción"
                value={dateText(order.entry_date)}
              />
              <Field
                label="Fecha solicitada"
                value={dateText(order.requested_delivery_date)}
              />
              <Field
                label="Asesor comercial"
                value={order.sales_advisor}
              />
              <Field label="Ciudad" value={order.shipping_city} />
              <div className="sm:col-span-2 lg:col-span-3">
                <Field
                  label="Dirección de entrega"
                  value={order.shipping_address}
                />
              </div>
            </div>
          </section>

          <div
            role="tablist"
            aria-label="Secciones del pedido"
            className="grid grid-cols-3 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
          >
            {([
              ["fechas", "Fechas", "Programación y seguimiento"],
              ["despacho", "Despacho", "Entregas y saldos"],
              ["valores", "Valores", "Detalle comercial"],
            ] as const).map(([key, label, description]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => setActiveTab(key)}
                className={`relative min-w-0 border-r border-gray-100 px-3 py-5 text-center transition-colors last:border-r-0 sm:px-6 ${
                  activeTab === key
                    ? "bg-[#07076b]/[0.045] text-[#07076b]"
                    : "bg-white text-gray-500 hover:bg-gray-50"
                }`}
              >
                <span className="block text-sm font-bold sm:text-base">
                  {label}
                </span>
                <span
                  className={`mt-1 hidden text-xs sm:block ${
                    activeTab === key
                      ? "text-[#07076b]/75"
                      : "text-gray-400"
                  }`}
                >
                  {description}
                </span>
                <span
                  className={`absolute inset-x-0 bottom-0 h-1 transition-all ${
                    activeTab === key
                      ? "bg-[#DC2626]"
                      : "bg-transparent"
                  }`}
                />
              </button>
            ))}
          </div>

          {activeTab === "despacho" && (
            <PedidoDespachos orderId={order.id} />
          )}

          {activeTab === "fechas" && (
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#07076b]">
                Fechas y seguimiento
              </h2>
              <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
                Fechas estimadas · Planeación
              </span>
            </div>

            <p className="mt-2 text-sm text-gray-500">
              Las fechas previstas serán registradas por Planeación.
              Las fechas reales se mostrarán desde los procesos que
              confirmen cada movimiento.
            </p>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[1000px] text-left text-sm">
                <thead className="bg-slate-50/70 text-slate-500">
                  <tr>
                    <th className="p-3">Código oficial</th>
                    <th className="p-3">Producto</th>
                    <th className="p-3">Inicio producción</th>
                    <th className="p-3">Fin producción</th>
                    <th className="p-3">Entrega a almacén</th>
                    <th className="p-3">Despacho estimado</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100 align-top transition-colors hover:bg-slate-50/60 last:border-b-0">
                      <td className="p-3 font-medium text-[#07076b]">
                        {item.final_code || "—"}
                      </td>
                      <td className="p-3">
                        <p className="font-medium">
                          {item.product_name || "Producto sin nombre"}
                        </p>
                        {item.planning?.planning_observations && (
                          <p className="mt-1 text-xs text-gray-500">
                            {item.planning.planning_observations}
                          </p>
                        )}
                      </td>
                      <td className="p-3">
                        {dateText(item.planning?.estimated_production_start)}
                      </td>
                      <td className="p-3">
                        {dateText(item.planning?.estimated_production_end)}
                      </td>
                      <td className="p-3">
                        {dateText(item.planning?.estimated_warehouse_delivery)}
                      </td>
                      <td className="p-3">
                        {dateText(item.planning?.estimated_dispatch_date)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PedidoFechasReales
              orderId={order.id}
              items={detail.items}
            />
          </section>
          )}

          {activeTab === "valores" && (
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <PedidoCartera orderId={order.id} />
              {id && <PedidoDocumentosFinancieros orderId={id} />}

            <h2 className="text-lg font-bold text-[#07076b]">
              Productos solicitados
            </h2>

            <div className="mt-5 overflow-x-auto rounded-xl bg-white">
              <table className="w-full min-w-[1100px] text-left text-sm">
                <thead className="bg-slate-50/80 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-xs font-semibold">Código oficial</th>
                    <th className="px-4 py-3 text-xs font-semibold">Producto</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold">Cantidad</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold">Largo/pieza</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold">Metros facturables</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold">Precio registrado</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold">Precio/m</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold">Subtotal</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {detail.items.map((item) => (
                    <tr key={item.id} className="align-top transition-colors hover:bg-slate-50/60">
                      <td className="px-4 py-4 whitespace-nowrap font-medium text-[#07076b]">
                        {item.final_code || "—"}
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-medium text-gray-900">
                          {item.product_name || "Producto sin nombre"}
                        </p>
                        {item.item_observations && (
                          <p className="mt-2 whitespace-pre-wrap text-xs text-gray-500">
                            {item.item_observations}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4 text-right">
                        <span className="font-medium">
                          {number(item.quantity)}
                        </span>
                        <p className="text-xs text-gray-500">
                          {item.length_per_unit_m !== null
                            ? item.production_unit || "UND"
                            : item.unit || "—"}
                        </p>
                      </td>

                      <td className="px-4 py-4 text-right">
                        {item.length_per_unit_m !== null
                          ? `${number(item.length_per_unit_m)} m`
                          : "—"}
                      </td>

                      <td className="px-4 py-4 text-right">
                        {item.billing_quantity !== null &&
                        item.billing_unit !== null
                          ? `${number(item.billing_quantity)} ${item.billing_unit}`
                          : item.total_meters !== null
                          ? `${number(item.total_meters)} m`
                          : "—"}
                      </td>

                      <td className="px-4 py-4 text-right">
                        {money(item.unit_price)}
                        <p className="text-xs text-gray-500">
                          {item.length_per_unit_m !== null
                            ? "Por pieza"
                            : "Precio original"}
                        </p>
                      </td>

                      <td className="px-4 py-4 text-right">
                        {item.billing_price_basis === "METER"
                          ? moneyPerMeter(item.billing_unit_price)
                          : "—"}
                      </td>

                      <td className="px-4 py-4 text-right font-semibold">
                        {money(item.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex justify-end rounded-xl bg-slate-50/70 px-4 py-4">
              <div className="text-right">
                <p className="text-xs text-gray-500">
                  Total registrado
                </p>
                <p className="mt-1 text-2xl font-bold text-[#07076b]">
                  {money(order.total)}
                </p>
              </div>
            </div>
          </section>
          )}

          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-[#07076b]">
              Documentos y observaciones
            </h2>

            <div className="mt-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50/70 p-4">
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    Soporte principal del pedido
                  </p>
                  <p className="mt-1 break-all text-xs text-gray-500">
                    {order.support_file_name || "Sin documento"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void downloadPdf()}
                  disabled={!order.support_file_name || downloading}
                  className="rounded-xl border border-[#07076b] px-4 py-2 text-sm font-semibold text-[#07076b] disabled:opacity-40"
                >
                  {downloading ? "Descargando..." : "Descargar PDF"}
                </button>
              </div>

              <Field
                label="Observaciones generales"
                value={order.commercial_observations}
              />
            </div>
          </section>
        </>
      )}
    </div>
  );
}
