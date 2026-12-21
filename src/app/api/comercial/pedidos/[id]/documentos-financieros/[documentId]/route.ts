import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { ApiAuthorizationError, requireSystemPermission } from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, context: {
  params: Promise<{ id: string; documentId: string }>;
}) {
  try {
    await requireSystemPermission(request, "DC_PEDIDOS_VIEW");
    const { id, documentId } = await context.params;
    if (!UUID.test(id) || !UUID.test(documentId)) {
      return NextResponse.json({ error: "Identificadores inválidos." }, { status: 400 });
    }
    const { data: document, error: documentError } = await supabaseAdmin
      .from("commercial_invoice_documents")
      .select("invoice_id,storage_path,file_name")
      .eq("id", documentId)
      .eq("order_id", id)
      .maybeSingle();
    if (documentError) throw documentError;
    if (!document) return NextResponse.json({ error: "Documento no encontrado." }, { status: 404 });

    const { data: invoice, error: invoiceError } = await supabaseAdmin
      .from("commercial_order_invoices")
      .select("id")
      .eq("id", document.invoice_id)
      .eq("order_id", id)
      .maybeSingle();
    if (invoiceError) throw invoiceError;
    if (!invoice) return NextResponse.json({ error: "Factura no encontrada." }, { status: 404 });

    const { data, error } = await supabaseAdmin.storage
      .from("commercial-financial-documents")
      .download(document.storage_path);
    if (error || !data) throw error ?? new Error("Archivo no disponible.");

    const filename = document.file_name
      .replace(/[^\x20-\x7E]/g, "_")
      .replace(/["\\]/g, "_");
    return new NextResponse(await data.arrayBuffer(), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Descarga documental comercial:", error);
    return NextResponse.json({ error: "No fue posible descargar el documento." }, { status: 500 });
  }
}
