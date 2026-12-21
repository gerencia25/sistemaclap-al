"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "@/lib/supabase";

type Dispatch = {
  id: string;
  dispatch_date: string;
  carrier: string | null;
  tracking_number: string | null;
};

export default function DocumentosDespacho({
  orderId,
  onUploaded,
}: {
  orderId: string;
  onUploaded: () => void;
}) {
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [dispatchId, setDispatchId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [number, setNumber] = useState("");
  const [date, setDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;

        if (!token) throw new Error("Debes iniciar sesión.");

        const response = await fetch(
          `/api/comercial/pedidos/${orderId}/despachos`,
          {
            cache: "no-store",
            headers: { Authorization: `Bearer ${token}` },
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Error consultando despachos.");
        }

        if (!active) return;

        const history = (result.history ?? []) as Dispatch[];
        setDispatches(history);
        setDispatchId(history[0]?.id ?? "");
      } catch (cause) {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Error de consulta."
          );
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [orderId]);

  async function upload(
    event: FormEvent<HTMLFormElement>,
    type: "GUIA" | "SOPORTE_ENTREGA"
  ) {
    event.preventDefault();

    if (saving || !file || !dispatchId) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;

      if (!token) throw new Error("Debes iniciar sesión.");

      const body = new FormData();
      body.append("file", file);
      body.append("dispatch_id", dispatchId);
      body.append("document_type", type);
      body.append("document_number", number);
      body.append("document_date", date);

      const response = await fetch(
        `/api/logistica/despachos/${orderId}/documentos`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body,
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "No se pudo adjuntar el archivo.");
      }

      setFile(null);
      setNumber("");
      setDate("");
      setMessage("Archivo guardado. Ya aparece en el historial comercial.");
      onUploaded();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No fue posible adjuntar el documento."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
      <div>
        <h2 className="text-lg font-bold text-[#07076b]">
          Documentos de despacho
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Adjunta guías y soportes a despachos confirmados.
          Los archivos son privados.
        </p>
      </div>

      {dispatches.length === 0 ? (
        <p className="text-sm text-gray-500">
          Confirma un despacho antes de adjuntar documentos.
        </p>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
          }}
          className="space-y-4"
        >
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Despacho confirmado</span>
            <select
              value={dispatchId}
              onChange={(event) => setDispatchId(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
            >
              {dispatches.map((dispatch) => (
                <option key={dispatch.id} value={dispatch.id}>
                  {dispatch.dispatch_date} · {dispatch.carrier || "Sin transportador"}
                  {" · "}{dispatch.tracking_number || "Sin guía"}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-sm">
            <span className="font-medium">Archivo PDF o imagen</span>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              required
              onChange={(event) =>
                setFile(event.target.files?.[0] ?? null)
              }
              className="block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200 focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
            />
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Número de documento</span>
              <input
                value={number}
                maxLength={200}
                onChange={(event) => setNumber(event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
              />
            </label>

            <label className="block space-y-1 text-sm">
              <span className="font-medium">Fecha del documento</span>
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!file || !dispatchId || saving}
              onClick={() =>
                void upload(
                  { preventDefault() {} } as FormEvent<HTMLFormElement>,
                  "GUIA"
                )
              }
              className="rounded-lg border border-[#07076b] px-4 py-2 text-sm font-semibold text-[#07076b] disabled:opacity-50"
            >
              {saving ? "Guardando..." : "Adjuntar guía"}
            </button>

            <button
              type="button"
              disabled={!file || !dispatchId || saving}
              onClick={() =>
                void upload(
                  { preventDefault() {} } as FormEvent<HTMLFormElement>,
                  "SOPORTE_ENTREGA"
                )
              }
              className="rounded-lg bg-[#07076b] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Guardando..." : "Adjuntar soporte de entrega"}
            </button>
          </div>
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
    </section>
  );
}
