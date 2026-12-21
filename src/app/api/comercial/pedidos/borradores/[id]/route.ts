import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function handleError(error: unknown) {
  if (error instanceof ApiAuthorizationError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  }

  console.error("API borrador comercial:", error);

  return NextResponse.json(
    { error: "No fue posible procesar la solicitud." },
    { status: 500 },
  );
}

function validPayload(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    JSON.stringify(value).length <= 131072
  );
}


// Eliminar exclusivamente un borrador propio.
export async function DELETE(
  request: Request,
  context: RouteContext,
) {
  try {
    const user = await requireSystemPermission(
      request,
      "DC_PEDIDOS_EDIT",
    );

    const { id } = await context.params;

    if (!UUID_PATTERN.test(id)) {
      return NextResponse.json(
        { error: "Identificador inválido." },
        { status: 400 },
      );
    }

    const { data, error } = await supabaseAdmin
      .from("commercial_order_drafts")
      .delete()
      .eq("id", id)
      .eq("created_by", user.id)
      .eq("status", "Borrador")
      .select("id")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return NextResponse.json(
        { error: "No se encontró un borrador eliminable." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      deletedId: data.id,
    });
  } catch (error) {
    return handleError(error);
  }
}

// Abrir un borrador propio.
export async function GET(
  request: Request,
  context: RouteContext,
) {
  try {
    const user = await requireSystemPermission(
      request,
      "DC_PEDIDOS_VIEW",
    );

    const { id } = await context.params;

    if (!UUID_PATTERN.test(id)) {
      return NextResponse.json(
        { error: "Identificador inválido." },
        { status: 400 },
      );
    }

    const { data, error } = await supabaseAdmin
      .from("commercial_order_drafts")
      .select("id, payload, status, created_at, updated_at")
      .eq("id", id)
      .eq("created_by", user.id)
      .eq("status", "Borrador")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return NextResponse.json(
        { error: "Borrador no encontrado." },
        { status: 404 },
      );
    }

    return NextResponse.json({ draft: data });
  } catch (error) {
    return handleError(error);
  }
}

// Actualizar un borrador propio.
export async function PATCH(
  request: Request,
  context: RouteContext,
) {
  try {
    const user = await requireSystemPermission(
      request,
      "DC_PEDIDOS_EDIT",
    );

    const { id } = await context.params;

    if (!UUID_PATTERN.test(id)) {
      return NextResponse.json(
        { error: "Identificador inválido." },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => null);
    const payload = body?.payload;

    if (!validPayload(payload)) {
      return NextResponse.json(
        { error: "La información del borrador no es válida." },
        { status: 400 },
      );
    }

    const { data, error } = await supabaseAdmin
      .from("commercial_order_drafts")
      .update({
        payload,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("created_by", user.id)
      .eq("status", "Borrador")
      .select("id, status, updated_at")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return NextResponse.json(
        { error: "No se encontró un borrador editable." },
        { status: 404 },
      );
    }

    return NextResponse.json({ draft: data });
  } catch (error) {
    return handleError(error);
  }
}
