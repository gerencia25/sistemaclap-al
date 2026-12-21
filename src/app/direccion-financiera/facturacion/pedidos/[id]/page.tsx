"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import PedidoCartera from "@/components/comercial/PedidoCartera";
import DocumentosFacturas from "@/components/financiera/DocumentosFacturas";
import { supabase } from "@/lib/supabase";
import { setDynamicBreadcrumbLabel } from "@/lib/dynamicBreadcrumb";
import { useEffect, useState } from "react";
import OperacionFacturacion from "@/components/financiera/OperacionFacturacion";
export default function FacturacionPedidoPage() {
  const params = useParams<{ id: string }>();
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
          `/api/direccion-financiera/facturacion/pedidos/${orderId}`,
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
            `/direccion-financiera/facturacion/pedidos/${orderId}`,
            number
          );
        }
      } catch (error) {
        console.error("Etiqueta de pedido en Financiera:", error);
      }
    }

    void loadOrderNumber();
    return () => { active = false; };
  }, [orderId]);

  return <div className="space-y-5"><Link href="/direccion-financiera/facturacion" className="text-sm font-medium text-[#07076b]">← Volver a facturación y cartera</Link><h1 className="text-2xl font-bold text-[#07076b]">Valores y recaudos del pedido</h1>{orderId && <><OperacionFacturacion orderId={orderId} onChanged={() => setRefreshKey((value) => value + 1)} /><DocumentosFacturas orderId={orderId} refreshKey={refreshKey} /><PedidoCartera key={refreshKey} orderId={orderId} financial /></>}</div>;
}
