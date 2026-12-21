"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Order = {
  id: string;
  order_number: string;
  customer_name: string;
  entry_date: string | null;
  customer_order_number: string | null;
  quotation_number: string | null;
  status: string | null;
};

function formatDate(value: string | null) {
  if (!value) return "—";

  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);

  return match
    ? `${match[3]}/${match[2]}/${match[1]}`
    : value;
}

export default function SeguimientoFechasListadoPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadOrders() {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;

        if (!token) {
          throw new Error("Debes iniciar sesión para consultar pedidos.");
        }

        const response = await fetch("/api/comercial/pedidos", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "No se pudieron consultar los pedidos."
          );
        }

        if (active) {
          setOrders((result.orders ?? []) as Order[]);
          setError("");
        }
      } catch (cause) {
        if (active) {
          setOrders([]);
          setError(
            cause instanceof Error
              ? cause.message
              : "No fue posible cargar los pedidos."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadOrders();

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
        order.quotation_number,
      ].some((value) =>
        (value ?? "").toLocaleLowerCase("es-CO").includes(term)
      )
    );
  }, [orders, search]);

  return (
    <main className="mx-auto max-w-7xl space-y-6">
      <nav
        aria-label="Ruta de navegación"
        className="flex flex-wrap items-center gap-2 text-sm text-gray-500"
      >
        <Link href="/" className="hover:text-[#07076b]">
          Inicio
        </Link>

        <span>›</span>

        <Link
          href="/operaciones"
          className="hover:text-[#07076b]"
        >
          Dirección Operaciones
        </Link>

        <span>›</span>

        <Link
          href="/operaciones/planeacion"
          className="hover:text-[#07076b]"
        >
          Planeación
        </Link>

        <span>›</span>

        <span className="font-semibold text-[#07076b]">
          Seguimiento de pedidos y fechas
        </span>
      </nav>

      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-gray-400">
          Dirección Operaciones · Planeación
        </p>

        <h1 className="mt-2 text-2xl font-bold text-[#07076b]">
          Seguimiento de pedidos y fechas
        </h1>

        <p className="mt-2 text-sm text-gray-600">
          Selecciona un pedido para consultar su programación,
          registrar fechas autorizadas y revisar su historial.
        </p>
      </header>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <label className="block w-full max-w-xl space-y-2">
            <span className="text-sm font-semibold text-gray-800">
              Buscar pedido
            </span>

            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Consecutivo, cliente, OC o cotización"
              className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm outline-none focus:border-[#07076b]"
            />
          </label>

          <p className="text-sm text-gray-500">
            {filtered.length} pedido(s)
          </p>
        </div>

        {loading ? (
          <p className="mt-6 text-sm text-gray-500">
            Cargando pedidos registrados...
          </p>
        ) : error ? (
          <p role="alert" className="mt-6 text-sm text-red-700">
            {error}
          </p>
        ) : filtered.length === 0 ? (
          <p className="mt-6 text-sm text-gray-500">
            No se encontraron pedidos con los criterios indicados.
          </p>
        ) : (
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3">Pedido CLAP</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">OC cliente</th>
                  <th className="px-4 py-3">Fecha ingreso</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acción</th>
                </tr>
              </thead>

              <tbody>
                {filtered.map((order) => (
                  <tr
                    key={order.id}
                    className="border-t border-gray-100"
                  >
                    <td className="px-4 py-4 font-semibold text-[#07076b]">
                      {order.order_number}
                    </td>

                    <td className="px-4 py-4 text-gray-800">
                      {order.customer_name}
                    </td>

                    <td className="px-4 py-4 text-gray-600">
                      {order.customer_order_number || "—"}
                    </td>

                    <td className="px-4 py-4 text-gray-600">
                      {formatDate(order.entry_date)}
                    </td>

                    <td className="px-4 py-4 text-gray-600">
                      {order.status || "—"}
                    </td>

                    <td className="px-4 py-4 text-right">
                      <Link
                        href={`/produccion/seguimiento-fechas/${order.id}`}
                        className="inline-flex rounded-lg border border-[#07076b] px-3 py-2 font-semibold text-[#07076b] transition hover:bg-[#07076b] hover:text-white"
                      >
                        Abrir fechas
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-4 text-xs text-gray-400">
          La consulta actual presenta hasta los 500 pedidos más recientes.
        </p>
      </section>
    </main>
  );
}
