"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "@/lib/supabase";

type OrderItem = {
  id: string;
  product_name: string | null;
  quantity: number;
  final_code: string | null;
};

type OrderDetail = {
  order: {
    id: string;
    order_number: string;
  };
  items: OrderItem[];
};

type Draft = {
  id: string;
  dispatch_date: string;
  carrier: string | null;
  tracking_number: string | null;
  destination: string | null;
  observations: string | null;
  items: {
    order_item_id: string;
    quantity: number;
  }[];
};

function formatQuantity(value: number) {
  return new Intl.NumberFormat("es-CO", {
    maximumFractionDigits: 3,
  }).format(value);
}

function formatDate(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  return match
    ? `${match[3]}/${match[2]}/${match[1]}`
    : value;
}

export default function RegistroDespachoComercial({
  orderId,
  onConfirmed,
}: {
  orderId: string;
  onConfirmed: () => void;
}) {
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [quantities, setQuantities] =
    useState<Record<string, string>>({});
  const [dispatchDate, setDispatchDate] = useState("");
  const [carrier, setCarrier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [destination, setDestination] = useState("");
  const [observations, setObservations] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const request = useCallback(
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
        throw new Error(
          result.error || "No fue posible completar la operación."
        );
      }

      return result;
    },
    []
  );

  const loadDrafts = useCallback(async () => {
    const result = await request(
      `/api/logistica/despachos/${orderId}`
    );

    setDrafts(result.drafts ?? []);
  }, [request, orderId]);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const [order, result] = await Promise.all([
          request(`/api/comercial/pedidos/${orderId}`),
          request(`/api/logistica/despachos/${orderId}`),
        ]);

        if (!active) return;

        setDetail(order as OrderDetail);
        setDrafts(result.drafts ?? []);
      } catch (cause) {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "No fue posible cargar los despachos."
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
  }, [orderId, request]);

  async function createDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving || !detail) return;

    setError("");
    setMessage("");

    const items = detail.items
      .map((item) => ({
        order_item_id: item.id,
        quantity: Number(quantities[item.id] || 0),
      }))
      .filter((item) => item.quantity > 0);

    if (items.length === 0) {
      setError("Indica la cantidad de al menos un producto.");
      return;
    }

    if (!dispatchDate) {
      setError("Selecciona la fecha de despacho.");
      return;
    }

    setSaving(true);

    try {
      await request(`/api/logistica/despachos/${orderId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dispatch_date: dispatchDate,
          carrier,
          tracking_number: trackingNumber,
          destination,
          observations,
          items,
        }),
      });

      await loadDrafts();

      setQuantities({});
      setDispatchDate("");
      setCarrier("");
      setTrackingNumber("");
      setDestination("");
      setObservations("");
      setMessage(
        "Borrador creado. Revisa las cantidades y confirma cuando corresponda."
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudo crear el despacho."
      );
    } finally {
      setSaving(false);
    }
  }

  async function confirmDraft(draft: Draft) {
    if (confirmingId) return;

    const quantitiesText = draft.items
      .map((line) => {
        const product = detail?.items.find(
          (item) => item.id === line.order_item_id
        );

        return `${product?.product_name ?? "Producto"}: ${
          formatQuantity(line.quantity)
        }`;
      })
      .join("\n");

    if (
      !window.confirm(
        `¿Confirmar este despacho?\n\n${quantitiesText}\n\n` +
        "Las cantidades confirmadas se reflejarán en Comercial."
      )
    ) {
      return;
    }

    setConfirmingId(draft.id);
    setError("");
    setMessage("");

    try {
      await request(`/api/logistica/despachos/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dispatch_id: draft.id }),
      });

      await loadDrafts();
      onConfirmed();

      setMessage(
        "Despacho confirmado. El saldo comercial se ha actualizado."
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudo confirmar el despacho."
      );
    } finally {
      setConfirmingId(null);
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border bg-white p-5 text-sm text-gray-500">
        Cargando registro de despachos...
      </section>
    );
  }

  if (!detail) {
    return (
      <section className="rounded-2xl border bg-white p-5">
        <p role="alert" className="text-sm text-red-700">
          {error || "No fue posible consultar el pedido."}
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-5 rounded-2xl bg-white p-6 shadow-sm">
      <div>
        <h2 className="text-lg font-bold text-[#07076b]">
          Registrar despacho comercial
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          {detail.order.order_number} · Primero guarda el borrador.
          Después confirma la salida comercial.
        </p>
      </div>

      <form onSubmit={createDraft} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Fecha de despacho</span>
            <input
              required
              type="date"
              value={dispatchDate}
              onChange={(event) => setDispatchDate(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
            />
          </label>

          <label className="block space-y-1 text-sm">
            <span className="font-medium">Transportador</span>
            <input
              maxLength={300}
              value={carrier}
              onChange={(event) => setCarrier(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
            />
          </label>

          <label className="block space-y-1 text-sm">
            <span className="font-medium">Número de guía</span>
            <input
              maxLength={200}
              value={trackingNumber}
              onChange={(event) => setTrackingNumber(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
            />
          </label>

          <label className="block space-y-1 text-sm">
            <span className="font-medium">Destino</span>
            <input
              maxLength={500}
              value={destination}
              onChange={(event) => setDestination(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
            />
          </label>
        </div>

        <div className="overflow-x-auto rounded-xl bg-white">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead className="bg-slate-50/80 text-slate-500">
              <tr>
                <th className="p-3">Producto</th>
                <th className="p-3 text-right">Solicitado</th>
                <th className="p-3">Cantidad a despachar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {detail.items.map((item) => (
                <tr key={item.id} className="transition-colors hover:bg-slate-50/60">
                  <td className="p-3">
                    <p className="font-medium">{item.product_name}</p>
                    <p className="text-xs text-gray-500">
                      {item.final_code || "Sin código"}
                    </p>
                  </td>
                  <td className="p-3 text-right">
                    {formatQuantity(Number(item.quantity))}
                  </td>
                  <td className="p-3">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      max={Number(item.quantity)}
                      value={quantities[item.id] ?? ""}
                      onChange={(event) =>
                        setQuantities((current) => ({
                          ...current,
                          [item.id]: event.target.value,
                        }))
                      }
                      placeholder="0"
                      className="w-full max-w-40 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Observaciones</span>
          <textarea
            rows={2}
            maxLength={2000}
            value={observations}
            onChange={(event) => setObservations(event.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
          />
        </label>

        <button
          type="submit"
          disabled={saving || confirmingId !== null}
          className="rounded-lg bg-[#07076b] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {saving ? "Guardando..." : "Guardar borrador"}
        </button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      {message && (
        <p role="status" className="text-sm text-[#07076b]">
          {message}
        </p>
      )}

      <div className="pt-3">
        <h3 className="font-bold text-[#07076b]">
          Borradores pendientes de confirmar ({drafts.length})
        </h3>

        {drafts.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">
            No hay borradores pendientes para este pedido.
          </p>
        ) : (
          <div className="mt-4 overflow-hidden rounded-xl bg-slate-50/50">
            {drafts.map((draft) => (
              <div
                key={draft.id}
                className="border-b border-slate-100 px-4 py-4 transition-colors last:border-b-0 hover:bg-white"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#07076b]">
                      Borrador · {formatDate(draft.dispatch_date)}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      Transporte: {draft.carrier || "—"}
                      {" · "}Guía: {draft.tracking_number || "—"}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      Destino: {draft.destination || "—"}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={confirmingId !== null || saving}
                    onClick={() => void confirmDraft(draft)}
                    className="rounded-lg border border-[#07076b] px-4 py-2 text-sm font-semibold text-[#07076b] hover:bg-[#07076b] hover:text-white disabled:opacity-50"
                  >
                    {confirmingId === draft.id
                      ? "Confirmando..."
                      : "Confirmar despacho"}
                  </button>
                </div>

                <div className="mt-3 space-y-1">
                  {draft.items.map((line) => (
                    <p key={line.order_item_id} className="text-sm">
                      {detail.items.find(
                        (item) => item.id === line.order_item_id
                      )?.product_name ?? "Producto"}
                      {": "}
                      <strong>{formatQuantity(line.quantity)}</strong>
                    </p>
                  ))}
                </div>

                {draft.observations && (
                  <p className="mt-3 text-xs text-gray-500">
                    Observaciones: {draft.observations}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
