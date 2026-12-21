import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EVENT_TYPES = [
  "PRODUCTION_START",
  "PRODUCTION_END",
  "WAREHOUSE_DELIVERY",
] as const;

type EventType = (typeof EVENT_TYPES)[number];

type Params = {
  params: Promise<{ id: string }>;
};

function validDate(value: unknown): value is string {
  if (typeof value !== "string") return false;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function handleError(error: unknown) {
  if (error instanceof ApiAuthorizationError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }

  console.error("Fechas comerciales:", error);

  return NextResponse.json(
    { error: "No fue posible procesar las fechas." },
    { status: 500 }
  );
}

async function getOrderItems(orderId: string) {
  const { data: order, error: orderError } =
    await supabaseAdmin
      .from("orders")
      .select("id")
      .eq("id", orderId)
      .maybeSingle();

  if (orderError) throw orderError;

  if (!order) return null;

  const { data: items, error: itemsError } =
    await supabaseAdmin
      .from("order_items")
      .select("id")
      .eq("order_id", orderId);

  if (itemsError) throw itemsError;

  return items ?? [];
}

export async function GET(
  request: Request,
  context: Params
) {
  try {
    await requireSystemPermission(
      request,
      "DC_PEDIDOS_VIEW"
    );

    const { id } = await context.params;

    if (!UUID.test(id)) {
      return NextResponse.json(
        { error: "Pedido inválido." },
        { status: 400 }
      );
    }

    const items = await getOrderItems(id);

    if (!items) {
      return NextResponse.json(
        { error: "Pedido no encontrado." },
        { status: 404 }
      );
    }

    const itemIds = items.map((item) => item.id);

    if (itemIds.length === 0) {
      return NextResponse.json({ reports: [] });
    }

    const { data, error } = await supabaseAdmin
      .from("commercial_order_item_date_reports")
      .select(
        "id,order_item_id,event_type,event_date,source_type,reference,observations,reported_by,reported_at,replaces_report_id"
      )
      .in("order_item_id", itemIds)
      .order("reported_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000);

    if (error) throw error;

    return NextResponse.json({
      reports: data ?? [],
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(
  request: Request,
  context: Params
) {
  try {
    await requireSystemPermission(
      request,
      "PRODUCCION_PEDIDOS_REPORT"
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
        { error: "No se pudo identificar al usuario." },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Datos inválidos." },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;

    const orderItemId = input.order_item_id;
    const eventType = input.event_type;
    const eventDate = input.event_date;

    if (
      typeof orderItemId !== "string" ||
      !UUID.test(orderItemId) ||
      typeof eventType !== "string" ||
      !EVENT_TYPES.includes(eventType as EventType) ||
      !validDate(eventDate)
    ) {
      return NextResponse.json(
        { error: "Verifica el producto, tipo de fecha y fecha." },
        { status: 400 }
      );
    }

    const items = await getOrderItems(id);

    if (!items) {
      return NextResponse.json(
        { error: "Pedido no encontrado." },
        { status: 404 }
      );
    }

    if (!items.some((item) => item.id === orderItemId)) {
      return NextResponse.json(
        { error: "El producto no pertenece al pedido." },
        { status: 400 }
      );
    }

    const observations =
      typeof input.observations === "string"
        ? input.observations.trim()
        : "";

    const reference =
      typeof input.reference === "string"
        ? input.reference.trim()
        : "";

    if (
      observations.length > 2000 ||
      reference.length > 200
    ) {
      return NextResponse.json(
        { error: "Las observaciones o la referencia son demasiado largas." },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("commercial_order_item_date_reports")
      .insert({
        order_item_id: orderItemId,
        event_type: eventType,
        event_date: eventDate,
        source_type: "MANUAL",
        reference: reference || null,
        observations: observations || null,
        reported_by: userData.user.id,
      })
      .select(
        "id,order_item_id,event_type,event_date,source_type,reference,observations,reported_by,reported_at"
      )
      .single();

    if (error) throw error;

    return NextResponse.json(
      { report: data },
      { status: 201 }
    );
  } catch (error) {
    return handleError(error);
  }
}
