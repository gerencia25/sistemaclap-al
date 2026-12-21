import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

type Context = {
  params: Promise<{ id: string }>;
};

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function validDate(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function fail(error: unknown) {
  if (error instanceof ApiAuthorizationError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }

  console.error("Correcciones de despachos:", error);

  return NextResponse.json(
    { error: "No fue posible procesar la corrección." },
    { status: 500 }
  );
}

async function identifyUser(request: Request) {
  const authorization =
    request.headers.get("authorization") ?? "";

  const token = authorization.replace(/^Bearer\s+/i, "");

  if (!token || token === authorization) {
    return null;
  }

  const { data, error } =
    await supabaseAdmin.auth.getUser(token);

  if (error || !data.user) return null;

  return data.user.id;
}

// Historial de correcciones autorizado para Logística.
export async function GET(
  request: Request,
  context: Context
) {
  try {
    await requireSystemPermission(
      request,
      "LOGISTICA_DISPATCH_CONFIRM"
    );

    const { id: orderId } = await context.params;

    if (!UUID.test(orderId)) {
      return NextResponse.json(
        { error: "Pedido inválido." },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("commercial_dispatch_correction_history")
      .select(
        "id,dispatch_id,previous_values,new_values," +
        "change_reason,changed_by,changed_at"
      )
      .eq("order_id", orderId)
      .order("changed_at", { ascending: false })
      .limit(500);

    if (error) throw error;

    return NextResponse.json({
      history: data ?? [],
    });
  } catch (error) {
    return fail(error);
  }
}

// Corregir exclusivamente datos administrativos.
export async function POST(
  request: Request,
  context: Context
) {
  try {
    await requireSystemPermission(
      request,
      "LOGISTICA_DISPATCH_CONFIRM"
    );

    const { id: orderId } = await context.params;
    const userId = await identifyUser(request);

    if (!userId) {
      return NextResponse.json(
        { error: "Sesión inválida." },
        { status: 401 }
      );
    }

    if (!UUID.test(orderId)) {
      return NextResponse.json(
        { error: "Pedido inválido." },
        { status: 400 }
      );
    }

    const body: unknown = await request.json();

    if (!isRecord(body)) {
      return NextResponse.json(
        { error: "Datos inválidos." },
        { status: 400 }
      );
    }

    const dispatchId = body.dispatch_id;
    const reason = body.change_reason;
    const expectedUpdatedAt = body.expected_updated_at;

    if (
      typeof dispatchId !== "string" ||
      !UUID.test(dispatchId) ||
      !validDate(body.dispatch_date) ||
      typeof expectedUpdatedAt !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T/.test(expectedUpdatedAt) ||
      !Number.isFinite(Date.parse(expectedUpdatedAt)) ||
      typeof reason !== "string" ||
      !reason.trim() ||
      reason.trim().length > 2000
    ) {
      return NextResponse.json(
        { error: "Revisa el despacho, fecha y motivo." },
        { status: 400 }
      );
    }

    const limits = {
      carrier: 300,
      tracking_number: 200,
      destination: 500,
      observations: 2000,
    } as const;

    const values: Record<string, string | null> = {};

    for (const [field, limit] of Object.entries(limits)) {
      const value = body[field];

      if (
        value !== null &&
        value !== undefined &&
        typeof value !== "string"
      ) {
        return NextResponse.json(
          { error: `Campo inválido: ${field}.` },
          { status: 400 }
        );
      }

      const clean =
        typeof value === "string" ? value.trim() : "";

      if (clean.length > limit) {
        return NextResponse.json(
          { error: `El campo ${field} supera el límite.` },
          { status: 400 }
        );
      }

      values[field] = clean || null;
    }

    // Comprobar que el despacho pertenezca al pedido.
    const { data: dispatch, error: lookupError } =
      await supabaseAdmin
        .from("commercial_dispatches")
        .select("id,status")
        .eq("id", dispatchId)
        .eq("order_id", orderId)
        .maybeSingle();

    if (lookupError) throw lookupError;

    if (!dispatch) {
      return NextResponse.json(
        { error: "Despacho no encontrado." },
        { status: 404 }
      );
    }

    if (
      dispatch.status !== "Borrador" &&
      dispatch.status !== "Confirmado"
    ) {
      return NextResponse.json(
        { error: "Este despacho no admite correcciones." },
        { status: 409 }
      );
    }

    const { data, error } = await supabaseAdmin.rpc(
      "correct_commercial_dispatch_details",
      {
        p_dispatch_id: dispatchId,
        p_dispatch_date: body.dispatch_date,
        p_carrier: values.carrier,
        p_tracking_number: values.tracking_number,
        p_destination: values.destination,
        p_observations: values.observations,
        p_change_reason: reason.trim(),
        p_changed_by: userId,
        p_expected_updated_at: expectedUpdatedAt,
      }
    );

    if (error) {
      if (error.code === "P0001" || error.code === "23514") {
        return NextResponse.json(
          { error: error.message },
          { status: 409 }
        );
      }

      throw error;
    }

    return NextResponse.json({
      changed: data === true,
      message:
        data === true
          ? "Despacho corregido. Historial actualizado."
          : "No se encontraron cambios.",
    });
  } catch (error) {
    return fail(error);
  }
}
