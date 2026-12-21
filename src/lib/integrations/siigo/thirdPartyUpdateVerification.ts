import { buildSafeThirdPartyUpdatePayload } from "./thirdPartyUpdatePayload";

type Data = Record<string, unknown>;

type Expected = {
  id: string;
  identification: string;
  role: "Customer" | "Supplier";
};

const identityFields = [
  "type",
  "identification",
  "branch_office",
] as const;

const compareFields = [
  "person_type",
  "id_type",
  "name",
  "commercial_name",
  "active",
  "vat_responsible",
  "fiscal_responsibilities",
  "address",
  "phones",
  "contacts",
  "comments",
  "related_users",
  "custom_fields",
  "check_digit",
] as const;

export function verifyThirdPartyUpdate(
  remoteAfter: unknown,
  sentPayload: Data,
  expected: Expected,
) {
  const identityDraft: Data = {};

  for (const field of identityFields) {
    identityDraft[field] = sentPayload[field];
  }

  // Normalizar la respuesta GET al mismo formato
  // de escritura que utiliza CLAP.
  const actual = buildSafeThirdPartyUpdatePayload(
    remoteAfter,
    identityDraft,
    expected,
  );

  const differences: string[] = [];

  for (const field of [...identityFields, ...compareFields]) {
    if (
      JSON.stringify(actual[field]) !==
      JSON.stringify(sentPayload[field])
    ) {
      differences.push(field);
    }
  }

  return {
    verified: differences.length === 0,
    differences,
  };
}
