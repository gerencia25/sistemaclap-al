import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { ApiAuthorizationError, requireSystemPermission } from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";
const BUCKET = "commercial-financial-documents";
const MAX_SIZE = 15 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Context = { params: Promise<{ id: string; invoiceId: string }> };

async function verifyInvoice(orderId: string, invoiceId: string) {
  const { data, error } = await supabaseAdmin.from("commercial_order_invoices")
    .select("id").eq("id", invoiceId).eq("order_id", orderId).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}
function errorResult(error: unknown) {
  if (error instanceof ApiAuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error("Documentos financieros:", error);
  return NextResponse.json({ error: "No fue posible procesar los documentos." }, { status: 500 });
}

export async function GET(request: Request, context: Context) {
  try {
    await requireSystemPermission(request, "FINANCIERA_VIEW");
    const { id, invoiceId } = await context.params;
    if (!UUID.test(id) || !UUID.test(invoiceId)) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
    if (!(await verifyInvoice(id, invoiceId))) return NextResponse.json({ error: "Factura no encontrada." }, { status: 404 });
    const { data, error } = await supabaseAdmin.from("commercial_invoice_documents")
      .select("id,invoice_id,document_type,file_name,created_at")
      .eq("order_id", id).eq("invoice_id", invoiceId).order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ documents: data ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
  } catch(error) { return errorResult(error); }
}

export async function POST(request: Request, context: Context) {
  try {
    const user = await requireSystemPermission(request, "FACTURACION_DOCUMENTS_MANAGE");
    const { id, invoiceId } = await context.params;
    if (!UUID.test(id) || !UUID.test(invoiceId)) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
    if (!(await verifyInvoice(id, invoiceId))) return NextResponse.json({ error: "La factura no pertenece al pedido." }, { status: 404 });
    const form = await request.formData();
    const file = form.get("file");
    const type = form.get("document_type");
    if (type !== "FACTURA" && type !== "REMISION") return NextResponse.json({ error: "Tipo documental inválido." }, { status: 400 });
    if (!(file instanceof File) || file.size < 5 || file.size > MAX_SIZE) return NextResponse.json({ error: "Adjunta un PDF de máximo 15 MB." }, { status: 400 });
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.subarray(0,5).toString() !== "%PDF-") return NextResponse.json({ error: "El archivo no tiene formato PDF válido." }, { status: 400 });
    const safeName = (file.name.split(/[\\/]/).pop() || "archivo.pdf")
      .replace(/[^a-zA-Z0-9._-]/g, "_").slice(0,120);
    const storagePath = `orders/${id}/invoices/${invoiceId}/${randomUUID()}-${safeName}`;
    const { error: uploadError } = await supabaseAdmin.storage.from(BUCKET)
      .upload(storagePath, bytes, { contentType: "application/pdf", upsert: false });
    if (uploadError) throw uploadError;
    try {
      const { data, error } = await supabaseAdmin.from("commercial_invoice_documents").insert({
        order_id: id, invoice_id: invoiceId, document_type: type,
        file_name: file.name, storage_path: storagePath,
        content_type: "application/pdf", created_by: user.auth_user_id ?? user.id,
      }).select("id").single();
      if (error) throw error;
      return NextResponse.json({ document_id: data.id }, { status: 201 });
    } catch (error) {
      const { error: cleanup } = await supabaseAdmin.storage.from(BUCKET).remove([storagePath]);
      if (cleanup) console.error("Archivo sin vínculo; requiere revisión:", storagePath, cleanup);
      throw error;
    }
  } catch (error) { return errorResult(error); }
}
