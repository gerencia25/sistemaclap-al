"use client";

import { ReactNode, Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";

type ThirdParty = {
  id: string;
  is_customer: boolean;
  is_supplier: boolean;
  is_other: boolean;

  person_type: string;
  identification_type: string;
  identification_number: string;
  verification_digit: string | null;
  first_name: string | null;
  last_name: string | null;
  business_name: string | null;
  commercial_name: string | null;

  country: string | null;
  department: string | null;
  city: string | null;
  address: string | null;
  phone_indicative: string | null;
  phone: string | null;
  email: string | null;

  electronic_invoice_email: string | null;
  fiscal_responsibility: string | null;
  iva_regime: string | null;
  ciiu_activity: string | null;
  postal_code: string | null;
  is_vat_responsible: boolean;
  is_grand_taxpayer: boolean;
  is_self_withholder: boolean;
  is_vat_withholding_agent: boolean;

  payment_terms: string | null;
  currency: string | null;
  credit_limit: number | null;
  price_list: string | null;
  seller: string | null;
  collector: string | null;

  siigo_sync_enabled: boolean;
  siigo_sync_status: string | null;
  siigo_third_party_id: string | null;
  siigo_last_sync_at: string | null;

  observations: string | null;
  status: string;
};

type MasterOption = {
  id: string;
  code: string;
  name: string;
  status: string;
};

type PaymentTermOption = MasterOption & {
  days: number;
};

type CurrencyOption = MasterOption & {
  symbol: string | null;
};

type ContactDraft = {
  first_name: string;
  last_name: string;
  phone_indicative: string;
  phone: string;
  email: string;
  position: string;
};

type ThirdPartyRequest = {
  id: string;
  request_number: string;
  requester_area: string;
  requester_name: string;
  requester_position: string;
  requester_email: string;
  request_type: string;
  category: string;
  detailed_description: string;
  rut_file_url: string | null;
  chamber_commerce_file_url: string | null;
  customer_knowledge_file_url: string | null;
  supplier_knowledge_file_url: string | null;
  status: string;
};

type ThirdPartyRequestAttachment = {
  created_third_party_id: string;
  rut_file_url: string | null;
  chamber_commerce_file_url: string | null;
  customer_knowledge_file_url: string | null;
  supplier_knowledge_file_url: string | null;
};

type ThirdPartyDocument = {
  id: string;
  third_party_id: string;
  document_type:
    | "RUT"
    | "CAMARA_COMERCIO"
    | "CONOCIMIENTO_CLIENTE"
    | "CONOCIMIENTO_PROVEEDOR";
  file_name: string;
  file_url: string;
  storage_path: string | null;
  mime_type: string;
  version: number;
  is_current: boolean;
  status: string;
  uploaded_by: string | null;
  source_request_id: string | null;
  created_at: string;
  updated_at: string;
};

const thirdPartyDocumentDefinitions = [
  {
    type: "RUT",
    label: "RUT",
  },
  {
    type: "CAMARA_COMERCIO",
    label: "Cámara de comercio",
  },
  {
    type: "CONOCIMIENTO_CLIENTE",
    label: "Conocimiento cliente",
  },
  {
    type: "CONOCIMIENTO_PROVEEDOR",
    label: "Conocimiento proveedor",
  },
] as const;

const emptyContact: ContactDraft = {
  first_name: "",
  last_name: "",
  phone_indicative: "57",
  phone: "",
  email: "",
  position: "",
};

const emptyThirdParty: Omit<
  ThirdParty,
  "id" | "siigo_third_party_id" | "siigo_last_sync_at"
> = {
  is_customer: true,
  is_supplier: false,
  is_other: false,

  person_type: "Empresa",
  identification_type: "NIT",
  identification_number: "",
  verification_digit: "",
  first_name: "",
  last_name: "",
  business_name: "",
  commercial_name: "",

  country: "Colombia",
  department: "",
  city: "",
  address: "",
  phone_indicative: "57",
  phone: "",
  email: "",

  electronic_invoice_email: "",
  fiscal_responsibility: "",
  iva_regime: "",
  ciiu_activity: "",
  postal_code: "",
  is_vat_responsible: false,
  is_grand_taxpayer: false,
  is_self_withholder: false,
  is_vat_withholding_agent: false,

  payment_terms: "",
  currency: "COP",
  credit_limit: 0,
  price_list: "",
  seller: "",
  collector: "",

  siigo_sync_enabled: true,
  siigo_sync_status: "Pendiente",

  observations: "",
  status: "Activo",
};

function TercerosContent() {
  const { session } = useAuth();
  const searchParams = useSearchParams();
  const requestId = searchParams.get("requestId");

  const [linkedRequest, setLinkedRequest] = useState<ThirdPartyRequest | null>(
    null,
  );

  const [requestAttachments, setRequestAttachments] = useState<
    ThirdPartyRequestAttachment[]
  >([]);

  const [thirdParties, setThirdParties] = useState<ThirdParty[]>([]);
  const [identificationTypes, setIdentificationTypes] = useState<
    MasterOption[]
  >([]);
  const [fiscalResponsibilities, setFiscalResponsibilities] = useState<
    MasterOption[]
  >([]);
  const [vatRegimes, setVatRegimes] = useState<MasterOption[]>([]);
  const [paymentTerms, setPaymentTerms] = useState<PaymentTermOption[]>([]);
  const [currencies, setCurrencies] = useState<CurrencyOption[]>([]);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [newThirdParty, setNewThirdParty] = useState(emptyThirdParty);
  const [contacts, setContacts] = useState<ContactDraft[]>([]);
  const [
    currentThirdPartyDocuments,
    setCurrentThirdPartyDocuments,
  ] = useState<ThirdPartyDocument[]>([]);
  const [thirdPartyDocuments, setThirdPartyDocuments] = useState<
    ThirdPartyDocument[]
  >([]);

  const [pendingDocuments, setPendingDocuments] = useState<
    Partial<Record<ThirdPartyDocument["document_type"], File>>
  >({});

  const [uploadingDocumentType, setUploadingDocumentType] =
    useState<string | null>(null);
  const [editingThirdPartyId, setEditingThirdPartyId] = useState<string | null>(null);
const isEditing = editingThirdPartyId !== null;

  const inputClassName =
    "w-full rounded-xl border border-gray-300 px-4 py-3 text-sm outline-none transition focus:border-[#07076b] focus:ring-2 focus:ring-[#07076b]/10 disabled:bg-gray-50 disabled:text-gray-400";

  useEffect(() => {
    if (!session?.access_token) return;

    void fetchInitialData();
  }, [session?.access_token]);

  useEffect(() => {
    if (!requestId || !session?.access_token) return;

    void fetchLinkedRequest(requestId);
  }, [requestId, session?.access_token]);

  async function fetchInitialData() {
    if (!session?.access_token) return;

    setIsLoading(true);

    try {
      const response = await fetch(
        "/api/direccion-financiera/terceros",
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          cache: "no-store",
        },
      );

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(
          payload?.error ||
            "No se pudo cargar el maestro de terceros.",
        );
      }

      setThirdParties(
        (payload.thirdParties ?? []) as ThirdParty[],
      );

      setRequestAttachments(
        (payload.requestAttachments ?? []) as ThirdPartyRequestAttachment[],
      );

      setCurrentThirdPartyDocuments(
        (payload.currentDocuments ?? []) as ThirdPartyDocument[],
      );

      setIdentificationTypes(
        (payload.identificationTypes ?? []) as MasterOption[],
      );

      setFiscalResponsibilities(
        (payload.fiscalResponsibilities ?? []) as MasterOption[],
      );

      setVatRegimes(
        (payload.vatRegimes ?? []) as MasterOption[],
      );

      setPaymentTerms(
        (payload.paymentTerms ?? []) as PaymentTermOption[],
      );

      setCurrencies(
        (payload.currencies ?? []) as CurrencyOption[],
      );
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "No se pudo cargar el maestro de terceros.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function fetchLinkedRequest(id: string) {
    if (!session?.access_token) return;

    try {
      const response = await fetch(
        `/api/direccion-financiera/terceros?requestId=${encodeURIComponent(id)}`,
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          cache: "no-store",
        },
      );

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(
          payload?.error ||
            "No se pudo cargar la solicitud.",
        );
      }

      const data = payload.request as ThirdPartyRequest;

      setLinkedRequest(data);

      setNewThirdParty((current) => ({
        ...current,
        is_customer: data.category === "Cliente",
        is_supplier: data.category === "Proveedor",
        is_other: false,
      }));

      setIsModalOpen(true);
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "No se pudo cargar la solicitud.",
      );
    }
  }

  async function fetchThirdPartyContacts(
    thirdPartyId: string,
  ) {
    if (!session?.access_token) return [];

    const response = await fetch(
      `/api/direccion-financiera/terceros?thirdPartyId=${encodeURIComponent(
        thirdPartyId,
      )}`,
      {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        cache: "no-store",
      },
    );

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(
        payload?.error ||
          "No se pudieron cargar los contactos.",
      );
    }

    return (payload.contacts ?? []).map(
      (contact: {
        first_name?: string | null;
        last_name?: string | null;
        phone_indicative?: string | null;
        phone?: string | null;
        email?: string | null;
        position?: string | null;
      }): ContactDraft => ({
        first_name: contact.first_name ?? "",
        last_name: contact.last_name ?? "",
        phone_indicative:
          contact.phone_indicative ?? "57",
        phone: contact.phone ?? "",
        email: contact.email ?? "",
        position: contact.position ?? "",
      }),
    );
  }

  async function fetchThirdPartyDocuments(
    thirdPartyId: string,
  ) {
    if (!session?.access_token) return [];

    const response = await fetch(
      `/api/direccion-financiera/terceros/documentos?thirdPartyId=${encodeURIComponent(
        thirdPartyId,
      )}`,
      {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        cache: "no-store",
      },
    );

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(
        payload?.error ||
          "No se pudieron cargar los documentos del tercero.",
      );
    }

    return (payload.documents ?? []) as ThirdPartyDocument[];
  }

  async function handleReplaceDocument(
    documentType: ThirdPartyDocument["document_type"],
    file: File | null,
  ) {
    if (!file || !editingThirdPartyId || !session?.access_token) {
      return;
    }

    if (
      file.type !== "application/pdf" ||
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      alert("Solo puedes cargar documentos en formato PDF.");
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      alert("El archivo supera el tamaño máximo de 15 MB.");
      return;
    }

    setUploadingDocumentType(documentType);

    try {
      const formData = new FormData();

      formData.append(
        "third_party_id",
        editingThirdPartyId,
      );

      formData.append(
        "document_type",
        documentType,
      );

      formData.append(
        "file",
        file,
      );

      const response = await fetch(
        "/api/direccion-financiera/terceros/documentos",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          body: formData,
        },
      );

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(
          payload?.error ||
            "No se pudo reemplazar el documento.",
        );
      }

      const updatedDocuments =
        await fetchThirdPartyDocuments(editingThirdPartyId);

      setThirdPartyDocuments(updatedDocuments);

      setCurrentThirdPartyDocuments((current) => [
        ...current.filter(
          (document) =>
            document.third_party_id !== editingThirdPartyId,
        ),
        ...updatedDocuments.filter(
          (document) => document.is_current,
        ),
      ]);

      alert("Documento actualizado correctamente.");
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "No se pudo reemplazar el documento.",
      );
    } finally {
      setUploadingDocumentType(null);
    }
  }

  function getFiscalResponsibilityLabel(option: MasterOption) {
    return `${option.code} - ${option.name}`;
  }

  function getCurrencyLabel(option: CurrencyOption) {
    return `${option.code} - ${option.name}`;
  }

  function getAttachmentsByThirdPartyId(thirdPartyId: string) {
    const legacyAttachments = requestAttachments.find(
      (attachment) =>
        attachment.created_third_party_id === thirdPartyId,
    );

    const documents = currentThirdPartyDocuments.filter(
      (document) =>
        document.third_party_id === thirdPartyId &&
        document.is_current,
    );

    const getCurrentUrl = (
      type: ThirdPartyDocument["document_type"],
    ) =>
      documents.find(
        (document) => document.document_type === type,
      )?.file_url ?? null;

    return {
      created_third_party_id: thirdPartyId,

      rut_file_url:
        getCurrentUrl("RUT") ??
        legacyAttachments?.rut_file_url ??
        null,

      chamber_commerce_file_url:
        getCurrentUrl("CAMARA_COMERCIO") ??
        legacyAttachments?.chamber_commerce_file_url ??
        null,

      customer_knowledge_file_url:
        getCurrentUrl("CONOCIMIENTO_CLIENTE") ??
        legacyAttachments?.customer_knowledge_file_url ??
        null,

      supplier_knowledge_file_url:
        getCurrentUrl("CONOCIMIENTO_PROVEEDOR") ??
        legacyAttachments?.supplier_knowledge_file_url ??
        null,
    };
  }

  const filteredThirdParties = useMemo(() => {
    const term = search.toLowerCase().trim();
    if (!term) return thirdParties;

    return thirdParties.filter((thirdParty) =>
      [
        thirdParty.business_name ?? "",
        thirdParty.commercial_name ?? "",
        thirdParty.first_name ?? "",
        thirdParty.last_name ?? "",
        thirdParty.identification_number,
        thirdParty.city ?? "",
        thirdParty.email ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [thirdParties, search]);

  function getDisplayName(thirdParty: ThirdParty) {
    if (thirdParty.person_type === "Persona") {
      return (
        `${thirdParty.first_name ?? ""} ${thirdParty.last_name ?? ""}`.trim() ||
        thirdParty.commercial_name ||
        "Sin nombre"
      );
    }

    return (
      thirdParty.business_name ||
      thirdParty.commercial_name ||
      "Sin razón social"
    );
  }

  function updateNewThirdParty(
    field: keyof typeof emptyThirdParty,
    value: string | number | boolean,
  ) {
    setNewThirdParty((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function addContact() {
    setContacts((current) => [...current, { ...emptyContact }]);
  }

  function removeContact(index: number) {
    setContacts((current) =>
      current.filter((_, currentIndex) => currentIndex !== index),
    );
  }

  function updateContact(
    index: number,
    field: keyof ContactDraft,
    value: string,
  ) {
    setContacts((current) =>
      current.map((contact, currentIndex) =>
        currentIndex === index ? { ...contact, [field]: value } : contact,
      ),
    );
  }

  async function handleEditThirdParty(thirdParty: ThirdParty) {
  setEditingThirdPartyId(thirdParty.id);

  setNewThirdParty({
    is_customer: thirdParty.is_customer,
    is_supplier: thirdParty.is_supplier,
    is_other: thirdParty.is_other,

    person_type: thirdParty.person_type,
    identification_type: thirdParty.identification_type,
    identification_number: thirdParty.identification_number,
    verification_digit: thirdParty.verification_digit ?? "",
    first_name: thirdParty.first_name ?? "",
    last_name: thirdParty.last_name ?? "",
    business_name: thirdParty.business_name ?? "",
    commercial_name: thirdParty.commercial_name ?? "",

    country: thirdParty.country ?? "Colombia",
    department: thirdParty.department ?? "",
    city: thirdParty.city ?? "",
    address: thirdParty.address ?? "",
    phone_indicative: thirdParty.phone_indicative ?? "57",
    phone: thirdParty.phone ?? "",
    email: thirdParty.email ?? "",

    electronic_invoice_email: thirdParty.electronic_invoice_email ?? "",
    fiscal_responsibility:
      thirdParty.fiscal_responsibility ?? "R-99-PN - No aplica / Otros",
    iva_regime: thirdParty.iva_regime ?? "No aplica",
    ciiu_activity: thirdParty.ciiu_activity ?? "",
    postal_code: thirdParty.postal_code ?? "",
    is_vat_responsible: thirdParty.is_vat_responsible,
    is_grand_taxpayer: thirdParty.is_grand_taxpayer,
    is_self_withholder: thirdParty.is_self_withholder,
    is_vat_withholding_agent: thirdParty.is_vat_withholding_agent,

    payment_terms: thirdParty.payment_terms ?? "",
    currency: thirdParty.currency ?? "COP",
    credit_limit: thirdParty.credit_limit ?? 0,
    price_list: thirdParty.price_list ?? "",
    seller: thirdParty.seller ?? "",
    collector: thirdParty.collector ?? "",

    siigo_sync_enabled: thirdParty.siigo_sync_enabled,
    siigo_sync_status: thirdParty.siigo_sync_status ?? "Pendiente",

    observations: thirdParty.observations ?? "",
    status: thirdParty.status,
  });

  setLinkedRequest(null);
  setContacts([]);
  setIsModalOpen(true);

  try {
    const [
      existingContacts,
      existingDocuments,
    ] = await Promise.all([
      fetchThirdPartyContacts(thirdParty.id),
      fetchThirdPartyDocuments(thirdParty.id),
    ]);

    setContacts(existingContacts);
    setThirdPartyDocuments(existingDocuments);
  } catch (error) {
    alert(
      error instanceof Error
        ? error.message
        : "No se pudo cargar la información adicional del tercero.",
    );
  }
}

  function closeModal() {
    setPendingDocuments({});
    setIsModalOpen(false);
    setNewThirdParty(emptyThirdParty);
    setContacts([]);
    setThirdPartyDocuments([]);
    setUploadingDocumentType(null);
    setLinkedRequest(null);
    setEditingThirdPartyId(null);
  }

  function validateThirdParty() {
    if (
      !newThirdParty.is_customer &&
      !newThirdParty.is_supplier &&
      !newThirdParty.is_other
    ) {
      alert("Debes seleccionar al menos un rol: Cliente, Proveedor u Otro.");
      return false;
    }

    if (!newThirdParty.identification_number.trim()) {
      alert("Debes ingresar la identificación del tercero.");
      return false;
    }

    if (
      newThirdParty.person_type === "Empresa" &&
      !newThirdParty.business_name?.trim()
    ) {
      alert("Debes ingresar la razón social.");
      return false;
    }

    if (
      newThirdParty.person_type === "Persona" &&
      !newThirdParty.first_name?.trim() &&
      !newThirdParty.last_name?.trim()
    ) {
      alert("Debes ingresar nombres o apellidos de la persona.");
      return false;
    }

    const contactsWithData = contacts.filter((contact) =>
      [
        contact.first_name,
        contact.last_name,
        contact.phone,
        contact.email,
        contact.position,
      ]
        .join("")
        .trim(),
    );

    const invalidContact = contactsWithData.some(
      (contact) => !contact.first_name.trim(),
    );

    if (invalidContact) {
      alert("Cada contacto agregado debe tener al menos nombre.");
      return false;
    }

    return true;
  }

  async function handleSaveThirdParty() {
    if (!validateThirdParty()) return;

    if (!session?.access_token) {
      alert("Tu sesión no está disponible. Ingresa nuevamente.");
      return;
    }

    setIsSaving(true);

    try {
      const payload = {
        ...newThirdParty,
        verification_digit:
          newThirdParty.verification_digit || null,
        first_name:
          newThirdParty.first_name || null,
        last_name:
          newThirdParty.last_name || null,
        business_name:
          newThirdParty.business_name || null,
        commercial_name:
          newThirdParty.commercial_name || null,
        department:
          newThirdParty.department || null,
        city:
          newThirdParty.city || null,
        address:
          newThirdParty.address || null,
        phone_indicative:
          newThirdParty.phone_indicative || null,
        phone:
          newThirdParty.phone || null,
        email:
          newThirdParty.email || null,
        electronic_invoice_email:
          newThirdParty.electronic_invoice_email || null,
        fiscal_responsibility:
          newThirdParty.fiscal_responsibility || null,
        iva_regime:
          newThirdParty.iva_regime || null,
        ciiu_activity:
          newThirdParty.ciiu_activity || null,
        postal_code:
          newThirdParty.postal_code || null,
        payment_terms:
          newThirdParty.payment_terms || null,
        currency:
          newThirdParty.currency || null,
        credit_limit:
          Number(newThirdParty.credit_limit || 0),
        price_list:
          newThirdParty.price_list || null,
        seller:
          newThirdParty.seller || null,
        collector:
          newThirdParty.collector || null,
        observations:
          newThirdParty.observations || null,
      };

      const contactsToSave = contacts
        .filter((contact) =>
          [
            contact.first_name,
            contact.last_name,
            contact.phone,
            contact.email,
            contact.position,
          ]
            .join("")
            .trim(),
        )
        .map((contact) => ({
          first_name:
            contact.first_name.trim(),
          last_name:
            contact.last_name.trim() || null,
          phone_indicative:
            contact.phone_indicative.trim() || null,
          phone:
            contact.phone.trim() || null,
          email:
            contact.email.trim() || null,
          position:
            contact.position.trim() || null,
        }));

      const response = await fetch(
        "/api/direccion-financiera/terceros",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization:
              `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            data: payload,
            contacts: contactsToSave,
            third_party_id:
              editingThirdPartyId,
            request_id:
              linkedRequest?.id ?? null,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error ||
            "No se pudo guardar el tercero.",
        );
      }


      // En creación, asociar los PDF al ID recién generado.
      // Si una carga falla, NO crear nuevamente el tercero.
      if (!editingThirdPartyId) {
        const selectedDocuments = Object.entries(pendingDocuments) as
          [ThirdPartyDocument["document_type"], File][];

        if (selectedDocuments.length > 0) {
          const savedId = String(
            result?.thirdParty?.id ?? ""
          ).trim();

          if (!savedId) {
            await fetchInitialData();
            closeModal();
            alert(
              "El tercero fue guardado, pero no recibimos su " +
              "identificador para adjuntar documentos. " +
              "Búscalo en el maestro y adjunta los PDF desde Editar. " +
              "NO vuelvas a crearlo."
            );
            return;
          }

          const failures: string[] = [];

          for (const [documentType, file] of selectedDocuments) {
            try {
              const formData = new FormData();
              formData.append("third_party_id", savedId);
              formData.append("document_type", documentType);
              formData.append("file", file);

              const uploadResponse = await fetch(
                "/api/direccion-financiera/terceros/documentos",
                {
                  method: "POST",
                  headers: {
                    Authorization: `Bearer ${session.access_token}`,
                  },
                  body: formData,
                }
              );

              if (!uploadResponse.ok) {
                throw new Error(
                  `HTTP ${uploadResponse.status}`
                );
              }
            } catch {
              failures.push(documentType);
            }
          }

          if (failures.length > 0) {
            await fetchInitialData();
            closeModal();
            alert(
              "El tercero SÍ quedó creado en CLAP, pero no se " +
              "pudieron adjuntar estos documentos: " +
              failures.join(", ") +
              ". Abre el tercero en Editar para adjuntarlos. " +
              "NO vuelvas a crearlo."
            );
            return;
          }
        }
      }

      if (result?.siigoSync?.ok === false) {
        alert(
          "Tercero guardado en CLAP, pero SIIGO requiere atención: " +
          (result.siigoSync.error || "Error de sincronización."),
        );
      } else if (result?.siigoSync?.simulated) {
        alert(
          "Tercero guardado en CLAP. SIIGO está en modo simulación. " +
          "La creación o actualización real no está confirmada.",
        );
      } else if (
        result?.siigoSync?.synchronized === true
      ) {
        alert(
          "Tercero guardado en CLAP y sincronizado con SIIGO.",
        );
      } else {
        alert(
          "Tercero guardado en CLAP. " +
          "La sincronización con SIIGO está pendiente.",
        );
      }

      await fetchInitialData();
      closeModal();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el tercero.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.15em] text-gray-400">
            Dirección Financiera · Terceros
          </p>

          <h1 className="text-4xl font-bold tracking-tight text-[#07076b]">
            Maestro de Terceros
          </h1>

          <p className="mt-3 max-w-3xl text-base leading-7 text-gray-600">
            Administra clientes, proveedores y otros terceros en una única base
            maestra preparada para facturación electrónica e integración con
            SIIGO.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="rounded-xl bg-[#07076b] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md hover:opacity-95"
        >
          Nuevo tercero
        </button>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2 className="text-lg font-semibold text-gray-900">
            Base de terceros
          </h2>

          <input
            type="text"
            placeholder="Buscar tercero, identificación, ciudad, correo..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className={`${inputClassName} md:max-w-md`}
          />
        </div>

        <div className="overflow-x-auto rounded-xl border border-gray-200">
          <table className="w-full min-w-[1200px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3">Roles</th>
                <th className="px-4 py-3">Nombre / Razón social</th>
                <th className="px-4 py-3">Identificación</th>
                <th className="px-4 py-3">Ciudad</th>
                <th className="px-4 py-3">Teléfono</th>
                <th className="px-4 py-3">Correo</th>
                <th className="px-4 py-3">Adjuntos</th>
                <th className="px-4 py-3">SIIGO</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Acciones</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200">
              {isLoading && (
                <tr>
                  <td
                    colSpan={10}
                    className="px-4 py-8 text-center text-sm text-gray-500"
                  >
                    Cargando terceros...
                  </td>
                </tr>
              )}

              {!isLoading &&
                filteredThirdParties.map((thirdParty) => {
                  const attachments = getAttachmentsByThirdPartyId(
                    thirdParty.id,
                  );

                  return (
                    <tr
                      key={thirdParty.id}
                      className="transition hover:bg-gray-50"
                    >
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap gap-2">
                          {thirdParty.is_customer && (
                            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                              Cliente
                            </span>
                          )}

                          {thirdParty.is_supplier && (
                            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
                              Proveedor
                            </span>
                          )}

                          {thirdParty.is_other && (
                            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                              Otro
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-4 font-medium text-gray-900">
                        {getDisplayName(thirdParty)}
                        {thirdParty.commercial_name && (
                          <p className="mt-1 text-xs font-normal text-gray-500">
                            {thirdParty.commercial_name}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-4 text-gray-600">
                        {thirdParty.identification_type}{" "}
                        {thirdParty.identification_number}
                        {thirdParty.verification_digit
                          ? `-${thirdParty.verification_digit}`
                          : ""}
                      </td>

                      <td className="px-4 py-4 text-gray-600">
                        {thirdParty.city || "N/A"}
                      </td>

                      <td className="px-4 py-4 text-gray-600">
                        {thirdParty.phone || "N/A"}
                      </td>

                      <td className="px-4 py-4 text-gray-600">
                        {thirdParty.email || "N/A"}
                      </td>

                      <td className="px-4 py-4">
                        {attachments ? (
                          <div className="flex flex-wrap gap-2">
                            {attachments.rut_file_url && (
                              <AttachmentButton
                                label="RUT"
                                url={attachments.rut_file_url}
                              />
                            )}

                            {attachments.chamber_commerce_file_url && (
                              <AttachmentButton
                                label="Cámara"
                                url={attachments.chamber_commerce_file_url}
                              />
                            )}

                            {attachments.customer_knowledge_file_url && (
                              <AttachmentButton
                                label="Cliente"
                                url={attachments.customer_knowledge_file_url}
                              />
                            )}

                            {attachments.supplier_knowledge_file_url && (
                              <AttachmentButton
                                label="Proveedor"
                                url={attachments.supplier_knowledge_file_url}
                              />
                            )}
                          </div>
                        ) : (
                          <span className="text-gray-500">N/A</span>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
                          {thirdParty.siigo_sync_status || "Pendiente"}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${
                            thirdParty.status === "Activo"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {thirdParty.status}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <button
  onClick={() => handleEditThirdParty(thirdParty)}
  className="rounded-lg bg-[#07076b]/10 px-3 py-2 text-xs font-medium text-[#07076b] transition hover:bg-[#07076b]/20"
>
  Editar
</button>
                      </td>
                    </tr>
                  );
                })}

              {!isLoading && filteredThirdParties.length === 0 && (
                <tr>
                  <td
                    colSpan={10}
                    className="px-4 py-8 text-center text-sm text-gray-500"
                  >
                    No se encontraron terceros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-6xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <p className="mb-2 text-sm font-semibold uppercase tracking-[0.15em] text-gray-400">
                  Dirección Financiera · Terceros
                </p>
<h2 className="text-2xl font-bold text-[#07076b]">
  {isEditing
  ? "Editar tercero"
  : linkedRequest
    ? `Crear tercero desde solicitud ${linkedRequest.request_number}`
    : "Nuevo tercero"}
</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Registra clientes, proveedores u otros terceros en una única
                  base maestra.
                </p>
              </div>

              <button
                onClick={closeModal}
                className="rounded-full px-3 py-1 text-2xl text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                aria-label="Cerrar modal"
              >
                ×
              </button>
            </div>
            {linkedRequest && (
  <section className="mb-8 rounded-2xl border border-indigo-100 bg-indigo-50 p-5">
    <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.15em] text-gray-400">
          Resumen de solicitud
        </p>
        <h3 className="mt-1 text-xl font-bold text-[#07076b]">
          {linkedRequest.request_number}
        </h3>
      </div>

      <span className="rounded-full bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700">
        {linkedRequest.status}
      </span>
    </div>

    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <DetailMini label="Solicitante" value={linkedRequest.requester_name} />
      <DetailMini label="Área" value={linkedRequest.requester_area} />
      <DetailMini label="Cargo" value={linkedRequest.requester_position} />
      <DetailMini label="Categoría" value={linkedRequest.category} />
      <DetailMini label="Tipo solicitud" value={linkedRequest.request_type} />
      <DetailMini label="Correo" value={linkedRequest.requester_email} />
    </div>

    <div className="mt-4 rounded-xl bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
        Descripción
      </p>
      <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">
        {linkedRequest.detailed_description}
      </p>
    </div>
    <div className="mt-4 rounded-xl bg-white p-4">
  <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-400">
    Adjuntos de la solicitud
  </p>

  <div className="flex flex-wrap gap-2">
    {linkedRequest.rut_file_url && (
      <AttachmentButton label="Ver RUT" url={linkedRequest.rut_file_url} />
    )}

    {linkedRequest.chamber_commerce_file_url && (
      <AttachmentButton
        label="Ver Cámara de comercio"
        url={linkedRequest.chamber_commerce_file_url}
      />
    )}

    {linkedRequest.customer_knowledge_file_url && (
      <AttachmentButton
        label="Ver Conocimiento cliente"
        url={linkedRequest.customer_knowledge_file_url}
      />
    )}

    {linkedRequest.supplier_knowledge_file_url && (
      <AttachmentButton
        label="Ver Conocimiento proveedor"
        url={linkedRequest.supplier_knowledge_file_url}
      />
    )}
  </div>
</div>
  </section>
)}

            {!isEditing && (
              <section className="mb-8 rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                <div className="mb-6 border-b border-gray-100 pb-5">
                  <h3 className="text-xl font-bold text-[#07076b]">
                    Documentos del tercero
                  </h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Adjunta los documentos en PDF. Se guardarán en
                    CLAP después de crear el tercero.
                  </p>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {thirdPartyDocumentDefinitions.map((definition) => {
                    const selected = pendingDocuments[definition.type];

                    return (
                      <div
                        key={definition.type}
                        className="rounded-2xl border border-gray-200 p-5"
                      >
                        <p className="font-semibold text-gray-900">
                          {definition.label}
                        </p>

                        <p className="mt-2 break-all text-xs text-gray-500">
                          {selected
                            ? selected.name
                            : "Sin documento seleccionado"}
                        </p>

                        <label className="mt-4 inline-flex cursor-pointer rounded-lg bg-[#07076b] px-4 py-2 text-xs font-semibold text-white">
                          {selected ? "Cambiar PDF" : "Adjuntar PDF"}

                          <input
                            type="file"
                            accept="application/pdf,.pdf"
                            className="hidden"
                            disabled={isSaving}
                            onChange={(event) => {
                              const file = event.target.files?.[0];

                              if (!file) return;

                              if (
                                file.type !== "application/pdf" ||
                                !file.name.toLowerCase().endsWith(".pdf")
                              ) {
                                alert("Selecciona un archivo PDF.");
                                event.currentTarget.value = "";
                                return;
                              }

                              if (file.size > 15 * 1024 * 1024) {
                                alert("El PDF no puede superar 15 MB.");
                                event.currentTarget.value = "";
                                return;
                              }

                              setPendingDocuments((current) => ({
                                ...current,
                                [definition.type]: file,
                              }));

                              event.currentTarget.value = "";
                            }}
                          />
                        </label>

                        {selected && (
                          <button
                            type="button"
                            className="ml-3 text-xs font-medium text-red-600"
                            onClick={() =>
                              setPendingDocuments((current) => {
                                const next = { ...current };
                                delete next[definition.type];
                                return next;
                              })
                            }
                          >
                            Quitar
                          </button>
                        )}

                        <p className="mt-2 text-xs text-gray-400">
                          Solo PDF · máximo 15 MB
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {isEditing && editingThirdPartyId && (
              <section className="mb-8 rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                <div className="mb-6 border-b border-gray-100 pb-5">
                  <h3 className="text-xl font-bold text-[#07076b]">
                    Documentos del tercero
                  </h3>

                  <p className="mt-1 text-sm text-gray-500">
                    Consulta el documento vigente o reemplázalo por una nueva
                    versión en PDF. Las versiones anteriores se conservan como
                    histórico.
                  </p>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {thirdPartyDocumentDefinitions.map((definition) => {
                    const documents = thirdPartyDocuments
                      .filter(
                        (document) =>
                          document.document_type === definition.type,
                      )
                      .sort(
                        (a, b) =>
                          b.version - a.version,
                      );

                    const currentDocument = documents.find(
                      (document) => document.is_current,
                    );

                    const historicalDocuments = documents.filter(
                      (document) => !document.is_current,
                    );

                    const isUploading =
                      uploadingDocumentType === definition.type;

                    return (
                      <div
                        key={definition.type}
                        className="rounded-2xl border border-gray-200 p-5"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div>
                            <p className="font-semibold text-gray-900">
                              {definition.label}
                            </p>

                            {currentDocument ? (
                              <>
                                <p className="mt-1 text-xs text-gray-500">
                                  Versión {currentDocument.version} ·{" "}
                                  {currentDocument.mime_type ===
                                  "application/pdf"
                                    ? "PDF"
                                    : "Documento histórico"}
                                </p>

                                <p className="mt-1 max-w-[320px] truncate text-xs text-gray-400">
                                  {currentDocument.file_name}
                                </p>
                              </>
                            ) : (
                              <p className="mt-1 text-xs text-gray-400">
                                Sin documento vigente
                              </p>
                            )}
                          </div>

                          {currentDocument && (
                            <a
                              href={currentDocument.file_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex rounded-lg bg-gray-100 px-3 py-2 text-xs font-medium text-gray-700 transition hover:bg-gray-200"
                            >
                              Ver actual
                            </a>
                          )}
                        </div>

                        <div className="mt-4">
                          <label
                            className={`inline-flex cursor-pointer items-center rounded-lg px-4 py-2 text-xs font-semibold transition ${
                              isUploading
                                ? "cursor-not-allowed bg-gray-100 text-gray-400"
                                : "bg-[#07076b] text-white hover:bg-[#0b0b87]"
                            }`}
                          >
                            {isUploading
                              ? "Subiendo..."
                              : currentDocument
                                ? "Reemplazar PDF"
                                : "Subir PDF"}

                            <input
                              type="file"
                              accept="application/pdf,.pdf"
                              disabled={isUploading}
                              className="hidden"
                              onChange={(event) => {
                                const file =
                                  event.target.files?.[0] ?? null;

                                void handleReplaceDocument(
                                  definition.type,
                                  file,
                                );

                                event.currentTarget.value = "";
                              }}
                            />
                          </label>

                          <p className="mt-2 text-xs text-gray-400">
                            Solo PDF · máximo 15 MB
                          </p>
                        </div>

                        {historicalDocuments.length > 0 && (
                          <details className="mt-4 rounded-xl bg-gray-50 p-3">
                            <summary className="cursor-pointer text-xs font-semibold text-gray-600">
                              Historial ({historicalDocuments.length})
                            </summary>

                            <div className="mt-3 space-y-2">
                              {historicalDocuments.map((document) => (
                                <div
                                  key={document.id}
                                  className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-medium text-gray-700">
                                      Versión {document.version}
                                    </p>

                                    <p className="truncate text-[11px] text-gray-400">
                                      {document.file_name}
                                    </p>
                                  </div>

                                  <a
                                    href={document.file_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="shrink-0 text-xs font-semibold text-[#07076b] hover:underline"
                                  >
                                    Ver
                                  </a>
                                </div>
                              ))}
                            </div>
                          </details>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-6 border-b border-gray-100 pb-5">
                <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#07076b] text-sm font-bold text-white">
                  1
                </div>
                <h3 className="text-xl font-bold text-[#07076b]">
                  Roles del tercero
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  Un tercero puede ser cliente, proveedor u otro al mismo
                  tiempo.
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <CheckboxField
                  label="Cliente"
                  checked={newThirdParty.is_customer}
                  onChange={(value) =>
                    updateNewThirdParty("is_customer", value)
                  }
                />
                <CheckboxField
                  label="Proveedor"
                  checked={newThirdParty.is_supplier}
                  onChange={(value) =>
                    updateNewThirdParty("is_supplier", value)
                  }
                />
                <CheckboxField
                  label="Otro"
                  checked={newThirdParty.is_other}
                  onChange={(value) => updateNewThirdParty("is_other", value)}
                />
              </div>
            </section>

            <section className="mt-8 rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-6 border-b border-gray-100 pb-5">
                <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#07076b] text-sm font-bold text-white">
                  2
                </div>
                <h3 className="text-xl font-bold text-[#07076b]">
                  Datos básicos
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <Field label="Tipo persona">
                  <select
                    value={newThirdParty.person_type}
                    onChange={(event) =>
                      updateNewThirdParty("person_type", event.target.value)
                    }
                    className={inputClassName}
                  >
                    <option value="Empresa">Empresa</option>
                    <option value="Persona">Persona</option>
                  </select>
                </Field>

                <Field label="Tipo identificación">
                  <select
                    value={newThirdParty.identification_type}
                    onChange={(event) =>
                      updateNewThirdParty(
                        "identification_type",
                        event.target.value,
                      )
                    }
                    className={inputClassName}
                  >
                    {identificationTypes.map((type) => (
                      <option key={type.id} value={type.code}>
                        {type.code} - {type.name}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Identificación *">
                  <input
                    value={newThirdParty.identification_number}
                    onChange={(event) =>
                      updateNewThirdParty(
                        "identification_number",
                        event.target.value,
                      )
                    }
                    className={inputClassName}
                    placeholder="Ej: 900123456"
                  />
                </Field>

                <Field label="DV">
                  <input
                    value={newThirdParty.verification_digit ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty(
                        "verification_digit",
                        event.target.value,
                      )
                    }
                    className={inputClassName}
                    placeholder="Ej: 1"
                  />
                </Field>

                {newThirdParty.person_type === "Persona" ? (
                  <>
                    <Field label="Nombres *">
                      <input
                        value={newThirdParty.first_name ?? ""}
                        onChange={(event) =>
                          updateNewThirdParty("first_name", event.target.value)
                        }
                        className={inputClassName}
                      />
                    </Field>

                    <Field label="Apellidos">
                      <input
                        value={newThirdParty.last_name ?? ""}
                        onChange={(event) =>
                          updateNewThirdParty("last_name", event.target.value)
                        }
                        className={inputClassName}
                      />
                    </Field>
                  </>
                ) : (
                  <Field label="Razón social *">
                    <input
                      value={newThirdParty.business_name ?? ""}
                      onChange={(event) =>
                        updateNewThirdParty("business_name", event.target.value)
                      }
                      className={inputClassName}
                      placeholder="Nombre legal de la empresa"
                    />
                  </Field>
                )}

                <Field label="Nombre comercial">
                  <input
                    value={newThirdParty.commercial_name ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("commercial_name", event.target.value)
                    }
                    className={inputClassName}
                  />
                </Field>
              </div>
            </section>

            <section className="mt-8 rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-6 border-b border-gray-100 pb-5">
                <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#07076b] text-sm font-bold text-white">
                  3
                </div>
                <h3 className="text-xl font-bold text-[#07076b]">
                  Ubicación y contacto
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <Field label="País">
                  <input
                    value={newThirdParty.country ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("country", event.target.value)
                    }
                    className={inputClassName}
                  />
                </Field>

                <Field label="Departamento">
                  <input
                    value={newThirdParty.department ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("department", event.target.value)
                    }
                    className={inputClassName}
                  />
                </Field>

                <Field label="Ciudad">
                  <input
                    value={newThirdParty.city ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("city", event.target.value)
                    }
                    className={inputClassName}
                  />
                </Field>

                <Field label="Dirección">
                  <input
                    value={newThirdParty.address ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("address", event.target.value)
                    }
                    className={inputClassName}
                  />
                </Field>

                <Field label="Indicativo">
                  <input
                    value={newThirdParty.phone_indicative ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty(
                        "phone_indicative",
                        event.target.value,
                      )
                    }
                    className={inputClassName}
                  />
                </Field>

                <Field label="Teléfono">
                  <input
                    value={newThirdParty.phone ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("phone", event.target.value)
                    }
                    className={inputClassName}
                  />
                </Field>

                <Field label="Correo principal">
                  <input
                    type="email"
                    value={newThirdParty.email ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("email", event.target.value)
                    }
                    className={inputClassName}
                  />
                </Field>
              </div>
            </section>

            <section className="mt-8 rounded-3xl border border-indigo-100 bg-indigo-50 p-6 shadow-sm">
              <div className="mb-6 border-b border-indigo-100 pb-5">
                <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#07076b] text-sm font-bold text-white">
                  4
                </div>
                <h3 className="text-xl font-bold text-[#07076b]">
                  Tributario y facturación electrónica
                </h3>
                <p className="mt-1 text-sm text-gray-600">
                  Información clave para facturación electrónica,
                  responsabilidades fiscales y datos tributarios.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <Field label="Correo facturación electrónica">
                  <input
                    type="email"
                    value={newThirdParty.electronic_invoice_email ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty(
                        "electronic_invoice_email",
                        event.target.value,
                      )
                    }
                    className={inputClassName}
                  />
                </Field>

                <Field label="Responsabilidades fiscales (verificar RUT)">
                  <div className="rounded-xl border border-gray-300 p-3 space-y-2">
                    {fiscalResponsibilities.map((responsibility) => {
                      const label = getFiscalResponsibilityLabel(responsibility);
                      const selected = (newThirdParty.fiscal_responsibility ?? "")
                        .split(" | ")
                        .map((item) => item.trim())
                        .filter(Boolean);
                      const checked = selected.includes(label);
                      return (
                        <label key={responsibility.id} className="flex items-center gap-2 text-sm text-gray-700">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(event) => {
                              const next = event.target.checked
                                ? responsibility.code === "R-99-PN"
                                  ? [label]
                                  : [...selected.filter((item) => !item.startsWith("R-99-PN")), label]
                                : selected.filter((item) => item !== label);
                              updateNewThirdParty("fiscal_responsibility", next.join(" | "));
                            }}
                          />
                          <span>{label}</span>
                        </label>
                      );
                    })}
                    <p className="text-xs text-gray-500">
                      Selecciona las responsabilidades que consten en el RUT.
                      R-99-PN es excluyente y no se asigna por defecto.
                    </p>
                  </div>
                </Field>

                <Field label="Régimen IVA">
                  <select
                    value={newThirdParty.iva_regime ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("iva_regime", event.target.value)
                    }
                    className={inputClassName}
                  >
                    <option value="">Seleccionar régimen</option>
                    {vatRegimes.map((regime) => (
                      <option key={regime.id} value={regime.name}>
                        {regime.name}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Actividad económica CIIU">
                  <input
                    value={newThirdParty.ciiu_activity ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("ciiu_activity", event.target.value)
                    }
                    className={inputClassName}
                  />
                </Field>

                <Field label="Código postal">
                  <input
                    value={newThirdParty.postal_code ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("postal_code", event.target.value)
                    }
                    className={inputClassName}
                  />
                </Field>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <CheckboxField
                  label="Responsable de IVA"
                  checked={newThirdParty.is_vat_responsible}
                  onChange={(value) =>
                    updateNewThirdParty("is_vat_responsible", value)
                  }
                />
                <CheckboxField
                  label="Gran contribuyente"
                  checked={newThirdParty.is_grand_taxpayer}
                  onChange={(value) =>
                    updateNewThirdParty("is_grand_taxpayer", value)
                  }
                />
                <CheckboxField
                  label="Autorretenedor"
                  checked={newThirdParty.is_self_withholder}
                  onChange={(value) =>
                    updateNewThirdParty("is_self_withholder", value)
                  }
                />
                <CheckboxField
                  label="Agente retenedor IVA"
                  checked={newThirdParty.is_vat_withholding_agent}
                  onChange={(value) =>
                    updateNewThirdParty("is_vat_withholding_agent", value)
                  }
                />
              </div>
            </section>

            <section className="mt-8 rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-6 border-b border-gray-100 pb-5">
                <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#07076b] text-sm font-bold text-white">
                  5
                </div>
                <h3 className="text-xl font-bold text-[#07076b]">
                  Comercial, compras y observaciones
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <Field label="Condición de pago">
                  <select
                    value={newThirdParty.payment_terms ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("payment_terms", event.target.value)
                    }
                    className={inputClassName}
                  >
                    <option value="">Seleccionar condición</option>
                    {paymentTerms.map((term) => (
                      <option key={term.id} value={term.name}>
                        {term.name}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Moneda">
                  <select
                    value={newThirdParty.currency ?? "COP"}
                    onChange={(event) =>
                      updateNewThirdParty("currency", event.target.value)
                    }
                    className={inputClassName}
                  >
                    <option value="">Seleccionar moneda</option>
                    {currencies.map((currency) => {
                      const label = getCurrencyLabel(currency);
                      return (
                        <option key={currency.id} value={currency.code}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </Field>

                <Field label="Cupo crédito">
                  <input
                    type="number"
                    min={0}
                    value={newThirdParty.credit_limit ?? 0}
                    onChange={(event) =>
                      updateNewThirdParty(
                        "credit_limit",
                        Number(event.target.value || 0),
                      )
                    }
                    className={inputClassName}
                  />
                </Field>

                <Field label="Lista de precios">
                  <input
                    value={newThirdParty.price_list ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("price_list", event.target.value)
                    }
                    className={inputClassName}
                  />
                </Field>

                <Field label="Vendedor">
                  <input
                    value={newThirdParty.seller ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("seller", event.target.value)
                    }
                    className={inputClassName}
                  />
                </Field>

                <Field label="Cobrador">
                  <input
                    value={newThirdParty.collector ?? ""}
                    onChange={(event) =>
                      updateNewThirdParty("collector", event.target.value)
                    }
                    className={inputClassName}
                  />
                </Field>

                <div className="md:col-span-2">
                  <Field label="Observaciones">
                    <textarea
                      rows={3}
                      value={newThirdParty.observations ?? ""}
                      onChange={(event) =>
                        updateNewThirdParty("observations", event.target.value)
                      }
                      className={inputClassName}
                    />
                  </Field>
                </div>

                <Field label="Estado">
                  <select
                    value={newThirdParty.status}
                    onChange={(event) =>
                      updateNewThirdParty("status", event.target.value)
                    }
                    className={inputClassName}
                  >
                    <option value="Activo">Activo</option>
                    <option value="Inactivo">Inactivo</option>
                  </select>
                </Field>

                <div className="md:col-span-2">
                  <div className="mt-3 rounded-2xl border border-gray-200 bg-gray-50 p-5">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <h4 className="text-base font-semibold text-[#07076b]">
                          Contactos del tercero
                        </h4>
                        <p className="mt-1 text-sm text-gray-500">
                          Agrega las personas de contacto para comunicación
                          comercial, compras, cartera o facturación.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={addContact}
                        className="rounded-xl border border-[#07076b]/20 bg-white px-4 py-2 text-sm font-semibold text-[#07076b] transition hover:bg-[#07076b]/5"
                      >
                        + Añadir nuevo contacto
                      </button>
                    </div>

                    {contacts.length === 0 && (
                      <div className="mt-4 rounded-xl bg-white p-4 text-sm text-gray-500">
                        Aún no has agregado contactos para este tercero.
                      </div>
                    )}

                    {contacts.length > 0 && (
                      <div className="mt-5 space-y-4">
                        {contacts.map((contact, index) => (
                          <div
                            key={index}
                            className="rounded-2xl border border-gray-200 bg-white p-4"
                          >
                            <div className="mb-4 flex items-center justify-between gap-3">
                              <h5 className="text-sm font-semibold text-gray-700">
                                Contacto {index + 1}
                              </h5>

                              <button
                                type="button"
                                onClick={() => removeContact(index)}
                                className="text-sm font-medium text-red-600 hover:underline"
                              >
                                Eliminar
                              </button>
                            </div>

                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                              <Field label="Nombre *">
                                <input
                                  value={contact.first_name}
                                  onChange={(event) =>
                                    updateContact(
                                      index,
                                      "first_name",
                                      event.target.value,
                                    )
                                  }
                                  className={inputClassName}
                                  placeholder="Nombre del contacto"
                                />
                              </Field>

                              <Field label="Apellido">
                                <input
                                  value={contact.last_name}
                                  onChange={(event) =>
                                    updateContact(
                                      index,
                                      "last_name",
                                      event.target.value,
                                    )
                                  }
                                  className={inputClassName}
                                  placeholder="Apellido del contacto"
                                />
                              </Field>

                              <Field label="Teléfono">
                                <div className="grid grid-cols-[90px_1fr] gap-3">
                                  <input
                                    value={contact.phone_indicative}
                                    onChange={(event) =>
                                      updateContact(
                                        index,
                                        "phone_indicative",
                                        event.target.value,
                                      )
                                    }
                                    className={inputClassName}
                                    placeholder="57"
                                  />

                                  <input
                                    value={contact.phone}
                                    onChange={(event) =>
                                      updateContact(
                                        index,
                                        "phone",
                                        event.target.value,
                                      )
                                    }
                                    className={inputClassName}
                                    placeholder="Número de teléfono"
                                  />
                                </div>
                              </Field>

                              <Field label="Correo">
                                <input
                                  type="email"
                                  value={contact.email}
                                  onChange={(event) =>
                                    updateContact(
                                      index,
                                      "email",
                                      event.target.value,
                                    )
                                  }
                                  className={inputClassName}
                                  placeholder="correo@empresa.com"
                                />
                              </Field>

                              <Field label="Cargo">
                                <input
                                  value={contact.position}
                                  onChange={(event) =>
                                    updateContact(
                                      index,
                                      "position",
                                      event.target.value,
                                    )
                                  }
                                  className={inputClassName}
                                  placeholder="Compras, Gerencia, Contabilidad..."
                                />
                              </Field>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            <section className="mt-8 rounded-3xl border border-indigo-100 bg-indigo-50 p-6 shadow-sm">
              <div className="mb-6 border-b border-indigo-100 pb-5">
                <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#07076b] text-sm font-bold text-white">
                  6
                </div>
                <h3 className="text-xl font-bold text-[#07076b]">
                  Integración SIIGO
                </h3>
                <p className="mt-1 text-sm text-gray-600">
                  Controla si este tercero debe sincronizarse con SIIGO y
                  consulta su estado de integración.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <Field label="Estado SIIGO">
                  <input
                    value={newThirdParty.siigo_sync_status ?? "Pendiente"}
                    readOnly
                    className={`${inputClassName} bg-white font-semibold text-[#07076b]`}
                  />
                </Field>

                <div className="flex items-end">
                  <CheckboxField
                    label="Sincronizar con SIIGO"
                    checked={newThirdParty.siigo_sync_enabled}
                    disabled
                    onChange={() => {}}
                  />
                </div>
              </div>
            </section>

            <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                onClick={closeModal}
                disabled={isSaving}
                className="rounded-xl border border-gray-300 px-5 py-3 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancelar
              </button>

              <button
                onClick={handleSaveThirdParty}
                disabled={isSaving}
                className="rounded-xl bg-[#07076b] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSaving
  ? "Guardando..."
  : isEditing
    ? "Actualizar tercero"
    : "Guardar tercero"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TercerosPage() {
  return (
    <Suspense fallback={<div className="text-sm text-gray-500">Cargando terceros...</div>}>
      <TercerosContent />
    </Suspense>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700">
        {label}
      </label>
      {children}
    </div>
  );
}

function CheckboxField({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex items-center gap-3 text-sm text-gray-700">
      <input
        type="checkbox"
        disabled={disabled}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 rounded border-gray-300 text-[#07076b] focus:ring-[#07076b]"
      />
      {label}
    </label>
  );
}

function AttachmentButton({ label, url }: { label: string; url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="rounded-lg bg-[#07076b]/10 px-3 py-2 text-xs font-medium text-[#07076b] transition hover:bg-[#07076b]/20"
    >
      {label}
    </a>
  );
}

function DetailMini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
        {label}
      </p>
      <p className="mt-1 text-sm font-medium text-gray-800">
        {value || "N/A"}
      </p>
    </div>
  );
}