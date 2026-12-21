"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type FinancialDocument = {
  id: string;
  invoice_id: string;
  invoice_number: string;
  document_type: "FACTURA" | "REMISION";
  file_name: string;
  created_at: string;
};

export default function PedidoDocumentosFinancieros({ orderId }: { orderId: string }) {
  const [documents, setDocuments] = useState<FinancialDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState<string | null>(null);

  const getToken = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("Debes iniciar sesión.");
    return token;
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const token = await getToken();
        const response = await fetch(`/api/comercial/pedidos/${orderId}/documentos-financieros`, {
          headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "No fue posible consultar los PDF.");
        if (active) setDocuments(result.documents ?? []);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Error consultando documentos.");
      } finally {
        if (active) setLoading(false);
      }
    }
    if (orderId) void load();
    return () => { active = false; };
  }, [orderId, getToken]);

  async function download(doc: FinancialDocument) {
    if (downloading) return;
    setError("");
    setDownloading(doc.id);
    try {
      const token = await getToken();
      const response = await fetch(
        `/api/comercial/pedidos/${orderId}/documentos-financieros/${doc.id}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
      );
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || "No fue posible descargar el PDF.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = doc.file_name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Error descargando PDF.");
    } finally {
      setDownloading(null);
    }
  }

  return (
    <section className="mt-5 rounded-xl bg-slate-50/60 p-4">
      <div className="mb-2">
        <h3 className="font-semibold text-[#07076b]">Facturas y remisiones adjuntas</h3>
        <p className="text-xs text-gray-500">Documentos cargados por Dirección Financiera · Solo consulta y descarga</p>
      </div>
      {loading && <p className="text-sm text-gray-500">Consultando documentos...</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!loading && !error && documents.length === 0 && (
        <p className="text-sm text-gray-500">Aún no hay PDF de facturas o remisiones adjuntos.</p>
      )}
      {!loading && documents.map((doc) => (
        <div key={doc.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-1 py-3 text-sm transition-colors last:border-b-0 hover:bg-white/70">
          <div>
            <p className="font-medium">{doc.document_type === "FACTURA" ? "Factura" : "Remisión"} · {doc.invoice_number}</p>
            <p className="text-xs text-gray-500">{doc.file_name}</p>
          </div>
          <button type="button" disabled={downloading !== null}
            onClick={() => void download(doc)}
            className="rounded-lg border border-[#07076b] px-3 py-1.5 text-xs font-semibold text-[#07076b] disabled:opacity-50">
            {downloading === doc.id ? "Descargando..." : "Descargar PDF"}
          </button>
        </div>
      ))}
    </section>
  );
}
