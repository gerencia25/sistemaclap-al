"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Payment = { id: string; payment_date: string; amount: number; payment_reference: string | null };
type Invoice = { id: string; invoice_number: string; invoice_date: string; due_date: string | null; total: number; paid: number; remaining: number; status: string; overdue: boolean; payments: Payment[] };
type Summary = { order: { order_number: string; total: number }; totals: { order_total: number; invoiced: number; paid: number; pending: number; billing_percent: number; collection_percent: number; payment_percent_of_order: number }; invoices: Invoice[] };
const money = (value: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 2 }).format(value);
const percent = (value: number) => `${new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(value)} %`;
export default function PedidoCartera({ orderId, financial = false }: { orderId: string; financial?: boolean }) {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data: session } = await supabase.auth.getSession();
        if (!session.session?.access_token) throw new Error("Debes iniciar sesión.");
        const path = financial
          ? `/api/direccion-financiera/facturacion/pedidos/${orderId}`
          : `/api/comercial/pedidos/${orderId}/cartera`;
        const response = await fetch(path, { cache: "no-store", headers: { Authorization: `Bearer ${session.session.access_token}` } });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Error consultando valores.");
        if (active) setData(result as Summary);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Error de consulta.");
      } finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, [orderId, financial]);
  if (loading) return <p className="my-4 text-sm text-gray-500">Consultando facturación y cartera...</p>;
  if (error) return <p role="alert" className="my-4 text-sm text-red-700">{error}</p>;
  if (!data) return null;
  return (
    <div className="mb-6 space-y-5 rounded-xl border border-gray-200 bg-slate-50 p-4">
      <div><h3 className="font-bold text-[#07076b]">Facturación y cartera</h3><p className="text-xs text-gray-500">Información registrada por Dirección Financiera · Valores en COP</p></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([ ["Valor del pedido", data.totals.order_total], ["Total facturado", data.totals.invoiced], ["Total pagado", data.totals.paid], ["Cartera pendiente", data.totals.pending] ] as [string, number][]).map(([label, value]) => (
          <div key={label} className="rounded-lg border border-gray-200 bg-white p-3"><p className="text-xs text-gray-500">{label}</p><p className="mt-1 text-lg font-bold text-[#07076b]">{money(value)}</p></div>
        ))}
      </div>
      <div className="space-y-3">
        {([ ["Avance de facturación", data.totals.billing_percent], ["Recaudo sobre lo facturado", data.totals.collection_percent], ["Recaudo sobre el pedido", data.totals.payment_percent_of_order] ] as [string, number][]).map(([label, value]) => (
          <div key={label}><div className="mb-1 flex justify-between gap-2 text-sm"><span>{label}</span><strong>{percent(value)}</strong></div><div className="h-2 overflow-hidden rounded-full bg-gray-200"><div className="h-full rounded-full bg-[#07076b]" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div></div>
        ))}
      </div>
      {data.invoices.length === 0 ? <p className="text-sm text-gray-500">Sin facturas registradas para este pedido.</p> : (
        <div className="space-y-3">
          <h4 className="font-semibold text-[#07076b]">Facturas y abonos</h4>
          {data.invoices.map(invoice => (
            <div key={invoice.id} className="rounded-lg border bg-white p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2"><strong>{invoice.invoice_number}</strong><span>{invoice.overdue ? "Vencida" : invoice.status}</span></div>
              <p className="mt-1 text-xs text-gray-500">Factura: {invoice.invoice_date} · Vence: {invoice.due_date ?? "Sin fecha"}</p>
              <div className="mt-2 grid grid-cols-3 gap-2"><span>Facturado<br/><b>{money(invoice.total)}</b></span><span>Pagado<br/><b>{money(invoice.paid)}</b></span><span>Saldo<br/><b>{money(invoice.remaining)}</b></span></div>
              {invoice.payments.length > 0 && <div className="mt-3 border-t pt-2"><p className="font-medium">Abonos</p>{invoice.payments.map(payment => <p key={payment.id} className="mt-1 text-xs">{payment.payment_date} · {money(payment.amount)} · Ref. {payment.payment_reference ?? "—"}</p>)}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
