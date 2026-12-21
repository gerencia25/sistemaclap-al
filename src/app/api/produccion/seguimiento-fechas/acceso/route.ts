import { NextResponse } from "next/server";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireSystemPermission(
      request,
      "PRODUCCION_PEDIDOS_REPORT"
    );

    return NextResponse.json({ allowed: true });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("Acceso seguimiento fechas:", error);

    return NextResponse.json(
      { error: "No fue posible verificar el acceso." },
      { status: 500 }
    );
  }
}
