import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  ApiAuthorizationError,
  requireSystemPermission,
} from "@/lib/server/requireSystemPermission";

export const runtime = "nodejs";

const PERMISSION = "LISTAS_PARAMETROS_MANAGE";

const FIELDS =
  "id,classification_code,production_unit,requires_length,billing_unit,price_basis,status,description,created_at,updated_at" as const;

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function handleError(error: unknown) {
  if (error instanceof ApiAuthorizationError) {
    return fail(error.message, error.status);
  }
  console.error("Reglas de comercialización:", error);
  return fail(
    "No fue posible procesar la regla de comercialización.",
    500
  );
}

function parseRule(body: Record<string, unknown>) {
  const classification_code = String(
    body.classification_code ?? ""
  ).trim().toUpperCase();

  const production_unit = String(
    body.production_unit ?? ""
  ).trim().toUpperCase();

  const billing_unit = String(
    body.billing_unit ?? ""
  ).trim().toUpperCase();

  const price_basis = String(body.price_basis ?? "");
  const requires_length = body.requires_length === true;
  const description =
    String(body.description ?? "").trim() || null;

  if (!classification_code || !production_unit || !billing_unit) {
    throw new Error(
      "Clasificación y unidades de medida son obligatorias."
    );
  }

  if (!["UNIT", "METER"].includes(price_basis)) {
    throw new Error("Base de precio no válida.");
  }

  if (price_basis === "METER" && !requires_length) {
    throw new Error(
      "Para cobrar por metro debe exigirse la longitud por pieza."
    );
  }

  return {
    classification_code,
    production_unit,
    billing_unit,
    price_basis,
    requires_length,
    description,
  };
}

async function validateClassification(code: string) {
  const { data, error } = await supabaseAdmin
    .from("products")
    .select("id")
    .eq("classification_code", code)
    .limit(1);

  if (error) throw error;
  if (!data?.length) {
    throw new Error(
      "La clasificación no existe en los productos oficiales."
    );
  }
}

async function validateUnits(
  units: string[],
  previousUnits: string[] = []
) {
  const { data, error } = await supabaseAdmin
    .from("measurement_units")
    .select("code,status")
    .in("code", units);

  if (error) throw error;

  const active = new Set(
    (data ?? [])
      .filter((unit) => unit.status === "Activo")
      .map((unit) => unit.code)
  );

  for (const unit of units) {
    // Permite conservar códigos existentes sin alterar reglas
    // históricas; las unidades nuevas deben estar activas.
    if (!active.has(unit) && !previousUnits.includes(unit)) {
      throw new Error(
        `La unidad ${unit} no está activa en Unidades de medida.`
      );
    }
  }
}

export async function GET(request: Request) {
  try {
    await requireSystemPermission(request, PERMISSION);

    const [rules, products, units] = await Promise.all([
      supabaseAdmin
        .from("commercial_measurement_rules")
        .select(FIELDS)
        .order("classification_code"),

      supabaseAdmin
        .from("products")
        .select("classification_code")
        .not("classification_code", "is", null)
        .order("classification_code")
        .limit(10000),

      supabaseAdmin
        .from("measurement_units")
        .select("code,name,status")
        .order("name"),
    ]);

    if (rules.error) throw rules.error;
    if (products.error) throw products.error;
    if (units.error) throw units.error;

    const classifications = Array.from(
      new Set(
        (products.data ?? [])
          .map((p) => p.classification_code)
          .filter((code): code is string => Boolean(code))
      )
    ).sort();

    return NextResponse.json({
      rules: rules.data ?? [],
      classifications,
      units: (units.data ?? []).filter(
        (u) => u.status === "Activo"
      ),
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireSystemPermission(request, PERMISSION);
    const rule = parseRule(await request.json());

    await validateClassification(rule.classification_code);
    await validateUnits([
      rule.production_unit,
      rule.billing_unit,
    ]);

    const { data, error } = await supabaseAdmin
      .from("commercial_measurement_rules")
      .insert({ ...rule, status: "Activo" })
      .select(FIELDS)
      .single();

    if (error?.code === "23505") {
      return fail("Ya existe una regla para esta clasificación.", 409);
    }
    if (error) throw error;

    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) {
      return handleError(error);
    }
    if (error instanceof Error &&
        (error.message.startsWith("La ") ||
         error.message.startsWith("Para ") ||
         error.message.startsWith("Clasificación") ||
         error.message.startsWith("Base "))) {
      return fail(error.message);
    }
    return handleError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireSystemPermission(request, PERMISSION);

    const body = await request.json();
    const id = String(body.id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return fail("Identificador de regla inválido.");
    }

    const { data: current, error: readError } =
      await supabaseAdmin
        .from("commercial_measurement_rules")
        .select(FIELDS)
        .eq("id", id)
        .maybeSingle();

    if (readError) throw readError;
    if (!current) return fail("Regla no encontrada.", 404);

    if (body.action === "status") {
      const nextStatus =
        current.status === "Activo" ? "Inactivo" : "Activo";

      const { data, error } = await supabaseAdmin
        .from("commercial_measurement_rules")
        .update({
          status: nextStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select(FIELDS)
        .single();

      if (error) throw error;
      return NextResponse.json({ data });
    }

    const rule = parseRule(body);

    if (rule.classification_code !== current.classification_code) {
      return fail(
        "La clasificación de una regla existente no se modifica."
      );
    }

    await validateUnits(
      [rule.production_unit, rule.billing_unit],
      [current.production_unit, current.billing_unit]
    );

    const { classification_code: _unchanged, ...changes } = rule;
    void _unchanged;

    const { data, error } = await supabaseAdmin
      .from("commercial_measurement_rules")
      .update({
        ...changes,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select(FIELDS)
      .single();

    if (error) throw error;
    return NextResponse.json({ data });
  } catch (error) {
    if (error instanceof ApiAuthorizationError) {
      return handleError(error);
    }
    if (error instanceof Error &&
        (error.message.startsWith("La ") ||
         error.message.startsWith("Para ") ||
         error.message.startsWith("Clasificación") ||
         error.message.startsWith("Base "))) {
      return fail(error.message);
    }
    return handleError(error);
  }
}
