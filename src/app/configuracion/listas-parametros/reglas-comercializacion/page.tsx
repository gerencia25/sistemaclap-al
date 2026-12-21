"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";

type Rule = {
  id: string;
  classification_code: string;
  production_unit: string;
  requires_length: boolean;
  billing_unit: string;
  price_basis: "UNIT" | "METER";
  status: string;
  description: string | null;
};

type FormState = {
  id: string;
  classification_code: string;
  production_unit: string;
  requires_length: boolean;
  billing_unit: string;
  price_basis: "UNIT" | "METER";
  description: string;
};

const emptyForm: FormState = {
  id: "",
  classification_code: "",
  production_unit: "",
  requires_length: false,
  billing_unit: "",
  price_basis: "UNIT",
  description: "",
};

const apiUrl =
  "/api/configuracion/listas-parametros/reglas-comercializacion";

export default function ReglasComercializacionPage() {
  const { session } = useAuth();
  const [rules, setRules] = useState<Rule[]>([]);
  const [classifications, setClassifications] = useState<string[]>([]);
  const [units, setUnits] = useState<
    { code: string; name: string }[]
  >([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const accessToken = session?.access_token;

  const load = useCallback(async () => {
    if (!accessToken) return;

    setLoading(true);
    try {
      const response = await fetch(apiUrl, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Error consultando reglas.");
      }

      setRules(data.rules ?? []);
      setClassifications(data.classifications ?? []);
      setUnits(data.units ?? []);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error inesperado."
      );
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void load();
  }, [load]);

  function openNew() {
    setForm(emptyForm);
    setEditing(true);
    setError("");
    setSuccess("");
  }

  function openEdit(rule: Rule) {
    setForm({
      id: rule.id,
      classification_code: rule.classification_code,
      production_unit: rule.production_unit,
      requires_length: rule.requires_length,
      billing_unit: rule.billing_unit,
      price_basis: rule.price_basis,
      description: rule.description ?? "",
    });
    setEditing(true);
    setError("");
    setSuccess("");
  }

  async function send(method: "POST" | "PATCH", body: object) {
    if (!session?.access_token) {
      throw new Error("Debes iniciar sesión.");
    }

    const response = await fetch(apiUrl, {
      method,
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "No fue posible guardar.");
    }
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await send(form.id ? "PATCH" : "POST", form);
      setEditing(false);
      setSuccess("Regla guardada correctamente.");
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al guardar."
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggle(rule: Rule) {
    if (
      !window.confirm(
        `¿Quieres ${rule.status === "Activo" ? "inactivar" : "activar"} la regla ${rule.classification_code}?`
      )
    ) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await send("PATCH", { id: rule.id, action: "status" });
      setSuccess("Estado actualizado correctamente.");
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al actualizar."
      );
    } finally {
      setSaving(false);
    }
  }

  const availableClassifications = classifications.filter(
    (code) =>
      !rules.some((rule) => rule.classification_code === code)
  );

  const unitOptions = [
    ...units,
    ...[form.production_unit, form.billing_unit]
      .filter(
        (code) =>
          Boolean(code) && !units.some((unit) => unit.code === code)
      )
      .map((code) => ({
        code,
        name: `${code} (configuración existente)`,
      })),
  ].filter(
    (unit, index, all) =>
      all.findIndex((candidate) => candidate.code === unit.code) ===
      index
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-gray-500">
            Configuración · Listas y parámetros
          </p>
          <h1 className="mt-2 text-3xl font-bold text-[#07076b]">
            Reglas de comercialización
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Define las unidades de producción, medición y
            facturación por clasificación oficial de producto.
          </p>
        </div>

        <Link
          href="/configuracion/listas-parametros"
          className="rounded-xl border border-gray-300 px-4 py-2 text-sm"
        >
          Volver a parámetros
        </Link>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <p role="status" className="text-sm text-emerald-700">
          {success}
        </p>
      )}

      {!editing && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={openNew}
            disabled={loading || saving}
            className="rounded-xl bg-[#07076b] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            Nueva regla
          </button>
        </div>
      )}

      {editing && (
        <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-[#07076b]">
            {form.id ? "Editar regla" : "Nueva regla"}
          </h2>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm">
              <span className="font-medium">Clasificación</span>
              <select
                value={form.classification_code}
                disabled={Boolean(form.id)}
                onChange={(e) =>
                  setForm({
                    ...form,
                    classification_code: e.target.value,
                  })
                }
                className="w-full rounded-xl border p-3"
              >
                <option value="">Selecciona una clasificación</option>
                {(form.id
                  ? [form.classification_code]
                  : availableClassifications
                ).map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2 text-sm">
              <span className="font-medium">Unidad de producción</span>
              <select
                value={form.production_unit}
                onChange={(e) =>
                  setForm({
                    ...form,
                    production_unit: e.target.value,
                  })
                }
                className="w-full rounded-xl border p-3"
              >
                <option value="">Selecciona una unidad</option>
                {unitOptions.map((unit) => (
                  <option key={unit.code} value={unit.code}>
                    {unit.code} · {unit.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2 text-sm">
              <span className="font-medium">Unidad facturable</span>
              <select
                value={form.billing_unit}
                onChange={(e) =>
                  setForm({
                    ...form,
                    billing_unit: e.target.value,
                  })
                }
                className="w-full rounded-xl border p-3"
              >
                <option value="">Selecciona una unidad</option>
                {unitOptions.map((unit) => (
                  <option key={unit.code} value={unit.code}>
                    {unit.code} · {unit.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2 text-sm">
              <span className="font-medium">Base de cálculo de precio</span>
              <select
                value={form.price_basis}
                onChange={(e) =>
                  setForm({
                    ...form,
                    price_basis: e.target.value as "UNIT" | "METER",
                    requires_length:
                      e.target.value === "METER"
                        ? true
                        : form.requires_length,
                  })
                }
                className="w-full rounded-xl border p-3"
              >
                <option value="UNIT">Por unidad facturable</option>
                <option value="METER">Por metro</option>
              </select>
            </label>
          </div>

          <label className="mt-5 flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={form.requires_length}
              disabled={form.price_basis === "METER"}
              onChange={(e) =>
                setForm({
                  ...form,
                  requires_length: e.target.checked,
                })
              }
            />
            Longitud por pieza obligatoria
          </label>

          <label className="mt-5 block space-y-2 text-sm">
            <span className="font-medium">Descripción</span>
            <textarea
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              rows={3}
              className="w-full rounded-xl border p-3"
            />
          </label>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="rounded-xl bg-[#07076b] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Guardando..." : "Guardar regla"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditing(false)}
              className="rounded-xl border px-5 py-3 text-sm"
            >
              Cancelar
            </button>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-lg font-bold text-[#07076b]">
          Reglas registradas
        </h2>

        {loading ? (
          <p className="py-8 text-center text-gray-500">
            Cargando reglas...
          </p>
        ) : rules.length === 0 ? (
          <p className="py-8 text-center text-gray-500">
            No hay reglas registradas.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-gray-50 text-gray-600">
                <tr>
                  <th className="p-3">Clasificación</th>
                  <th className="p-3">Producción</th>
                  <th className="p-3">Longitud</th>
                  <th className="p-3">Facturación</th>
                  <th className="p-3">Precio</th>
                  <th className="p-3">Estado</th>
                  <th className="p-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((rule) => (
                  <tr key={rule.id} className="border-b">
                    <td className="p-3 font-semibold">
                      {rule.classification_code}
                    </td>
                    <td className="p-3">{rule.production_unit}</td>
                    <td className="p-3">
                      {rule.requires_length ? "Obligatoria" : "No"}
                    </td>
                    <td className="p-3">{rule.billing_unit}</td>
                    <td className="p-3">
                      {rule.price_basis === "METER"
                        ? "Por metro"
                        : "Por unidad facturable"}
                    </td>
                    <td className="p-3">{rule.status}</td>
                    <td className="p-3 text-right">
                      <div className="flex justify-end gap-3">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => openEdit(rule)}
                          className="font-semibold text-[#07076b] disabled:opacity-50"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void toggle(rule)}
                          className="text-gray-600 disabled:opacity-50"
                        >
                          {rule.status === "Activo"
                            ? "Inactivar"
                            : "Activar"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
