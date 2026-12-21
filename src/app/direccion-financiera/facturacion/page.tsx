"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
type Order = { id: string; order_number: string; entry_date: string | null; total: number | null; customer_order_number: string | null };
export default function FacturacionPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => { let active = true; async function load() {
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session?.access_token) throw new Error("Debes iniciar sesión.");
      const response = await fetch("/api/direccion-financiera/facturacion/pedidos", { cache: "no-store", headers: { Authorization: `Bearer ${data.session.access_token}` } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "No fue posible consultar pedidos.");
      if (active) setOrders(result.orders ?? []);
    } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Error de consulta."); }
    finally { if (active) setLoading(false); }
  } void load(); return () => { active = false; }; }, []);
  const filtered = useMemo(() => orders.filter(o => [o.order_number, o.customer_order_number].some(v => (v ?? "").toLowerCase().includes(filter.toLowerCase()))), [orders, filter]);
  return <div className="space-y-6"><div><h1 className="text-3xl font-bold text-[#07076b]">Facturación y cartera</h1><p className="mt-2 text-sm text-gray-500">Consulta financiera de los pedidos comerciales. Registro de facturas y pagos pendiente de habilitar por permisos.</p></div>
    <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Buscar pedido u orden de compra" className="w-full rounded-lg border bg-white p-3" aria-label="Buscar pedidos" />
    {loading && <p className="text-gray-500">Cargando pedidos...</p>}{error && <p role="alert" className="text-red-700">{error}</p>}
    <div className="grid gap-3 md:grid-cols-2">{filtered.map(order => <Link key={order.id} href={`/direccion-financiera/facturacion/pedidos/${order.id}`} className="rounded-xl border bg-white p-4 hover:border-[#07076b]"><strong className="text-[#07076b]">{order.order_number}</strong><p className="mt-1 text-sm text-gray-500">OC: {order.customer_order_number || "—"} · Fecha: {order.entry_date || "—"}</p><p className="mt-2 font-semibold">{new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP" }).format(Number(order.total ?? 0))}</p></Link>)}</div>
    {!loading && !error && filtered.length === 0 && <p className="text-sm text-gray-500">No se encontraron pedidos.</p>}
  </div>;
}
