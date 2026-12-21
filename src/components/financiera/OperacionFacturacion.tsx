"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "@/lib/supabase";

type Invoice = {
  id: string;
  invoice_number: string;
  invoice_date: string;
  total: number;
  paid: number;
  remaining: number;
};
type Summary = { invoices: Invoice[] };
const money = (value: number) => new Intl.NumberFormat("es-CO", {
  style: "currency", currency: "COP", maximumFractionDigits: 2,
}).format(value);

export default function OperacionFacturacion({
  orderId, onChanged,
}: {
  orderId: string;
  onChanged: () => void;
}) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [subtotal, setSubtotal] = useState("");
  const [tax, setTax] = useState("0");
  const [invoiceNotes, setInvoiceNotes] = useState("");
  const [invoicePdf, setInvoicePdf] = useState<File | null>(null);
  const [remissionPdf, setRemissionPdf] = useState<File | null>(null);
  const [invoiceId, setInvoiceId] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [invoiceAllowed, setInvoiceAllowed] = useState(false);
  const [paymentAllowed, setPaymentAllowed] = useState(false);

  const call = useCallback(async (path: string, init?: RequestInit) => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("Debes iniciar sesión.");
    const response = await fetch(path, {
      ...init, cache: "no-store",
      headers: { ...init?.headers, Authorization: `Bearer ${token}` },
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Error en la operación.");
    return result;
  }, []);

  const reload = useCallback(async () => {
    const summary = (await call(
      `/api/direccion-financiera/facturacion/pedidos/${orderId}`
    )) as Summary;
    setInvoices(summary.invoices ?? []);
    setInvoiceId((current) => {
      if (summary.invoices.some((i) => i.id === current && i.remaining > 0)) return current;
      return summary.invoices.find((i) => i.remaining > 0)?.id ?? "";
    });
  }, [call, orderId]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        await reload();
        const perms = await call("/api/direccion-financiera/facturacion/permisos");
        if (active) {
          setInvoiceAllowed(Boolean(perms.can_register_invoice));
          setPaymentAllowed(Boolean(perms.can_register_payment));
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Error consultando permisos.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => { active = false; };
  }, [call, reload]);

  async function createInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const created = await call(`/api/direccion-financiera/facturacion/pedidos/${orderId}/facturas`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoice_number: invoiceNumber, invoice_date: invoiceDate,
          due_date: dueDate || null, subtotal, tax_amount: tax,
          observations: invoiceNotes,
        }),
      });
      const newInvoiceId = created.invoice_id as string;
      const docs: { file: File; type: "FACTURA" | "REMISION" }[] = [];
      if (invoicePdf) docs.push({ file: invoicePdf, type: "FACTURA" });
      if (remissionPdf) docs.push({ file: remissionPdf, type: "REMISION" });
      const failed: string[] = [];
      for (const doc of docs) {
        const form = new FormData();
        form.append("file", doc.file);
        form.append("document_type", doc.type);
        try {
          await call(`/api/direccion-financiera/facturacion/pedidos/${orderId}/facturas/${newInvoiceId}/documentos`, {
            method: "POST", body: form,
          });
        } catch (cause) {
          failed.push(`${doc.type}: ${cause instanceof Error ? cause.message : "Error de carga"}`);
        }
      }
      setInvoicePdf(null); setRemissionPdf(null);
      setInvoiceNumber(""); setInvoiceDate(""); setDueDate("");
      setSubtotal(""); setTax("0"); setInvoiceNotes("");
      await reload(); onChanged();
      setMessage(failed.length
        ? `Factura registrada, pero faltó subir: ${failed.join("; ")}. Adjunta los PDF abajo a la factura existente; NO la registres de nuevo.`
        : "Factura y documentos registrados. Consulta el resumen actualizado.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo registrar la factura.");
    } finally { setBusy(false); }
  }

  async function createPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !invoiceId) return;
    const selected = invoices.find((invoice) => invoice.id === invoiceId);
    if (!selected || Number(amount) > selected.remaining) {
      setError("El importe supera el saldo pendiente de la factura."); return;
    }
    if (!window.confirm(`¿Registrar un abono de ${money(Number(amount))} a ${selected.invoice_number}?`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await call(`/api/direccion-financiera/facturacion/pedidos/${orderId}/facturas/${invoiceId}/pagos`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_date: paymentDate, amount,
          payment_reference: reference, observations: paymentNotes }),
      });
      setPaymentDate(""); setAmount(""); setReference(""); setPaymentNotes("");
      await reload(); onChanged();
      setMessage("Abono registrado. Los saldos se actualizaron.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo registrar el abono.");
    } finally { setBusy(false); }
  }

  if (loading) return <p className="text-sm text-gray-500">Consultando operaciones autorizadas...</p>;
  if (!invoiceAllowed && !paymentAllowed) return (
    <p className="rounded-xl border bg-white p-4 text-sm text-gray-600">
      Tu cuenta puede consultar el resumen, pero no registrar facturas ni abonos.
    </p>
  );

  return <section className="space-y-5 rounded-2xl bg-white p-6 shadow-sm">
    <div>
      <h2 className="text-lg font-bold text-[#07076b]">Gestión financiera del pedido</h2>
      <p className="mt-1 text-xs text-gray-500">Los movimientos confirmados se reflejan en Comercial.</p>
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}

    {invoiceAllowed && <form onSubmit={(event) => void createInvoice(event)} className="space-y-4 rounded-xl bg-slate-50/60 p-5">
      <h3 className="font-semibold text-[#07076b]">Registrar factura</h3>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="text-sm">Número de factura
          <input required maxLength={100} value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" />
        </label>
        <label className="text-sm">Fecha de factura
          <input required type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" />
        </label>
        <label className="text-sm">Vencimiento
          <input type="date" min={invoiceDate || undefined} value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" />
        </label>
        <label className="text-sm">Subtotal (COP)
          <input required type="number" min="0" step="0.01" value={subtotal} onChange={(e) => setSubtotal(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" />
        </label>
        <label className="text-sm">Impuestos (COP)
          <input required type="number" min="0" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" />
        </label>
        <label className="text-sm">Factura electrónica (PDF)
          <input type="file" accept=".pdf,application/pdf" onChange={e => setInvoicePdf(e.target.files?.[0] ?? null)} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200 focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" />
        </label>
        <label className="text-sm md:col-span-2">Remisión (PDF, opcional)
          <input type="file" accept=".pdf,application/pdf" onChange={e => setRemissionPdf(e.target.files?.[0] ?? null)} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200 focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" />
        </label>
        <label className="text-sm md:col-span-3">Observaciones
          <textarea maxLength={2000} value={invoiceNotes} onChange={(e) => setInvoiceNotes(e.target.value)} rows={2} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" />
        </label>
      </div>
      <p className="text-sm text-gray-600">Total a registrar: <strong>{money(Number(subtotal || 0) + Number(tax || 0))}</strong></p>
      <button type="submit" disabled={busy} className="rounded-lg bg-[#07076b] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Guardando..." : "Registrar factura"}</button>
    </form>}

    {paymentAllowed && <form onSubmit={(event) => void createPayment(event)} className="space-y-4 rounded-xl bg-slate-50/60 p-5">
      <h3 className="font-semibold text-[#07076b]">Registrar pago o abono</h3>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm md:col-span-2">Factura con saldo pendiente
          <select required value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10">
            <option value="">Selecciona factura</option>
            {invoices.filter((invoice) => invoice.remaining > 0).map((invoice) => (
              <option key={invoice.id} value={invoice.id}>{invoice.invoice_number} · Saldo {money(invoice.remaining)}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">Fecha de pago
          <input required type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" />
        </label>
        <label className="text-sm">Valor abonado (COP)
          <input required type="number" min="0.01" max={invoices.find((i) => i.id === invoiceId)?.remaining} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" />
        </label>
        <label className="text-sm">Referencia / comprobante
          <input maxLength={200} value={reference} onChange={(e) => setReference(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" />
        </label>
        <label className="text-sm">Observaciones
          <input maxLength={2000} value={paymentNotes} onChange={(e) => setPaymentNotes(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10" />
        </label>
      </div>
      <button type="submit" disabled={busy || !invoiceId} className="rounded-lg bg-[#07076b] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Guardando..." : "Registrar abono"}</button>
    </form>}
    <p className="px-1 text-xs text-slate-500">Estos movimientos son registros internos de CLAP: no emiten facturas electrónicas ni confirman pagos en SIIGO.</p>
  </section>;
}
