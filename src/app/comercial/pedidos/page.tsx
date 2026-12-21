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
  source: string | null;
  total: number | null;
  created_at: string | null;
};

type DraftItem = {
  productId?: string;
  quantity?: number;
  unitPrice?: number;
};

type CommercialDraft = {
  id: string;
  updated_at: string;
  payload: {
    externalNumber?: string;
    origin?: string;
    customerId?: string;
    items?: DraftItem[];
  };
};

export default function PedidosPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [downloadingOrderId, setDownloadingOrderId] =
    useState<string | null>(null);
  const [downloadError, setDownloadError] = useState("");
  const [registeredNumber, setRegisteredNumber] = useState("");
  const [drafts, setDrafts] = useState<CommercialDraft[]>([]);
  const [draftCustomerNames, setDraftCustomerNames] =
    useState<Record<string, string>>({});
  const [draftsError, setDraftsError] = useState("");
  const [deletingDraftId, setDeletingDraftId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    setRegisteredNumber(
      new URLSearchParams(window.location.search)
        .get("registrado") || ""
    );

    async function loadOrders() {
      setLoading(true);

      try {
        const { data: sessionData } =
          await supabase.auth.getSession();

        const token = sessionData.session?.access_token;

        if (!token) {
          throw new Error("Inicia sesión para consultar los pedidos.");
        }

        const response = await fetch(
          "/api/comercial/pedidos",
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "No se pudieron consultar los pedidos."
          );
        }

        setOrders((result.orders ?? []) as Order[]);
        setErrorMessage("");
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Error consultando pedidos."
        );
        setOrders([]);
      }

      setLoading(false);
    }

    loadOrders();
  }, []);


  useEffect(() => {
    let cancelled = false;

    async function loadDrafts() {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;

        if (!token) {
          throw new Error("Inicia sesión para consultar tus borradores.");
        }

        const response = await fetch(
          "/api/comercial/pedidos/borradores",
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "No fue posible consultar los borradores."
          );
        }

        if (!cancelled) setDrafts(result.drafts ?? []);
      } catch (err) {
        if (!cancelled) {
          setDraftsError(
            err instanceof Error
              ? err.message
              : "No se pudieron consultar los borradores."
          );
        }
      }
    }

    void loadDrafts();

    return () => {
      cancelled = true;
    };
  }, []);

  // Resolver nombres desde el maestro oficial de terceros.
  useEffect(() => {
    const ids = Array.from(
      new Set(
        drafts
          .map((d) => d.payload?.customerId)
          .filter((id): id is string => Boolean(id))
      )
    );

    if (ids.length === 0) {
      return;
    }

    let cancelled = false;

    async function loadCustomerNames() {
      const { data, error } = await supabase
        .from("third_parties")
        .select(
          "id,business_name,commercial_name,first_name,last_name,identification_number"
        )
        .in("id", ids);

      if (cancelled || error) return;

      const names: Record<string, string> = {};

      for (const customer of data ?? []) {
        const legalName =
          customer.business_name ||
          [customer.first_name, customer.last_name]
            .filter(Boolean)
            .join(" ") ||
          customer.identification_number;

        const commercialName = customer.commercial_name;

        names[customer.id] =
          commercialName &&
          commercialName.toLowerCase() !== legalName.toLowerCase()
            ? `${commercialName} (${legalName})`
            : legalName;
      }

      setDraftCustomerNames(names);
    }

    void loadCustomerNames();

    return () => {
      cancelled = true;
    };
  }, [drafts]);


  async function deleteDraft(id: string) {
    const confirmed = window.confirm(
      "¿Deseas eliminar este borrador? Esta acción no se puede deshacer."
    );

    if (!confirmed) return;

    setDeletingDraftId(id);
    setDraftsError("");

    try {
      const { data, error: sessionError } =
        await supabase.auth.getSession();

      const token = data.session?.access_token;

      if (sessionError || !token) {
        throw new Error("No tienes una sesión válida.");
      }

      const response = await fetch(
        `/api/comercial/pedidos/borradores/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "No se pudo eliminar el borrador."
        );
      }

      setDrafts((current) =>
        current.filter((draft) => draft.id !== id)
      );
    } catch (err) {
      setDraftsError(
        err instanceof Error
          ? err.message
          : "No se pudo eliminar el borrador."
      );
    } finally {
      setDeletingDraftId(null);
    }
  }


  async function downloadSupport(order: Order) {
    if (downloadingOrderId) return;

    setDownloadingOrderId(order.id);
    setDownloadError("");

    try {
      const { data, error: sessionError } =
        await supabase.auth.getSession();

      const token = data.session?.access_token;

      if (sessionError || !token) {
        throw new Error("Inicia sesión para descargar el PDF.");
      }

      const response = await fetch(
        `/api/comercial/pedidos/${encodeURIComponent(order.id)}/soporte`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(
          result?.error || "No se pudo descargar el PDF."
        );
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `${order.order_number}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setDownloadError(
        error instanceof Error
          ? error.message
          : "No fue posible descargar el PDF."
      );
    } finally {
      setDownloadingOrderId(null);
    }
  }

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase();

    return orders.filter((order) =>
      [
        order.order_number,
        order.customer_order_number,
        order.quotation_number,
        order.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [orders, search]);

  return (
    <div className="space-y-8">
      {registeredNumber && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-800"
        >
          Pedido {registeredNumber} registrado correctamente.
          Estado: Pendiente de revisión.
        </div>
      )}
      <section className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-gray-400">
            Dirección Comercial
          </p>

          <h1 className="text-4xl font-bold text-[#07076b]">
            Toma de pedido
          </h1>

          <p className="mt-3 text-gray-600">
            Registro, consulta y seguimiento de pedidos comerciales.
          </p>
        </div>

        <Link
          href="/comercial"
          className="rounded-xl border border-gray-300 px-5 py-3 text-sm font-semibold text-gray-700"
        >
          Volver a Comercial
        </Link>
      </section>


      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#07076b]">
              Mis borradores
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Pedidos pendientes de completar. Aún no tienen consecutivo.
            </p>
          </div>

          <Link
            href="/comercial/pedidos/nuevo"
            className="rounded-xl bg-[#07076b] px-4 py-3 text-sm font-semibold text-white"
          >
            + Nuevo pedido
          </Link>
        </div>

        {draftsError && (
          <p className="mt-4 text-sm text-red-700">
            {draftsError}
          </p>
        )}

        {!draftsError && drafts.length === 0 && (
          <p className="mt-5 text-sm text-gray-500">
            No tienes borradores guardados.
          </p>
        )}

        {drafts.length > 0 && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 text-xs font-semibold">Cliente</th>
                  <th className="p-3">OC / Cotización</th>
                  <th className="p-3 text-center">Productos</th>
                  <th className="p-3 text-right">Valor estimado</th>
                  <th className="p-3">Última modificación</th>
                  <th className="p-3 text-right">Acción</th>
                </tr>
              </thead>

              <tbody>
                {drafts.map((draft) => {
                  const items = Array.isArray(draft.payload?.items)
                    ? draft.payload.items
                    : [];

                  const selectedItems = items.filter(
                    (item) => Boolean(item.productId)
                  );

                  const total = selectedItems.reduce((sum, item) => {
                    const qty = Number(item.quantity ?? 0);
                    const price = Number(item.unitPrice ?? 0);

                    if (
                      !Number.isFinite(qty) ||
                      !Number.isFinite(price)
                    ) {
                      return sum;
                    }

                    return sum + qty * price;
                  }, 0);

                  const customerId = draft.payload?.customerId;
                  const customerName = customerId
                    ? draftCustomerNames[customerId] ||
                      "Consultando cliente..."
                    : "Cliente pendiente";

                  return (
                    <tr key={draft.id} className="border-b last:border-0">
                      <td className="p-3 font-medium text-gray-800">
                        {customerName}
                      </td>

                      <td className="p-3">
                        <p>
                          {draft.payload?.externalNumber ||
                            "Sin número"}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {draft.payload?.origin ===
                          "COTIZACION_ACEPTADA"
                            ? "Cotización aceptada"
                            : "OC directa"}
                        </p>
                      </td>

                      <td className="p-3 text-center">
                        {selectedItems.length}
                      </td>

                      <td className="p-3 text-right font-semibold">
                        {new Intl.NumberFormat("es-CO", {
                          style: "currency",
                          currency: "COP",
                          maximumFractionDigits: 0,
                        }).format(total)}
                      </td>

                      <td className="p-3 text-gray-600">
                        {new Date(draft.updated_at).toLocaleString(
                          "es-CO"
                        )}
                      </td>

                      <td className="p-3">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/comercial/pedidos/nuevo?borrador=${draft.id}`}
                            className="inline-block rounded-xl border border-[#07076b] px-4 py-2 font-semibold text-[#07076b]"
                          >
                            Continuar
                          </Link>

                          <button
                            type="button"
                            onClick={() => void deleteDraft(draft.id)}
                            disabled={deletingDraftId !== null}
                            className="rounded-xl border border-red-200 px-4 py-2 font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40"
                          >
                            {deletingDraftId === draft.id
                              ? "Eliminando..."
                              : "Eliminar"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {downloadError && (
        <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {downloadError}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SummaryCard label="Total de pedidos" value={orders.length} />

        <SummaryCard
          label="Pendientes"
          value={
            orders.filter(
              (order) => order.status?.toLowerCase() === "pendiente"
            ).length
          }
        />

      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por pedido, OC, cotización o estado..."
          className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-[#07076b]"
        />

        {loading ? (
          <p className="py-12 text-center text-gray-500">
            Cargando pedidos...
          </p>
        ) : errorMessage ? (
          <p className="py-12 text-center text-red-600">
            No se pudieron consultar los pedidos: {errorMessage}
          </p>
        ) : filteredOrders.length === 0 ? (
          <div className="py-14 text-center">
            <h2 className="text-lg font-semibold text-gray-800">
              No hay pedidos para mostrar
            </h2>
            <p className="mt-2 text-gray-500">
              {search
                ? "Prueba con otro criterio de búsqueda."
                : "Todavía no se han registrado pedidos comerciales."}
            </p>
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto rounded-xl bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-xs font-semibold">Pedido CLAP</th>
                  <th className="p-3">Cliente</th>
                  <th className="px-4 py-3 text-xs font-semibold">OC cliente</th>
                  <th className="px-4 py-3 text-xs font-semibold">Fecha ingreso</th>
                  <th className="px-4 py-3 text-xs font-semibold">Estado</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold">Total</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold">Soporte</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((order) => (
                  <tr key={order.id} className="transition-colors hover:bg-slate-50/60">
                    <td className="px-4 py-4 font-semibold">
                      <Link
                        href={`/comercial/pedidos/${order.id}`}
                        className="text-[#07076b] hover:underline"
                      >
                        {order.order_number}
                      </Link>
                    </td>
                    <td className="min-w-[220px] px-4 py-4 font-medium text-slate-800">
                      {order.customer_name || "—"}
                    </td>
                    <td className="px-4 py-4">
                      {order.customer_order_number || "—"}
                    </td>
                    <td className="px-4 py-4">
                      {order.entry_date || "—"}
                    </td>
                    <td className="px-4 py-4">
                      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                        {order.status || "—"}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right font-semibold text-slate-900">
                      {Number(order.total ?? 0).toLocaleString("es-CO")}
                    </td>
                    <td className="px-4 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => void downloadSupport(order)}
                        disabled={downloadingOrderId !== null}
                        className="rounded-xl border border-[#07076b] px-3 py-2 font-semibold text-[#07076b] disabled:opacity-40"
                      >
                        {downloadingOrderId === order.id
                          ? "Descargando..."
                          : "Ver PDF"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function SummaryCard({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <p className="text-sm text-gray-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-[#07076b]">
        {value}
      </p>
    </div>
  );
}
