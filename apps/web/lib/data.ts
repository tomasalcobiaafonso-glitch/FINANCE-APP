import "server-only";
import { api, isDemo } from "./api";
export { api };
import { demo } from "./demo";

export type View = "personal" | "partner" | "joint";
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const label = (m: string) => MONTHS[Number(m.slice(5, 7)) - 1] ?? m;

/** Agrega numa só chamada tudo o que o dashboard precisa (em paralelo). */
export async function getDashboard(view: View) {
  if (isDemo()) return demo;
  const [me, daily, monthly, kpis, nw, nwHist, couple, goals, budgets, categories] = await Promise.all([
    api<any>("/me"), api<any>(`/dashboards/daily?view=${view}`), api<any>(`/dashboards/monthly?view=${view}`), api<any>(`/dashboards/kpis?view=${view}`),
    api<any>(`/net-worth?view=${view}`), api<any>(`/net-worth/history?view=${view}&months=12`), api<any>("/dashboards/couple"), api<any[]>("/goals"),
    api<any[]>("/budgets"), api<any[]>("/categories"),
  ]);
  const now = new Date();
  const current = budgets.find((b) => b.period === "MONTHLY" && b.year === now.getFullYear() && b.month === now.getMonth() + 1 && b.scope === "JOINT");
  const budgetStatus = current ? await api<any>(`/budgets/${current.id}/status`) : null;
  const catNames = Object.fromEntries(categories.flatMap((c) => [c, ...c.children]).map((c: any) => [c.id, c.name]));
  return {
    ...demo,
    me, daily, kpis,
    monthly: {
      ...monthly,
      series: monthly.series.map((m: any) => ({ ...m, month: label(m.month) })),
      byCategory: monthly.byCategory.map((c: any) => ({ name: catNames[c.categoryId] ?? "Sem categoria", total: c.total })),
    },
    budget: (budgetStatus?.lines ?? []) as typeof demo.budget,
    budgetName: current?.name as string | undefined,
    netWorth: { ...nw, history: nwHist.points.map((p: any) => ({ month: label(String(p.date).slice(0, 7)), netWorth: p.netWorth })) },
    settlement: couple.pendingSettlement,
    goals: goals.map((g) => ({ id: g.id, name: g.name, target: Number(g.targetAmount), current: Number(g.currentAmount), pct: g.progress.pct, remaining: g.progress.remaining, projected: g.progress.projectedDate ? new Date(g.progress.projectedDate).toLocaleDateString("pt-PT", { month: "short", year: "numeric" }) : "—" })),
  };
}

export interface TxFilters { view: View; q?: string; type?: string; shared?: string; doc?: string; min?: string; month?: string }

export async function getTransactions(f: TxFilters) {
  if (isDemo()) return demo.transactions.filter((t) => !f.q || t.merchant.toLowerCase().includes(f.q.toLowerCase()));
  const p = new URLSearchParams({ view: f.view, limit: "200" });
  if (f.q) p.set("q", f.q);
  if (f.type) p.set("type", f.type);
  if (f.shared) p.set("shared", "true");
  if (f.doc) p.set("hasDocument", "true");
  if (f.min) p.set("minAmount", f.min);
  if (f.month) {
    const [y, m] = f.month.split("-").map(Number);
    p.set("from", new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10));
    p.set("to", new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10));
  }
  const [r, me] = await Promise.all([api<any>(`/transactions?${p}`), api<any>("/me")]);
  const names: Record<string, string> = { [me.me.id]: me.me.name, ...(me.partner ? { [me.partner.id]: me.partner.name } : {}) };
  return r.items.map((t: any) => ({
    id: t.id, date: t.date, merchant: t.merchant?.name ?? t.description ?? "—", category: t.category?.name ?? "Sem categoria",
    amount: t.type === "INCOME" ? Number(t.amount) : -Number(t.amount), owner: names[t.ownerId] ?? "—", shared: t.isShared, doc: t.documents.length > 0, editable: t.editable,
  }));
}
