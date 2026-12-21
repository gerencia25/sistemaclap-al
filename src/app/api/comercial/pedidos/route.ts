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
      "DC_PEDIDOS_VIEW",
    );

    const { data, error } = await supabaseAdmin
      .from("orders")
      .select(
        "id,customer_id,order_number,entry_date,customer_order_number,quotation_number,status,source,total,created_at"
      )
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) throw error;

    const orders = data ?? [];

    const customerIds = Array.from(
      new Set(
        orders
          .map((order) => order.customer_id)
          .filter((id): id is string => Boolean(id))
      )
    );

    const customerNames: Record<string, string> = {};

    if (customerIds.length > 0) {
      const { data: customers, error: customersError } =
        await supabaseAdmin
          .from("third_parties")
          .select(
            "id,business_name,commercial_name,first_name,last_name"
          )
          .in("id", customerIds);

      if (customersError) throw customersError;

      for (const customer of customers ?? []) {
        customerNames[customer.id] =
          customer.business_name?.trim() ||
          customer.commercial_name?.trim() ||
          [customer.first_name, customer.last_name]
            .filter(Boolean)
            .join(" ")
            .trim() ||
          "Cliente sin nombre";
      }
    }

    return NextResponse.json({
      orders: orders.map((order) => ({
        ...order,
        customer_name:
          customerNames[order.customer_id] || "Cliente no encontrado",
      })),
    });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("Consulta de pedidos:", error);

    return NextResponse.json(
      { error: "No se pudieron consultar los pedidos." },
      { status: 500 }
    );
  }
}
