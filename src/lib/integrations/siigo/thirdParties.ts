import { sendThirdPartyUpdateToSiigo } from "./thirdPartyUpdateTransport";
import { verifyThirdPartyUpdate } from "./thirdPartyUpdateVerification";
import { buildSafeThirdPartyUpdatePayload } from "./thirdPartyUpdatePayload";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { siigoRequest } from "@/lib/integrations/siigo/client";
import { resolveSiigoCity } from "@/lib/integrations/siigo/cities";

const SIIGO_CUSTOMERS_URL =
  "https://api.siigo.com/v1/customers";

type SiigoRole =
  | "Customer"
  | "Supplier";

type ThirdPartyRow = {
  id: string;

  is_customer: boolean;
  is_supplier: boolean;

  person_type: string | null;

  identification_type:
    | string
    | null;

  identification_number:
    | string
    | null;

  verification_digit:
    | string
    | null;

  first_name:
    | string
    | null;

  last_name:
    | string
    | null;

  business_name:
    | string
    | null;

  commercial_name:
    | string
    | null;

  country:
    | string
    | null;

  department:
    | string
    | null;

  city:
    | string
    | null;

  address:
    | string
    | null;

  postal_code:
    | string
    | null;

  phone_indicative:
    | string
    | null;

  phone:
    | string
    | null;

  email:
    | string
    | null;

  fiscal_responsibility:
    | string
    | null;

  is_vat_responsible:
    | boolean
    | null;

  is_grand_taxpayer:
    | boolean
    | null;

  is_self_withholder:
    | boolean
    | null;

  is_vat_withholding_agent:
    | boolean
    | null;

  observations:
    | string
    | null;

  status:
    | string
    | null;

  siigo_sync_enabled:
    | boolean
    | null;

  siigo_customer_id:
    | string
    | null;

  siigo_supplier_id:
    | string
    | null;

  siigo_third_party_id:
    | string
    | null;

  siigo_sync_status:
    | string
    | null;

  siigo_change_version: number;
};

type ContactRow = {
  first_name:
    | string
    | null;

  last_name:
    | string
    | null;

  email:
    | string
    | null;

  phone_indicative:
    | string
    | null;

  phone:
    | string
    | null;

  is_primary:
    | boolean
    | null;
};

type SiigoThirdParty = {
  id?: string;
  type?: string;

  identification?:
    | string
    | number;

  branch_office?:
    | string
    | number;

  active?: boolean;
  vat_responsible?: boolean;
  name?: string[];
  fiscal_responsibilities?: Array<{
    code?: string;
    name?: string;
  }>;
  address?: {
    address?: string | null;
  } | null;
};

type RoleResult = {
  role: SiigoRole;

  action:
    | "updated"
    | "already_linked"
    | "linked_existing"
    | "would_create"
    | "not_checked"
    | "created";

  siigoId?: string;

  comparison?: {
    differingFields: string[];
    unavailableFields: string[];
  };
};

export type ThirdPartySiigoSyncResult =
  | {
      ok: true;
      simulated: boolean;
      synchronized: boolean;
      roles: RoleResult[];
    }
  | {
      ok: false;
      simulated: boolean;
      error: string;
      roles: RoleResult[];
    };

function normalize(
  value: unknown,
) {
  return String(value ?? "")
    .trim()
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .toUpperCase()
    .replace(
      /[^A-Z0-9]+/g,
      " ",
    )
    .replace(
      /\s+/g,
      " ",
    )
    .trim();
}

function digits(
  value: unknown,
) {
  return String(value ?? "")
    .replace(
      /\D/g,
      "",
    );
}

function normalizeIdentification(
  value: unknown,
) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(
      /[^A-Z0-9]/g,
      "",
    );
}

function sanitizeSiigoAddress(
  value: unknown,
) {
  return String(value ?? "")
    .trim()
    .replace(
      /[^\p{L}\p{N}\s]/gu,
      " ",
    )
    .replace(
      /\s+/g,
      " ",
    )
    .trim()
    .slice(
      0,
      256,
    );
}

function getMode() {
  return (
    process.env
      .SIIGO_THIRD_PARTY_SYNC_MODE
      ?.trim()
      .toLowerCase() ||
    "simulate"
  );
}
// Control independiente para actualizaciones de terceros.
// Deshabilitado por defecto, incluso en modo live.
function canUpdateThirdPartiesInSiigo() {
  return (
    getMode() === "live" &&
    process.env.SIIGO_THIRD_PARTY_UPDATE_ENABLED
      ?.trim()
      .toLowerCase() === "true"
  );
}

function getIdTypeCode(
  value: string | null,
) {
  const key =
    normalize(value);

  const map:
    Record<string, string> = {
      NIT:
        "31",

      CC:
        "13",

      "CEDULA DE CIUDADANIA":
        "13",

      CE:
        "22",

      "CEDULA DE EXTRANJERIA":
        "22",

      "DOCUMENTO DE IDENTIFICACION EXTRANJERO":
        "42",

      "NIT DE OTRO PAIS":
        "50",

      NUIP:
        "91",

      PASAPORTE:
        "41",

      PEP:
        "47",

      "PERMISO ESPECIAL DE PERMANENCIA PEP":
        "47",

      "REGISTRO CIVIL":
        "11",

      "SIN IDENTIFICACION DEL EXTERIOR O PARA USO DEFINIDO POR LA DIAN":
        "43",

      "TARJETA DE EXTRANJERIA":
        "21",

      "TARJETA DE IDENTIDAD":
        "12",

      "SALVOCONDUCTO DE PERMANENCIA":
        "89",

      PPT:
        "48",

      "PERMISO PROTECCION TEMPORAL PPT":
        "48",
    };

  const code =
    map[key];

  if (!code) {
    throw new Error(
      `El tipo de identificación "${value}" no tiene equivalencia configurada para SIIGO.`,
    );
  }

  return code;
}

