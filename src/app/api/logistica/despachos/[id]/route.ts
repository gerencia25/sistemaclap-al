import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function respondError(error: unknown) {
  if (error instanceof ApiAuthorizationError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }

  console.error("Despachos operativos:", error);

  return NextResponse.json(
    { error: "No fue posible procesar la operación." },
    { status: 500 }
  );
}

async function identifyUser(request: Request) {
  const authorization =
    request.headers.get("authorization") ?? "";

  const token = authorization.replace(/^Bearer\s+/i, "");

  if (!token || token === authorization) return null;

  const { data, error } =
    await supabaseAdmin.auth.getUser(token);

  if (error || !data.user) return null;

  return data.user.id;
}

async function orderExists(orderId: string) {
  const { data, error } = await supabaseAdmin
    .from("orders")
    .select("id")
    .eq("id", orderId)
    .maybeSingle();

  if (error) throw error;

  return Boolean(data);
}

// Borradores de un pedido.
// Los confirmados siguen consultándose desde la API comercial.
export async function GET(
  request: Request,
  context: Context
) {
  try {
    await requireSystemPermission(request, "DC_PEDIDOS_VIEW");

    const { id: orderId } = await context.params;

    if (!UUID.test(orderId)) {
      return NextResponse.json(
        { error: "Pedido inválido." },
        { status: 400 }
      );
    }

    if (!(await orderExists(orderId))) {
      return NextResponse.json(
        { error: "Pedido no encontrado." },
        { status: 404 }
      );
    }

    const { data: drafts, error: draftsError } =
      await supabaseAdmin
        .from("commercial_dispatches")
        .select("id,dispatch_date,carrier,tracking_number,destination,observations,status,created_at,updated_at")
        .eq("order_id", orderId)
        .eq("status", "Borrador")
        .order("created_at", { ascending: false });

    if (draftsError) throw draftsError;

    const ids = (drafts ?? []).map((draft) => draft.id);

    const linesResult = ids.length
      ? await supabaseAdmin
          .from("commercial_dispatch_items")
          .select("dispatch_id,order_item_id,quantity")
          .eq("order_id", orderId)
          .in("dispatch_id", ids)
      : { data: [], error: null };

    if (linesResult.error) throw linesResult.error;

    return NextResponse.json({
      drafts: (drafts ?? []).map((draft) => ({
        ...draft,
        items: (linesResult.data ?? [])
          .filter((line) => line.dispatch_id === draft.id)
          .map((line) => ({
            order_item_id: line.order_item_id,
            quantity: Number(line.quantity),
          })),
      })),
    });
  } catch (error) {
    return respondError(error);
  }
}

