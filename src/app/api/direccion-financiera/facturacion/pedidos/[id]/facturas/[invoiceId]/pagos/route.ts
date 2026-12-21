import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; invoiceId: string }> }
) {
  try {
    const user = await requireSystemPermission(request, "CARTERA_PAYMENTS_MANAGE");
    const { id: orderId, invoiceId } = await context.params;
    if (!UUID.test(orderId) || !UUID.test(invoiceId)) {
      return NextResponse.json({ error: "Identificadores inválidos." }, { status: 400 });
    }
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    const amount = typeof input.amount === "string" ? input.amount.trim() : String(input.amount ?? "");
    const reference = typeof input.payment_reference === "string" ? input.payment_reference.trim() : "";
    const observations = typeof input.observations === "string" ? input.observations.trim() : "";
    if (!validDate(input.payment_date) ||
      !/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 ||
      reference.length > 200 || observations.length > 2000) {
      return NextResponse.json({ error: "Revisa fecha, importe y referencia del abono." }, { status: 400 });
    }
    const { data: invoice, error: lookupError } = await supabaseAdmin
      .from("commercial_order_invoices")
      .select("id,order_id").eq("id", invoiceId).eq("order_id", orderId).maybeSingle();
    if (lookupError) throw lookupError;
    if (!invoice) return NextResponse.json({ error: "La factura no pertenece al pedido." }, { status: 404 });
    const { data, error } = await supabaseAdmin.rpc("register_commercial_invoice_payment", {
      p_invoice_id: invoiceId,
      p_payment_date: input.payment_date,
      p_amount: amount,
      p_payment_reference: reference || null,
      p_observations: observations || null,
      p_created_by: user.auth_user_id ?? user.id,
    });
    if (error) {
      if (error.code === "P0001" || error.code === "23514") {
        return NextResponse.json({ error: error.message }, { status: 409 });
      }
      throw error;
    }
    return NextResponse.json({ result: data }, { status: 201 });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Registrar abono:", error);
    return NextResponse.json({ error: "No fue posible registrar el abono." }, { status: 500 });
  }
}
