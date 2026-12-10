import { PageHeader } from "@/components/nav";
import { DocGrid, type Doc } from "./doc-grid";
import { api, getContext } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function Faturas({ searchParams }: { searchParams: Promise<{ q?: string; tipo?: string }> }) {
  const sp = await searchParams;
  const p = new URLSearchParams();
  if (sp.q) p.set("text", sp.q);
  if (sp.tipo) p.set("type", sp.tipo);
  const [ctx, docs] = await Promise.all([getContext(), api<any[]>(`/documents?${p}`)]);
  const list: Doc[] = docs.map((d) => ({
    id: d.id, type: d.type, fileName: d.fileName, mimeType: d.mimeType, sizeBytes: d.sizeBytes,
    merchantName: d.merchantName, docDate: d.docDate?.slice(0, 10) ?? null, createdAt: d.createdAt, totalAmount: d.totalAmount == null ? null : Number(d.totalAmount),
    note: d.searchText && d.merchantName ? d.searchText.replace(`${d.merchantName} · `, "").replace(d.merchantName, "") || null : d.searchText ?? null,
    owner: ctx.names[d.ownerId] ?? "—", mine: d.ownerId === ctx.me.me.id,
    tx: (d.transactions as any[]).map((l) => ({ id: l.transaction.id, amount: Number(l.transaction.amount), category: l.transaction.category?.name ?? null })),
  }));
  return (
    <>
      <PageHeader title="Faturas" subtitle="Cópia digital das faturas e talões" />
      <DocGrid docs={list} q={sp.q ?? ""} tipo={sp.tipo ?? ""} />
    </>
  );
}
