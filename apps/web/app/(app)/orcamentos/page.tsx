import { Copy, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ActionForm, inputCls, labelCls } from "@/components/action-form";
import { createBudgetAction, copyBudgetAction, deleteBudgetAction } from "@/lib/actions";
import { api } from "@/lib/data";
import { fmtEUR, cn } from "@/lib/utils";

const LEVEL: Record<string, { cls: string; label: string }> = {
  ok: { cls: "bg-positive", label: "Dentro do previsto" },
  warning: { cls: "bg-amber-500", label: "Atenção" },
  danger: { cls: "bg-orange-600", label: "Quase no limite" },
  exceeded: { cls: "bg-negative", label: "Ultrapassado" },
};

export default async function Orcamentos() {
  const [budgets, categories] = await Promise.all([api<any[]>("/budgets"), api<any[]>("/categories")]);
  const monthly = budgets.filter((b) => b.period === "MONTHLY").sort((a, b) => b.year - a.year || b.month - a.month);
  const statuses = await Promise.all(monthly.slice(0, 6).map((b) => api<any>(`/budgets/${b.id}/status`)));
  const expenseCats = categories.filter((c) => c.kind === "EXPENSE");
  const now = new Date().toISOString().slice(0, 7);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Orçamentos</h1>
      {statuses.length === 0 && <p className="text-sm text-ink-3">Ainda não há orçamentos. Crie o primeiro abaixo.</p>}
      {statuses.map((s, i) => (
        <Card key={s.budget.id} data-testid="budget">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-medium">{s.budget.name}</h2>
              <p className="text-sm text-ink-2">{monthly[i].scope === "JOINT" ? "Conjunto" : "Pessoal"} · {fmtEUR(s.totals.actual)} de {fmtEUR(s.totals.planned)} ({s.totals.usedPct}%)</p>
            </div>
            <div className="flex gap-2">
              <form action={copyBudgetAction}><input type="hidden" name="id" value={s.budget.id} /><Button variant="ghost" size="sm"><Copy className="size-4" /> Copiar p/ mês seguinte</Button></form>
              <form action={deleteBudgetAction}><input type="hidden" name="id" value={s.budget.id} /><Button variant="ghost" size="sm" aria-label="Apagar orçamento"><Trash2 className="size-4" /></Button></form>
            </div>
          </div>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-ink-3"><tr><th className="pb-2 font-medium">Categoria</th><th className="font-medium">Progresso</th><th className="text-right font-medium">Gasto</th><th className="text-right font-medium">Planeado</th><th className="text-right font-medium">Desvio</th></tr></thead>
            <tbody>
              {s.lines.map((l: any) => {
                const lv = LEVEL[l.level] ?? LEVEL.ok;
                return (
                  <tr key={l.categoryId} className="border-t border-border">
                    <td className="py-2.5 font-medium">{l.category}</td>
                    <td className="w-2/5 pr-6">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-surface-2" role="meter" aria-valuenow={l.usedPct} aria-valuemin={0} aria-valuemax={100} aria-label={`${l.category}: ${l.usedPct}%`}>
                          <div className={cn("h-2 rounded-full", lv.cls)} style={{ width: `${Math.min(100, l.usedPct)}%` }} />
                        </div>
                        <span className="tabular w-12 text-right text-xs text-ink-2">{l.usedPct}%</span>
                      </div>
                      <span className="sr-only">{lv.label}</span>
                    </td>
                    <td className="tabular text-right">{fmtEUR(l.actual)}</td>
                    <td className="tabular text-right text-ink-2">{fmtEUR(l.planned)}</td>
                    <td className={cn("tabular text-right", l.deviation > 0 ? "text-negative" : "text-ink-2")}>{l.deviation > 0 ? "+" : ""}{fmtEUR(l.deviation)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ))}
      <Card>
        <h2 className="mb-4 font-medium">Novo orçamento mensal</h2>
        <ActionForm action={createBudgetAction} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <label className={labelCls}>Nome<input name="name" required placeholder="Casa — janeiro" className={inputCls} /></label>
            <label className={labelCls}>Mês<input name="month" type="month" required defaultValue={now} className={inputCls} /></label>
            <label className={labelCls}>Âmbito<select name="scope" className={inputCls}><option value="JOINT">Conjunto</option><option value="PERSONAL">Pessoal</option></select></label>
          </div>
          <p className="text-sm text-ink-2">Valor planeado por categoria (deixe em branco as que não quer orçamentar). Alertas aos 80%, 90% e 100%.</p>
          <div className="grid gap-x-6 gap-y-2 md:grid-cols-2">
            {expenseCats.map((c) => (
              <label key={c.id} className="flex items-center justify-between gap-3 text-sm">
                <input type="hidden" name="categoryId" value={c.id} />
                <span>{c.name}</span>
                <input name="planned" inputMode="decimal" placeholder="0" aria-label={`Planeado ${c.name}`} className={`${inputCls} w-28 text-right`} />
              </label>
            ))}
          </div>
          <Button>Criar orçamento</Button>
        </ActionForm>
      </Card>
    </div>
  );
}
