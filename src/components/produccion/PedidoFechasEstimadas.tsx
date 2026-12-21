"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Plan = {
  estimated_production_start: string | null;
  estimated_production_end: string | null;
  estimated_warehouse_delivery: string | null;
  estimated_dispatch_date: string | null;
};

type Item = {
  id: string;
  product_name: string | null;
  final_code: string | null;
  planning: Plan | null;
};

type History = {
  id: string;
  order_item_id: string;
  previous_production_start: string | null;
  previous_production_end: string | null;
  previous_warehouse_delivery: string | null;
  previous_dispatch_date: string | null;
  new_production_start: string | null;
  new_production_end: string | null;
  new_warehouse_delivery: string | null;
  new_dispatch_date: string | null;
  change_reason: string;
  changed_by: string;
  changed_at: string;
};

const fields = [
  {
    key: "estimated_production_start",
    previous: "previous_production_start",
    next: "new_production_start",
    label: "Inicio estimado de producción",
  },
  {
    key: "estimated_production_end",
    previous: "previous_production_end",
    next: "new_production_end",
    label: "Fin estimado de producción",
  },
  {
    key: "estimated_warehouse_delivery",
    previous: "previous_warehouse_delivery",
    next: "new_warehouse_delivery",
    label: "Entrega estimada a almacén",
  },
  {
    key: "estimated_dispatch_date",
    previous: "previous_dispatch_date",
    next: "new_dispatch_date",
    label: "Despacho estimado",
  },
] as const;

const emptyPlan: Record<keyof Plan, string> = {
  estimated_production_start: "",
  estimated_production_end: "",
  estimated_warehouse_delivery: "",
  estimated_dispatch_date: "",
};

function formatDate(value: string | null) {
  if (!value) return "—";

  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match
    ? `${match[3]}/${match[2]}/${match[1]}`
    : value;
}

