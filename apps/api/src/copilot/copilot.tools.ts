import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Actor, goalProgress, monthWithHighestSavings, normalizeMerchant, ownersForView, toCents, fromCents, ViewMode } from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";
import { PolicyService } from "../common/policy.service";
import { DashboardsService } from "../dashboards/dashboards.service";
import { NetWorthService } from "../networth/networth.service";

/**
 * Ferramentas SÓ DE LEITURA expostas ao modelo. O LLM nunca gera SQL nem escreve dados:
 * escolhe uma ferramenta + argumentos validados; a API aplica permissões e RLS.
 */
export const TOOL_DEFS = [
  {
    name: "sum_transactions",
    description: "Soma e conta movimentos. Ex.: 'quanto gastámos este mês', 'em restaurantes este ano', 'na Worten'.",
    parameters: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["EXPENSE", "INCOME"] },
        from: { type: "string", description: "YYYY-MM-DD" }, to: { type: "string", description: "YYYY-MM-DD" },
        categorySlug: { type: "string", description: "ex.: restaurantes, supermercado, combustivel" },
        merchant: { type: "string" }, view: { type: "string", enum: ["personal", "partner", "joint"] },
      },
      required: ["type"],
    },
  },
  {
    name: "list_transactions",
    description: "Lista movimentos com filtros. Ex.: 'compras acima de 500€'.",
    parameters: {
      type: "object",
      properties: {
        minAmount: { type: "number" }, maxAmount: { type: "number" }, from: { type: "string" }, to: { type: "string" },
        merchant: { type: "string" }, categorySlug: { type: "string" }, limit: { type: "number" },
      },
    },
  },
  { name: "monthly_summary", description: "Receitas, despesas e poupança por mês; indica o mês com maior poupança.", parameters: { type: "object", properties: { months: { type: "number" } } } },
  { name: "goal_status", description: "Estado de um objetivo (ex.: 'entrada da casa'): % atingida, valor em falta, data prevista.", parameters: { type: "object", properties: { name: { type: "string" } }, required: ["name"] } },
  { name: "net_worth_growth", description: "Crescimento do património líquido.", parameters: { type: "object", properties: { months: { type: "number" } } } },
  { name: "subscriptions", description: "Subscrições e pagamentos recorrentes detetados, com custo anual e sinais de pouca utilização.", parameters: { type: "object", properties: {} } },
  { name: "spending_anomalies", description: "Categorias onde o gasto do mês atual está acima da média dos 3 meses anteriores (desperdícios / oportunidades de poupança).", parameters: { type: "object", properties: {} } },
] as const;

@Injectable()
export class CopilotTools {
  constructor(private prisma: PrismaService, private policy: PolicyService, private dash: DashboardsService, private nw: NetWorthService) {}

  async run(actor: Actor, name: string, args: any): Promise<unknown> {
    switch (name) {
      case "sum_transactions": return this.sum(actor, args);
      case "list_transactions": return this.list(actor, args);
      case "monthly_summary": {
        const series = await this.dash.monthTotals(actor, await this.owners(actor, "joint"), args.months ?? 12);
        const best = monthWithHighestSavings(series);
        return { months: series.map((m) => ({ month: m.month, income: fromCents(m.income), expenses: fromCents(m.expenses), savings: fromCents(m.income - m.expenses) })), bestSavingsMonth: best?.month };
      }
      case "goal_status": {
        const goals = await this.prisma.scoped(actor.householdId, (tx) => tx.goal.findMany({ where: { householdId: actor.householdId } }));
        const g = goals.find((x) => normalizeMerchant(x.name).includes(normalizeMerchant(args.name).replace(/^entrada_da_/, "entrada_"))) ?? goals.find((x) => normalizeMerchant(x.name).split("_").some((w) => w.length > 3 && normalizeMerchant(args.name).includes(w)));
        if (!g) return { error: "Objetivo não encontrado", available: goals.map((x) => x.name) };
        const p = goalProgress(toCents(g.targetAmount.toString()), toCents(g.currentAmount.toString()), { targetDate: g.targetDate });
        return { name: g.name, target: Number(g.targetAmount), current: Number(g.currentAmount), pct: p.pct, remaining: fromCents(p.remaining), targetDate: g.targetDate, requiredMonthly: p.requiredMonthly && fromCents(p.requiredMonthly) };
      }
      case "net_worth_growth": return this.nw.history(actor, "joint", args.months ?? 12);
      case "subscriptions": return this.subscriptions(actor);
      case "spending_anomalies": return this.anomalies(actor);
      default: return { error: `Ferramenta desconhecida: ${name}` };
    }
  }

  private async owners(actor: Actor, view: ViewMode = "joint") {
    return ownersForView(view, actor.userId, await this.policy.partnerOf(actor));
  }

