"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Invoice = { id: string; invoice_number: string };
type Doc = { id: string; document_type: string; file_name: string; created_at: string };
export default function DocumentosFacturas({orderId, refreshKey}: {orderId: string; refreshKey: number}) {
  const [invoices,setInvoices]=useState<Invoice[]>([]);
  const [selected,setSelected]=useState("");
  const [documents,setDocuments]=useState<Doc[]>([]);
  const [file,setFile]=useState<File|null>(null);
  const [docType,setDocType]=useState<"FACTURA"|"REMISION">("FACTURA");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [canUpload,setCanUpload]=useState(false);
  const call=useCallback(async(path:string,init?:RequestInit) => {
    const {data}=await supabase.auth.getSession();
    if(!data.session?.access_token) throw new Error("Debes iniciar sesión.");
    const res=await fetch(path,{...init,cache:"no-store",headers:{...init?.headers,Authorization:`Bearer ${data.session.access_token}`}});
    const result=await res.json();
    if(!res.ok) throw new Error(result.error || "Error de documentos financieros.");
    return result;
  },[]);
  useEffect(()=>{let active=true; (async()=>{try{
    const [summary,permissions]=await Promise.all([
      call(`/api/direccion-financiera/facturacion/pedidos/${orderId}`),
      call("/api/direccion-financiera/facturacion/permisos"),
    ]);
    if(!active)return;
    setInvoices(summary.invoices ?? []);
    setCanUpload(Boolean(permissions.can_register_invoice));
    setSelected(current => summary.invoices.some((i:Invoice)=>i.id===current) ? current : (summary.invoices[0]?.id ?? ""));
  }catch(e){if(active)setError(e instanceof Error?e.message:"No se pudo consultar.");}})();return()=>{active=false};},[orderId,refreshKey,call]);
  useEffect(()=>{let active=true;if(!selected){setDocuments([]);return;}
    void call(`/api/direccion-financiera/facturacion/pedidos/${orderId}/facturas/${selected}/documentos`)
      .then(r=>{if(active)setDocuments(r.documents??[])}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Error consultando documentos.")});
    return()=>{active=false};
  },[selected,orderId,refreshKey,call]);
  async function upload(){if(!file||!selected||busy)return;setBusy(true);setError("");setMessage("");try{
    const form=new FormData();form.append("file",file);form.append("document_type",docType);
    await call(`/api/direccion-financiera/facturacion/pedidos/${orderId}/facturas/${selected}/documentos`,{method:"POST",body:form});
    const r=await call(`/api/direccion-financiera/facturacion/pedidos/${orderId}/facturas/${selected}/documentos`);
    setDocuments(r.documents??[]);setFile(null);setMessage("PDF adjuntado correctamente.");
  }catch(e){setError(e instanceof Error?e.message:"Error subiendo el documento.")}finally{setBusy(false)}}
  async function download(doc:Doc){setError("");try{
    const {data}=await supabase.auth.getSession();const token=data.session?.access_token;
    if(!token)throw new Error("Debes iniciar sesión.");
    const res=await fetch(`/api/direccion-financiera/facturacion/pedidos/${orderId}/facturas/${selected}/documentos/${doc.id}`,{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});
    if(!res.ok){const r=await res.json();throw new Error(r.error||"Descarga fallida.")}
    const url=URL.createObjectURL(await res.blob());const a=document.createElement("a");a.href=url;a.download=doc.file_name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setError(e instanceof Error?e.message:"Error descargando PDF.")}}
  if(!invoices.length)return null;
  return <section className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
    <div><h2 className="font-bold text-[#07076b]">Documentos de facturas y remisiones</h2><p className="text-xs text-gray-500">Carga de PDF a facturas existentes, sin crear facturas duplicadas.</p></div>
    <label className="block text-sm">Factura
      <select value={selected} onChange={e=>setSelected(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10">
        {invoices.map(i=><option key={i.id} value={i.id}>{i.invoice_number}</option>)}
      </select>
    </label>
    {canUpload&&<div className="grid gap-3 md:grid-cols-3">
      <label className="block text-sm">Tipo de documento
        <select value={docType} onChange={e=>setDocType(e.target.value as "FACTURA"|"REMISION")} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"><option value="FACTURA">Factura PDF</option><option value="REMISION">Remisión PDF</option></select>
      </label>
      <label className="block text-sm md:col-span-2">Archivo PDF
        <input type="file" accept=".pdf,application/pdf" onChange={e=>setFile(e.target.files?.[0]??null)} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200 focus:border-[#07076b]/40 focus:ring-2 focus:ring-[#07076b]/10"/>
      </label>
      <button type="button" disabled={!file||busy} onClick={()=>void upload()} className="w-fit rounded-lg bg-[#07076b] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?"Subiendo...":"Adjuntar PDF"}</button>
    </div>}
    {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    {message&&<p role="status" className="text-sm text-emerald-700">{message}</p>}
    {documents.length===0?<p className="text-sm text-gray-500">Esta factura todavía no tiene PDF asociados.</p>:
      <div className="overflow-hidden rounded-xl bg-slate-50/60">{documents.map(doc=><div key={doc.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 text-sm transition-colors last:border-b-0 hover:bg-white"><span>{doc.document_type} · {doc.file_name}</span><button type="button" onClick={()=>void download(doc)} className="rounded-lg border border-[#07076b] px-3 py-1 text-xs font-semibold text-[#07076b]">Descargar</button></div>)}</div>}
  </section>;
}
