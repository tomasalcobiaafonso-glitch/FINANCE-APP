import { PageHeader } from "@/components/nav";
import { Goals, type GoalCard } from "./goals";
import { api, getContext } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function Objetivos() {
  const [ctx, goals] = await Promise.all([getContext(), api<any[]>("/goals")]);
  const cards: GoalCard[] = goals.filter((g) => g.scope === "JOINT" || g.ownerId === ctx.me.me.id).map((g) => ({
    id: g.id, name: g.name, icon: g.icon ?? "🎯", color: g.color ?? "#0a7d32", scope: g.scope,
    target: Number(g.targetAmount), current: Number(g.currentAmount), targetDate: g.targetDate?.slice(0, 10) ?? null, achieved: !!g.achievedAt,
    requiredMonthly: g.progress.requiredMonthly, projectedDate: g.progress.projectedDate, onTrack: g.progress.onTrack,
    editable: g.ownerId === ctx.me.me.id || g.scope === "JOINT",
    last: (g.contributions as any[]).slice(0, 3).map((c) => ({ amount: Number(c.amount), date: c.date, who: ctx.names[c.userId] ?? "—" })),
  }));
  cards.sort((a, b) => Number(a.achieved) - Number(b.achieved) || b.current / b.target - a.current / a.target);
  return (
    <>
      <PageHeader title="Objetivos" subtitle="Para onde estamos a juntar" />
      <Goals goals={cards} />
    </>
  );
}
