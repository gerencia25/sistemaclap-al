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
      { status: error.status },
    );
  }

  console.error("Registro definitivo de pedido:", error);

  return NextResponse.json(
    { error: "No fue posible registrar el pedido." },
    { status: 500 },
  );
}


async function recoverRegisteredOrder(
  draftId: string,
  userId: string,
) {
  const { data: draft, error: draftError } =
    await supabaseAdmin
      .from("commercial_order_drafts")
      .select("status,registered_order_id")
      .eq("id", draftId)
      .eq("created_by", userId)
      .maybeSingle();

  if (draftError) throw draftError;

  if (
    draft?.status !== "Registrado" ||
    !draft.registered_order_id
  ) {
    return null;
  }

  const { data: order, error: orderError } =
    await supabaseAdmin
      .from("orders")
      .select("id,order_number,status")
      .eq("id", draft.registered_order_id)
      .maybeSingle();

  if (orderError) throw orderError;

  if (!order) {
    throw new Error(
      "El borrador figura registrado, pero no se encontró el pedido."
    );
  }

  return {
    ok: true,
    recovered: true,
    order: {
      id: order.id,
      number: order.order_number,
      status: order.status,
    },
  };
}


// Consultar el resultado de un registro anterior.
// No consume consecutivos ni modifica registros.
export async function GET(request: Request) {
  try {
    const user = await requireSystemPermission(
      request,
      "DC_PEDIDOS_SUBMIT",
    );

    const draftId = new URL(request.url)
      .searchParams.get("draftId");

    if (!draftId || !UUID.test(draftId)) {
      return NextResponse.json(
        { error: "Identificador de borrador inválido." },
        { status: 400 },
      );
    }

    const { data: draft, error } = await supabaseAdmin
      .from("commercial_order_drafts")
      .select("status,registered_order_id")
      .eq("id", draftId)
      .eq("created_by", user.id)
      .maybeSingle();

    if (error) throw error;

    if (!draft) {
      return NextResponse.json(
        { error: "Borrador no encontrado." },
        { status: 404 },
      );
    }

    if (draft.status !== "Registrado") {
      return NextResponse.json({
        registered: false,
      });
    }

    if (!draft.registered_order_id) {
      return NextResponse.json(
        { error: "Registro inconsistente: falta el pedido." },
        { status: 409 },
      );
    }

    const previous = await recoverRegisteredOrder(
      draftId,
      user.id,
    );

    if (!previous) {
      return NextResponse.json(
        { error: "No se pudo recuperar el registro." },
        { status: 409 },
      );
    }

    return NextResponse.json({
      registered: true,
      order: previous.order,
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSystemPermission(
      request,
      "DC_PEDIDOS_SUBMIT",
    );

    const body = await request.json().catch(() => null);

    const draftId = body?.draftId;
    const supportPath = body?.supportPath;
    const supportName = body?.supportName;

    if (typeof draftId !== "string" || !UUID.test(draftId)) {
      return NextResponse.json(
        { error: "Selecciona un borrador válido." },
        { status: 400 },
      );
    }

    // Si ya quedó registrado, devolver el mismo consecutivo.
    const previous = await recoverRegisteredOrder(
      draftId,
      user.id,
    );

    if (previous) {
      return NextResponse.json(previous);
    }

    if (
      typeof supportPath !== "string" ||
      !supportPath.startsWith(`drafts/${draftId}/`) ||
      !/^drafts\/[0-9a-f-]+\/[0-9a-f-]+\.pdf$/i.test(
        supportPath
      ) ||
      typeof supportName !== "string" ||
      !supportName.trim() ||
      supportName.length > 200
    ) {
      return NextResponse.json(
        { error: "Falta un soporte PDF válido para el pedido." },
        { status: 400 },
      );
    }

    // La función PostgreSQL realiza, en una sola transacción:
    // validaciones, consecutivo, cabecera, ítems y cierre del borrador.
    // También verifica que el borrador pertenezca al usuario.
    // DIAGNÓSTICO TEMPORAL: verificar el borrador real
    // recibido por esta petición antes de ejecutar el RPC.
    const { data: actualDraft, error: inspectError } =
      await supabaseAdmin
        .from("commercial_order_drafts")
        .select("id,status,created_by,payload")
        .eq("id", draftId)
        .maybeSingle();

    if (inspectError) throw inspectError;

    const actualCustomerId =
      actualDraft?.payload?.customerId;

    const customerFormatValid =
      typeof actualCustomerId === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
        .test(actualCustomerId);

    console.info("[CLAP-DIAGNOSTICO-RPC]", {
      borradorRecibido: draftId,
      borradorExiste: Boolean(actualDraft),
      estadoBorrador: actualDraft?.status,
      perteneceUsuario: actualDraft?.created_by === user.id,
      clienteRecibido: actualCustomerId ?? null,
      uuidValido: customerFormatValid,
    });

    if (
      !actualDraft ||
      actualDraft.created_by !== user.id ||
      actualDraft.status !== "Borrador" ||
      !customerFormatValid
    ) {
      return NextResponse.json(
        {
          error:
            "Los datos del borrador recibido no coinciden " +
            "con los esperados. Revisa el diagnóstico del servidor.",
        },
        { status: 409 }
      );
    }

    const { data, error } = await supabaseAdmin.rpc(
      "register_commercial_order",
      {
        p_draft_id: draftId,
        p_user_id: user.id,
        p_support_path: supportPath,
        p_support_name: supportName.trim(),
      }
    );

    if (error) {
      // Cubrir también intentos simultáneos sobre el mismo borrador.
      const previous = await recoverRegisteredOrder(
        draftId,
        user.id,
      );

      if (previous) {
        return NextResponse.json(previous);
      }

      // Errores de validación funcional de la función PostgreSQL.
      if (error.code === "P0001" || error.code === "22P02") {
        return NextResponse.json(
          { error: error.message },
          { status: 400 },
        );
      }

      throw error;
    }

    const registered = Array.isArray(data)
      ? data[0]
      : data;

    if (
      !registered?.registered_order_id ||
      !registered?.registered_order_number
    ) {
      throw new Error(
        "La operación no devolvió la confirmación del pedido."
      );
    }

    return NextResponse.json(
      {
        ok: true,
        order: {
          id: registered.registered_order_id,
          number: registered.registered_order_number,
          status: "Pendiente",
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return handleError(error);
  }
}
