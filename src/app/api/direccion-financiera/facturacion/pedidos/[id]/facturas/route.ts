import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONEY = /^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/;
function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function moneyValue(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim() : String(value ?? "");
  return MONEY.test(text) ? text : null;
}
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSystemPermission(request, "FACTURACION_DOCUMENTS_MANAGE");
    const { id: orderId } = await context.params;
    if (!UUID.test(orderId)) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    const number = typeof input.invoice_number === "string" ? input.invoice_number.trim() : "";
    const subtotal = moneyValue(input.subtotal);
    const tax = moneyValue(input.tax_amount);
    const date = input.invoice_date;
    const due = input.due_date;
    const observations = typeof input.observations === "string" ? input.observations.trim() : "";
    if (!number || number.length > 100 || !validDate(date) ||
      (due !== null && due !== "" && due !== undefined && !validDate(due)) ||
      (typeof due === "string" && due !== "" && due < date) ||
      subtotal === null || tax === null ||
      Number(subtotal) + Number(tax) <= 0 || observations.length > 2000) {
      return NextResponse.json({ error: "Revisa número, fechas e importes de la factura." }, { status: 400 });
    }
    const { data: order, error: orderError } = await supabaseAdmin
      .from("orders").select("id").eq("id", orderId).maybeSingle();
    if (orderError) throw orderError;
    if (!order) return NextResponse.json({ error: "Pedido inexistente." }, { status: 404 });
    const { data, error } = await supabaseAdmin.rpc("register_commercial_invoice", {
      p_order_id: orderId,
      p_invoice_number: number,
      p_invoice_date: date,
      p_due_date: due || null,
      p_subtotal: subtotal,
      p_tax_amount: tax,
      p_observations: observations || null,
      p_created_by: user.auth_user_id ?? user.id,
    });
    if (error) {
      if (error.code === "23505") return NextResponse.json({ error: "El número de factura ya está registrado." }, { status: 409 });
      if (error.code === "23514" || error.code === "P0001") return NextResponse.json({ error: error.message }, { status: 400 });
      throw error;
    }
    return NextResponse.json({ invoice_id: data }, { status: 201 });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Registrar factura:", error);
    return NextResponse.json({ error: "No fue posible registrar la factura." }, { status: 500 });
  }
}
