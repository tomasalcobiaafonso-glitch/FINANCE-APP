import { Injectable } from "@nestjs/common";
import { Actor, budgetStatus, fromCents, toCents } from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class BudgetsService {
  constructor(private prisma: PrismaService) {}

  async status(actor: Actor, budgetId: string) {
    return this.prisma.scoped(actor.householdId, async (tx) => {
      const b = await tx.budget.findUniqueOrThrow({ where: { id: budgetId }, include: { lines: { include: { category: true } } } });
      const from = new Date(b.year, b.month ? b.month - 1 : 0, 1);
      const to = b.month ? new Date(b.year, b.month, 0) : new Date(b.year, 11, 31);
      const owners = b.scope === "JOINT" ? undefined : [b.ownerId];
      const categoryIds = b.lines.map((l) => l.categoryId);

      // Real = despesas na categoria e nas subcategorias
      const cats = await tx.category.findMany({ where: { OR: [{ id: { in: categoryIds } }, { parentId: { in: categoryIds } }] }, select: { id: true, parentId: true } });
      const rollup = new Map(cats.map((c) => [c.id, categoryIds.includes(c.id) ? c.id : c.parentId!]));
      const sums = await tx.transaction.groupBy({
        by: ["categoryId"],
        where: { householdId: actor.householdId, type: "EXPENSE", deletedAt: null, date: { gte: from, lte: to }, categoryId: { in: [...rollup.keys()] }, ownerId: owners ? { in: owners } : undefined },
        _sum: { amountBase: true },
      });
      const actual: Record<string, number> = {};
      for (const s of sums) {
        const key = rollup.get(s.categoryId!)!;
        actual[key] = (actual[key] ?? 0) + toCents(s._sum.amountBase?.toString() ?? 0);
      }
      const r = budgetStatus(b.lines.map((l) => ({ categoryId: l.categoryId, planned: toCents(l.planned.toString()) })), actual, b.alertThresholds);
      const names = Object.fromEntries(b.lines.map((l) => [l.categoryId, l.category.name]));
      const eur = <T extends { planned: number; actual: number; deviation: number }>(x: T) => ({ ...x, planned: fromCents(x.planned), actual: fromCents(x.actual), deviation: fromCents(x.deviation) });
      return { budget: { id: b.id, name: b.name, period: b.period, year: b.year, month: b.month }, lines: r.lines.map((l) => ({ ...eur(l), category: names[l.categoryId] })), totals: eur(r.totals) };
    });
  }
}
