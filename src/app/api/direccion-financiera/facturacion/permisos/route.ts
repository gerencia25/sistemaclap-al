import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { ApiAuthorizationError, requireSystemPermission } from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const user = await requireSystemPermission(request, "FINANCIERA_VIEW");
    if (user.is_super_admin) return NextResponse.json({ can_register_invoice: true, can_register_payment: true });
    if (!user.role_id) return NextResponse.json({ can_register_invoice: false, can_register_payment: false });
    const { data: permissions, error: pError } = await supabaseAdmin
      .from("system_permissions")
      .select("id,permission_code")
      .in("permission_code", ["FACTURACION_DOCUMENTS_MANAGE", "CARTERA_PAYMENTS_MANAGE"])
      .eq("status", "Activo");
    if (pError) throw pError;
    const ids = (permissions ?? []).map((p) => p.id);
    if (!ids.length) return NextResponse.json({ can_register_invoice: false, can_register_payment: false });
    const { data: assigned, error: aError } = await supabaseAdmin
      .from("system_role_permissions")
      .select("permission_id")
      .eq("role_id", user.role_id)
      .in("permission_id", ids);
    if (aError) throw aError;
    const active = new Set((assigned ?? []).map((p) => p.permission_id));
    const has = (code: string) => (permissions ?? []).some((p) => p.permission_code === code && active.has(p.id));
    return NextResponse.json({
      can_register_invoice: has("FACTURACION_DOCUMENTS_MANAGE"),
      can_register_payment: has("CARTERA_PAYMENTS_MANAGE"),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Permisos de facturación:", error);
    return NextResponse.json({ error: "No fue posible consultar autorizaciones." }, { status: 500 });
  }
}
