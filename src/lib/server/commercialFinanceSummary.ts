import { supabaseAdmin } from "@/lib/supabaseAdmin";

type Invoice = {
  id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string | null;
  subtotal: number;
  tax_amount: number;
  total: number;
  observations: string | null;
  created_at: string;
};
type Payment = {
  id: string;
  invoice_id: string;
  payment_date: string;
  amount: number;
  payment_reference: string | null;
  observations: string | null;
  created_at: string;
};

export async function getCommercialFinanceSummary(orderId: string) {
  const { data: order, error: orderError } = await supabaseAdmin
    .from("orders")
    .select("id,order_number,total")
    .eq("id", orderId)
    .maybeSingle();
  if (orderError) throw orderError;
  if (!order) return null;

  const { data: rawInvoices, error: invoiceError } = await supabaseAdmin
    .from("commercial_order_invoices")
    .select("id,invoice_number,invoice_date,due_date,subtotal,tax_amount,total,observations,created_at")
    .eq("order_id", orderId)
    .order("invoice_date", { ascending: false });
  if (invoiceError) throw invoiceError;
  const invoices = (rawInvoices ?? []) as Invoice[];
  const ids = invoices.map((invoice) => invoice.id);
  let payments: Payment[] = [];
  if (ids.length) {
    const { data, error } = await supabaseAdmin
      .from("commercial_invoice_payments")
      .select("id,invoice_id,payment_date,amount,payment_reference,observations,created_at")
      .in("invoice_id", ids)
      .order("payment_date", { ascending: false });
    if (error) throw error;
    payments = (data ?? []) as Payment[];
  }
  const today = new Date().toISOString().slice(0, 10);
  const enriched = invoices.map((invoice) => {
    const invoicePayments = payments.filter((payment) => payment.invoice_id === invoice.id);
    const paid = invoicePayments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    const total = Number(invoice.total);
    const remaining = Math.max(0, total - paid);
    return {
      ...invoice,
      subtotal: Number(invoice.subtotal),
      tax_amount: Number(invoice.tax_amount),
      total,
      paid,
      remaining,
      status: remaining <= 0 ? "Pagada" : paid > 0 ? "Pago parcial" : "Pendiente",
      overdue: remaining > 0 && Boolean(invoice.due_date && invoice.due_date < today),
      payments: invoicePayments.map((payment) => ({ ...payment, amount: Number(payment.amount) })),
    };
  });
  const orderTotal = Number(order.total ?? 0);
  const invoiced = enriched.reduce((sum, invoice) => sum + invoice.total, 0);
  const invoicedSubtotal = enriched.reduce(
    (sum, invoice) => sum + invoice.subtotal,
    0
  );
  const paid = enriched.reduce((sum, invoice) => sum + invoice.paid, 0);
  const pending = Math.max(0, invoiced - paid);
  return {
    order: { id: order.id, order_number: order.order_number, total: orderTotal },
    totals: {
      order_total: orderTotal,
      invoiced,
      paid,
      pending,
      billing_percent: orderTotal > 0 ? 100 * invoicedSubtotal / orderTotal : 0,
      collection_percent: invoiced > 0 ? 100 * paid / invoiced : 0,
      payment_percent_of_order: orderTotal > 0 ? 100 * paid / orderTotal : 0,
    },
    invoices: enriched,
  };
}
