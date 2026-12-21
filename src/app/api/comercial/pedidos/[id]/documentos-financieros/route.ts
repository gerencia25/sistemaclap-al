import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { ApiAuthorizationError, requireSystemPermission } from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSystemPermission(request, "DC_PEDIDOS_VIEW");
    const { id } = await context.params;
    if (!UUID.test(id)) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });

    const { data: order, error: orderError } = await supabaseAdmin
      .from("orders").select("id").eq("id", id).maybeSingle();
    if (orderError) throw orderError;
    if (!order) return NextResponse.json({ error: "Pedido no encontrado." }, { status: 404 });

    const { data: invoices, error: invoiceError } = await supabaseAdmin
      .from("commercial_order_invoices")
      .select("id,invoice_number")
      .eq("order_id", id);
    if (invoiceError) throw invoiceError;
    const numbers = new Map((invoices ?? []).map((invoice) => [invoice.id, invoice.invoice_number]));

    const { data: documents, error: docsError } = await supabaseAdmin
      .from("commercial_invoice_documents")
      .select("id,invoice_id,document_type,file_name,created_at")
      .eq("order_id", id)
      .order("created_at", { ascending: false });
    if (docsError) throw docsError;

    return NextResponse.json({
      documents: (documents ?? [])
        .filter((doc) => numbers.has(doc.invoice_id))
        .map((doc) => ({ ...doc, invoice_number: numbers.get(doc.invoice_id) })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Documentos financieros comerciales:", error);
    return NextResponse.json({ error: "No fue posible consultar los documentos." }, { status: 500 });
  }
}
