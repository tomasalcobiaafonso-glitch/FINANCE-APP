import "server-only";
import { api, isDemo } from "./api";
import { demo } from "./demo";

export type View = "personal" | "partner" | "joint";
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const label = (m: string) => MONTHS[Number(m.slice(5, 7)) - 1] ?? m;

/** Agrega numa só chamada tudo o que o dashboard precisa (em paralelo). */
export async function getDashboard(view: View) {
  if (isDemo()) return demo;
  const [me, daily, monthly, kpis, nw, nwHist, couple, goals] = await Promise.all([
    api<any>("/me"), api<any>(`/dashboards/daily?view=${view}`), api<any>(`/dashboards/monthly?view=${view}`), api<any>(`/dashboards/kpis?view=${view}`),
    api<any>(`/net-worth?view=${view}`), api<any>(`/net-worth/history?view=${view}&months=12`), api<any>("/dashboards/couple"), api<any[]>("/goals"),
  ]);
  return {
    ...demo,
    me, daily, kpis,
    monthly: { ...monthly, series: monthly.series.map((m: any) => ({ ...m, month: label(m.month) })), byCategory: demo.monthly.byCategory },
    netWorth: { ...nw, history: nwHist.points.map((p: any) => ({ month: label(String(p.date).slice(0, 7)), netWorth: p.netWorth })) },
    settlement: couple.pendingSettlement,
    goals: goals.map((g) => ({ id: g.id, name: g.name, target: Number(g.targetAmount), current: Number(g.currentAmount), pct: g.progress.pct, remaining: g.progress.remaining, projected: g.progress.projectedDate ? new Date(g.progress.projectedDate).toLocaleDateString("pt-PT", { month: "short", year: "numeric" }) : "—" })),
  };
}

export async function getTransactions(view: View, q?: string) {
  if (isDemo()) return demo.transactions.filter((t) => !q || t.merchant.toLowerCase().includes(q.toLowerCase()));
  const r = await api<any>(`/transactions?view=${view}${q ? `&q=${encodeURIComponent(q)}` : ""}`, { revalidate: 0 });
  return r.items.map((t: any) => ({
    id: t.id, date: t.date, merchant: t.merchant?.name ?? t.description ?? "—", category: t.category?.name ?? "Sem categoria",
    amount: t.type === "INCOME" ? Number(t.amount) : -Number(t.amount), owner: t.ownerId, shared: t.isShared, doc: t.documents.length > 0, editable: t.editable,
  }));
}
