"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Order = {
  id: string;
  order_number: string;
  entry_date: string | null;
  total: number | null;
  customer_order_number: string | null;
};

const money = (value: number) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 2,
  }).format(value);

export default function FacturacionPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const { data } = await supabase.auth.getSession();

        if (!data.session?.access_token) {
          throw new Error("Debes iniciar sesión.");
        }

        const response = await fetch(
          "/api/direccion-financiera/facturacion/pedidos",
          {
            cache: "no-store",
            headers: {
              Authorization: `Bearer ${data.session.access_token}`,
            },
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error ?? "No fue posible consultar pedidos."
          );
        }

        if (active) setOrders(result.orders ?? []);
      } catch (cause) {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Error consultando pedidos."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const query = filter.trim().toLowerCase();

    return orders
      .filter((order) =>
        [
          order.order_number,
          order.customer_order_number,
        ].some((value) =>
          (value ?? "").toLowerCase().includes(query)
        )
      )
      .sort((a, b) =>
        b.order_number.localeCompare(
          a.order_number,
          "es",
          { numeric: true }
        )
      );
  }, [orders, filter]);

  return (
    <main className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-[#07076b]">
          Facturación y cartera
        </h1>
        <p className="mt-2 text-sm text-gray-500">
          Consulta de pedidos, facturas, abonos y cartera.
        </p>
      </header>

      <section className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Buscar pedido u OC del cliente"
            aria-label="Buscar pedidos"
            className="w-full max-w-md rounded-lg border border-gray-300 p-3 text-sm"
          />

          <span className="text-sm text-gray-500">
            {filtered.length} pedido(s)
          </span>
        </div>

        {loading && (
          <p className="py-4 text-sm text-gray-500">
            Cargando pedidos...
          </p>
        )}

        {error && (
          <p role="alert" className="py-4 text-sm text-red-700">
            {error}
          </p>
        )}

        {!loading && !error && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3">Pedido</th>
                  <th className="px-4 py-3">OC del cliente</th>
                  <th className="px-4 py-3">Fecha recepción</th>
                  <th className="px-4 py-3 text-right">
                    Valor del pedido (antes de impuestos)
                  </th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => (
                  <tr
                    key={order.id}
                    className="border-t border-gray-200 hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 font-semibold text-[#07076b]">
                      {order.order_number}
                    </td>
                    <td className="px-4 py-3">
                      {order.customer_order_number || "—"}
                    </td>
                    <td className="px-4 py-3">
                      {order.entry_date || "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {money(Number(order.total ?? 0))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/direccion-financiera/facturacion/pedidos/${order.id}`}
                        className="font-semibold text-[#07076b] hover:underline"
                      >
                        Ver detalle
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filtered.length === 0 && (
              <p className="py-6 text-center text-gray-500">
                No se encontraron pedidos.
              </p>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
