"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Payment = { id: string; payment_date: string; amount: number; payment_reference: string | null };
type Invoice = { id: string; invoice_number: string; invoice_date: string; due_date: string | null; total: number; paid: number; remaining: number; status: string; overdue: boolean; payments: Payment[] };
type Summary = { order: { order_number: string; total: number }; totals: { order_total: number; invoiced: number; paid: number; pending: number; billing_percent: number; collection_percent: number }; invoices: Invoice[] };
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
        {([ ["Valor del pedido (antes de impuestos)", data.totals.order_total], ["Total facturado (con impuestos)", data.totals.invoiced], ["Total pagado", data.totals.paid], ["Cartera pendiente (con impuestos)", data.totals.pending] ] as [string, number][]).map(([label, value]) => (
          <div key={label} className="rounded-lg border border-gray-200 bg-white p-3"><p className="text-xs text-gray-500">{label}</p><p className="mt-1 text-lg font-bold text-[#07076b]">{money(value)}</p></div>
        ))}
      </div>
      <div className="space-y-3">
        {([ ["Avance de facturación (subtotal)", data.totals.billing_percent], ["Recaudo sobre lo facturado", data.totals.collection_percent] ] as [string, number][]).map(([label, value]) => (
          <div key={label}><div className="mb-1 flex justify-between gap-2 text-sm"><span>{label}</span><strong>{percent(value)}</strong></div><div className="h-2 overflow-hidden rounded-full bg-gray-200"><div className="h-full rounded-full bg-[#07076b]" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div></div>
        ))}
      </div>
      {data.invoices.length === 0 ? <p className="text-sm text-gray-500">Sin facturas registradas para este pedido.</p> : (
        <div className="space-y-3">
          <h4 className="font-semibold text-[#07076b]">Facturas y abonos</h4>

          <div className="overflow-hidden rounded-xl bg-white">
            {data.invoices.map((invoice, index) => (
              <div
                key={invoice.id}
                className={`px-4 py-4 transition hover:bg-slate-50/70 ${
                  index < data.invoices.length - 1
                    ? "border-b border-slate-100"
                    : ""
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <strong className="text-sm font-semibold text-slate-900">
                      {invoice.invoice_number}
                    </strong>

                    <p className="mt-1 text-xs text-slate-500">
                      Factura: {invoice.invoice_date}
                      {" · "}
                      Vence: {invoice.due_date ?? "Sin fecha"}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      invoice.overdue
                        ? "bg-amber-50 text-amber-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {invoice.overdue ? "Vencida" : invoice.status}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-slate-500">Facturado</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {money(invoice.total)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">Pagado</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {money(invoice.paid)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">Saldo</p>
                    <p className="mt-1 font-semibold text-[#07076b]">
                      {money(invoice.remaining)}
                    </p>
                  </div>
                </div>

                {invoice.payments.length > 0 && (
                  <div className="mt-4 rounded-lg bg-slate-50 px-3 py-2.5">
                    <p className="text-xs font-semibold text-slate-700">
                      Abonos registrados
                    </p>

                    <div className="mt-2 space-y-1">
                      {invoice.payments.map((payment) => (
                        <p
                          key={payment.id}
                          className="text-xs text-slate-600"
                        >
                          {payment.payment_date}
                          {" · "}
                          {money(payment.amount)}
                          {" · "}
                          Ref. {payment.payment_reference ?? "—"}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
