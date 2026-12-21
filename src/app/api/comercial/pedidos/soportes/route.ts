import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

const MAX_PDF_BYTES = 10 * 1024 * 1024;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function handleError(error: unknown) {
  if (error instanceof ApiAuthorizationError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  }

  console.error("Carga PDF de pedido:", error);

  return NextResponse.json(
    { error: "No fue posible cargar el documento." },
    { status: 500 },
  );
}

export async function POST(request: Request) {
  try {
    const user = await requireSystemPermission(
      request,
      "DC_PEDIDOS_EDIT",
    );

    const form = await request.formData();

    const draftId = form.get("draftId");
    const file = form.get("file");

    if (typeof draftId !== "string" || !UUID.test(draftId)) {
      return NextResponse.json(
        { error: "Identificador de borrador inválido." },
        { status: 400 },
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Selecciona un archivo PDF." },
        { status: 400 },
      );
    }

    if (
      file.size === 0 ||
      file.size > MAX_PDF_BYTES ||
      file.type !== "application/pdf" ||
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      return NextResponse.json(
        { error: "El documento debe ser un PDF de máximo 10 MB." },
        { status: 400 },
      );
    }

    const { data: draft, error: draftError } = await supabaseAdmin
      .from("commercial_order_drafts")
      .select("id")
      .eq("id", draftId)
      .eq("created_by", user.id)
      .eq("status", "Borrador")
      .maybeSingle();

    if (draftError) throw draftError;

    if (!draft) {
      return NextResponse.json(
        { error: "El borrador no existe o no puedes modificarlo." },
        { status: 404 },
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());

    if (bytes.subarray(0, 5).toString("ascii") !== "%PDF-") {
      return NextResponse.json(
        { error: "El archivo no tiene una cabecera PDF válida." },
        { status: 400 },
      );
    }

    // Identificador estable según el contenido del PDF.
    // El mismo archivo en el mismo borrador utiliza la misma ruta.
    const hash = createHash("sha256")
      .update(bytes)
      .digest("hex")
      .slice(0, 32);

    const stableId = [
      hash.slice(0, 8),
      hash.slice(8, 12),
      hash.slice(12, 16),
      hash.slice(16, 20),
      hash.slice(20, 32),
    ].join("-");

    const path = `drafts/${draftId}/${stableId}.pdf`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from("order-supports")
      .upload(path, bytes, {
        contentType: "application/pdf",
        cacheControl: "3600",
        // Reintentar no crea un segundo objeto.
        upsert: true,
      });

    if (uploadError) throw uploadError;

    const originalName = file.name
      .replace(/[\r\n]/g, " ")
      .slice(0, 200);

    return NextResponse.json(
      {
        support: {
          path,
          name: originalName,
          size: file.size,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return handleError(error);
  }
}
