import { NextResponse } from "next/server";
import { getCommercialFinanceSummary } from "@/lib/server/commercialFinanceSummary";
import { ApiAuthorizationError, requireSystemPermission } from "@/lib/server/requireSystemPermission";
export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSystemPermission(request, "FINANCIERA_VIEW");
    const { id } = await context.params;
    if (!UUID.test(id)) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
    const result = await getCommercialFinanceSummary(id);
    if (!result) return NextResponse.json({ error: "Pedido no encontrado." }, { status: 404 });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Cartera financiera:", error);
    return NextResponse.json({ error: "Error al consultar la cartera." }, { status: 500 });
  }
}
