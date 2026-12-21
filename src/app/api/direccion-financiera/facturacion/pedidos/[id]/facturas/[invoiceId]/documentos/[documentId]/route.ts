import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { ApiAuthorizationError, requireSystemPermission } from "@/lib/server/requireSystemPermission";
export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function GET(request: Request, context: {params: Promise<{id: string; invoiceId: string; documentId: string}>}) {
  try {
    await requireSystemPermission(request, "FINANCIERA_VIEW");
    const {id, invoiceId, documentId} = await context.params;
    if (![id, invoiceId, documentId].every(v => UUID.test(v))) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
    const {data, error} = await supabaseAdmin.from("commercial_invoice_documents")
      .select("storage_path,file_name").eq("id", documentId).eq("order_id", id)
      .eq("invoice_id", invoiceId).maybeSingle();
    if(error) throw error;
    if(!data) return NextResponse.json({ error: "Documento no encontrado." }, { status: 404 });
    const result = await supabaseAdmin.storage.from("commercial-financial-documents").download(data.storage_path);
    if(result.error || !result.data) throw result.error ?? new Error("Archivo no disponible.");
    const filename = data.file_name.replace(/[^\x20-\x7E]/g,"_").replace(/["\\]/g,"_");
    return new NextResponse(await result.data.arrayBuffer(), { headers: {
      "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    }});
  } catch(error) {
    if(error instanceof ApiAuthorizationError) return NextResponse.json({error:error.message},{status:error.status});
    console.error("Descarga PDF de factura:", error);
    return NextResponse.json({error:"No fue posible descargar el PDF."},{status:500});
  }
}
