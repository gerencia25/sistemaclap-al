import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

function handleError(error: unknown) {
  if (error instanceof ApiAuthorizationError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  }

  console.error("API borradores comerciales:", error);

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

// Consultar los borradores propios.
export async function GET(request: Request) {
  try {
    const user = await requireSystemPermission(
      request,
      "DC_PEDIDOS_VIEW",
    );

    const { data, error } = await supabaseAdmin
      .from("commercial_order_drafts")
      .select("id, payload, status, created_at, updated_at")
      .eq("created_by", user.id)
      .eq("status", "Borrador")
      .order("updated_at", { ascending: false });

    if (error) throw error;

    return NextResponse.json({ drafts: data ?? [] });
  } catch (error) {
    return handleError(error);
  }
}

// Crear un borrador nuevo.
export async function POST(request: Request) {
  try {
    const user = await requireSystemPermission(
      request,
      "DC_PEDIDOS_CREATE",
    );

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
      .insert({
        created_by: user.id,
        payload,
        status: "Borrador",
      })
      .select("id, status, created_at, updated_at")
      .single();

    if (error) throw error;

    return NextResponse.json(
      { draft: data },
      { status: 201 },
    );
  } catch (error) {
    return handleError(error);
  }
}