  private async where(actor: Actor, a: any): Promise<Prisma.TransactionWhereInput> {
    return {
      householdId: actor.householdId, deletedAt: null, type: a.type, ownerId: { in: await this.owners(actor, a.view ?? "joint") },
      date: { gte: a.from ? new Date(a.from) : undefined, lte: a.to ? new Date(a.to) : undefined },
      amountBase: { gte: a.minAmount, lte: a.maxAmount },
      category: a.categorySlug ? { OR: [{ slug: a.categorySlug }, { parent: { slug: a.categorySlug } }] } : undefined,
      merchant: a.merchant ? { normalizedName: { contains: normalizeMerchant(a.merchant) } } : undefined,
    };
  }

  private async sum(actor: Actor, a: any) {
    const r = await this.prisma.scoped(actor.householdId, async (tx) => tx.transaction.aggregate({ where: await this.where(actor, a), _sum: { amountBase: true }, _count: true }));
    return { total: Number(r._sum.amountBase ?? 0), count: r._count, filters: a };
  }

  private async list(actor: Actor, a: any) {
    const rows = await this.prisma.scoped(actor.householdId, async (tx) =>
      tx.transaction.findMany({ where: { ...(await this.where(actor, a)), type: a.type ?? "EXPENSE" }, orderBy: { amountBase: "desc" }, take: Math.min(a.limit ?? 20, 50), include: { merchant: true, category: true } }),
    );
    return rows.map((t) => ({ id: t.id, date: t.date, amount: Number(t.amountBase), merchant: t.merchant?.name ?? t.description, category: t.category?.name }));
  }

  private async subscriptions(actor: Actor) {
    const rules = await this.prisma.scoped(actor.householdId, (tx) => tx.recurringRule.findMany({ where: { householdId: actor.householdId, isActive: true, isSubscription: true } }));
    // Deteção automática: mesmo comerciante, valor semelhante, ≥3 meses consecutivos
    const detected = await this.prisma.scoped(actor.householdId, (tx) => tx.$queryRaw<{ merchant: string; months: number; avg: string }[]>`
      SELECT m.name AS merchant, COUNT(DISTINCT date_trunc('month', t.date))::int AS months, AVG(t."amountBase")::text AS avg
        FROM "Transaction" t JOIN "Merchant" m ON m.id = t."merchantId"
       WHERE t."householdId" = ${actor.householdId}::uuid AND t.type = 'EXPENSE' AND t."deletedAt" IS NULL AND t.date >= now() - interval '6 months'
       GROUP BY m.name HAVING COUNT(DISTINCT date_trunc('month', t.date)) >= 3 AND stddev_pop(t."amountBase") < 0.1 * AVG(t."amountBase")`);
    return {
      registered: rules.map((r) => ({ name: r.name, monthly: Number(r.amount), annual: Number(r.amount) * (r.frequency === "MONTHLY" ? 12 : r.frequency === "ANNUAL" ? 1 : r.frequency === "QUARTERLY" ? 4 : 52) })),
      detected: detected.map((d) => ({ merchant: d.merchant, monthsSeen: d.months, avgAmount: Number(d.avg), annual: Number(d.avg) * 12 })),
      hint: "Subscrições sem utilização associada (ex.: sem despesas relacionadas, sobrepostas como 2 serviços de streaming) são candidatas a cancelar.",
    };
  }

  private async anomalies(actor: Actor) {
    return this.prisma.scoped(actor.householdId, (tx) => tx.$queryRaw<{ category: string; current: string; avg3m: string }[]>`
      WITH m AS (
        SELECT COALESCE(p.name, c.name) AS category, date_trunc('month', t.date) AS month, SUM(t."amountBase") AS total
          FROM "Transaction" t JOIN "Category" c ON c.id = t."categoryId" LEFT JOIN "Category" p ON p.id = c."parentId"
         WHERE t."householdId" = ${actor.householdId}::uuid AND t.type = 'EXPENSE' AND t."deletedAt" IS NULL AND t.date >= date_trunc('month', now()) - interval '3 months'
         GROUP BY 1, 2)
      SELECT category,
             COALESCE(SUM(total) FILTER (WHERE month = date_trunc('month', now())), 0)::text AS current,
             COALESCE(AVG(total) FILTER (WHERE month < date_trunc('month', now())), 0)::text AS avg3m
        FROM m GROUP BY category
      HAVING COALESCE(SUM(total) FILTER (WHERE month = date_trunc('month', now())), 0) > 1.2 * COALESCE(AVG(total) FILTER (WHERE month < date_trunc('month', now())), 0)
      ORDER BY 2 DESC`);
  }
}
