import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function handleError(error: unknown) {
  if (error instanceof ApiAuthorizationError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }

  console.error("Seguimiento de despachos:", error);

  return NextResponse.json(
    { error: "No fue posible consultar los despachos." },
    { status: 500 }
  );
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSystemPermission(request, "DC_PEDIDOS_VIEW");

    const { id: orderId } = await context.params;

    if (!UUID.test(orderId)) {
      return NextResponse.json(
        { error: "Identificador de pedido inválido." },
        { status: 400 }
      );
    }

    const { data: order, error: orderError } =
      await supabaseAdmin
        .from("orders")
        .select("id,order_number")
        .eq("id", orderId)
        .maybeSingle();

    if (orderError) throw orderError;

    if (!order) {
      return NextResponse.json(
        { error: "Pedido no encontrado." },
        { status: 404 }
      );
    }

    const [itemsResult, dispatchesResult] = await Promise.all([
      supabaseAdmin
        .from("order_items")
        .select(
          "id,product_name,quantity,production_unit,length_per_unit_m"
        )
        .eq("order_id", orderId),

      supabaseAdmin
        .from("commercial_dispatches")
        .select(
          "id,dispatch_date,carrier,tracking_number,destination,observations,status,confirmed_at,updated_at"
        )
        .eq("order_id", orderId)
        .eq("status", "Confirmado")
        .order("dispatch_date", { ascending: false })
    ]);

    if (itemsResult.error) throw itemsResult.error;
    if (dispatchesResult.error) throw dispatchesResult.error;

    const orderItems = itemsResult.data ?? [];
    const dispatches = dispatchesResult.data ?? [];
    const dispatchIds = dispatches.map((d) => d.id);

    const dispatchItems = dispatchIds.length
      ? await supabaseAdmin
          .from("commercial_dispatch_items")
          .select(
            "dispatch_id,order_item_id,quantity,received_quantity"
          )
          .eq("order_id", orderId)
          .in("dispatch_id", dispatchIds)
      : { data: [], error: null };

    if (dispatchItems.error) throw dispatchItems.error;

    const movements = dispatchItems.data ?? [];

    const balance = orderItems.map((item) => {
      const lines = movements.filter(
        (movement) => movement.order_item_id === item.id
      );

      const requested = Number(item.quantity);

      const dispatched = lines.reduce(
        (sum, line) => sum + Number(line.quantity),
        0
      );

      const received = lines.reduce(
        (sum, line) => sum + Number(line.received_quantity),
        0
      );

      return {
        order_item_id: item.id,
        product_name: item.product_name,
        production_unit:
          item.production_unit ??
          (item.length_per_unit_m !== null ? "UND" : "Unidad"),
        requested,
        dispatched,
        received,
        pending: requested - dispatched,
      };
    });

    const dispatchLinks = dispatchIds.length
      ? await supabaseAdmin
          .from("commercial_dispatch_document_links")
          .select("dispatch_id,document_id")
          .eq("order_id", orderId)
          .in("dispatch_id", dispatchIds)
      : { data: [], error: null };

    if (dispatchLinks.error) throw dispatchLinks.error;

    const links = dispatchLinks.data ?? [];
    const documentIds = [
      ...new Set(links.map((link) => link.document_id)),
    ];

    const documentsResult = documentIds.length
      ? await supabaseAdmin
          .from("commercial_dispatch_documents")
          .select(
            "id,document_type,document_number,document_date,file_name,created_at"
          )
          .eq("order_id", orderId)
          .in("id", documentIds)
      : { data: [], error: null };

    if (documentsResult.error) throw documentsResult.error;

    const documents = documentsResult.data ?? [];

    const history = dispatches.map((dispatch) => ({
      ...dispatch,
      items: movements
        .filter((line) => line.dispatch_id === dispatch.id)
        .map((line) => ({
          order_item_id: line.order_item_id,
          product_name:
            orderItems.find(
              (item) => item.id === line.order_item_id
            )?.product_name ?? "Producto",
          quantity: Number(line.quantity),
          received_quantity: Number(line.received_quantity),
        })),
      documents: links
        .filter((link) => link.dispatch_id === dispatch.id)
        .flatMap((link) =>
          documents.filter(
            (document) => document.id === link.document_id
          )
        ),
    }));

    const requested = balance.reduce(
      (sum, item) => sum + item.requested,
      0
    );

    const dispatched = balance.reduce(
      (sum, item) => sum + item.dispatched,
      0
    );

    const received = balance.reduce(
      (sum, item) => sum + item.received,
      0
    );

    return NextResponse.json({
      order_id: order.id,
      order_number: order.order_number,
      summary: {
        requested,
        dispatched,
        received,
        pending: requested - dispatched,
        progress_percent:
          requested > 0
            ? (dispatched / requested) * 100
            : 0,
      },
      balance,
      history,
    });
  } catch (error) {
    return handleError(error);
  }
}
