import { Suspense } from "react";
import Link from "next/link";
import { Paperclip, Users, Lock, Search, Plus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ViewSwitcher } from "@/components/view-switcher";
import { getTransactions, TxFilters, View } from "@/lib/data";
import { fmtDate, fmtEUR, cn } from "@/lib/utils";

const CHIPS = [
  { k: "month", l: "Este mês", v: () => new Date().toISOString().slice(0, 7) },
  { k: "type", l: "Despesas", v: () => "EXPENSE" },
  { k: "type", l: "Receitas", v: () => "INCOME" },
  { k: "shared", l: "Partilhadas", v: () => "1" },
  { k: "doc", l: "Com fatura", v: () => "1" },
  { k: "min", l: "> 500 €", v: () => "500" },
] as const;

export default async function Movimentos({ searchParams }: { searchParams: Promise<Partial<TxFilters>> }) {
  const sp = await searchParams;
  const f: TxFilters = { view: (sp.view as View) ?? "joint", ...sp };
  const rows = await getTransactions(f);
  const href = (k: string, v?: string) => {
    const p = new URLSearchParams(Object.entries(f).filter(([, x]) => x) as [string, string][]);
    if (v === undefined || p.get(k) === v) p.delete(k);
    else p.set(k, v);
    return `/movimentos?${p}`;
  };
  const total = rows.reduce((s: number, t: any) => s + t.amount, 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Movimentos</h1>
        <div className="flex items-center gap-3">
          <Suspense><ViewSwitcher partnerName="Parceiro(a)" /></Suspense>
          <Link href="/movimentos/novo"><Button><Plus className="size-4" /> Novo</Button></Link>
        </div>
      </header>
      <form className="flex flex-wrap gap-2">
        {Object.entries(f).filter(([k, v]) => k !== "q" && v).map(([k, v]) => <input key={k} type="hidden" name={k} value={v as string} />)}
        <label className="relative min-w-64 flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <input name="q" defaultValue={f.q} placeholder="Pesquisar comerciante ou nota…" aria-label="Pesquisar" className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm outline-none focus:border-brand" />
        </label>
        {CHIPS.map((c) => {
          const v = c.v();
          const active = (f as any)[c.k] === v;
          return (
            <Link key={c.l} href={href(c.k, v)} className={cn("flex h-10 items-center rounded-xl border border-border px-3 text-sm", active ? "border-ink bg-ink text-white" : "bg-surface text-ink-2 hover:bg-surface-2")}>{c.l}</Link>
          );
        })}
      </form>
      <Card className="p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-ink-3">
            <tr><th className="px-5 py-3 font-medium">Data</th><th className="font-medium">Descrição</th><th className="font-medium">Categoria</th><th className="font-medium">Responsável</th><th className="px-5 text-right font-medium">Valor</th></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="px-5 py-10 text-center text-ink-3">Sem movimentos para estes filtros.</td></tr>}
            {rows.map((t: any) => (
              <tr key={t.id} className="border-b border-border last:border-0 hover:bg-surface-2/60">
                <td className="px-5 py-3 text-ink-2">{fmtDate(t.date)}</td>
                <td className="font-medium">
                  <Link href={`/movimentos/${t.id}`} className="flex items-center gap-2 hover:text-brand">
                    {t.merchant}
                    {t.shared && <Users className="size-3.5 text-ink-3" aria-label="Partilhada" />}
                    {t.doc && <Paperclip className="size-3.5 text-ink-3" aria-label="Com documento" />}
                    {!t.editable && <Lock className="size-3.5 text-ink-3" aria-label="Só leitura" />}
                  </Link>
                </td>
                <td><Badge>{t.category}</Badge></td>
                <td className="text-ink-2">{t.owner}</td>
                <td className={cn("tabular px-5 text-right font-medium", t.amount > 0 && "text-positive")}>{t.amount > 0 ? "+" : ""}{fmtEUR(t.amount)}</td>
              </tr>
            ))}
          </tbody>
          {rows.length > 0 && (
            <tfoot><tr><td colSpan={4} className="px-5 py-3 text-right text-ink-3">{rows.length} movimentos · saldo</td><td className="tabular px-5 text-right font-semibold">{fmtEUR(total)}</td></tr></tfoot>
          )}
        </table>
      </Card>
    </div>
  );
}