// Crear borrador, sin afectar el saldo comercial.
export async function POST(
  request: Request,
  context: Context
) {
  try {
    await requireSystemPermission(
      request,
      "LOGISTICA_DISPATCH_CREATE"
    );

    const { id: orderId } = await context.params;

    if (!UUID.test(orderId)) {
      return NextResponse.json(
        { error: "Pedido inválido." },
        { status: 400 }
      );
    }

    const userId = await identifyUser(request);

    if (!userId) {
      return NextResponse.json(
        { error: "Sesión no válida." },
        { status: 401 }
      );
    }

    const input: unknown = await request.json();

    if (!isRecord(input) || !validDate(input.dispatch_date)) {
      return NextResponse.json(
        { error: "Indica una fecha válida de despacho." },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(input.items) ||
      input.items.length === 0 ||
      input.items.length > 500
    ) {
      return NextResponse.json(
        { error: "Selecciona al menos un producto." },
        { status: 400 }
      );
    }

    const textFields = [
      ["carrier", 300],
      ["tracking_number", 200],
      ["destination", 500],
      ["observations", 2000],
    ] as const;

    const textValues: Record<string, string> = {};

    for (const [field, maxLength] of textFields) {
      const raw = input[field];

      if (
        raw !== undefined &&
        raw !== null &&
        typeof raw !== "string"
      ) {
        return NextResponse.json(
          { error: `Campo inválido: ${field}.` },
          { status: 400 }
        );
      }

      const value = typeof raw === "string" ? raw.trim() : "";

      if (value.length > maxLength) {
        return NextResponse.json(
          { error: `El campo ${field} supera el límite.` },
          { status: 400 }
        );
      }

      textValues[field] = value;
    }

    const { data: orderItems, error: itemsError } =
      await supabaseAdmin
        .from("order_items")
        .select("id,quantity")
        .eq("order_id", orderId);

    if (itemsError) throw itemsError;

    if (!(await orderExists(orderId))) {
      return NextResponse.json(
        { error: "Pedido no encontrado." },
        { status: 404 }
      );
    }

    const requestedById = new Map(
      (orderItems ?? []).map((item) => [
        item.id,
        Number(item.quantity),
      ])
    );

    const seen = new Set<string>();

    const lines: {
      order_item_id: string;
      quantity: number;
    }[] = [];

    for (const raw of input.items) {
      if (!isRecord(raw)) {
        return NextResponse.json(
          { error: "Línea de despacho inválida." },
          { status: 400 }
        );
      }

      const itemId = raw.order_item_id;
      const quantity = raw.quantity;

      if (
        typeof itemId !== "string" ||
        !UUID.test(itemId) ||
        seen.has(itemId) ||
        typeof quantity !== "number" ||
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !requestedById.has(itemId) ||
        quantity > (requestedById.get(itemId) ?? 0)
      ) {
        return NextResponse.json(
          {
            error:
              "Revisa los productos y las cantidades del despacho.",
          },
          { status: 400 }
        );
      }

      seen.add(itemId);
      lines.push({ order_item_id: itemId, quantity });
    }

    const { data, error } = await supabaseAdmin.rpc(
      "create_commercial_dispatch_draft",
      {
        p_order_id: orderId,
        p_dispatch_date: input.dispatch_date,
        p_carrier: textValues.carrier || null,
        p_tracking_number:
          textValues.tracking_number || null,
        p_destination: textValues.destination || null,
        p_observations: textValues.observations || null,
        p_items: lines,
        p_created_by: userId,
      }
    );

    if (error) throw error;

    return NextResponse.json(
      {
        dispatch_id: data,
        message: "Borrador de despacho creado.",
      },
      { status: 201 }
    );
  } catch (error) {
    return respondError(error);
  }
}

// Confirmar un borrador.
// La función PostgreSQL serializa las confirmaciones del pedido.
export async function PATCH(
  request: Request,
  context: Context
) {
  try {
    await requireSystemPermission(
      request,
      "LOGISTICA_DISPATCH_CONFIRM"
    );

    const { id: orderId } = await context.params;
    const input: unknown = await request.json();

    if (
      !UUID.test(orderId) ||
      !isRecord(input) ||
      typeof input.dispatch_id !== "string" ||
      !UUID.test(input.dispatch_id)
    ) {
      return NextResponse.json(
        { error: "Identificador inválido." },
        { status: 400 }
      );
    }

    const userId = await identifyUser(request);

    if (!userId) {
      return NextResponse.json(
        { error: "Sesión no válida." },
        { status: 401 }
      );
    }

    // Verificar que el despacho corresponda al pedido solicitado.
    const { data: draft, error: lookupError } =
      await supabaseAdmin
        .from("commercial_dispatches")
        .select("id,order_id,status")
        .eq("id", input.dispatch_id)
        .eq("order_id", orderId)
        .maybeSingle();

    if (lookupError) throw lookupError;

    if (!draft) {
      return NextResponse.json(
        { error: "Despacho no encontrado." },
        { status: 404 }
      );
    }

    if (draft.status !== "Borrador") {
      return NextResponse.json(
        { error: "El despacho ya no está en borrador." },
        { status: 409 }
      );
    }

    const { data, error } = await supabaseAdmin.rpc(
      "confirm_commercial_dispatch",
      {
        p_dispatch_id: draft.id,
        p_confirmed_by: userId,
      }
    );

    if (error) {
      if (
        error.message.includes("Saldo insuficiente") ||
        error.message.includes("estado Borrador")
      ) {
        return NextResponse.json(
          { error: error.message },
          { status: 409 }
        );
      }

      throw error;
    }

    return NextResponse.json({ result: data });
  } catch (error) {
    return respondError(error);
  }
}
