import Link from "next/link";
import { Bell, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/nav";
import { TxList } from "@/components/tx-list";
import { AddButton } from "@/components/add-button";
import { getHome } from "@/lib/data";
import { cn, fmtEUR } from "@/lib/utils";

export const dynamic = "force-dynamic";

const LEVEL_TEXT = { ok: "Dentro do previsto", warning: "Atenção", danger: "Quase no limite", exceeded: "Orçamento ultrapassado" } as const;
const LEVEL_BAR = { ok: "bg-brand", warning: "bg-warning", danger: "bg-warning", exceeded: "bg-negative" } as const;

export default async function Home() {
  const h = await getHome();
  const now = new Date();
  const monthName = now.toLocaleDateString("pt-PT", { month: "long" });
  const totals = h.budget.status?.totals as { planned: number; actual: number; usedPct: number; level: keyof typeof LEVEL_TEXT } | undefined;
  const day = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const spent = h.month.expenses;
  const diffPrev = h.previous?.expenses ? spent - h.previous.expenses : null;
  const top = h.byCategory.filter((c) => c.total > 0).sort((a, b) => b.total - a.total).slice(0, 5);
  const maxCat = top[0]?.total ?? 1;

  return (
    <>
      <PageHeader title={`Olá, ${h.ctx.me.me.name.split(" ")[0]}`} subtitle={monthName.replace(/^./, (c) => c.toUpperCase())}>
        {h.unread.length > 0 && (
          <Link href="/definicoes#alertas" className="relative grid size-10 place-items-center rounded-full bg-surface" aria-label={`${h.unread.length} alertas por ler`}>
            <Bell className="size-5" />
            <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-negative px-1 text-[11px] font-semibold text-white">{h.unread.length}</span>
          </Link>
        )}
      </PageHeader>

      {/* Gasto do mês vs orçamento */}
      <Link href="/orcamentos" className="block rounded-3xl bg-surface p-5 transition active:scale-[0.99]" data-testid="month-card">
        <p className="text-sm text-ink-2">Gasto este mês (os dois)</p>
        <p className="tabular mt-1 text-4xl font-semibold tracking-tight">{fmtEUR(spent)}</p>
        {totals && totals.planned > 0 ? (
          <>
            <div className="relative mt-4 h-3 overflow-hidden rounded-full bg-surface-2">
              <div className={cn("h-full rounded-full transition-all", LEVEL_BAR[totals.level])} style={{ width: `${Math.min(100, totals.usedPct)}%` }} />
              {/* Marcador do dia do mês: onde "devíamos" estar */}
              <div className="absolute inset-y-0 w-0.5 bg-ink/40" style={{ left: `${(day / daysInMonth) * 100}%` }} title="Hoje" />
            </div>
            <div className="mt-2 flex justify-between text-sm">
              <span className={cn("font-medium", totals.level === "exceeded" ? "text-negative" : totals.level === "ok" ? "text-ink-2" : "text-warning")}>{LEVEL_TEXT[totals.level]}</span>
              <span className="tabular text-ink-2">
                {totals.planned - totals.actual >= 0 ? <>Faltam <b className="text-ink">{fmtEUR(totals.planned - totals.actual)}</b></> : <>Excedido em <b className="text-negative">{fmtEUR(totals.actual - totals.planned)}</b></>}
              </span>
            </div>
            <p className="mt-1 text-xs text-ink-3">Orçamento de {fmtEUR(totals.planned, true)} nas categorias planeadas · dia {day} de {daysInMonth}</p>
          </>
        ) : (
          <p className="mt-3 flex items-center gap-1 text-sm text-brand">Definir orçamento do mês <ChevronRight className="size-4" /></p>
        )}
        {diffPrev != null && (
          <p className="mt-3 text-xs text-ink-3">
            {diffPrev <= 0 ? "Menos" : "Mais"} {fmtEUR(Math.abs(diffPrev))} do que o mês passado inteiro{h.month.income > 0 && <> · Entrou {fmtEUR(h.month.income)}</>}
          </p>
        )}
      </Link>

      {/* Onde foi o dinheiro */}
      {top.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 px-1 text-sm font-medium text-ink-2">Onde foi o dinheiro</h2>
          <ul className="space-y-3 rounded-2xl bg-surface p-4">
            {top.map((c) => (
              <li key={c.categoryId}>
                <Link href={`/movimentos?mes=${now.toISOString().slice(0, 7)}&cat=${c.categoryId}`} className="flex items-center gap-3">
                  <span className="text-xl" aria-hidden>{c.cat?.emoji ?? "📦"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between text-sm"><span className="truncate">{c.cat?.name ?? "Outros"}</span><span className="tabular font-medium">{fmtEUR(c.total)}</span></span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-series-1" style={{ width: `${(c.total / maxCat) * 100}%` }} /></span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Objetivos */}
      {h.goals.length > 0 && (
        <section className="mt-6">
          <div className="mb-2 flex items-baseline justify-between px-1">
            <h2 className="text-sm font-medium text-ink-2">Objetivos</h2>
            <Link href="/objetivos" className="text-sm text-brand">Ver todos</Link>
          </div>
          <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-3 lg:px-0">
            {h.goals.map((g: any) => (
              <Link key={g.id} href={`/objetivos#${g.id}`} className="w-44 shrink-0 snap-start rounded-2xl bg-surface p-4 lg:w-auto">
                <span className="text-2xl" aria-hidden>{g.icon ?? "🎯"}</span>
                <p className="mt-1 truncate text-sm font-medium">{g.name}</p>
                <p className="tabular text-xs text-ink-3">{fmtEUR(Number(g.currentAmount), true)} de {fmtEUR(Number(g.targetAmount), true)}</p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full" style={{ width: `${Math.min(100, g.progress.pct)}%`, background: g.color ?? "var(--color-positive)" }} /></div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Últimos movimentos */}
      <section className="mt-6">
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h2 className="text-sm font-medium text-ink-2">Últimos movimentos</h2>
          <Link href="/movimentos" className="text-sm text-brand">Ver todos</Link>
        </div>
        <TxList rows={h.recent} empty={<>Ainda não há movimentos.<br /><AddButton className="mt-3">Registar o primeiro</AddButton></>} />
      </section>
    </>
  );
}
