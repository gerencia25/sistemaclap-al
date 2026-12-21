import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

const BUCKET = "commercial-dispatch-documents";

export async function GET(
  request: Request,
  context: {
    params: Promise<{ id: string; documentId: string }>;
  }
) {
  try {
    await requireSystemPermission(request, "DC_PEDIDOS_VIEW");

    const { id: orderId, documentId } = await context.params;

    const { data: links, error: linkError } = await supabaseAdmin
      .from("commercial_dispatch_document_links")
      .select("dispatch_id")
      .eq("order_id", orderId)
      .eq("document_id", documentId);

    if (linkError) throw linkError;

    const dispatchIds = (links ?? []).map((link) => link.dispatch_id);

    if (dispatchIds.length === 0) {
      return NextResponse.json(
        { error: "Documento no encontrado para este pedido." },
        { status: 404 }
      );
    }

    const { data: confirmed, error: dispatchError } =
      await supabaseAdmin
        .from("commercial_dispatches")
        .select("id")
        .eq("order_id", orderId)
        .eq("status", "Confirmado")
        .in("id", dispatchIds)
        .limit(1);

    if (dispatchError) throw dispatchError;

    if (!confirmed?.length) {
      return NextResponse.json(
        { error: "Documento no disponible." },
        { status: 404 }
      );
    }

    const { data: document, error: docError } =
      await supabaseAdmin
        .from("commercial_dispatch_documents")
        .select("storage_path,file_name,content_type")
        .eq("id", documentId)
        .eq("order_id", orderId)
        .maybeSingle();

    if (docError) throw docError;

    if (!document) {
      return NextResponse.json(
        { error: "Documento no encontrado." },
        { status: 404 }
      );
    }

    const { data: file, error: storageError } =
      await supabaseAdmin.storage
        .from(BUCKET)
        .download(document.storage_path);

    if (storageError || !file) {
      throw storageError ?? new Error("Archivo no disponible.");
    }

    const safeName = document.file_name
      .replace(/[^\x20-\x7E]/g, "_")
      .replace(/["\\]/g, "_");

    return new NextResponse(await file.arrayBuffer(), {
      headers: {
        "Content-Type":
          document.content_type || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("Descarga documental:", error);

    return NextResponse.json(
      { error: "No fue posible descargar el documento." },
      { status: 500 }
    );
  }
}