function getFiscalResponsibilities(
  thirdParty: ThirdPartyRow,
) {
  // El RUT debe determinar las responsabilidades fiscales.
  // Nunca asignar R-99-PN por defecto silenciosamente.
  const source = String(
    thirdParty.fiscal_responsibility ?? "",
  ).toUpperCase();
  const codes = new Set<string>(
    source.match(/R-99-PN|O-13|O-15|O-23|O-47/g) ?? [],
  );

  if (thirdParty.is_grand_taxpayer) codes.add("O-13");
  if (thirdParty.is_self_withholder) codes.add("O-15");
  if (thirdParty.is_vat_withholding_agent) codes.add("O-23");

  if (codes.size === 0) {
    throw new Error(
      "Antes de sincronizar con SIIGO, Dirección Financiera " +
      "debe verificar y seleccionar la responsabilidad fiscal " +
      "del tercero según su RUT.",
    );
  }

  if (codes.has("R-99-PN") && codes.size > 1) {
    throw new Error(
      "La responsabilidad R-99-PN no puede combinarse " +
      "con otras responsabilidades. Revisar el RUT.",
    );
  }

  return Array.from(codes).map((code) => ({ code }));
}

function getName(
  thirdParty: ThirdPartyRow,
) {
  if (
    normalize(
      thirdParty.person_type,
    ) === "PERSONA"
  ) {
    const firstName =
      String(
        thirdParty.first_name ??
        "",
      ).trim();

    const lastName =
      String(
        thirdParty.last_name ??
        "",
      ).trim();

    if (!firstName) {
      throw new Error(
        "La persona no tiene nombres registrados.",
      );
    }

    return [
      firstName,
      lastName,
    ].filter(Boolean);
  }

  const businessName =
    String(
      thirdParty.business_name ??
      "",
    ).trim();

  if (!businessName) {
    throw new Error(
      "La empresa no tiene razón social.",
    );
  }

  return [
    businessName,
  ];
}

function getPersonType(
  thirdParty: ThirdPartyRow,
) {
  return (
    normalize(
      thirdParty.person_type,
    ) === "PERSONA"
      ? "Person"
      : "Company"
  );
}

async function readJson(
  response: Response,
) {
  const raw =
    await response.text();

  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(
      raw,
    );
  } catch {
    return {
      raw,
    };
  }
}

async function searchSiigo(
  identification: string,
): Promise<SiigoThirdParty[]> {
  const records: SiigoThirdParty[] = [];
  const maxPages = 1000;

  let page = 1;
  let totalResults: number | null = null;
  let pageSize: number | null = null;

  while (page <= maxPages) {
    const url = new URL(SIIGO_CUSTOMERS_URL);

    url.searchParams.set(
      "identification",
      identification,
    );

    url.searchParams.set(
      "page",
      String(page),
    );

    const response = await siigoRequest(
      url.toString(),
      {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
      },
    );

    const payload = await readJson(response);

    if (!response.ok) {
      throw new Error(
        "SIIGO rechazó la búsqueda de terceros " +
        `(página ${page}, HTTP ${response.status}).`,
      );
    }

    if (
      !Array.isArray(payload?.results) ||
      !payload?.pagination
    ) {
      throw new Error(
        "SIIGO devolvió una búsqueda sin resultados " +
        "o paginación verificable. " +
        "Se detuvo para evitar duplicados.",
      );
    }

    const pagination = payload.pagination;

    const actualPage = Number(pagination.page);
    const actualPageSize = Number(pagination.page_size);
    const actualTotal = Number(pagination.total_results);

    if (
      !Number.isSafeInteger(actualPage) ||
      actualPage !== page ||
      !Number.isSafeInteger(actualPageSize) ||
      actualPageSize <= 0 ||
      !Number.isSafeInteger(actualTotal) ||
      actualTotal < 0
    ) {
      throw new Error(
        "SIIGO devolvió información de paginación inválida.",
      );
    }

    if (totalResults === null) {
      totalResults = actualTotal;
      pageSize = actualPageSize;

      if (
        Math.ceil(totalResults / pageSize) > maxPages
      ) {
        throw new Error(
          "La búsqueda supera el límite de seguridad " +
          "de páginas permitido.",
        );
      }
    } else if (
      totalResults !== actualTotal ||
      pageSize !== actualPageSize
    ) {
      throw new Error(
        "La paginación de SIIGO cambió durante la búsqueda. " +
        "Se requiere una nueva verificación.",
      );
    }

    const items =
      payload.results as SiigoThirdParty[];

    const expectedPages = Math.max(
      1,
      Math.ceil(totalResults / pageSize!),
    );

    if (
      items.length > actualPageSize ||
      (page < expectedPages &&
        items.length !== actualPageSize)
    ) {
      throw new Error(
        "SIIGO devolvió una página incompleta. " +
        "Se detuvo la sincronización.",
      );
    }

    records.push(...items);

    if (page >= expectedPages) {
      if (records.length !== totalResults) {
        throw new Error(
          "La cantidad de terceros recibidos no coincide " +
          "con el total informado por SIIGO.",
        );
      }

      // No permitir duplicados entre páginas.
      const ids = records.map((record) =>
        String(record.id ?? "").trim(),
      );

      if (
        ids.some((id) => !id) ||
        new Set(ids).size !== ids.length
      ) {
        throw new Error(
          "SIIGO devolvió registros sin ID o repetidos " +
          "entre páginas. Se requiere revisión.",
        );
      }

      return records;
    }

    page += 1;
  }

  throw new Error(
    "La búsqueda SIIGO excedió el límite de páginas.",
  );
}

