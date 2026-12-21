import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireSystemPermission(
      request,
      "DC_PEDIDOS_CREATE"
    );

    const { data, error } = await supabaseAdmin
      .from("commercial_measurement_rules")
      .select(
        "classification_code,production_unit,requires_length,billing_unit,price_basis"
      )
      .eq("status", "Activo");

    if (error) throw error;

    return NextResponse.json({
      rules: data ?? [],
    });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("Reglas comerciales para pedidos:", error);

    return NextResponse.json(
      { error: "No se pudieron consultar las reglas comerciales." },
      { status: 500 }
    );
  }
}
