"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "@/lib/supabase";

type Line = { id: string; product_name: string; quantity: number; received_quantity: number };
type Dispatch = { id: string; dispatch_date: string; carrier: string | null; tracking_number: string | null; items: Line[] };
type Receipt = { id: string; dispatch_id: string; receipt_date: string; received_by: string | null; observations: string | null; items: { dispatch_item_id: string; product_name: string; quantity: number }[] };
const fmt = (v: number) => new Intl.NumberFormat("es-CO", { maximumFractionDigits: 3 }).format(v);
const localDate = (s: string) => s ? s.split("-").reverse().join("/") : "";

export default function RecepcionesDespacho({ orderId, onRecorded }: { orderId: string; onRecorded: () => void }) {
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [history, setHistory] = useState<Receipt[]>([]);
  const [selected, setSelected] = useState("");
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [date, setDate] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [observations, setObservations] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const api = useCallback(async (method = "GET", body?: object) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new Error("Debes iniciar sesión.");
    const res = await fetch(`/api/logistica/despachos/${orderId}/recepciones`, {
      method,
      cache: "no-store",
      headers: { Authorization: `Bearer ${data.session.access_token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error ?? "No se pudo completar la operación.");
    return result;
  }, [orderId]);

  const refresh = useCallback(async () => {
    const result = await api();
    const ds = (result.dispatches ?? []) as Dispatch[];
    setDispatches(ds);
    setHistory((result.history ?? []) as Receipt[]);
    setSelected((current) => ds.some((d) => d.id === current) ? current : (ds[0]?.id ?? ""));
  }, [api]);

  useEffect(() => {
    let active = true;
    api().then((r) => {
      if (!active) return;
      const ds = (r.dispatches ?? []) as Dispatch[];
      setDispatches(ds);
      setHistory((r.history ?? []) as Receipt[]);
      setSelected(ds[0]?.id ?? "");
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : "No se pudo cargar.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api]);

  const dispatch = dispatches.find((d) => d.id === selected);
  const today = new Date().toLocaleDateString("en-CA");
  const total = (dispatch?.items ?? []).reduce((n, l) => n + Math.max(0, Number(quantities[l.id] ?? 0) || 0), 0);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dispatch || saving) return;
    const items = dispatch.items.map((line) => ({
      dispatch_item_id: line.id, quantity: Number(quantities[line.id] || 0),
    })).filter((line) => line.quantity > 0);
    if (!items.length) { setError("Indica al menos una cantidad recibida."); return; }
    for (const item of items) {
      const line = dispatch.items.find((l) => l.id === item.dispatch_item_id);
      if (!line || !Number.isFinite(item.quantity) || item.quantity > line.quantity - line.received_quantity) {
        setError("Una cantidad supera el saldo pendiente de recepción."); return;
      }
    }
    if (!date || date < dispatch.dispatch_date || date > today) {
      setError("La fecha debe estar entre la fecha del despacho y hoy."); return;
    }
    if (!window.confirm(`¿Registrar recepción de ${fmt(total)} unidades? Esta acción quedará en el historial.`)) return;
    setSaving(true); setError(""); setMessage("");
    try {
      await api("POST", { dispatch_id: dispatch.id, receipt_date: date, received_by: receivedBy, observations, items });
      await refresh();
      setQuantities({}); setReceivedBy(""); setObservations(""); setDate("");
      onRecorded();
      setMessage("Recepción registrada. Los saldos recibidos se actualizaron.");
    } catch (err) { setError(err instanceof Error ? err.message : "No fue posible registrar la recepción."); }
    finally { setSaving(false); }
  }

  return (
    <section className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
      <div>
        <h2 className="text-lg font-bold text-[#07076b]">Recepción confirmada por el cliente</h2>
        <p className="mt-1 text-sm text-gray-500">Registra cantidades efectivamente recibidas; no modifica las despachadas.</p>
      </div>
      {loading ? <p className="text-sm text-gray-500">Cargando recepciones...</p> : dispatches.length === 0 ? (
        <p className="text-sm text-gray-500">Aún no hay despachos confirmados.</p>
      ) : (
        <form onSubmit={(e) => void save(e)} className="space-y-4">
          <label className="block space-y-1 text-sm"><span className="font-medium">Despacho confirmado</span>
            <select value={selected} onChange={(e) => { setSelected(e.target.value); setQuantities({}); }} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10">
              {dispatches.map((d) => <option key={d.id} value={d.id}>{localDate(d.dispatch_date)} · {d.carrier || "Sin transportador"} · {d.tracking_number || "Sin guía"}</option>)}
            </select>
          </label>
          {dispatch && <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full min-w-[550px] text-left text-sm">
            <thead className="bg-slate-50/80 text-slate-500"><tr><th className="p-3">Producto</th><th className="p-3">Despachado</th><th className="p-3">Recibido</th><th className="p-3">Por recibir</th><th className="p-3">Recibir ahora</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{dispatch.items.map((l) => { const remaining = l.quantity - l.received_quantity; return <tr key={l.id} className="transition-colors hover:bg-slate-50/60">
              <td className="p-3">{l.product_name}</td><td className="p-3">{fmt(l.quantity)}</td><td className="p-3">{fmt(l.received_quantity)}</td><td className="p-3 font-semibold">{fmt(remaining)}</td>
              <td className="p-3"><input aria-label={`Recibidas de ${l.product_name}`} type="number" min="0" max={remaining} step="any" disabled={remaining <= 0} value={quantities[l.id] ?? ""} onChange={(e) => setQuantities((p) => ({ ...p, [l.id]: e.target.value }))} placeholder="0" className="w-28 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" /></td>
            </tr>; })}</tbody>
          </table></div>}
          <div className="grid gap-4 md:grid-cols-2"><label className="block space-y-1 text-sm"><span className="font-medium">Fecha de recepción</span><input type="date" required min={dispatch?.dispatch_date} max={today} value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" /></label>
          <label className="block space-y-1 text-sm"><span className="font-medium">Recibido por (cliente)</span><input maxLength={300} value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" /></label></div>
          <label className="block space-y-1 text-sm"><span className="font-medium">Novedades u observaciones</span><textarea maxLength={2000} rows={2} value={observations} onChange={(e) => setObservations(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" /></label>
          <div className="flex flex-wrap items-center gap-4"><button type="submit" disabled={saving || total <= 0 || (dispatch ? dispatch.dispatch_date > today : true)} className="rounded-lg bg-[#07076b] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Registrando..." : "Confirmar recepción"}</button><span className="text-sm text-gray-600">Total a registrar: <strong>{fmt(total)} UND</strong></span></div>
          {dispatch && dispatch.dispatch_date > today && <p className="text-sm text-amber-700">Este despacho tiene fecha futura. No se puede registrar todavía una recepción real.</p>}
        </form>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="text-sm text-[#07076b]">{message}</p>}
      <div className="pt-2"><h3 className="font-semibold text-[#07076b]">Historial de recepciones ({history.length})</h3>
        {history.length === 0 ? <p className="mt-2 text-sm text-gray-500">Aún no hay recepciones registradas.</p> : <div className="mt-3 overflow-hidden rounded-xl bg-slate-50/50">{history.map((r) => <div key={r.id} className="border-b border-slate-100 px-4 py-4 text-sm transition-colors last:border-b-0 hover:bg-white"><p className="font-semibold">Recepción del {localDate(r.receipt_date)} · {r.received_by || "Sin nombre de receptor"}</p>{r.items.map((l) => <p key={l.dispatch_item_id} className="mt-1">{l.product_name}: {fmt(l.quantity)} UND</p>)}{r.observations && <p className="mt-1 text-gray-500">Novedades: {r.observations}</p>}</div>)}</div>}
      </div>
    </section>
  );
}
