import { siigoRequest } from "@/lib/integrations/siigo/client";

const BASE_URL = "https://api.siigo.com/v1/customers";

type UpdateRequest = {
  siigoId: string;
  payload: Record<string, unknown>;
};

export async function sendThirdPartyUpdateToSiigo({
  siigoId,
  payload,
}: UpdateRequest) {
  // Las actualizaciones están deshabilitadas por defecto.
  // El modo live de creación no habilita automáticamente PUT.
  const enabled =
    process.env.SIIGO_THIRD_PARTY_SYNC_MODE
      ?.trim()
      .toLowerCase() === "live" &&
    process.env.SIIGO_THIRD_PARTY_UPDATE_ENABLED
      ?.trim()
      .toLowerCase() === "true";

  if (!enabled) {
    throw new Error(
      "Actualizaciones SIIGO deshabilitadas. No se envió PUT.",
    );
  }

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(siigoId)) {
    throw new Error("ID SIIGO inválido. PUT bloqueado.");
  }

  const response = await siigoRequest(
    `${BASE_URL}/${encodeURIComponent(siigoId)}`,
    {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );

  if (!response.ok || response.status !== 200) {
    throw new Error(
      `Actualización SIIGO sin confirmar. HTTP ${response.status}.`,
    );
  }

  return {
    accepted: true,
    httpStatus: response.status,
    verified: false,
  };
}
