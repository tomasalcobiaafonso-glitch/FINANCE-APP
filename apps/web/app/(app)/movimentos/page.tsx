import { Suspense } from "react";
import { Paperclip, Users, Lock, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ViewSwitcher } from "@/components/view-switcher";
import { getTransactions, View } from "@/lib/data";
import { fmtDate, fmtEUR, cn } from "@/lib/utils";

export default async function Movimentos({ searchParams }: { searchParams: Promise<{ view?: View; q?: string }> }) {
  const { view = "joint", q } = await searchParams;
  const rows = await getTransactions(view, q);
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Movimentos</h1>
        <Suspense><ViewSwitcher partnerName="Parceira" /></Suspense>
      </header>
      <form className="flex flex-wrap gap-2">
        <input type="hidden" name="view" value={view} />
        <label className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <input name="q" defaultValue={q} placeholder="Pesquisar comerciante, nota, valor…" className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm outline-none focus:border-brand" />
        </label>
        {["Este mês", "Despesas", "Partilhadas", "Com fatura", "> 500 €"].map((f) => (
          <button key={f} type="button" className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-ink-2 hover:bg-surface-2">{f}</button>
        ))}
      </form>
      <Card className="p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-ink-3">
            <tr><th className="px-5 py-3 font-medium">Data</th><th className="font-medium">Descrição</th><th className="font-medium">Categoria</th><th className="font-medium">Responsável</th><th className="px-5 text-right font-medium">Valor</th></tr>
          </thead>
          <tbody>
            {rows.map((t: any) => (
              <tr key={t.id} className="group border-b border-border last:border-0 hover:bg-surface-2/60">
                <td className="px-5 py-3 text-ink-2">{fmtDate(t.date)}</td>
                <td className="font-medium">
                  <span className="flex items-center gap-2">
                    {t.merchant}
                    {t.shared && <Users className="size-3.5 text-ink-3" aria-label="Partilhada" />}
                    {t.doc && <Paperclip className="size-3.5 text-ink-3" aria-label="Com documento" />}
                    {!t.editable && <Lock className="size-3.5 text-ink-3" aria-label="Só leitura" />}
                  </span>
                </td>
                <td><Badge>{t.category}</Badge></td>
                <td className="text-ink-2">{t.owner}</td>
                <td className={cn("tabular px-5 text-right font-medium", t.amount > 0 && "text-positive")}>{t.amount > 0 ? "+" : ""}{fmtEUR(t.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