function findExactRole(
  records: SiigoThirdParty[],
  identification: string,
  role: SiigoRole,
) {
  const matches =
    records.filter(
      (record) =>
        normalize(
          record.type,
        ) ===
          normalize(
            role,
          ) &&
        normalizeIdentification(
          record.identification,
        ) ===
          normalizeIdentification(
            identification,
          ),
    );

  if (
    matches.length > 1
  ) {
    throw new Error(
      `SIIGO tiene más de un registro ${role} para la identificación ${identification}. Se requiere revisión manual.`,
    );
  }

  return (
    matches[0] ??
    null
  );
}



// Normalización exclusiva para comparar razones sociales.
// No modifica los nombres almacenados en CLAP o SIIGO.
function normalizeThirdPartyName(value: unknown) {
  return normalize(value)
    .replace(/\bS A S\b/g, "SAS")
    .replace(/\bS A\b/g, "SA")
    .replace(/\bL T D A\b/g, "LTDA")
    .replace(/\s+/g, " ")
    .trim();
}

// Comparación de lectura, sin escrituras en SIIGO.
// Los campos ausentes NO se consideran coincidentes.
function compareLinkedThirdParty(
  local: ThirdPartyRow,
  remote: SiigoThirdParty,
) {
  const differingFields: string[] = [];
  const unavailableFields: string[] = [];

  if (typeof remote.active === "boolean") {
    if (local.status === null) {
      unavailableFields.push("estado_clap");
    } else {
      const expectedActive =
        normalize(local.status) !== "INACTIVO";

      if (remote.active !== expectedActive) {
        differingFields.push("estado");
      }
    }
  } else {
    unavailableFields.push("estado_siigo");
  }

  if (typeof remote.vat_responsible === "boolean") {
    if (local.is_vat_responsible === null) {
      unavailableFields.push("iva_clap");
    } else if (
      remote.vat_responsible !== local.is_vat_responsible
    ) {
      differingFields.push("responsable_iva");
    }
  } else {
    unavailableFields.push("iva_siigo");
  }

  const remoteAddress = remote.address?.address;

  if (typeof remoteAddress === "string") {
    if (local.address === null) {
      unavailableFields.push("direccion_clap");
    } else if (
      normalize(sanitizeSiigoAddress(local.address)) !==
      normalize(remoteAddress)
    ) {
      differingFields.push("direccion");
    }
  } else {
    unavailableFields.push("direccion_siigo");
  }

  // Comparar nombre con la misma función
  // utilizada al preparar el alta en SIIGO.
  if (
    Array.isArray(remote.name) &&
    remote.name.length > 0
  ) {
    let localName: string[] = [];

    try {
      localName = getName(local);
    } catch {
      unavailableFields.push("nombre_clap");
    }

    const normalizedLocal = normalizeThirdPartyName(
      localName.join(" ")
    );

    const normalizedRemote = normalizeThirdPartyName(
      remote.name.join(" ")
    );

    if (!normalizedLocal || !normalizedRemote) {
      unavailableFields.push("nombre_incompleto");
    } else if (normalizedLocal !== normalizedRemote) {
      differingFields.push("nombre");
    }
  } else {
    unavailableFields.push("nombre_siigo");
  }

  // Comparar códigos fiscales sin depender
  // del orden de las responsabilidades.
  const fiscalCodes = (value: unknown): string[] | null => {
    if (!Array.isArray(value)) return null;

    const codes = value.map((entry: unknown) => {
      if (typeof entry === "string") {
        return normalize(entry);
      }

      if (
        entry &&
        typeof entry === "object" &&
        "code" in entry
      ) {
        return normalize(
          (entry as { code?: unknown }).code
        );
      }

      return "";
    });

    if (codes.some((code) => !code)) return null;

    return [...new Set(codes)].sort();
  };

  let localFiscal: string[] | null = null;

  try {
    localFiscal = fiscalCodes(
      getFiscalResponsibilities(local)
    );
  } catch {
    // Información tributaria incompleta o inválida.
    // No inventar responsabilidades fiscales.
    unavailableFields.push(
      "responsabilidades_fiscales_clap"
    );
  }

  const remoteFiscal = fiscalCodes(
    remote.fiscal_responsibilities
  );

  if (localFiscal === null || remoteFiscal === null) {
    unavailableFields.push("responsabilidades_fiscales");
  } else if (
    JSON.stringify(localFiscal) !==
    JSON.stringify(remoteFiscal)
  ) {
    differingFields.push("responsabilidades_fiscales");
  }

  // Pendientes de comparación normalizada.
  unavailableFields.push(
    "ciudad",
    "contactos",
    "telefonos",
    "sucursal"
  );

  return {
    differingFields,
    unavailableFields,
  };
}

