import { PageHeader } from "@/components/nav";
import { BudgetView } from "./budget-view";
import { getContext, getMonthBudget } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function Orcamentos({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sp = await searchParams;
  const mes = /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes! : new Date().toISOString().slice(0, 7);
  const [y, m] = mes.split("-").map(Number);
  const [ctx, b] = await Promise.all([getContext(), getMonthBudget(y, m)]);
  const lines = ((b.status?.lines ?? []) as any[]).map((l) => ({
    categoryId: l.categoryId as string, planned: l.planned as number, actual: l.actual as number, usedPct: l.usedPct as number, level: l.level as "ok" | "warning" | "danger" | "exceeded",
    name: ctx.byId[l.categoryId]?.name ?? l.category, emoji: ctx.byId[l.categoryId]?.emoji ?? "📦",
  }));
  return (
    <>
      <PageHeader title="Orçamentos" subtitle="Quanto queremos gastar por mês" />
      <BudgetView
        key={mes} mes={mes} budgetId={b.budget?.id ?? null} lines={lines} totals={b.status?.totals ?? null}
        previous={b.previous ? { id: b.previous.id, label: new Date(b.previous.year, b.previous.month - 1, 15).toLocaleDateString("pt-PT", { month: "long" }) } : null}
        categories={ctx.cats.filter((c) => c.kind === "EXPENSE")}
      />
    </>
  );
}
