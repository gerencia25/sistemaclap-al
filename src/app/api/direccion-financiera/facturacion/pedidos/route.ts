import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { ApiAuthorizationError, requireSystemPermission } from "@/lib/server/requireSystemPermission";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    await requireSystemPermission(request, "FINANCIERA_VIEW");
    const { data, error } = await supabaseAdmin.from("orders")
      .select("id,order_number,entry_date,total,customer_order_number")
      .order("created_at", { ascending: false }).limit(300);
    if (error) throw error;
    return NextResponse.json({ orders: data ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Listado facturación:", error);
    return NextResponse.json({ error: "No fue posible consultar los pedidos." }, { status: 500 });
  }
}
