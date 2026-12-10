import { Suspense } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, AlertTriangle, Scale, Camera } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { ViewSwitcher } from "@/components/view-switcher";
import { IncomeExpenseChart, NetWorthChart } from "@/components/charts";
import { getDashboard, View } from "@/lib/data";
import { fmtEUR, fmtPct } from "@/lib/utils";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ view?: View }> }) {
  const { view = "joint" } = await searchParams;
  const d = await getDashboard(view);
  const m = d.monthly.current;
  const levelLabel = { ok: "Dentro do plano", warning: "Atenção", danger: "Perto do limite", exceeded: "Excedido" } as const;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-ink-2">{new Date().toLocaleDateString("pt-PT", { month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase())}</p>
          <h1 className="text-2xl font-semibold tracking-tight">Olá, {d.me.me.name} 👋</h1>
        </div>
        <div className="flex items-center gap-3">
          <Suspense><ViewSwitcher partnerName={d.me.partner?.name ?? "Parceiro"} /></Suspense>
          <Link href="/movimentos/novo"><Button><Camera className="size-4" /> Novo movimento</Button></Link>
        </div>
      </header>

      {/* Hero: património + KPIs do mês */}
      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardTitle>Património líquido</CardTitle>
          <p className="tabular mt-1 text-3xl font-semibold tracking-tight">{fmtEUR(d.netWorth.netWorth, true)}</p>
          <p className="mt-1 flex items-center gap-1 text-sm text-positive">
            <ArrowUpRight className="size-4" /> {fmtPct(d.kpis.netWorthGrowth12mPct)} <span className="text-ink-3">em 12 meses</span>
          </p>
          <NetWorthChart data={d.netWorth.history} />
        </Card>
        <div className="grid grid-cols-2 gap-4 lg:col-span-2">
          <Stat title="Receitas do mês" value={fmtEUR(m.income)} icon={<ArrowUpRight className="size-4 text-positive" />} />
          <Stat title="Despesas do mês" value={fmtEUR(m.expenses)} icon={<ArrowDownRight className="size-4 text-ink-2" />} />
          <Stat title="Poupança" value={fmtEUR(m.savings)} hint={`Taxa ${fmtPct(d.kpis.savingsRateMonth)}`} />
          <Stat title="Investido" value={fmtEUR(m.invested)} hint={`Taxa 12m ${fmtPct(d.kpis.investmentRate12m)}`} />
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="font-medium">Receitas e despesas por mês</h2>
            <span className="text-xs text-ink-3">Últimos 12 meses · €</span>
          </div>
          <IncomeExpenseChart data={d.monthly.series} />
        </Card>

        <div className="space-y-4">
          <Card>
            <div className="flex items-center gap-2"><Scale className="size-4 text-brand" /><CardTitle>Acertos pendentes</CardTitle></div>
            <p className="mt-2 text-lg font-semibold" data-testid="settlement">{d.settlement.message[0]}</p>
            <p className="text-xs text-ink-3">{d.settlement.sharedCount} despesas partilhadas</p>
            <Link href="/acertos" className="mt-3 inline-block text-sm font-medium text-brand">Ver detalhe →</Link>
          </Card>
          <Card>
            <CardTitle>Alertas</CardTitle>
            <ul className="mt-2 space-y-2">
              {d.daily.alerts.length === 0 && <li className="text-sm text-ink-3">Sem alertas.</li>}
              {d.daily.alerts.map((a: any) => (
                <li key={a.id} className="flex gap-2 text-sm">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-label="Aviso" />
                  <span><span className="font-medium">{a.title}</span><br /><span className="text-ink-2">{a.body}</span></span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card>
          <h2 className="mb-4 font-medium">{(d as any).budgetName ?? "Orçamento do mês"}</h2>
          {d.budget.length === 0 && <p className="text-sm text-ink-3">Sem orçamento conjunto para este mês. <Link href="/orcamentos" className="text-brand">Criar</Link></p>}
          <ul className="space-y-4">
            {d.budget.map((b) => (
              <li key={b.category}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span>{b.category}</span>
                  <span className="tabular text-ink-2">{fmtEUR(b.actual, true)} / {fmtEUR(b.planned, true)}</span>
                </div>
                <Progress value={b.usedPct} level={b.level} />
                <p className={`mt-1 text-xs ${b.level === "exceeded" ? "text-negative" : b.level === "ok" ? "text-ink-3" : "text-warning"}`}>
                  {fmtPct(b.usedPct)} · {levelLabel[b.level]}
                </p>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="mb-4 font-medium">Objetivos</h2>
          <ul className="space-y-4">
            {d.goals.map((g) => (
              <li key={g.id}>
                <div className="mb-1.5 flex justify-between text-sm"><span>{g.name}</span><span className="tabular font-medium">{fmtPct(g.pct)}</span></div>
                <Progress value={g.pct} />
                <p className="mt-1 text-xs text-ink-3">Faltam {fmtEUR(g.remaining, true)} · previsto {g.projected}</p>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="mb-4 font-medium">Indicadores</h2>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 text-sm">
            <Kpi label="Poupança 12m" value={fmtPct(d.kpis.savingsRate12m)} />
            <Kpi label="Fundo emergência" value={d.kpis.emergencyFundMonths == null ? "—" : `${d.kpis.emergencyFundMonths.toLocaleString("pt-PT")} meses`} />
            <Kpi label="Gasto médio/mês" value={fmtEUR(d.kpis.avgMonthlyExpenses, true)} />
            <Kpi label="Progresso FIRE" value={fmtPct(d.kpis.fire.pct)} />
          </dl>
          <div className="mt-5"><Progress value={d.kpis.fire.pct} /><p className="mt-1 text-xs text-ink-3">Objetivo FIRE: {fmtEUR(d.kpis.fire.number, true)} (25× despesas anuais)</p></div>
        </Card>
      </section>
    </div>
  );
}

function Stat({ title, value, hint, icon }: { title: string; value: string; hint?: string; icon?: React.ReactNode }) {
  return (
    <Card className="flex flex-col justify-between">
      <div className="flex items-center justify-between"><CardTitle>{title}</CardTitle>{icon}</div>
      <p className="tabular mt-3 text-2xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-3">{hint}</p>}
    </Card>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (<div><dt className="text-ink-3">{label}</dt><dd className="tabular mt-0.5 text-lg font-semibold">{value}</dd></div>);
}
