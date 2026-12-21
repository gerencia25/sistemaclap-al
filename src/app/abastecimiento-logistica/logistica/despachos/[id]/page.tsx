"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import RegistroDespachoComercial from "@/components/logistica/RegistroDespachoComercial";
import CorreccionesDespacho from "@/components/logistica/CorreccionesDespacho";
import DocumentosDespacho from "@/components/logistica/DocumentosDespacho";
import RecepcionesDespacho from "@/components/logistica/RecepcionesDespacho";
import PedidoDespachos from "@/components/comercial/PedidoDespachos";
import { supabase } from "@/lib/supabase";
import { setDynamicBreadcrumbLabel } from "@/lib/dynamicBreadcrumb";

export default function LogisticaDetalleDespachoPage() {
  const params = useParams();
  const orderId = String(params.id ?? "");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!orderId) return;
    let active = true;

    async function loadOrderNumber() {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;

        const response = await fetch(
          `/api/comercial/pedidos/${orderId}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
          }
        );

        if (!response.ok) return;

        const result = await response.json();
        const number = result.order?.order_number;

        if (active && typeof number === "string" && number) {
          setDynamicBreadcrumbLabel(
            `/abastecimiento-logistica/logistica/despachos/${orderId}`,
            number
          );
        }
      } catch (error) {
        console.error("Etiqueta de pedido en Logística:", error);
      }
    }

    void loadOrderNumber();
    return () => { active = false; };
  }, [orderId]);


  return (
    <main className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-gray-400">
          Logística · Seguimiento de pedido
        </p>
        <h1 className="mt-2 text-2xl font-bold text-[#07076b]">
          Despachos del pedido
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          Consulta de saldos y despachos confirmados.
          El registro operativo se habilitará en esta misma página.
        </p>
      </header>

      {orderId && (
        <>
          <RegistroDespachoComercial
            orderId={orderId}
            onConfirmed={() => setRefreshKey((value) => value + 1)}
          />
          <CorreccionesDespacho
            key={`corrections-${refreshKey}`}
            orderId={orderId}
            onCorrected={() => setRefreshKey((value) => value + 1)}
          />
          <DocumentosDespacho
            key={`docs-${refreshKey}`}
            orderId={orderId}
            onUploaded={() => setRefreshKey((value) => value + 1)}
          />
          <RecepcionesDespacho
            key={`receipts-${refreshKey}`}
            orderId={orderId}
            onRecorded={() => setRefreshKey((value) => value + 1)}
          />
          <PedidoDespachos
            key={refreshKey}
            orderId={orderId}
          />
        </>
      )}
    </main>
  );
}
