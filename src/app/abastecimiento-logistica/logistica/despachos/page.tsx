"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Order = {
  id: string;
  order_number: string;
  customer_name: string;
  customer_order_number: string | null;
  entry_date: string | null;
  status: string | null;
};

function formatDate(value: string | null) {
  if (!value) return "—";
  const match = value.match(/^(\\d{4})-(\\d{2})-(\\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

export default function DespachosComercialesPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;

        if (!token) throw new Error("Debes iniciar sesión.");

        const response = await fetch("/api/comercial/pedidos", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "No fue posible consultar pedidos.");
        }

        if (active) setOrders(result.orders ?? []);
      } catch (cause) {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "No fue posible consultar pedidos."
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
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("es-CO");

    if (!term) return orders;

    return orders.filter((order) =>
      [
        order.order_number,
        order.customer_name,
        order.customer_order_number,
      ].some((value) =>
        (value ?? "").toLocaleLowerCase("es-CO").includes(term)
      )
    );
  }, [orders, search]);

  return (
    <main className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-gray-400">
          Abastecimiento y Logística
        </p>
        <h1 className="mt-2 text-2xl font-bold text-[#07076b]">
          Despachos comerciales
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          Selecciona un pedido para consultar sus cantidades,
          despachos confirmados y saldos pendientes.
        </p>
      </header>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <label className="block max-w-xl space-y-2">
          <span className="text-sm font-semibold text-gray-800">
            Buscar pedido
          </span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Pedido, cliente u orden de compra"
            className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm focus:border-[#07076b] focus:outline-none"
          />
        </label>

        {loading ? (
          <p className="mt-6 text-sm text-gray-500">Cargando pedidos...</p>
        ) : error ? (
          <p role="alert" className="mt-6 text-sm text-red-700">{error}</p>
        ) : filtered.length === 0 ? (
          <p className="mt-6 text-sm text-gray-500">
            No se encontraron pedidos.
          </p>
        ) : (
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="p-3">Pedido</th>
                  <th className="p-3">Cliente</th>
                  <th className="p-3">OC cliente</th>
                  <th className="p-3">Fecha ingreso</th>
                  <th className="p-3">Estado pedido</th>
                  <th className="p-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => (
                  <tr key={order.id} className="border-t border-gray-100">
                    <td className="p-3 font-semibold text-[#07076b]">
                      {order.order_number}
                    </td>
                    <td className="p-3">{order.customer_name}</td>
                    <td className="p-3">
                      {order.customer_order_number || "—"}
                    </td>
                    <td className="p-3">
                      {formatDate(order.entry_date)}
                    </td>
                    <td className="p-3">{order.status || "—"}</td>
                    <td className="p-3 text-right">
                      <Link
                        href={`/abastecimiento-logistica/logistica/despachos/${order.id}`}
                        className="inline-block rounded-lg border border-[#07076b] px-3 py-2 font-semibold text-[#07076b] hover:bg-[#07076b] hover:text-white"
                      >
                        Ver despachos
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-4 text-xs text-gray-400">
          Se muestran hasta los 500 pedidos más recientes.
          El estado indicado es el estado del pedido, no del despacho.
        </p>
      </section>
    </main>
  );
}
