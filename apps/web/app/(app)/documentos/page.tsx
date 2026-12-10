import Link from "next/link";
import { Search, FileText, AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/data";
import { fmtDate, fmtEUR } from "@/lib/utils";

const TYPES: Record<string, string> = { RECEIPT: "Talão", INVOICE: "Fatura", CONTRACT: "Contrato", WARRANTY: "Garantia", BANK_STATEMENT: "Extrato", TAX: "Fiscal", OTHER: "Outro" };

export default async function Documentos({ searchParams }: { searchParams: Promise<{ q?: string; type?: string }> }) {
  const sp = await searchParams;
  const p = new URLSearchParams();
  if (sp.q) p.set("text", sp.q);
  if (sp.type) p.set("type", sp.type);
  const docs = await api<any[]>(`/documents?${p}`);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Arquivo digital</h1>
        <p className="text-sm text-ink-2">Faturas, talões, contratos e garantias. Pesquisa no texto extraído por OCR.</p>
      </div>
      <form className="flex flex-wrap gap-2">
        <label className="relative min-w-64 flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <input name="q" defaultValue={sp.q} placeholder="Comerciante, NIF, texto do documento…" aria-label="Pesquisar documentos" className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm outline-none focus:border-brand" />
        </label>
        <select name="type" defaultValue={sp.type ?? ""} aria-label="Tipo" className="h-10 rounded-xl border border-border bg-surface px-3 text-sm">
          <option value="">Todos os tipos</option>
          {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="h-10 rounded-xl bg-ink px-4 text-sm text-white">Filtrar</button>
      </form>
      <Card className="p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-ink-3">
            <tr><th className="px-5 py-3 font-medium">Documento</th><th className="font-medium">Tipo</th><th className="font-medium">Data</th><th className="font-medium">Movimento</th><th className="px-5 text-right font-medium">Total</th></tr>
          </thead>
          <tbody>
            {docs.length === 0 && <tr><td colSpan={5} className="px-5 py-10 text-center text-ink-3">Sem documentos. Fotografe uma fatura na app móvel.</td></tr>}
            {docs.map((d) => {
              const tx = d.transactions[0]?.transaction;
              return (
                <tr key={d.id} className="border-b border-border last:border-0">
                  <td className="px-5 py-3">
                    <a href={`/documentos/${d.id}/ver`} target="_blank" className="flex items-center gap-2 font-medium hover:text-brand">
                      <FileText className="size-4 text-ink-3" /> {d.merchantName ?? d.fileName}
                      {d.ocrStatus === "FAILED" && <span className="flex items-center gap-1 text-xs text-negative"><AlertTriangle className="size-3" /> OCR falhou</span>}
                    </a>
                    {d.merchantNif && <span className="ml-6 text-xs text-ink-3">NIF {d.merchantNif}{d.atcud ? ` · ATCUD ${d.atcud}` : ""}</span>}
                  </td>
                  <td><Badge>{TYPES[d.type] ?? d.type}</Badge></td>
                  <td className="text-ink-2">{d.docDate ? fmtDate(d.docDate) : "—"}</td>
                  <td>{tx ? <Link href={`/movimentos/${tx.id}`} className="text-brand">{tx.category?.name ?? "Ver"}</Link> : <span className="text-ink-3">—</span>}</td>
                  <td className="tabular px-5 text-right font-medium">{d.totalAmount ? fmtEUR(Number(d.totalAmount)) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
