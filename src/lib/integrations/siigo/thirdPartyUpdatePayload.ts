// Constructor conservador del cuerpo para PUT de terceros SIIGO.
// No realiza peticiones HTTP ni escribe en bases de datos.

type Data = Record<string, unknown>;

function object(value: unknown): value is Data {
  return value !== null &&
    typeof value === "object" &&
    !Array.isArray(value);
}

const writable = [
  "type", "person_type", "id_type",
  "identification", "branch_office",
  "check_digit", "name", "commercial_name",
  "active", "vat_responsible",
  "fiscal_responsibilities", "address",
  "phones", "contacts", "comments",
  "related_users", "custom_fields",
] as const;

const requiredFromGet = [
  "type", "person_type", "id_type",
  "identification", "branch_office",
  "name", "active", "vat_responsible",
  "fiscal_responsibilities", "address",
  "phones", "contacts", "comments",
  "related_users", "custom_fields",
] as const;

const allowedChanges = new Set<string>([
  "person_type", "id_type", "name",
  "commercial_name", "active",
  "vat_responsible", "fiscal_responsibilities",
  "address", "check_digit",
]);

export function buildSafeThirdPartyUpdatePayload(
  remote: unknown,
  draft: Data,
  expected: {
    id: string;
    identification: string;
    role: "Customer" | "Supplier";
  },
): Data {
  if (!object(remote)) {
    throw new Error("Respuesta GET de SIIGO inválida.");
  }

  for (const key of requiredFromGet) {
    if (!(key in remote) || remote[key] === undefined) {
      throw new Error(
        `PUT bloqueado: SIIGO no devolvió ${key}.`,
      );
    }
  }

  // Un campo nuevo en SIIGO debe revisarse antes de
  // permitir un PUT que podría eliminar su contenido.
  const known = new Set<string>([
    "id", "metadata", ...writable,
  ]);

  for (const key of Object.keys(remote)) {
    if (!known.has(key)) {
      throw new Error(
        `PUT bloqueado: campo SIIGO no evaluado: ${key}.`,
      );
    }
  }

  if (
    String(remote.id) !== expected.id ||
    String(remote.identification) !== expected.identification ||
    remote.type !== expected.role
  ) {
    throw new Error(
      "PUT bloqueado: ID, documento o rol diferente.",
    );
  }

  const branch = remote.branch_office;

  if (
    !Number.isSafeInteger(branch) ||
    Number(branch) < 0
  ) {
    throw new Error("PUT bloqueado: sucursal inválida.");
  }

  if (
    draft.type !== expected.role ||
    draft.identification !== expected.identification ||
    draft.branch_office !== branch
  ) {
    throw new Error(
      "PUT bloqueado: el borrador cambia identidad o sucursal.",
    );
  }

  for (const key of Object.keys(draft)) {
    if (
      !allowedChanges.has(key) &&
      !["type", "identification", "branch_office"].includes(key)
    ) {
      throw new Error(
        `PUT bloqueado: cambio no autorizado de ${key}.`,
      );
    }
  }

  if (!object(remote.id_type) ||
      typeof remote.id_type.code !== "string") {
    throw new Error("PUT bloqueado: id_type incompleto.");
  }

  if (!object(remote.address) ||
      !object(remote.address.city)) {
    throw new Error("PUT bloqueado: dirección incompleta.");
  }

  if (
    !Array.isArray(remote.phones) ||
    !Array.isArray(remote.contacts) ||
    !Array.isArray(remote.custom_fields) ||
    !Array.isArray(remote.fiscal_responsibilities)
  ) {
    throw new Error(
      "PUT bloqueado: colecciones de SIIGO incompletas.",
    );
  }

  if (
    remote.comments !== null &&
    typeof remote.comments !== "string"
  ) {
    throw new Error("PUT bloqueado: comentarios inválidos.");
  }

  if (
    remote.related_users !== null &&
    !object(remote.related_users)
  ) {
    throw new Error("PUT bloqueado: usuarios relacionados inválidos.");
  }

  // Crear una copia para no alterar la respuesta GET.
  const base = structuredClone(remote) as Data;

  // Excluir campos de solo lectura.
  delete base.id;
  delete base.metadata;

  // GET devuelve un objeto; el cuerpo de creación
  // usa el código del tipo de identificación.
  base.id_type = remote.id_type.code;

  // Convertir responsabilidades de lectura al formato
  // de códigos utilizado por el constructor de CLAP.
  base.fiscal_responsibilities =
    remote.fiscal_responsibilities.map((entry: unknown) => {
      if (!object(entry) || typeof entry.code !== "string") {
        throw new Error(
          "PUT bloqueado: responsabilidad fiscal inválida.",
        );
      }
      return { code: entry.code };
    });

  // Dirección: conservar valores no modificados,
  // incluyendo código postal.
  const address = remote.address as Data;
  const city = address.city as Data;

  base.address = {
    address: address.address,
    ...(address.postal_code !== undefined
      ? { postal_code: address.postal_code }
      : {}),
    city: {
      country_code: city.country_code,
      state_code: city.state_code,
      city_code: city.city_code,
    },
  };

  const result: Data = {
    ...base,
    ...draft,
    address: {
      ...(base.address as Data),
      ...(object(draft.address) ? draft.address : {}),
      city: {
        ...((base.address as Data).city as Data),
        ...(object(draft.address) &&
           object(draft.address.city)
          ? draft.address.city
          : {}),
      },
    },
  };

  // Los datos administrados exclusivamente en SIIGO
  // deben conservarse íntegramente.
  for (const key of [
    "phones", "contacts", "comments",
    "related_users", "custom_fields",
  ]) {
    result[key] = base[key];
  }

  return result;
}
