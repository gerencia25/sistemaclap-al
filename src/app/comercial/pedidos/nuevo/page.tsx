"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type Customer = {
  id: string;
  business_name: string | null;
  commercial_name: string | null;
  first_name: string | null;
  last_name: string | null;
  identification_number: string;
};

type Product = {
  id: string;
  reference: string;
  name: string;
  unit: string;
  suggested_price: number;
  classification_code: string | null;
};

type Item = {
  key: number;
  productId: string;
  quantity: number;
  lengthPerUnitM: number | null;
  unitPrice: number;
  observations: string;
};

type MeasurementRule = {
  classification_code: string;
  production_unit: string;
  requires_length: boolean;
  billing_unit: string;
  price_basis: "UNIT" | "METER";
};

const inputClass =
  "w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm focus:border-[#07076b] focus:outline-none";

const money = (value: number) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 2,
  }).format(value);

function customerName(c: Customer) {
  return (
    c.business_name ||
    c.commercial_name ||
    [c.first_name, c.last_name].filter(Boolean).join(" ") ||
    c.identification_number
  );
}

export default function NuevoPedidoPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [measurementRules, setMeasurementRules] =
    useState<MeasurementRule[]>([]);
  const [rulesLoaded, setRulesLoaded] = useState(false);
  const [rulesError, setRulesError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [origin, setOrigin] = useState("OC_DIRECTA");
  const [customerId, setCustomerId] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [externalNumber, setExternalNumber] = useState("");
  const [receivedDate, setReceivedDate] = useState("");
  const [requestedDate, setRequestedDate] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [observations, setObservations] = useState("");
  const [documents, setDocuments] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [registering, setRegistering] = useState(false);
  const registeringRef = useRef(false);
  const [loadingDraft, setLoadingDraft] = useState(false);
  const [draftMessage, setDraftMessage] = useState("");
  const [draftError, setDraftError] = useState("");
  const draftIdRef = useRef<string | null>(null);
  const savingRef = useRef(false);

  const [items, setItems] = useState<Item[]>([
    {
      key: 1,
      productId: "",
      quantity: 1,
      lengthPerUnitM: null,
      unitPrice: 0,
      observations: "",
    },
  ]);

  useEffect(() => {
    async function load() {
      setLoading(true);

      const [customerResult, productResult] = await Promise.all([
        supabase
          .from("third_parties")
          .select(
            "id,business_name,commercial_name,first_name,last_name,identification_number"
          )
          .eq("is_customer", true)
          .eq("status", "Activo")
          .limit(1000),

        supabase
          .from("products")
          .select("id,reference,name,unit,suggested_price,classification_code")
          .eq("status", "Activo")
          .eq("can_be_sold", true)
          .order("name")
          .limit(2000),
      ]);

      if (customerResult.error || productResult.error) {
        setError(
          customerResult.error?.message ||
          productResult.error?.message ||
          "Error consultando maestros."
        );
      } else {
        setCustomers((customerResult.data || []) as Customer[]);
        setProducts((productResult.data || []) as Product[]);
      }

      setLoading(false);
    }

    load();
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadRules() {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;

        if (!token) {
          throw new Error("No hay sesión válida.");
        }

        const response = await fetch(
          "/api/comercial/pedidos/reglas-medicion",
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "No fue posible consultar las reglas."
          );
        }

        if (!cancelled) {
          setMeasurementRules(result.rules ?? []);
          setRulesLoaded(true);
          setRulesError("");
        }
      } catch (err) {
        if (!cancelled) {
          setRulesLoaded(false);
          setRulesError(
            err instanceof Error ? err.message : "Error consultando reglas."
          );
        }
      }
    }

    void loadRules();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredCustomers = useMemo(() => {
    const term = customerSearch.trim().toLowerCase();
    return customers.filter((c) =>
      `${customerName(c)} ${c.identification_number}`
        .toLowerCase()
        .includes(term)
    );
  }, [customers, customerSearch]);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const ruleMap = new Map(
    measurementRules.map((rule) => [
      rule.classification_code,
      rule,
    ])
  );

  function ruleForItem(item: Item) {
    const product = productMap.get(item.productId);
    return product?.classification_code
      ? ruleMap.get(product.classification_code)
      : undefined;
  }

  function usesMeterDetail(item: Item) {
    const product = productMap.get(item.productId);
    const unit = product?.unit?.trim().toUpperCase();

    return (
      unit === "M" ||
      unit === "MTR" ||
      ruleForItem(item)?.requires_length === true
    );
  }

  function totalMeters(item: Item) {
    return item.quantity * (item.lengthPerUnitM ?? 0);
  }

  // El precio de captura es por pieza terminada.
  function itemTotal(item: Item) {
    return item.quantity * item.unitPrice;
  }

  const subtotal = items.reduce(
    (sum, item) => sum + itemTotal(item),
    0
  );

  function updateItem(key: number, values: Partial<Item>) {
    setItems((current) =>
      current.map((item) =>
        item.key === key ? { ...item, ...values } : item
      )
    );
  }

  function selectProduct(key: number, productId: string) {
    const product = productMap.get(productId);
    updateItem(key, {
      productId,
      lengthPerUnitM: null,
      // No convertir automáticamente precios por metro a precios por pieza.
      unitPrice:
        product?.unit?.trim().toUpperCase() === "M" ||
        product?.unit?.trim().toUpperCase() === "MTR"
          ? 0
          : Number(product?.suggested_price ?? 0),
    });
  }

  function addItem() {
    setItems((current) => [
      ...current,
      {
        key: Math.max(0, ...current.map((item) => item.key)) + 1,
        productId: "",
        quantity: 1,
        lengthPerUnitM: null,
        unitPrice: 0,
        observations: "",
      },
    ]);
  }

  function removeItem(key: number) {
    setItems((current) =>
      current.length > 1
        ? current.filter((item) => item.key !== key)
        : current
    );
  }


  // =======================================================
  // AUTENTICACIÓN PARA LAS API PROTEGIDAS
  // =======================================================

  async function getAccessToken(): Promise<string> {
    const { data, error: sessionError } =
      await supabase.auth.getSession();

    const token = data.session?.access_token;

    if (sessionError || !token) {
      throw new Error(
        "Tu sesión no está disponible. Inicia sesión nuevamente."
      );
    }

    return token;
  }

  // =======================================================
  // RECUPERAR BORRADOR DESDE ?borrador=UUID
  // =======================================================

  useEffect(() => {
    const id = new URLSearchParams(
      window.location.search
    ).get("borrador");

    if (!id) return;

    let cancelled = false;

    async function loadDraft() {
      setLoadingDraft(true);
      setDraftError("");
      setDraftMessage("");

      try {
        const { data, error: sessionError } =
          await supabase.auth.getSession();

        const token = data.session?.access_token;

        if (sessionError || !token) {
          throw new Error("No hay una sesión válida.");
        }

        const response = await fetch(
          `/api/comercial/pedidos/borradores/${encodeURIComponent(id!)}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            cache: "no-store",
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "No se pudo abrir el borrador."
          );
        }

        if (cancelled) return;

        const p = result.draft?.payload;

        if (!p || typeof p !== "object" || Array.isArray(p)) {
          throw new Error("El borrador no contiene datos válidos.");
        }

        setOrigin(
          typeof p.origin === "string" ? p.origin : "OC_DIRECTA"
        );
        setCustomerId(
          typeof p.customerId === "string" ? p.customerId : ""
        );
        setCustomerSearch(
          typeof p.customerSearch === "string"
            ? p.customerSearch
            : ""
        );
        setExternalNumber(
          typeof p.externalNumber === "string"
            ? p.externalNumber
            : ""
        );
        setReceivedDate(
          typeof p.receivedDate === "string" ? p.receivedDate : ""
        );
        setRequestedDate(
          typeof p.requestedDate === "string"
            ? p.requestedDate
            : ""
        );
        setAddress(
          typeof p.address === "string" ? p.address : ""
        );
        setCity(typeof p.city === "string" ? p.city : "");
        setObservations(
          typeof p.observations === "string"
            ? p.observations
            : ""
        );

        if (Array.isArray(p.items) && p.items.length > 0) {
          setItems(
            p.items.map((item: Partial<Item>, index: number) => ({
              key: index + 1,
              productId:
                typeof item.productId === "string"
                  ? item.productId
                  : "",
              quantity:
                typeof item.quantity === "number" &&
                Number.isFinite(item.quantity)
                  ? item.quantity
                  : 1,
              lengthPerUnitM:
                typeof item.lengthPerUnitM === "number" &&
                Number.isFinite(item.lengthPerUnitM)
                  ? item.lengthPerUnitM
                  : null,
              unitPrice:
                typeof item.unitPrice === "number" &&
                Number.isFinite(item.unitPrice)
                  ? item.unitPrice
                  : 0,
              observations:
                typeof item.observations === "string"
                  ? item.observations
                  : "",
            }))
          );
        }

        draftIdRef.current = id;
        setDraftMessage("Borrador recuperado correctamente.");
      } catch (err) {
        if (!cancelled) {
          setDraftError(
            err instanceof Error
              ? err.message
              : "No se pudo recuperar el borrador."
          );
        }
      } finally {
        if (!cancelled) setLoadingDraft(false);
      }
    }

    void loadDraft();

    return () => {
      cancelled = true;
    };
  }, []);

  // =======================================================
  // GUARDAR O ACTUALIZAR BORRADOR
  // =======================================================

  async function saveDraft() {
    if (savingRef.current || loadingDraft) return;

    savingRef.current = true;
    setSaving(true);
    setDraftError("");
    setDraftMessage("");

    try {
      const token = await getAccessToken();

      const payload = {
        origin,
        customerId,
        customerSearch,
        externalNumber,
        receivedDate,
        requestedDate,
        address,
        city,
        observations,
        items,
      };

      const currentId = draftIdRef.current;
      const url = currentId
        ? `/api/comercial/pedidos/borradores/${currentId}`
        : "/api/comercial/pedidos/borradores";

      const response = await fetch(url, {
        method: currentId ? "PATCH" : "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ payload }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "No se pudo guardar el borrador."
        );
      }

      const savedId: string | undefined = result.draft?.id;

      if (!savedId) {
        throw new Error(
          "El servidor no confirmó el identificador del borrador."
        );
      }

      draftIdRef.current = savedId;

      window.history.replaceState(
        window.history.state,
        "",
        `/comercial/pedidos/nuevo?borrador=${encodeURIComponent(savedId)}`
      );

      // Regresar al listado únicamente cuando el servidor
      // haya confirmado que el borrador se guardó.
      router.push("/comercial/pedidos");
    } catch (err) {
      setDraftError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar el borrador."
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }


  // =======================================================
  // REGISTRO DEFINITIVO
  // =======================================================

  async function registerOrder() {
    if (
      registeringRef.current ||
      savingRef.current ||
      loadingDraft
    ) return;

    registeringRef.current = true;
    setRegistering(true);
    setDraftError("");
    setDraftMessage("");

    console.info("[CLAP-REGISTRO-DIAG-01]", {
      clienteEnEstado: Boolean(customerId),
      clienteReconocido: customers.some(
        (customer) => customer.id === customerId
      ),
      clientesCargados: customers.length,
      productos: items.length,
      pdfSeleccionados: documents.length,
    });

    try {
      const token = await getAccessToken();
      const existingId = draftIdRef.current;

      // 1. Recuperar un registro completado anteriormente.
      if (existingId) {
        const checkResponse = await fetch(
          `/api/comercial/pedidos/registrar?draftId=${encodeURIComponent(existingId)}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            cache: "no-store",
          }
        );

        const check = await checkResponse.json();

        if (!checkResponse.ok) {
          throw new Error(
            check.error || "No se pudo verificar el registro anterior."
          );
        }

        if (check.registered && check.order?.number) {
          router.push(
            `/comercial/pedidos?registrado=${encodeURIComponent(check.order.number)}`
          );
          return;
        }
      }

      // 2. Validar el cliente real, no el texto del selector.
      const selectedCustomer = customers.find(
        (customer) => customer.id === customerId
      );

      if (!selectedCustomer) {
        throw new Error(
          "Selecciona un cliente oficial. " +
          "El formulario no tiene un identificador válido de cliente."
        );
      }

      if (!externalNumber.trim()) {
        throw new Error("Ingresa el número de OC o cotización.");
      }

      if (!receivedDate) {
        throw new Error("Ingresa la fecha real de recepción.");
      }

      if (
        items.length === 0 ||
        items.some(
          (item) =>
            !item.productId ||
            !Number.isFinite(item.quantity) ||
            item.quantity <= 0 ||
            !Number.isFinite(item.unitPrice) ||
            item.unitPrice < 0
        )
      ) {
        throw new Error(
          "Verifica los códigos, cantidades y precios de los productos."
        );
      }

      if (!rulesLoaded) {
        throw new Error(
          rulesError || "Las reglas comerciales no están disponibles."
        );
      }

      const meterItems = items.filter(
        (item) => usesMeterDetail(item)
      );

      if (meterItems.some(
        (item) =>
          item.lengthPerUnitM === null ||
          !Number.isFinite(item.lengthPerUnitM) ||
          item.lengthPerUnitM <= 0
      )) {
        throw new Error(
          "Ingresa una longitud válida para cada producto facturado por metros."
        );
      }

      if (documents.length !== 1) {
        throw new Error(
          "Selecciona un único PDF principal para registrar el pedido."
        );
      }

      const file = documents[0];

      if (
        file.type !== "application/pdf" ||
        !file.name.toLowerCase().endsWith(".pdf") ||
        file.size === 0 ||
        file.size > 10 * 1024 * 1024
      ) {
        throw new Error(
          "El soporte debe ser un PDF válido de máximo 10 MB."
        );
      }

      const confirmed = window.confirm(
        "¿Deseas registrar este pedido definitivamente? " +
        "CLAP generará el consecutivo y lo dejará pendiente de revisión."
      );

      if (!confirmed) return;

      // 3. Guardar los últimos cambios del formulario.
      const payload = {
        origin,
        customerId: selectedCustomer.id,
        customerSearch,
        externalNumber,
        receivedDate,
        requestedDate,
        address,
        city,
        observations,
        items,
      };

      const saveResponse = await fetch(
        existingId
          ? `/api/comercial/pedidos/borradores/${existingId}`
          : "/api/comercial/pedidos/borradores",
        {
          method: existingId ? "PATCH" : "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ payload }),
        }
      );

      const saved = await saveResponse.json();

      if (!saveResponse.ok || !saved.draft?.id) {
        throw new Error(
          saved.error || "No se pudo guardar el borrador."
        );
      }

      const draftId: string = saved.draft.id;
      draftIdRef.current = draftId;

      window.history.replaceState(
        window.history.state,
        "",
        `/comercial/pedidos/nuevo?borrador=${encodeURIComponent(draftId)}`
      );

      // 4. Subir el PDF privado.
      const formData = new FormData();
      formData.append("draftId", draftId);
      formData.append("file", file);

      const uploadResponse = await fetch(
        "/api/comercial/pedidos/soportes",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        }
      );

      const uploaded = await uploadResponse.json();

      if (!uploadResponse.ok || !uploaded.support?.path) {
        throw new Error(
          uploaded.error || "No se pudo cargar el PDF."
        );
      }

      // 5. Registrar definitivamente mediante la API protegida.
      const response = await fetch(
        "/api/comercial/pedidos/registrar",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            draftId,
            supportPath: uploaded.support.path,
            supportName: uploaded.support.name,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.order?.number) {
        throw new Error(
          result.error || "No se pudo registrar el pedido."
        );
      }

      router.push(
        `/comercial/pedidos?registrado=${encodeURIComponent(result.order.number)}`
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Ocurrió un error al registrar el pedido.";

      console.error("[CLAP-REGISTRO-DIAG-01]", message);
      setDraftError(`[DIAG-01] ${message}`);
    } finally {
      registeringRef.current = false;
      setRegistering(false);
    }
  }

  return (
    <div className="space-y-7 pb-12">
      <div>
        <Link
          href="/comercial/pedidos"
          className="text-sm font-medium text-[#07076b]"
        >
          ← Volver a Toma de pedido
        </Link>

        <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-gray-400">
          Dirección Comercial · Pedidos
        </p>

        <h1 className="mt-2 text-3xl font-bold text-[#07076b]">
          Nuevo pedido
        </h1>

        <p className="mt-2 text-gray-600">
          Registra la información recibida del cliente.
        </p>
      </div>

      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
        Puedes guardar el pedido como borrador y continuar después.
        Los borradores no consumen consecutivos de pedidos.
        Los PDF todavía no se almacenan al guardar el borrador.
      </div>

      {loadingDraft && (
        <p className="text-sm text-gray-600">
          Recuperando borrador...
        </p>
      )}

      {draftMessage && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"
        >
          {draftMessage}
        </div>
      )}

      {draftError &&
        !(
          draftError === "Selecciona un cliente oficial." &&
          customers.some((customer) => customer.id === customerId)
        ) && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {draftError}
          </div>
        )}

      {loading && <p>Cargando maestros oficiales...</p>}

      {error && (
        <div className="rounded-xl bg-red-50 p-4 text-red-700">
          {error}
        </div>
      )}

      <section className="space-y-5 rounded-2xl border bg-white p-6">
        <h2 className="text-xl font-bold text-[#07076b]">
          1. Información comercial
        </h2>

        <div>
          <label className="mb-2 block text-sm font-medium">
            Origen del pedido
          </label>

          <select
            className={inputClass}
            value={origin}
            onChange={(e) => {
              setOrigin(e.target.value);
              setExternalNumber("");
            }}
          >
            <option value="OC_DIRECTA">
              Orden de compra directa
            </option>
            <option value="COTIZACION_ACEPTADA">
              Cotización aceptada
            </option>
          </select>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-medium">
              Buscar cliente
            </label>
            <input
              className={inputClass}
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Razón social o NIT"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Cliente oficial *
            </label>
            <select
              key={`clientes-${customers.length}-${customerId || "vacio"}`}
              className={inputClass}
              value={customerId}
              autoComplete="off"
              onChange={(e) => {
                setCustomerId(e.currentTarget.value);
                setDraftError("");
              }}
            >
              <option value="">
                Seleccionar cliente
              </option>
              {filteredCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {customerName(c)} · {c.identification_number}
                </option>
              ))}
            </select>

            <p className="mt-2 text-xs text-gray-500">
              {customerId && customers.some((c) => c.id === customerId)
                ? "Cliente oficial seleccionado correctamente."
                : "Pendiente de seleccionar un cliente."}
            </p>
          </div>
        </div>

        <Link
          href="/comercial/solicitud-terceros"
          className="inline-block text-sm font-semibold text-[#07076b] underline"
        >
          ¿El cliente no existe? Solicitar tercero
        </Link>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-medium">
              {origin === "OC_DIRECTA"
                ? "Número de OC del cliente"
                : "Número de cotización aceptada"}
            </label>
            <input
              className={inputClass}
              value={externalNumber}
              onChange={(e) => setExternalNumber(e.target.value)}
              placeholder={
                origin === "OC_DIRECTA"
                  ? "Ej. OCB0009195"
                  : "Ej. COT-260077"
              }
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Fecha real de recepción *
            </label>
            <input
              type="date"
              className={inputClass}
              value={receivedDate}
              onChange={(e) => setReceivedDate(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Fecha solicitada por el cliente
            </label>
            <input
              type="date"
              className={inputClass}
              value={requestedDate}
              onChange={(e) => setRequestedDate(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Ciudad de entrega
            </label>
            <input
              className={inputClass}
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">
            Dirección de entrega
          </label>
          <input
            className={inputClass}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>
      </section>

      <section className="space-y-5 rounded-2xl border bg-white p-6">
        <h2 className="text-xl font-bold text-[#07076b]">
          2. Productos solicitados
        </h2>

        {!rulesLoaded && (
          <p className="text-sm text-amber-700">
            {rulesError ||
              "Cargando reglas de comercialización..."}
          </p>
        )}

        {items.map((item, index) => {
          const product = productMap.get(item.productId);
          const measurementRule = ruleForItem(item);

          return (
            <div
              key={item.key}
              className="space-y-4 rounded-xl border border-gray-200 p-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">
                  Producto {index + 1}
                </h3>

                <button
                  type="button"
                  onClick={() => removeItem(item.key)}
                  disabled={items.length === 1}
                  className="text-sm text-red-600 disabled:opacity-30"
                >
                  Quitar
                </button>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Código oficial *
                </label>

                <select
                  className={inputClass}
                  value={item.productId}
                  onChange={(e) =>
                    selectProduct(item.key, e.target.value)
                  }
                >
                  <option value="">Seleccionar producto</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.reference} | {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-xs text-gray-500">
                {product
                  ? `Unidad: ${product.unit}`
                  : "Selecciona un código del maestro oficial."}
              </p>

              {usesMeterDetail(item) && (
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      Longitud por unidad (metros) *
                    </label>
                    <input
                      type="number"
                      min="0.000001"
                      step="any"
                      className={inputClass}
                      value={item.lengthPerUnitM ?? ""}
                      onChange={(e) =>
                        updateItem(item.key, {
                          lengthPerUnitM:
                            e.target.value === ""
                              ? null
                              : Number(e.target.value),
                        })
                      }
                    />
                  </div>

                  <div>
                    <p className="mb-2 text-sm font-medium">
                      Metros totales
                    </p>
                    <div className="rounded-xl bg-gray-50 px-4 py-3 text-sm font-semibold">
                      {item.lengthPerUnitM !== null &&
                      item.lengthPerUnitM > 0
                        ? `${totalMeters(item).toLocaleString("es-CO")} m`
                        : "Ingresa la longitud"}
                    </div>
                  </div>
                </div>
              )}

              {usesMeterDetail(item) && (
                <p className="text-xs text-gray-600">
                  Producción: {measurementRule?.production_unit ?? "UND"}
                  {" · "}Facturación: {measurementRule?.billing_unit ?? "M"}
                  {" · "}Precio ingresado: por pieza (UND)
                </p>
              )}

              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Cantidad
                  </label>
                  <input
                    type="number"
                    min="0.001"
                    step="any"
                    className={inputClass}
                    value={item.quantity}
                    onChange={(e) =>
                      updateItem(item.key, {
                        quantity: Number(e.target.value),
                      })
                    }
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    {usesMeterDetail(item)
                      ? "Precio por pieza (COP/UND)"
                      : "Precio por unidad"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className={inputClass}
                    value={item.unitPrice}
                    onChange={(e) =>
                      updateItem(item.key, {
                        unitPrice: Number(e.target.value),
                      })
                    }
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Subtotal
                  </label>
                  <div className="rounded-xl bg-gray-50 px-4 py-3 text-sm font-semibold">
                    {money(itemTotal(item))}
                  </div>
                </div>
              </div>

              {usesMeterDetail(item) &&
                item.lengthPerUnitM !== null &&
                item.lengthPerUnitM > 0 && (
                  <p className="text-xs text-gray-600">
                    Precio equivalente para facturación:{" "}
                    {money(item.unitPrice / item.lengthPerUnitM)}
                    {" por metro"}
                  </p>
                )}

              <textarea
                className={inputClass}
                rows={2}
                placeholder="Acabados, empaque, instrucciones especiales..."
                value={item.observations}
                onChange={(e) =>
                  updateItem(item.key, {
                    observations: e.target.value,
                  })
                }
              />
            </div>
          );
        })}

        <button
          type="button"
          onClick={addItem}
          className="rounded-xl border border-[#07076b] px-4 py-3 text-sm font-semibold text-[#07076b]"
        >
          + Agregar producto
        </button>

        <div>
          <Link
            href="/comercial/solicitud-codigo"
            className="text-sm font-semibold text-[#07076b] underline"
          >
            ¿Falta un producto? Solicitar código
          </Link>
        </div>

        <div className="border-t pt-4 text-right">
          <p className="text-sm text-gray-500">
            Subtotal antes de impuestos
          </p>
          <p className="text-2xl font-bold text-[#07076b]">
            {money(subtotal)}
          </p>
        </div>
      </section>

      <section className="space-y-5 rounded-2xl border bg-white p-6">
        <h2 className="text-xl font-bold text-[#07076b]">
          3. Documentos y observaciones
        </h2>

        <div>
          <label className="mb-2 block text-sm font-medium">
            Soportes del pedido
          </label>

          <input
            type="file"
            accept=".pdf"
            multiple
            className={inputClass}
            onChange={(e) =>
              setDocuments(Array.from(e.target.files || []))
            }
          />

          <p className="mt-2 text-xs text-gray-500">
            Los archivos se seleccionan localmente; todavía no se suben
            a Supabase.
          </p>

          {documents.map((file, index) => (
            <p key={index} className="mt-1 text-sm">
              {file.name}
            </p>
          ))}
        </div>

        <textarea
          className={inputClass}
          rows={4}
          value={observations}
          onChange={(e) => setObservations(e.target.value)}
          placeholder="Observaciones generales del pedido..."
        />
      </section>


      {draftError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <strong>No se pudo registrar el pedido:</strong>{" "}
          {draftError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href="/comercial/pedidos"
          className="rounded-xl border px-5 py-3 text-sm font-medium"
        >
          Cancelar
        </Link>

        <button
          type="button"
          onClick={() => void saveDraft()}
          disabled={saving || registering || loadingDraft}
          className="rounded-xl bg-[#07076b] px-6 py-3 text-sm font-semibold text-white disabled:opacity-40"
        >
          {saving ? "Guardando..." : "Guardar borrador"}
        </button>

<button
          type="button"
          onClick={() => void registerOrder()}
          disabled={saving || registering || loadingDraft}
          className="rounded-xl bg-green-700 px-6 py-3 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-40"
        >
          {registering ? "Registrando..." : "Registrar pedido"}
        </button>
      </div>
    </div>
  );
}
