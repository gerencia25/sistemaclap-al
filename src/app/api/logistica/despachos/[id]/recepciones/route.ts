import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
function failure(error: unknown) {
  if (error instanceof ApiAuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("Recepciones de despacho:", error);
  return NextResponse.json({ error: "No fue posible procesar la recepción." }, { status: 500 });
}

export async function GET(request: Request, context: Context) {
  try {
    await requireSystemPermission(request, "DC_PEDIDOS_VIEW");
    const { id: orderId } = await context.params;
    if (!UUID.test(orderId)) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });

    const { data: dispatches, error: de } = await supabaseAdmin
      .from("commercial_dispatches")
      .select("id,dispatch_date,carrier,tracking_number,status")
      .eq("order_id", orderId).eq("status", "Confirmado")
      .order("dispatch_date", { ascending: false });
    if (de) throw de;
    const dispatchIds = (dispatches ?? []).map((d) => d.id);
    const { data: products, error: pe } = await supabaseAdmin
      .from("order_items").select("id,product_name").eq("order_id", orderId);
    if (pe) throw pe;
    const productNames = new Map((products ?? []).map((p) => [p.id, p.product_name]));
    if (dispatchIds.length === 0) return NextResponse.json({ dispatches: [], history: [] });

    const { data: lines, error: le } = await supabaseAdmin
      .from("commercial_dispatch_items")
      .select("id,dispatch_id,order_item_id,quantity,received_quantity")
      .eq("order_id", orderId).in("dispatch_id", dispatchIds);
    if (le) throw le;
    const { data: receipts, error: re } = await supabaseAdmin
      .from("commercial_dispatch_receipts")
      .select("id,dispatch_id,receipt_date,received_by,observations,registered_by,created_at")
      .eq("order_id", orderId).order("created_at", { ascending: false });
    if (re) throw re;
    const receiptIds = (receipts ?? []).map((r) => r.id);
    const receiptLinesResult = receiptIds.length
      ? await supabaseAdmin.from("commercial_dispatch_receipt_items")
          .select("receipt_id,dispatch_item_id,quantity").in("receipt_id", receiptIds)
      : { data: [], error: null };
    if (receiptLinesResult.error) throw receiptLinesResult.error;
    const dispatchLines = (lines ?? []).map((line) => ({
      ...line,
      product_name: productNames.get(line.order_item_id) ?? "Producto",
      quantity: Number(line.quantity),
      received_quantity: Number(line.received_quantity),
    }));
    return NextResponse.json({
      dispatches: (dispatches ?? []).map((d) => ({
        ...d, items: dispatchLines.filter((l) => l.dispatch_id === d.id),
      })),
      history: (receipts ?? []).map((r) => ({
        ...r,
        items: (receiptLinesResult.data ?? [])
          .filter((l) => l.receipt_id === r.id)
          .map((l) => ({
            ...l,
            quantity: Number(l.quantity),
            product_name: dispatchLines.find((d) => d.id === l.dispatch_item_id)?.product_name ?? "Producto",
          })),
      })),
    });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request, context: Context) {
  try {
    // Permiso operativo existente. Se auditará un permiso específico antes de entrega.
    await requireSystemPermission(request, "LOGISTICA_DISPATCH_CONFIRM");
    const { id: orderId } = await context.params;
    if (!UUID.test(orderId)) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
    const bearer = request.headers.get("authorization") ?? "";
    const token = bearer.replace(/^Bearer\s+/i, "");
    if (!token || token === bearer) return NextResponse.json({ error: "Sesión inválida." }, { status: 401 });
    const { data: auth, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !auth.user) return NextResponse.json({ error: "Usuario no identificado." }, { status: 401 });
    const input: unknown = await request.json();
    if (!isObject(input) || typeof input.dispatch_id !== "string" || !UUID.test(input.dispatch_id) || !validDate(input.receipt_date))
      return NextResponse.json({ error: "Despacho o fecha inválidos." }, { status: 400 });
    const today = new Date().toISOString().slice(0, 10);
    if (input.receipt_date > today)
      return NextResponse.json({ error: "La recepción no puede registrarse con fecha futura." }, { status: 400 });
    const receivedBy = input.received_by;
    const observations = input.observations;
    if ((receivedBy !== undefined && typeof receivedBy !== "string") ||
        (observations !== undefined && typeof observations !== "string") ||
        (typeof receivedBy === "string" && receivedBy.length > 300) ||
        (typeof observations === "string" && observations.length > 2000))
      return NextResponse.json({ error: "Revisa el responsable y las observaciones." }, { status: 400 });
    if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 500)
      return NextResponse.json({ error: "Selecciona al menos un producto." }, { status: 400 });
    const seen = new Set<string>();
    const items: { dispatch_item_id: string; quantity: number }[] = [];
    for (const item of input.items) {
      if (!isObject(item) || typeof item.dispatch_item_id !== "string" ||
          !UUID.test(item.dispatch_item_id) || seen.has(item.dispatch_item_id) ||
          typeof item.quantity !== "number" || !Number.isFinite(item.quantity) || item.quantity <= 0)
        return NextResponse.json({ error: "Cantidades o productos inválidos." }, { status: 400 });
      seen.add(item.dispatch_item_id);
      items.push({ dispatch_item_id: item.dispatch_item_id, quantity: item.quantity });
    }
    const { data: dispatch, error: lookupError } = await supabaseAdmin
      .from("commercial_dispatches").select("id,status,dispatch_date")
      .eq("id", input.dispatch_id).eq("order_id", orderId).maybeSingle();
    if (lookupError) throw lookupError;
    if (!dispatch || dispatch.status !== "Confirmado")
      return NextResponse.json({ error: "El despacho no está confirmado o no pertenece al pedido." }, { status: 409 });
    if (input.receipt_date < dispatch.dispatch_date)
      return NextResponse.json({ error: "La recepción no puede ser anterior a la fecha del despacho." }, { status: 400 });
    const { data, error } = await supabaseAdmin.rpc("register_commercial_dispatch_receipt", {
      p_dispatch_id: dispatch.id,
      p_receipt_date: input.receipt_date,
      p_received_by: typeof receivedBy === "string" ? receivedBy.trim() : null,
      p_observations: typeof observations === "string" ? observations.trim() : null,
      p_items: items,
      p_registered_by: auth.user.id,
    });
    if (error) {
      if (/Cantidad recibida superior|producto no pertenece|Solo se pueden registrar|anterior al despacho/i.test(error.message))
        return NextResponse.json({ error: error.message }, { status: 409 });
      throw error;
    }
    return NextResponse.json({ result: data }, { status: 201 });
  } catch (error) { return failure(error); }
}
