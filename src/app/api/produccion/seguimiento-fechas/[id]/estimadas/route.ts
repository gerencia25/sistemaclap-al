import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

type Params = {
  params: Promise<{ id: string }>;
};

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fields = [
  "estimated_production_start",
  "estimated_production_end",
  "estimated_warehouse_delivery",
  "estimated_dispatch_date",
] as const;

function validDate(value: unknown): boolean {
  if (value === null) return true;
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function errorResponse(error: unknown) {
  if (error instanceof ApiAuthorizationError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }

  console.error("Seguimiento de fechas estimadas:", error);

  return NextResponse.json(
    { error: "No fue posible procesar la programación." },
    { status: 500 }
  );
}

async function getItems(orderId: string) {
  const { data: order, error: orderError } = await supabaseAdmin
    .from("orders")
    .select("id")
    .eq("id", orderId)
    .maybeSingle();

  if (orderError) throw orderError;
  if (!order) return null;

  const { data, error } = await supabaseAdmin
    .from("order_items")
    .select("id")
    .eq("order_id", orderId);

  if (error) throw error;

  return data ?? [];
}

export async function GET(
  request: Request,
  context: Params
) {
  try {
    await requireSystemPermission(request, "DC_PEDIDOS_VIEW");

    const { id } = await context.params;

    if (!UUID.test(id)) {
      return NextResponse.json(
        { error: "Pedido inválido." },
        { status: 400 }
      );
    }

    const items = await getItems(id);

    if (!items) {
      return NextResponse.json(
        { error: "Pedido no encontrado." },
        { status: 404 }
      );
    }

    if (items.length === 0) {
      return NextResponse.json({ history: [] });
    }

    const { data, error } = await supabaseAdmin
      .from("commercial_order_item_plan_history")
      .select(
        "id,order_item_id," +
        "previous_production_start,previous_production_end," +
        "previous_warehouse_delivery,previous_dispatch_date," +
        "new_production_start,new_production_end," +
        "new_warehouse_delivery,new_dispatch_date," +
        "change_reason,changed_by,changed_at"
      )
      .in("order_item_id", items.map((item) => item.id))
      .order("changed_at", { ascending: false })
      .limit(500);

    if (error) throw error;

    return NextResponse.json({
      history: data ?? [],
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(
  request: Request,
  context: Params
) {
  try {
    await requireSystemPermission(
      request,
      "PLANEACION_PEDIDOS_MANAGE"
    );

    const { id } = await context.params;

    if (!UUID.test(id)) {
      return NextResponse.json(
        { error: "Pedido inválido." },
        { status: 400 }
      );
    }

    const authorization =
      request.headers.get("authorization") ?? "";

    const token = authorization.replace(/^Bearer\s+/i, "");

    if (!token || token === authorization) {
      return NextResponse.json(
        { error: "Sesión no válida." },
        { status: 401 }
      );
    }

    const { data: userData, error: userError } =
      await supabaseAdmin.auth.getUser(token);

    if (userError || !userData.user) {
      return NextResponse.json(
        { error: "No fue posible identificar al usuario." },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Datos de programación inválidos." },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;
    const itemId = input.order_item_id;

    if (typeof itemId !== "string" || !UUID.test(itemId)) {
      return NextResponse.json(
        { error: "Producto inválido." },
        { status: 400 }
      );
    }

    const items = await getItems(id);

    if (!items) {
      return NextResponse.json(
        { error: "Pedido no encontrado." },
        { status: 404 }
      );
    }

    if (!items.some((item) => item.id === itemId)) {
      return NextResponse.json(
        { error: "El producto no pertenece al pedido." },
        { status: 400 }
      );
    }

    for (const field of fields) {
      if (
        !Object.prototype.hasOwnProperty.call(input, field) ||
        !validDate(input[field])
      ) {
        return NextResponse.json(
          { error: `Fecha inválida: ${field}.` },
          { status: 400 }
        );
      }
    }

    const reason =
      typeof input.change_reason === "string"
        ? input.change_reason.trim()
        : "";

    if (!reason || reason.length > 2000) {
      return NextResponse.json(
        { error: "Debes indicar un motivo de máximo 2000 caracteres." },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin.rpc(
      "save_commercial_item_estimated_dates",
      {
        p_order_item_id: itemId,
        p_production_start: input.estimated_production_start,
        p_production_end: input.estimated_production_end,
        p_warehouse_delivery: input.estimated_warehouse_delivery,
        p_dispatch_date: input.estimated_dispatch_date,
        p_change_reason: reason,
        p_changed_by: userData.user.id,
      }
    );

    if (error) {
      // Errores esperados de validación de fechas.
      if (
        error.message.includes("anterior") ||
        error.message.includes("motivo válido")
      ) {
        return NextResponse.json(
          { error: error.message },
          { status: 400 }
        );
      }

      throw error;
    }

    return NextResponse.json({ result: data });
  } catch (error) {
    return errorResponse(error);
  }
}
