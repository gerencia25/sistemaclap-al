import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

type Context = {
  params: Promise<{ id: string }>;
};

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, context: Context) {
  try {
    await requireSystemPermission(request, "DC_PEDIDOS_VIEW");

    const { id } = await context.params;

    if (!UUID.test(id)) {
      return NextResponse.json(
        { error: "Identificador inválido." },
        { status: 400 }
      );
    }

    const { data: order, error } = await supabaseAdmin
      .from("orders")
      .select("id,order_number,support_file_url")
      .eq("id", id)
      .maybeSingle();

    if (error) throw error;

    if (!order) {
      return NextResponse.json(
        { error: "Pedido no encontrado." },
        { status: 404 }
      );
    }

    const path = order.support_file_url;

    if (
      typeof path !== "string" ||
      !/^drafts\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.pdf$/i.test(path)
    ) {
      return NextResponse.json(
        { error: "El pedido no tiene un PDF privado disponible." },
        { status: 404 }
      );
    }

    const { data: file, error: fileError } =
      await supabaseAdmin.storage
        .from("order-supports")
        .download(path);

    if (fileError || !file) {
      console.error("Descarga soporte:", fileError);

      return NextResponse.json(
        { error: "No fue posible recuperar el PDF." },
        { status: 404 }
      );
    }

    const filename =
      String(order.order_number || "pedido")
        .replace(/[^a-zA-Z0-9_-]/g, "_") + ".pdf";

    return new NextResponse(await file.arrayBuffer(), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("API descarga PDF:", error);

    return NextResponse.json(
      { error: "No fue posible descargar el soporte." },
      { status: 500 }
    );
  }
}
