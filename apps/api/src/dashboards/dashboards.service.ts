import { Injectable } from "@nestjs/common";
import {
  Actor, averageMonthlyExpenses, emergencyFundMonths, fireProgress, investmentRate, MonthTotals, ownersForView, savingsRate, ViewMode, toCents, fromCents,
} from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";
import { PolicyService } from "../common/policy.service";
import { NetWorthService } from "../networth/networth.service";
import { SettlementsService } from "../settlements/settlements.service";

const startOfMonth = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), 1);
const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

@Injectable()
export class DashboardsService {
  constructor(
    private prisma: PrismaService, private policy: PolicyService, private networth: NetWorthService, private settlements: SettlementsService,
  ) {}

  /** Totais por mês (receitas, despesas, investido) — a partir da vista materializada em produção. */
  async monthTotals(actor: Actor, owners: string[], months: number): Promise<MonthTotals[]> {
    const since = startOfMonth(); since.setMonth(since.getMonth() - (months - 1));
    const rows = await this.prisma.scoped(actor.householdId, (tx) =>
      tx.$queryRaw<{ month: Date; type: string; is_invest: boolean; total: string }[]>`
        SELECT date_trunc('month', t.date)::date AS month, t.type::text AS type,
               (t."transferToId" IS NOT NULL AND a.type = 'INVESTMENT') AS is_invest,
               SUM(t."amountBase")::text AS total
          FROM "Transaction" t LEFT JOIN "FinancialAccount" a ON a.id = t."transferToId"
         WHERE t."householdId" = ${actor.householdId}::uuid AND t."deletedAt" IS NULL
           AND t."ownerId" = ANY(${owners}::uuid[]) AND t.date >= ${since}
         GROUP BY 1, 2, 3 ORDER BY 1`,
    );
    const map = new Map<string, MonthTotals>();
    for (let i = 0; i < months; i++) {
      const d = new Date(since.getFullYear(), since.getMonth() + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      map.set(key, { month: key, income: 0, expenses: 0, invested: 0 });
    }
    for (const r of rows) {
      const key = `${r.month.getFullYear()}-${String(r.month.getMonth() + 1).padStart(2, "0")}`;
      const m = map.get(key); if (!m) continue;
      const c = toCents(r.total);
      if (r.type === "INCOME") m.income += c;
      else if (r.type === "EXPENSE") m.expenses += c;
      else if (r.is_invest) m.invested += c;
    }
    return [...map.values()];
  }

  async daily(actor: Actor, view: ViewMode) {
    const owners = ownersForView(view, actor.userId, await this.policy.partnerOf(actor));
    return this.prisma.scoped(actor.householdId, async (tx) => {
      const base = { householdId: actor.householdId, ownerId: { in: owners }, deletedAt: null, date: { gte: startOfDay() } };
      const [spent, earned, balance, alerts] = await Promise.all([
        tx.transaction.aggregate({ where: { ...base, type: "EXPENSE" }, _sum: { amountBase: true } }),
        tx.transaction.aggregate({ where: { ...base, type: "INCOME" }, _sum: { amountBase: true } }),
        tx.financialAccount.aggregate({ where: { householdId: actor.householdId, ownerId: { in: owners }, type: { in: ["BANK", "CASH"] }, deletedAt: null }, _sum: { currentBalance: true } }),
        tx.notification.findMany({ where: { userId: actor.userId, readAt: null }, orderBy: { createdAt: "desc" }, take: 5 }),
      ]);
      return { balance: Number(balance._sum.currentBalance ?? 0), spentToday: Number(spent._sum.amountBase ?? 0), earnedToday: Number(earned._sum.amountBase ?? 0), alerts };
    });
  }

  async monthly(actor: Actor, view: ViewMode, months = 12) {
    const owners = ownersForView(view, actor.userId, await this.policy.partnerOf(actor));
    const series = await this.monthTotals(actor, owners, months);
    const current = series[series.length - 1];
    const byCategory = await this.prisma.scoped(actor.householdId, (tx) =>
      tx.transaction.groupBy({
        by: ["categoryId"], where: { householdId: actor.householdId, ownerId: { in: owners }, type: "EXPENSE", deletedAt: null, date: { gte: startOfMonth() } },
        _sum: { amountBase: true }, orderBy: { _sum: { amountBase: "desc" } },
      }),
    );
    const eur = (m: MonthTotals) => ({ month: m.month, income: fromCents(m.income), expenses: fromCents(m.expenses), savings: fromCents(m.income - m.expenses), invested: fromCents(m.invested) });
    return { current: eur(current), series: series.map(eur), byCategory: byCategory.map((c) => ({ categoryId: c.categoryId, total: Number(c._sum.amountBase ?? 0) })) };
  }

  async kpis(actor: Actor, view: ViewMode) {
    const owners = ownersForView(view, actor.userId, await this.policy.partnerOf(actor));
    const series = await this.monthTotals(actor, owners, 12);
    const last = series.slice(-1)[0];
    const sum = series.reduce((a, m) => ({ income: a.income + m.income, expenses: a.expenses + m.expenses, invested: a.invested + m.invested }), { income: 0, expenses: 0, invested: 0 });
    const avgExp = averageMonthlyExpenses(series.filter((m) => m.expenses > 0));
    const nw = await this.networth.current(actor, view);
    const cfg = await this.prisma.scoped(actor.householdId, (tx) => tx.kpiDefinition.findMany({ where: { householdId: actor.householdId } }));
    const fireMultiplier = Number((cfg.find((k) => k.key === "fire_progress")?.config as any)?.multiplier ?? 25);
    const fire = fireProgress(toCents(nw.assets.investments + nw.assets.cash), avgExp * 12, fireMultiplier);
    const history = await this.networth.history(actor, view, 13);
    return {
      savingsRateMonth: savingsRate(last), savingsRate12m: savingsRate(sum),
      investmentRate12m: investmentRate(sum),
      avgMonthlyExpenses: fromCents(avgExp),
      emergencyFundMonths: emergencyFundMonths(toCents(nw.assets.cash), avgExp),
      netWorth: nw.netWorth, netWorthGrowth12mPct: history.growth12mPct,
      fire: { number: fromCents(fire.fireNumber), pct: fire.pct },
      invested12m: fromCents(sum.invested),
    };
  }

  async couple(actor: Actor) {
    const [monthly, nw, kpis, settlement] = await Promise.all([
      this.monthly(actor, "joint", 12), this.networth.current(actor, "joint"), this.kpis(actor, "joint"), this.settlements.balance(actor),
    ]);
    return { monthly, netWorth: nw, kpis, pendingSettlement: settlement };
  }
}