function nextBranchOffice(
  records: SiigoThirdParty[],
) {
  if (
    records.length === 0
  ) {
    return 0;
  }

  const values =
    records
      .map(
        (record) =>
          Number(
            record
              .branch_office ??
            0,
          ),
      )
      .filter(
        (value) =>
          Number.isInteger(
            value,
          ) &&
          value >= 0 &&
          value <= 999,
      );

  const used =
    new Set(values);

  for (
    let value = 0;
    value <= 999;
    value++
  ) {
    if (
      !used.has(value)
    ) {
      return value;
    }
  }

  throw new Error(
    "No hay un número de sucursal SIIGO disponible entre 0 y 999.",
  );
}

async function getPrimaryContact(
  thirdPartyId: string,
): Promise<ContactRow | null> {
  const {
    data,
    error,
  } = await supabaseAdmin
    .from(
      "third_party_contacts",
    )
    .select(`
      first_name,
      last_name,
      email,
      phone_indicative,
      phone,
      is_primary
    `)
    .eq(
      "third_party_id",
      thirdPartyId,
    )
    .eq(
      "status",
      "Activo",
    )
    .order(
      "is_primary",
      {
        ascending:
          false,
      },
    )
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(
      `No se pudo consultar el contacto principal: ${error.message}`,
    );
  }

  return (
    data ??
    null
  );
}

async function buildCreatePayload(
  thirdParty: ThirdPartyRow,
  role: SiigoRole,
  branchOffice: number,
) {
  const identification =
    String(
      thirdParty
        .identification_number ??
      "",
    ).trim();

  if (!identification) {
    throw new Error(
      "El tercero no tiene identificación.",
    );
  }

  const idType =
    getIdTypeCode(
      thirdParty
        .identification_type,
    );

  if (
    ["31", "13", "11"].includes(
      idType,
    ) &&
    !/^\d{3,13}$/.test(
      identification,
    )
  ) {
    throw new Error(
      `La identificación ${identification} no cumple el formato numérico exigido por SIIGO para el tipo ${idType}.`,
    );
  }

  const address =
    sanitizeSiigoAddress(
      thirdParty.address,
    );

  if (!address) {
    throw new Error(
      "El tercero no tiene dirección y SIIGO la exige para crear el registro.",
    );
  }

  const city =
    await resolveSiigoCity({
      country:
        thirdParty.country,

      state:
        thirdParty.department,

      city:
        thirdParty.city,
    });

  const contact =
    await getPrimaryContact(
      thirdParty.id,
    );

  const payload:
    Record<string, unknown> = {
      type:
        role,

      person_type:
        getPersonType(
          thirdParty,
        ),

      id_type:
        idType,

      identification,

      name:
        getName(
          thirdParty,
        ),

      branch_office:
        branchOffice,

      active:
        normalize(
          thirdParty.status,
        ) !== "INACTIVO",

      vat_responsible:
        Boolean(
          thirdParty
            .is_vat_responsible,
        ),

      fiscal_responsibilities:
        getFiscalResponsibilities(
          thirdParty,
        ),

      address: {
        address,

        city: {
          country_code:
            city.country_code,

          state_code:
            city.state_code,

          city_code:
            city.city_code,
        },

        ...(thirdParty.postal_code
          ? {
              postal_code:
                thirdParty
                  .postal_code,
            }
          : {}),
      },
    };

  if (
    thirdParty
      .verification_digit
  ) {
    payload.check_digit =
      String(
        thirdParty
          .verification_digit,
      ).trim();
  }

  if (
    thirdParty
      .commercial_name
  ) {
    payload.commercial_name =
      thirdParty
        .commercial_name;
  }

  /*
   * El teléfono general es opcional en SIIGO.
   * No lo enviamos automáticamente hasta tener
   * datos telefónicos normalizados en CLAP.
   */
  if (
    contact?.first_name
  ) {
    const siigoContact:
      Record<string, unknown> = {
        first_name:
          contact
            .first_name,
      };

    if (
      contact.last_name
    ) {
      siigoContact.last_name =
        contact.last_name;
    }

    if (
      contact.email
    ) {
      siigoContact.email =
        contact.email;
    }

    const contactPhone =
      digits(
        contact.phone,
      );

    if (contactPhone) {
      siigoContact.phone = {
        indicative:
          digits(
            contact
              .phone_indicative,
          ),

        number:
          contactPhone,
      };
    }

    payload.contacts = [
      siigoContact,
    ];
  }

  // Las observaciones administrativas permanecen
  // únicamente en CLAP; no se envían a SIIGO.

  return payload;
}

