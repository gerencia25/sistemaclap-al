import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

const BUCKET = "commercial-dispatch-documents";
const MAX_SIZE = 15 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i;

const ALLOWED = new Set(["GUIA", "SOPORTE_ENTREGA"]);

function errorResponse(error: unknown) {
  if (error instanceof ApiAuthorizationError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }

  console.error("Carga documental despacho:", error);

  return NextResponse.json(
    { error: "No fue posible adjuntar el documento." },
    { status: 500 }
  );
}

function detectedMime(bytes: Uint8Array) {
  const b = Buffer.from(bytes);

  if (b.subarray(0, 5).toString() === "%PDF-") {
    return "application/pdf";
  }

  if (
    b.length >= 8 &&
    b.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    )
  ) {
    return "image/png";
  }

  if (
    b.length >= 3 &&
    b[0] === 255 &&
    b[1] === 216 &&
    b[2] === 255
  ) {
    return "image/jpeg";
  }

  if (
    b.length >= 12 &&
    b.subarray(0, 4).toString() === "RIFF" &&
    b.subarray(8, 12).toString() === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSystemPermission(
      request,
      "LOGISTICA_DISPATCH_DOCUMENTS"
    );

    const { id: orderId } = await context.params;

    if (!UUID.test(orderId)) {
      return NextResponse.json(
        { error: "Pedido inválido." },
        { status: 400 }
      );
    }

    const authorization = request.headers.get("authorization") ?? "";
    const token = authorization.replace(/^Bearer\s+/i, "");

    if (!token || token === authorization) {
      return NextResponse.json(
        { error: "Sesión inválida." },
        { status: 401 }
      );
    }

    const { data: auth, error: authError } =
      await supabaseAdmin.auth.getUser(token);

    if (authError || !auth.user) {
      return NextResponse.json(
        { error: "No fue posible identificar al usuario." },
        { status: 401 }
      );
    }

    const form = await request.formData();
    const file = form.get("file");
    const dispatchId = form.get("dispatch_id");
    const type = form.get("document_type");
    const number = form.get("document_number");
    const date = form.get("document_date");

    if (
      typeof dispatchId !== "string" ||
      !UUID.test(dispatchId) ||
      typeof type !== "string" ||
      !ALLOWED.has(type)
    ) {
      return NextResponse.json(
        { error: "Despacho o tipo de documento inválido." },
        { status: 400 }
      );
    }

    if (!(file instanceof File) || file.size === 0 || file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: "Selecciona un archivo de máximo 15 MB." },
        { status: 400 }
      );
    }

    if (
      (number !== null && typeof number !== "string") ||
      (date !== null && typeof date !== "string") ||
      (typeof number === "string" && number.length > 200) ||
      (
        typeof date === "string" &&
        date !== "" &&
        !/^\d{4}-\d{2}-\d{2}$/.test(date)
      )
    ) {
      return NextResponse.json(
        { error: "Revisa el número y la fecha del documento." },
        { status: 400 }
      );
    }

    if (typeof date === "string" && date !== "") {
      const parsed = new Date(`${date}T00:00:00.000Z`);

      if (
        Number.isNaN(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== date
      ) {
        return NextResponse.json(
          { error: "La fecha del documento no es válida." },
          { status: 400 }
        );
      }
    }

    const { data: dispatch, error: dispatchError } =
      await supabaseAdmin
        .from("commercial_dispatches")
        .select("id,status")
        .eq("id", dispatchId)
        .eq("order_id", orderId)
        .maybeSingle();

    if (dispatchError) throw dispatchError;

    if (!dispatch || dispatch.status !== "Confirmado") {
      return NextResponse.json(
        { error: "Selecciona un despacho confirmado del pedido." },
        { status: 409 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const mime = detectedMime(bytes);

    if (!mime) {
      return NextResponse.json(
        { error: "El archivo no corresponde a un PDF o imagen válida." },
        { status: 400 }
      );
    }

    const safeName = file.name
      .split(/[\\/]/)
      .pop()!
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 120) || "documento";

    const storagePath =
      `orders/${orderId}/dispatches/${dispatchId}/` +
      `${randomUUID()}-${safeName}`;

    const { error: storageError } = await supabaseAdmin.storage
      .from(BUCKET)
      .upload(storagePath, bytes, {
        contentType: mime,
        upsert: false,
      });

    if (storageError) throw storageError;

    let documentId: string | null = null;
    let linked = false;

    try {
      const { data: document, error: documentError } =
        await supabaseAdmin
          .from("commercial_dispatch_documents")
          .insert({
            order_id: orderId,
            document_type: type,
            document_number:
              typeof number === "string" ? number.trim() || null : null,
            document_date:
              typeof date === "string" ? date || null : null,
            file_name: file.name,
            storage_path: storagePath,
            content_type: mime,
            created_by: auth.user.id,
          })
          .select("id")
          .single();

      if (documentError) throw documentError;

      documentId = document.id;

      const { error: linkError } = await supabaseAdmin
        .from("commercial_dispatch_document_links")
        .insert({
          order_id: orderId,
          dispatch_id: dispatchId,
          document_id: documentId,
        });

      if (linkError) throw linkError;

      linked = true;

      return NextResponse.json(
        {
          document_id: documentId,
          message: "Documento asociado al despacho.",
        },
        { status: 201 }
      );
    } finally {
      if (!linked) {
        if (documentId) {
          const { error: cleanupError } = await supabaseAdmin
            .from("commercial_dispatch_documents")
            .delete()
            .eq("id", documentId);

          if (cleanupError) {
            console.error("Limpieza de documento:", cleanupError);
          }
        }

        const { error: removeError } = await supabaseAdmin.storage
          .from(BUCKET)
          .remove([storagePath]);

        if (removeError) {
          console.error("Limpieza de archivo:", removeError);
        }
      }
    }
  } catch (error) {
    return errorResponse(error);
  }
}