export default function PedidoFechasEstimadas({
  orderId,
  items,
  onSaved,
}: {
  orderId: string;
  items: Item[];
  onSaved: () => Promise<void>;
}) {
  const [itemId, setItemId] = useState(items[0]?.id ?? "");
  const [dates, setDates] = useState({ ...emptyPlan });
  const [reason, setReason] = useState("");
  const [history, setHistory] = useState<History[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const item = items.find((value) => value.id === itemId);

  const hasPlanning = Boolean(
    item?.planning &&
    fields.some((field) => item.planning?.[field.key])
  );

  useEffect(() => {
    const current = items.find((value) => value.id === itemId);

    if (!current) return;

    setDates({
      estimated_production_start:
        current.planning?.estimated_production_start ?? "",
      estimated_production_end:
        current.planning?.estimated_production_end ?? "",
      estimated_warehouse_delivery:
        current.planning?.estimated_warehouse_delivery ?? "",
      estimated_dispatch_date:
        current.planning?.estimated_dispatch_date ?? "",
    });
  }, [items, itemId]);

  useEffect(() => {
    let active = true;

    async function loadHistory() {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;

        if (!token) throw new Error("Debes iniciar sesión.");

        const response = await fetch(
          `/api/produccion/seguimiento-fechas/${orderId}/estimadas`,
          {
            cache: "no-store",
            headers: { Authorization: `Bearer ${token}` },
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "No se pudo leer el historial.");
        }

        if (active) setHistory(result.history ?? []);
      } catch (cause) {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "No se pudo cargar el historial."
          );
        }
      }
    }

    void loadHistory();

    return () => {
      active = false;
    };
  }, [orderId]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving || !itemId || !reason.trim()) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;

      if (!token) throw new Error("Debes iniciar sesión.");

      const response = await fetch(
        `/api/produccion/seguimiento-fechas/${orderId}/estimadas`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            order_item_id: itemId,
            ...Object.fromEntries(
              Object.entries(dates).map(([key, value]) => [
                key,
                value || null,
              ])
            ),
            change_reason: reason.trim(),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "No se pudieron guardar las fechas.");
      }

      if (result.result?.changed === false) {
        setMessage("Las fechas ya estaban actualizadas. No hubo cambios.");
        return;
      }

      setReason("");
      setMessage("Programación guardada con historial.");

      // Recargar la programación del pedido.
      await onSaved();

      // Actualizar el historial.
      const historyResponse = await fetch(
        `/api/produccion/seguimiento-fechas/${orderId}/estimadas`,
        {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (historyResponse.ok) {
        const historyResult = await historyResponse.json();
        setHistory(historyResult.history ?? []);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No fue posible guardar la programación."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl bg-white p-6 shadow-sm">
      <h2 className="font-bold text-[#07076b]">
        Programación de fechas estimadas
      </h2>

      <p className="mt-2 text-sm text-gray-500">
        Registra o modifica las fechas estimadas de cada producto.
        Los cambios conservan su historial.
      </p>

      <form onSubmit={save} className="mt-5 space-y-4">
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Producto del pedido</span>

          <select
            value={itemId}
            onChange={(event) => {
              setItemId(event.target.value);
              setMessage("");
              setError("");
            }}
            required
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
          >
            {items.map((value) => (
              <option key={value.id} value={value.id}>
                {value.final_code || "Sin código"} · {value.product_name}
              </option>
            ))}
          </select>
        </label>

        <div className="grid gap-4 md:grid-cols-2">
          {fields.map((field) => (
            <label key={field.key} className="space-y-1 text-sm">
              <span className="font-medium">{field.label}</span>

              <input
                type="date"
                value={dates[field.key]}
                onChange={(event) =>
                  setDates((current) => ({
                    ...current,
                    [field.key]: event.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
              />
            </label>
          ))}
        </div>

        <label className="block space-y-1 text-sm">
          <span className="font-medium">
            {hasPlanning
              ? "Motivo de la reprogramación"
              : "Motivo de la programación"}
          </span>

          <textarea
            required
            value={reason}
            maxLength={2000}
            rows={2}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Explica la programación inicial o el motivo del cambio"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
          />
        </label>

        <button
          type="submit"
          disabled={saving || !itemId || !reason.trim()}
          className="rounded-lg bg-[#07076b] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {saving ? "Guardando..." : hasPlanning
                ? "Guardar reprogramación"
                : "Guardar programación"}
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

      <details className="mt-6 rounded-xl bg-slate-50/70 p-4">
        <summary className="cursor-pointer text-sm font-semibold text-[#07076b] outline-none focus:outline-none">
          Historial de programación ({history.length})
        </summary>

        <div className="mt-4 overflow-hidden rounded-xl bg-white">
          {history.filter((entry) => entry.order_item_id === itemId)
            .length === 0 && (
            <p className="text-sm text-gray-500">
              Este producto todavía no tiene cambios registrados.
            </p>
          )}

          {history
            .filter((entry) => entry.order_item_id === itemId)
            .map((entry) => (
              <div
                key={entry.id}
                className="border-b border-slate-100 px-4 py-4 text-sm transition-colors last:border-b-0 hover:bg-slate-50/60"
              >
                <p className="font-semibold text-[#07076b]">
                  {new Date(entry.changed_at).toLocaleString("es-CO")}
                </p>

                <p className="mt-1 text-gray-600">
                  Motivo: {entry.change_reason}
                </p>

                <div className="mt-3 space-y-1">
                  {fields.map((field) => {
                    const previous = entry[field.previous];
                    const next = entry[field.next];

                    if (previous === next) return null;

                    return (
                      <p key={field.key} className="text-xs text-gray-700">
                        <strong>{field.label}:</strong>{" "}
                        {formatDate(previous)} → {formatDate(next)}
                      </p>
                    );
                  })}
                </div>

                <p className="mt-2 text-xs text-gray-400">
                  Usuario: {entry.changed_by}
                </p>
              </div>
            ))}
        </div>
      </details>

      {item && (
        <p className="mt-3 text-xs text-gray-500">
          Producto seleccionado: {item.product_name}
        </p>
      )}
    </section>
  );
}