// Consulta el registro completo antes de preparar una actualización.
// Esta función no modifica datos en SIIGO.
async function getSiigoThirdPartyById(
  siigoId: string,
): Promise<SiigoThirdParty> {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      siigoId,
    )
  ) {
    throw new Error("ID SIIGO inválido para consulta.");
  }

  const response = await siigoRequest(
    `${SIIGO_CUSTOMERS_URL}/${encodeURIComponent(siigoId)}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
    },
  );

  if (!response.ok) {
    throw new Error(
      `No fue posible consultar el tercero SIIGO (HTTP ${response.status}).`,
    );
  }

  const payload: unknown = await readJson(response);

  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload) ||
    !("id" in payload) ||
    String(payload.id).toLowerCase() !== siigoId.toLowerCase()
  ) {
    throw new Error(
      "La consulta SIIGO no devolvió el tercero solicitado.",
    );
  }

  return payload as SiigoThirdParty;
}

// Prepara los datos de una actualización vinculada.
// NO ejecuta PUT, POST ni modifica registros.
async function buildLinkedUpdateDraft(
  thirdParty: ThirdPartyRow,
  role: SiigoRole,
  remote: SiigoThirdParty,
) {
  const expectedId =
    role === "Customer"
      ? thirdParty.siigo_customer_id
      : thirdParty.siigo_supplier_id;

  const siigoId = String(remote.id ?? "").trim();

  if (!expectedId || siigoId !== String(expectedId).trim()) {
    throw new Error(
      "Actualización bloqueada: el ID SIIGO no coincide " +
      "con el vínculo guardado en CLAP.",
    );
  }

  if (
    normalizeIdentification(remote.identification) !==
    normalizeIdentification(thirdParty.identification_number)
  ) {
    throw new Error(
      "Actualización bloqueada: la identificación no coincide.",
    );
  }

  if (normalize(remote.type) !== normalize(role)) {
    throw new Error(
      "Actualización bloqueada: el rol SIIGO no coincide.",
    );
  }

  const branchOffice = Number(remote.branch_office);

  if (
    remote.branch_office === null ||
    remote.branch_office === undefined ||
    !Number.isSafeInteger(branchOffice) ||
    branchOffice < 0
  ) {
    throw new Error(
      "Actualización bloqueada: sucursal SIIGO inválida.",
    );
  }

  // Generamos los campos que CLAP administra,
  // pero NO trasladamos los contactos de creación.
  const creationPayload = await buildCreatePayload(
    thirdParty,
    role,
    branchOffice,
  );

  const allowedFields = [
    "person_type",
    "id_type",
    "name",
    "commercial_name",
    "active",
    "vat_responsible",
    "fiscal_responsibilities",
    "address",
    "check_digit",
  ] as const;

  const updateDraft: Record<string, unknown> = {
    type: role,
    identification: String(
      thirdParty.identification_number ?? "",
    ).trim(),
    branch_office: branchOffice,
  };

  for (const field of allowedFields) {
    if (
      Object.prototype.hasOwnProperty.call(
        creationPayload,
        field,
      )
    ) {
      updateDraft[field] = creationPayload[field];
    }
  }

  // La función exige una respuesta GET completa.
  // Una respuesta parcial de búsqueda será bloqueada.
  const payload = buildSafeThirdPartyUpdatePayload(
    remote,
    updateDraft,
    {
      id: siigoId,
      identification: updateDraft.identification as string,
      role,
    },
  );

  return {
    siigoId,
    role,
    branchOffice,
    payload,
  };
}


// Prepara una actualización usando GET por ID,
// no la respuesta parcial de búsqueda.
async function prepareLinkedUpdateFromSiigo(
  thirdParty: ThirdPartyRow,
  role: SiigoRole,
) {
  const siigoId =
    role === "Customer"
      ? thirdParty.siigo_customer_id
      : thirdParty.siigo_supplier_id;

  if (!siigoId) {
    throw new Error(
      "No existe un ID vinculado para este rol SIIGO.",
    );
  }

  const remote = await getSiigoThirdPartyById(siigoId);

  return buildLinkedUpdateDraft(
    thirdParty,
    role,
    remote,
  );
}



// Actualiza un rol existente de forma controlada.
// No se invoca automáticamente desde el flujo principal.
async function updateLinkedRole(
  thirdParty: ThirdPartyRow,
  role: SiigoRole,
) {
  if (!canUpdateThirdPartiesInSiigo()) {
    throw new Error(
      "Actualizaciones SIIGO deshabilitadas.",
    );
  }

  // GET y preparación antes de reservar.
  const draft = await prepareLinkedUpdateFromSiigo(
    thirdParty,
    role,
  );

  const { data: operationId, error: reservationError } =
    await supabaseAdmin.rpc(
      "reserve_third_party_siigo_update",
      {
        p_third_party_id: thirdParty.id,
        p_role: role,
        p_siigo_id: draft.siigoId,
        p_expected_version: thirdParty.siigo_change_version,
      },
    );

  if (reservationError || !operationId) {
    throw new Error(
      "No se pudo reservar la actualización SIIGO. " +
      "No se envió PUT.",
    );
  }

  // Desde este punto cualquier fallo requiere revisión:
  // no se debe repetir automáticamente la operación.
  try {
    const sent = await sendThirdPartyUpdateToSiigo({
      siigoId: draft.siigoId,
      payload: draft.payload,
    });

    const remoteAfter =
      await getSiigoThirdPartyById(draft.siigoId);

    const verification = verifyThirdPartyUpdate(
      remoteAfter,
      draft.payload,
      {
        id: draft.siigoId,
        identification: String(
          thirdParty.identification_number ?? "",
        ).trim(),
        role,
      },
    );

    if (!verification.verified) {
      throw new Error(
        "La verificación posterior detectó diferencias: " +
        verification.differences.join(", "),
      );
    }

    // PostgreSQL verifica de forma atómica que CLAP
    // conserve la versión reservada antes de confirmar.
    const { data: confirmed, error: confirmationError } =
      await supabaseAdmin.rpc(
        "confirm_third_party_siigo_update",
        {
          p_operation_id: operationId,
        },
      );

    if (confirmationError || !confirmed) {
      throw new Error(
        "SIIGO respondió y verificó los datos, " +
        "pero CLAP no pudo confirmar la reserva.",
      );
    }

    return {
      siigoId: draft.siigoId,
      operationId,
      verified: true,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Resultado incierto de actualización SIIGO.";

    // Si falla el registro de revisión, la reserva
    // permanece En proceso y bloquea otros intentos.
    const { error: reviewError } = await supabaseAdmin
      .from("third_party_siigo_updates")
      .update({
        status: "Revisión requerida",
        error_message: message.slice(0, 1000),
        finished_at: new Date().toISOString(),
      })
      .eq("id", operationId)
      .eq("status", "En proceso");

    if (reviewError) {
      console.error(
        "No se pudo registrar revisión SIIGO:",
        reviewError.message,
      );
    }

    throw new Error(
      "Actualización SIIGO sin confirmar. " +
      "Requiere conciliación: " + message,
    );
  }
}

async function createRole(
  thirdParty: ThirdPartyRow,
  role: SiigoRole,
  existingRecords: SiigoThirdParty[],
) {
  const branchOffice =
    nextBranchOffice(
      existingRecords,
    );

  const payload =
    await buildCreatePayload(
      thirdParty,
      role,
      branchOffice,
    );

  // Reservar la operación antes de enviar el POST.
  // Si no recibimos confirmación, no repetiremos
  // automáticamente una creación potencialmente exitosa.
  // Reserva atomica por tercero y rol.
  // Solo la primera solicitud puede obtenerla.
  const { data: reserved, error: reserveError } =
    await supabaseAdmin.rpc(
      "reserve_third_party_siigo_creation",
      {
        p_third_party_id: thirdParty.id,
        p_role: role,
      },
    );

  if (reserveError || reserved !== true) {
    throw new Error(
      "Este rol ya tiene una operación SIIGO registrada " +
      "o no fue posible reservarlo. " +
      "Se requiere conciliación antes de reintentar.",
    );
  }

  // Mostrar preventivamente que la operación requiere
  // confirmación. Si falla este paso no se envía POST.
  const { error: statusError } = await supabaseAdmin
    .from("third_parties")
    .update({
      siigo_sync_status: "Revisión requerida",
    })
    .eq("id", thirdParty.id);

  if (statusError) {
    throw new Error(
      "La reserva quedó registrada, pero no fue posible " +
      "actualizar el estado del tercero. " +
      "No se envió la creación a SIIGO.",
    );
  }

  const response =
    await siigoRequest(
      SIIGO_CUSTOMERS_URL,
      {
        method:
          "POST",

        headers: {
          Accept:
            "application/json",
        },

        body:
          JSON.stringify(
            payload,
          ),
      },
    );

  const created =
    await readJson(
      response,
    );

  if (!response.ok) {
    throw new Error(
      `SIIGO rechazó la creación ${role} (${response.status} ${response.statusText}). ${JSON.stringify(created)}`,
    );
  }

  const id =
    String(
      created?.id ??
      "",
    ).trim();

  if (!id) {
    throw new Error(
      `SIIGO creó el registro ${role}, pero no devolvió su id.`,
    );
  }

  return {
    id,
    branchOffice,
  };
}

async function saveRoleLink(
  thirdParty: ThirdPartyRow,
  role: SiigoRole,
  siigoId: string,
) {
  const { error } = await supabaseAdmin.rpc(
    "save_third_party_siigo_role_link",
    {
      p_third_party_id: thirdParty.id,
      p_role: role,
      p_siigo_id: siigoId,
    },
  );

  if (error) {
    throw new Error(
      "No se pudo conservar el identificador SIIGO " +
      "del rol " + role + ": " + error.message,
    );
  }
}

async function saveLinks(
  thirdParty: ThirdPartyRow,
  _customerId: string | null,
  _supplierId: string | null,
  status:
    | "Pendiente"
    | "Sincronizada"
    | "Error",
) {
  // Una creación sin confirmar prevalece sobre
  // cualquier estado general del tercero.
  const { data: openOperations, error: operationError } =
    await supabaseAdmin
      .from("third_party_siigo_operations")
      .select("id")
      .eq("third_party_id", thirdParty.id)
      .eq("status", "En proceso")
      .limit(1);

  if (operationError) {
    throw new Error(
      "No se pudo verificar si existen operaciones " +
      "SIIGO pendientes: " + operationError.message,
    );
  }

  // También proteger actualizaciones pendientes de conciliación.
  const { data: openUpdates, error: updateError } =
    await supabaseAdmin
      .from("third_party_siigo_updates")
      .select("id")
      .eq("third_party_id", thirdParty.id)
      .in("status", ["En proceso", "Revisión requerida"])
      .limit(1);

  if (updateError) {
    throw new Error(
      "No se pudieron verificar las actualizaciones SIIGO: " +
      updateError.message,
    );
  }

  const effectiveStatus =
    openOperations?.length || openUpdates?.length
      ? "Revisión requerida"
      : status;

  // Una fecha de sincronización solo corresponde
  // a una operación confirmada, nunca a un pendiente.
  const syncUpdate: {
    siigo_sync_status: typeof effectiveStatus;
    siigo_last_sync_at?: string;
  } = {
    siigo_sync_status: effectiveStatus,
  };

  if (effectiveStatus === "Sincronizada") {
    syncUpdate.siigo_last_sync_at =
      new Date().toISOString();
  }

  const {
    data: saved,
    error,
  } = await supabaseAdmin
    .from(
      "third_parties",
    )
    .update(syncUpdate)
    .eq(
      "id",
      thirdParty.id,
    )
    .eq(
      "siigo_change_version",
      thirdParty.siigo_change_version,
    )
    .eq("siigo_sync_status", "Pendiente")
    .select("id");

  if (!error && (!saved || saved.length !== 1)) {
    throw new Error(
      "El tercero cambió de versión o estado durante la " +
      "sincronización. No se permite confirmar un cierre antiguo.",
    );
  }

  if (error) {
    throw new Error(
      `CLAP no pudo guardar el vínculo SIIGO del tercero: ${error.message}`,
    );
  }
}

export async function syncThirdPartyToSiigo(
  thirdPartyId: string,
): Promise<ThirdPartySiigoSyncResult> {
  const mode =
    getMode();

  const simulated =
    mode !== "live";

  const roles:
    RoleResult[] = [];

  // Versión leída al iniciar la operación.
  // No actualizar estados de versiones posteriores.
  let expectedVersion: number | null = null;

  try {
    const {
      data: thirdParty,
      error,
    } = await supabaseAdmin
      .from(
        "third_parties",
      )
      .select(`
        id,
        is_customer,
        is_supplier,
        person_type,
        identification_type,
        identification_number,
        verification_digit,
        first_name,
        last_name,
        business_name,
        commercial_name,
        country,
        department,
        city,
        address,
        postal_code,
        phone_indicative,
        phone,
        email,
        fiscal_responsibility,
        is_vat_responsible,
        is_grand_taxpayer,
        is_self_withholder,
        is_vat_withholding_agent,
        observations,
        status,
        siigo_sync_enabled,
        siigo_customer_id,
        siigo_supplier_id,
        siigo_third_party_id,
        siigo_sync_status,
        siigo_change_version
      `)
      .eq(
        "id",
        thirdPartyId,
      )
      .single<ThirdPartyRow>();

    if (error) {
      throw new Error(
        `No se pudo consultar el tercero CLAP: ${error.message}`,
      );
    }

    expectedVersion = thirdParty.siigo_change_version;

    if (
      thirdParty
        .siigo_sync_enabled ===
      false
    ) {
      return {
        ok: true,
        simulated,
        synchronized:
          false,
        roles,
      };
    }

    if (
      thirdParty.siigo_sync_status ===
      "Revisión requerida"
    ) {
      return {
        ok: false,
        simulated,
        error:
          "Este tercero requiere conciliación con SIIGO. " +
          "No se realizará otra creación automática " +
          "hasta verificar el resultado anterior.",
        roles,
      };
    }

    const identification =
      String(
        thirdParty
          .identification_number ??
        "",
      ).trim();

    if (!identification) {
      throw new Error(
        "El tercero no tiene identificación.",
      );
    }

    // Un ID existente no demuestra que los datos
    // modificados ya estén actualizados en SIIGO.


    const requiredRoles:
      SiigoRole[] = [];

    if (
      thirdParty.is_customer
    ) {
      requiredRoles.push(
        "Customer",
      );
    }

    if (
      thirdParty.is_supplier
    ) {
      requiredRoles.push(
        "Supplier",
      );
    }

    // SIMULACIÓN: consultar el registro CLAP,
    // sin escribir en Supabase ni contactar SIIGO.
    if (simulated) {
      for (const role of requiredRoles) {
        const currentId =
          role === "Customer"
            ? thirdParty.siigo_customer_id
            : thirdParty.siigo_supplier_id;

        roles.push(
          currentId
            ? {
                role,
                action: "already_linked",
                siigoId: currentId,
              }
            : {
                role,
                action: "not_checked",
              },
        );
      }

      return {
        ok: true,
        simulated: true,
        synchronized: false,
        roles,
      };
    }

    if (
      requiredRoles.length === 0
    ) {
      await saveLinks(
        thirdParty,
        thirdParty
          .siigo_customer_id,
        thirdParty
          .siigo_supplier_id,
        "Pendiente",
      );

      return {
        ok: true,
        simulated,
        synchronized:
          false,
        roles,
      };
    }

    let customerId =
      thirdParty
        .siigo_customer_id;

    let supplierId =
      thirdParty
        .siigo_supplier_id;

    const records =
      await searchSiigo(
        identification,
      );

    for (
      const role of
      requiredRoles
    ) {
      const currentId =
        role ===
        "Customer"
          ? customerId
          : supplierId;
      if (currentId) {
        // Verificar que SIIGO conserve el mismo
        // identificador, documento y rol.
        const linkedRecords = records.filter(
          (record) =>
            String(record.id ?? "").trim() ===
            String(currentId).trim()
        );

        const verifiedRecord = linkedRecords[0];

        if (
          linkedRecords.length !== 1 ||
          normalizeIdentification(
            verifiedRecord?.identification
          ) !== normalizeIdentification(
            identification
          ) ||
          normalize(verifiedRecord?.type) !==
            normalize(role)
        ) {
          // No crear ni actualizar registros cuyo
          // vínculo no pueda confirmarse.
          const { error: reviewError } =
            await supabaseAdmin
              .from("third_parties")
              .update({
                siigo_sync_status:
                  "Revisión requerida",
              })
              .eq("id", thirdParty.id);

          if (reviewError) {
            throw new Error(
              "No se pudo registrar la revisión del vínculo SIIGO: " +
              reviewError.message,
            );
          }

          throw new Error(
            "El identificador SIIGO del rol " +
            role +
            " no coincide con el registro encontrado " +
            "por identificación. Se requiere conciliación manual.",
          );
        }

        // Comparación parcial: no modifica SIIGO.
        const comparison = compareLinkedThirdParty(
          thirdParty,
          verifiedRecord!,
        );

        // Mantener el estado global pendiente hasta
        // validar todos los roles y la versión final.

        if (canUpdateThirdPartiesInSiigo()) {
          // Reserva, PUT, GET y confirmación atómica.
          // Sigue protegido por el interruptor.
          const updated = await updateLinkedRole(
            thirdParty,
            role,
          );

          roles.push({
            role,
            action: "updated",
            siigoId: updated.siigoId,
            comparison,
          });
        } else {
          roles.push({
            role,
            action: "already_linked",
            siigoId: currentId,
            comparison,
          });
        }

        continue;
      }


      const existing =
        findExactRole(
          records,
          identification,
          role,
        );

      if (
        existing?.id
      ) {
        const id =
          String(
            existing.id,
          );

        if (
          role ===
          "Customer"
        ) {
          customerId =
            id;
        } else {
          supplierId =
            id;
        }

        // Conservar el vínculo confirmado antes
        // de continuar con el siguiente rol.
        await saveRoleLink(
  thirdParty,
  role,
  id,
);

// Vincular el ID no confirma que los datos
// de CLAP coincidan con los de SIIGO.

roles.push({
          role,
          action:
            "linked_existing",
          siigoId:
            id,
        });

        continue;
      }

      if (
        mode !== "live"
      ) {
        roles.push({
          role,
          action:
            "would_create",
        });

        continue;
      }

      const created =
        await createRole(
          thirdParty,
          role,
          records,
        );

      if (
        role ===
        "Customer"
      ) {
        customerId =
          created.id;
      } else {
        supplierId =
          created.id;
      }

      // Guardar inmediatamente el ID confirmado
      // antes de procesar otro rol.
      await saveRoleLink(
        thirdParty,
        role,
        created.id,
      );

      // El ID ya se guardó en third_parties.
      // Ahora confirmar la reserva de este rol.
      const { data: confirmed, error: confirmationError } =
        await supabaseAdmin
          .from("third_party_siigo_operations")
          .update({
            status: "Confirmada",
            siigo_id: created.id,
            error_message: null,
            finished_at: new Date().toISOString(),
          })
          .eq("third_party_id", thirdParty.id)
          .eq("role", role)
          .eq("status", "En proceso")
          .select("id")
          .maybeSingle();

      if (confirmationError || !confirmed) {
        throw new Error(
          "SIIGO confirmó la creación y CLAP guardó el ID, " +
          "pero no pudo confirmar la operación. " +
          "Se requiere conciliación.",
        );
      }

      records.push({
        id:
          created.id,

        type:
          role,

        identification,

        branch_office:
          created
            .branchOffice,
      });

      roles.push({
        role,
        action:
          "created",
        siigoId:
          created.id,
      });
    }

    // Solo los roles actualizados y verificados mediante
    // PUT pueden usar el cierre global de esta versión.
    // Creaciones y vinculaciones requieren otra validación.
    const allRolesUpdated =
      requiredRoles.length > 0 &&
      requiredRoles.every((role) =>
        roles.some(
          (result) =>
            result.role === role &&
            result.action === "updated",
        ),
      );

    // Nunca declarar Sincronizada desde Next.js.
    await saveLinks(
      thirdParty,
      customerId,
      supplierId,
      "Pendiente",
    );

    let synchronized = false;

    if (allRolesUpdated) {
      const { data: finalized, error: finalizeError } =
        await supabaseAdmin.rpc(
          "finalize_third_party_siigo_sync",
          {
            p_third_party_id: thirdParty.id,
          },
        );

      if (finalizeError) {
        throw new Error(
          "No se pudo verificar el cierre global SIIGO: " +
          finalizeError.message,
        );
      }

      synchronized = finalized === true;
    }

    return {
      ok: true,
      simulated,
      synchronized,
      roles,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Error desconocido sincronizando el tercero con SIIGO.";

    console.error(
      `SIIGO · Tercero ${thirdPartyId}:`,
      message,
    );

    // Consultar si hay una creación pendiente de confirmación.
    const {
      data: unresolvedOperations,
      error: lookupError,
    } = await supabaseAdmin
      .from("third_party_siigo_operations")
      .select("id")
      .eq("third_party_id", thirdPartyId)
      .eq("status", "En proceso")
      .limit(1);

    // Una actualización incierta también requiere revisión.
    const {
      data: unresolvedUpdates,
      error: updateLookupError,
    } = await supabaseAdmin
      .from("third_party_siigo_updates")
      .select("id")
      .eq("third_party_id", thirdPartyId)
      .in("status", ["En proceso", "Revisión requerida"])
      .limit(1);

    const requiresReview =
      Boolean(lookupError) ||
      Boolean(updateLookupError) ||
      Boolean(unresolvedOperations?.length) ||
      Boolean(unresolvedUpdates?.length);

    // No sobrescribir un estado de revisión existente.
    const stateQuery = supabaseAdmin
      .from("third_parties")
      .update({
        siigo_sync_status: requiresReview
          ? "Revisión requerida"
          : "Error",
      })
      .eq("id", thirdPartyId)
      .neq("siigo_sync_status", "Revisión requerida")
      .neq("siigo_sync_status", "Sincronizada");

    // Si falló la lectura inicial, no existe una versión
    // confiable para modificar el estado del tercero.
    const { error: stateError } =
      expectedVersion === null
        ? { error: null }
        : await stateQuery.eq(
            "siigo_change_version",
            expectedVersion,
          );

    if (lookupError || stateError) {
      console.error(
        "SIIGO · Novedad al verificar el estado del tercero:",
        lookupError?.message ?? stateError?.message,
      );
    }

    return {
      ok: false,
      simulated,
      error:
        message,
      roles,
    };
  }
}
