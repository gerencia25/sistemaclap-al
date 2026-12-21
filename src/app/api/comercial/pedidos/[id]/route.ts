import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSystemPermission(request, "DC_PEDIDOS_VIEW");

    const { id } = await context.params;

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ) {
      return NextResponse.json(
        { error: "Identificador de pedido inválido." },
        { status: 400 }
      );
    }

    const { data: order, error: orderError } =
      await supabaseAdmin
        .from("orders")
        .select(
          "id,order_number,customer_id,entry_date,sales_advisor,shipping_address,shipping_city,customer_order_number,quotation_number,requested_delivery_date,commercial_observations,status,source,total,support_file_name,created_at"
        )
        .eq("id", id)
        .maybeSingle();

    if (orderError) throw orderError;

    if (!order) {
      return NextResponse.json(
        { error: "El pedido no existe." },
        { status: 404 }
      );
    }

    const [itemsResult, customerResult] = await Promise.all([
      supabaseAdmin
        .from("order_items")
        .select(
          "id,product_id,product_name,quantity,unit_price,item_observations,total,length_per_unit_m,total_meters,billing_quantity,billing_unit,billing_unit_price,billing_price_basis,production_unit"
        )
        .eq("order_id", id),

      supabaseAdmin
        .from("third_parties")
        .select(
          "id,business_name,commercial_name,first_name,last_name,identification_number"
        )
        .eq("id", order.customer_id)
        .maybeSingle(),
    ]);

    if (itemsResult.error) throw itemsResult.error;
    if (customerResult.error) throw customerResult.error;

    const customer = customerResult.data;

    const customerName =
      customer?.business_name?.trim() ||
      customer?.commercial_name?.trim() ||
      [customer?.first_name, customer?.last_name]
        .filter(Boolean)
        .join(" ")
        .trim() ||
      "Cliente no encontrado";

    const items = itemsResult.data ?? [];

    const itemIds = items.map((item) => item.id);

    const plansByItem: Record<string, {
      estimated_production_start: string | null;
      estimated_production_end: string | null;
      estimated_warehouse_delivery: string | null;
      estimated_dispatch_date: string | null;
      planning_observations: string | null;
    }> = {};

    if (itemIds.length > 0) {
      const { data: plans, error: plansError } = await supabaseAdmin
        .from("commercial_order_item_plans")
        .select(
          "order_item_id,estimated_production_start,estimated_production_end,estimated_warehouse_delivery,estimated_dispatch_date,planning_observations"
        )
        .in("order_item_id", itemIds);

      if (plansError) throw plansError;

      for (const plan of plans ?? []) {
        plansByItem[plan.order_item_id] = {
          estimated_production_start: plan.estimated_production_start,
          estimated_production_end: plan.estimated_production_end,
          estimated_warehouse_delivery: plan.estimated_warehouse_delivery,
          estimated_dispatch_date: plan.estimated_dispatch_date,
          planning_observations: plan.planning_observations,
        };
      }
    }

    const productIds = Array.from(
      new Set(
        items
          .map((item) => item.product_id)
          .filter((value): value is string => Boolean(value))
      )
    );

    const productDetails: Record<
      string,
      { final_code: string | null; unit: string | null }
    > = {};

    if (productIds.length > 0) {
      const { data: products, error: productsError } =
        await supabaseAdmin
          .from("products")
          .select("id,final_code,unit")
          .in("id", productIds);

      if (productsError) throw productsError;

      for (const product of products ?? []) {
        productDetails[product.id] = {
          final_code: product.final_code,
          unit: product.unit,
        };
      }
    }

    return NextResponse.json({
      order,
      customer: {
        name: customerName,
        identification_number:
          customer?.identification_number ?? null,
      },
      items: items.map((item) => ({
        ...item,
        planning: plansByItem[item.id] ?? null,
        final_code:
          productDetails[item.product_id ?? ""]?.final_code ?? null,
        unit:
          productDetails[item.product_id ?? ""]?.unit ?? null,
      })),
    });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("Detalle de pedido comercial:", error);

    return NextResponse.json(
      { error: "No fue posible consultar el detalle del pedido." },
      { status: 500 }
    );
  }
}
