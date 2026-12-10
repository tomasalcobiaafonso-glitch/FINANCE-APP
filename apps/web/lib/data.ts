import "server-only";
import { api } from "./api";
import { flattenCategories, type Cat } from "./categories";
export { api };

export type Scope = "joint" | "personal";

export interface TxRow {
  id: string; type: "EXPENSE" | "INCOME"; amount: number; date: string; merchantName: string | null; notes: string | null;
  categoryId: string | null; category: string; emoji: string; owner: string; mine: boolean; editable: boolean; hasDoc: boolean;
}

export async function getContext() {
  const [me, tree] = await Promise.all([api<any>("/me"), api<any[]>("/categories")]);
  const cats = flattenCategories(tree);
  const byId = Object.fromEntries(cats.map((c) => [c.id, c])) as Record<string, Cat>;
  const names: Record<string, string> = { [me.me.id]: me.me.name, ...(me.partner ? { [me.partner.id]: me.partner.name } : {}) };
  return { me, cats, byId, names };
}

const toRow = (t: any, ctx: Awaited<ReturnType<typeof getContext>>): TxRow => {
  const cat = t.categoryId ? ctx.byId[t.categoryId] : undefined;
  return {
    id: t.id, type: t.type, amount: Number(t.amount), date: t.date, merchantName: t.merchant?.name ?? t.description ?? null, notes: t.notes ?? null,
    categoryId: t.categoryId, category: cat?.name ?? t.category?.name ?? "Sem categoria", emoji: cat?.emoji ?? "📦",
    owner: ctx.names[t.ownerId] ?? "—", mine: t.ownerId === ctx.me.me.id, editable: t.editable, hasDoc: t.documents?.length > 0,
  };
};

export async function getTransactions(f: { scope?: Scope; q?: string; type?: string; month?: string; doc?: string; cat?: string; limit?: number }) {
  const ctx = await getContext();
  const p = new URLSearchParams({ view: f.scope === "personal" ? "personal" : "joint", limit: String(f.limit ?? 200) });
  if (f.q) p.set("q", f.q);
  if (f.type) p.set("type", f.type);
  if (f.doc) p.set("hasDocument", "true");
  if (f.cat) p.set("categoryId", f.cat);
  if (f.month) {
    const [y, m] = f.month.split("-").map(Number);
    p.set("from", `${f.month}-01`);
    p.set("to", new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10));
  }
  const r = await api<any>(`/transactions?${p}`);
  return { ctx, rows: (r.items as any[]).map((t) => toRow(t, ctx)) };
}

/** Orçamento conjunto do mês (se existir) com o estado por categoria. */
export async function getMonthBudget(year: number, month: number) {
  const budgets = await api<any[]>("/budgets");
  const monthly = budgets.filter((b) => b.period === "MONTHLY");
  const current = monthly.find((b) => b.year === year && b.month === month && b.scope === "JOINT") ?? monthly.find((b) => b.year === year && b.month === month);
  const previous = monthly.find((b) => (b.year < year || (b.year === year && b.month < month)) && b.id !== current?.id);
  const status = current ? await api<any>(`/budgets/${current.id}/status`) : null;
  return { budget: current ?? null, status, previous: previous ?? null };
}

export async function getHome() {
  const now = new Date();
  const [ctx, monthly, recent, budget, goals, unread] = await Promise.all([
    getContext(), api<any>("/dashboards/monthly?view=joint&months=2"), api<any>("/transactions?view=joint&limit=6"),
    getMonthBudget(now.getFullYear(), now.getMonth() + 1), api<any[]>("/goals"), api<any[]>("/notifications?unread=true"),
  ]);
  return {
    ctx,
    month: monthly.current as { income: number; expenses: number; savings: number },
    previous: (monthly.series.at(-2) ?? null) as { expenses: number } | null,
    byCategory: (monthly.byCategory as { categoryId: string; total: number }[]).map((c) => ({ ...c, cat: ctx.byId[c.categoryId] })),
    recent: (recent.items as any[]).map((t) => toRow(t, ctx)),
    budget,
    goals: goals.filter((g) => !g.achievedAt).sort((a, b) => b.progress.pct - a.progress.pct).slice(0, 3),
    unread,
  };
}
