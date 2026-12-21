"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "@/lib/supabase";

type Dispatch = {
  id: string;
  status: string;
  updated_at: string;
  dispatch_date: string;
  carrier: string | null;
  tracking_number: string | null;
  destination: string | null;
  observations: string | null;
};

type Correction = {
  id: string;
  dispatch_id: string;
  previous_values: Record<string, string | null>;
  new_values: Record<string, string | null>;
  change_reason: string;
  changed_at: string;
  changed_by: string;
};

type FormData = {
  dispatch_date: string;
  carrier: string;
  tracking_number: string;
  destination: string;
  observations: string;
};

const initialForm: FormData = {
  dispatch_date: "",
  carrier: "",
  tracking_number: "",
  destination: "",
  observations: "",
};

const fields = [
  ["dispatch_date", "Fecha de despacho"],
  ["carrier", "Transportadora"],
  ["tracking_number", "Número de guía"],
  ["destination", "Destino"],
  ["observations", "Observaciones"],
] as const;

export default function CorreccionesDespacho({
  orderId,
  onCorrected,
}: {
  orderId: string;
  onCorrected: () => void;
}) {
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [history, setHistory] = useState<Correction[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [form, setForm] = useState<FormData>(initialForm);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [correctionsReady, setCorrectionsReady] = useState(false);

  const api = useCallback(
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
        throw new Error(result.error || "Error en la operación.");
      }

      return result;
    },
    []
  );

  const reload = useCallback(async () => {
    const [draftResult, confirmedResult] = await Promise.all([
      api(`/api/logistica/despachos/${orderId}`),
      api(`/api/comercial/pedidos/${orderId}/despachos`),
    ]);

    const drafts = ((draftResult.drafts ?? []) as Dispatch[]).map(
      (d) => ({ ...d, status: "Borrador" })
    );

    const confirmed =
      (confirmedResult.history ?? []) as Dispatch[];

    const all = [...drafts, ...confirmed];
    setDispatches(all);
    setSelectedId((current) =>
      all.some((d) => d.id === current)
        ? current
        : (all[0]?.id ?? "")
    );

    try {
      const result = await api(
        `/api/logistica/despachos/${orderId}/correcciones`
      );
      setHistory(result.history ?? []);
      setHistoryError("");
      setCorrectionsReady(true);
    } catch {
      setCorrectionsReady(false);
      setHistoryError(
        "Las correcciones todavía no están disponibles. Falta validar la instalación."
      );
    }
  }, [api, orderId]);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        await reload();
      } catch (cause) {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "No se pudieron consultar los despachos."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => { active = false; };
  }, [reload]);

  const selected = dispatches.find((d) => d.id === selectedId);

  useEffect(() => {
    if (!selected) {
      setForm(initialForm);
      return;
    }

    setForm({
      dispatch_date: selected.dispatch_date ?? "",
      carrier: selected.carrier ?? "",
      tracking_number: selected.tracking_number ?? "",
      destination: selected.destination ?? "",
      observations: selected.observations ?? "",
    });
    setReason("");
  }, [selected]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selected || saving || !reason.trim() || !correctionsReady) return;

    if (!window.confirm(
      "¿Guardar la corrección administrativa de este despacho?"
    )) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const result = await api(
        `/api/logistica/despachos/${orderId}/correcciones`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dispatch_id: selected.id,
            expected_updated_at: selected.updated_at,
            ...form,
            change_reason: reason.trim(),
          }),
        }
      );

      await reload();
      setReason("");
      setMessage(
        result.message || "Corrección registrada."
      );
      onCorrected();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudo guardar la corrección."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
      <div>
        <h2 className="text-lg font-bold text-[#07076b]">
          Correcciones de despacho
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Modifica datos administrativos con motivo obligatorio.
          Las cantidades despachadas y recibidas no se modifican aquí.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500">
          Cargando despachos...
        </p>
      ) : dispatches.length === 0 ? (
        <p className="text-sm text-gray-500">
          Todavía no hay despachos para corregir.
        </p>
      ) : (
        <form onSubmit={(event) => void save(event)}
          className="space-y-4">
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Seleccionar despacho</span>
            <select
              value={selectedId}
              onChange={(event) => {
                setSelectedId(event.target.value);
                setMessage("");
                setError("");
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
            >
              {dispatches.map((dispatch) => (
                <option key={dispatch.id} value={dispatch.id}>
                  {dispatch.dispatch_date} · {dispatch.status}
                  {" · "}
                  {dispatch.tracking_number || "Sin guía"}
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            {fields
              .filter(([key]) => key !== "observations")
              .map(([key, label]) => (
                <label key={key} className="block space-y-1 text-sm">
                  <span className="font-medium">{label}</span>
                  <input
                    type={key === "dispatch_date" ? "date" : "text"}
                    required={key === "dispatch_date"}
                    maxLength={
                      key === "carrier" ? 300 :
                      key === "tracking_number" ? 200 :
                      key === "destination" ? 500 :
                      undefined
                    }
                    value={form[key]}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        [key]: event.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
                  />
                </label>
              ))}
          </div>

          <label className="block space-y-1 text-sm">
            <span className="font-medium">Observaciones</span>
            <textarea
              maxLength={2000}
              rows={2}
              value={form.observations}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  observations: event.target.value,
                }))
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
            />
          </label>

          <label className="block space-y-1 text-sm">
            <span className="font-medium">
              Motivo de la corrección *
            </span>
            <textarea
              required
              maxLength={2000}
              rows={2}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Explica qué se corrige y por qué"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
            />
          </label>

          <button
            type="submit"
            disabled={saving || !selected || !reason.trim() || !correctionsReady}
            className="rounded-lg bg-[#07076b] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {saving ? "Guardando..." : "Guardar corrección"}
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700">{error}</p>
      )}
      {message && (
        <p role="status" className="text-sm text-[#07076b]">
          {message}
        </p>
      )}

      <details className="rounded-xl bg-slate-50/70 p-4">
        <summary className="cursor-pointer font-semibold text-[#07076b] outline-none focus:outline-none">
          Historial de correcciones ({history.length})
        </summary>

        {historyError && (
          <p className="mt-2 text-sm text-amber-700">
            {historyError}
          </p>
        )}

        <div className="mt-3 overflow-hidden rounded-xl bg-white">
          {history
            .filter((entry) => entry.dispatch_id === selectedId)
            .map((entry) => (
              <div key={entry.id} className="border-b border-slate-100 px-4 py-4 text-sm transition-colors last:border-b-0 hover:bg-slate-50/60">
                <p className="font-semibold">
                  {new Date(entry.changed_at).toLocaleString("es-CO")}
                </p>
                <p className="mt-1">
                  Motivo: {entry.change_reason}
                </p>

                {fields.map(([key, label]) => {
                  const before = entry.previous_values[key];
                  const after = entry.new_values[key];
                  if (before === after) return null;

                  return (
                    <p key={key} className="mt-1 text-gray-600">
                      {label}: {before || "—"} → {after || "—"}
                    </p>
                  );
                })}
              </div>
            ))}
        </div>
      </details>
    </section>
  );
}
