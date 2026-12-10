import { Injectable, Logger } from "@nestjs/common";
import { formatEUR, toCents } from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { BudgetsService } from "./budgets.service";

const LABEL: Record<number, string> = { 80: "chegou a 80%", 90: "está a 90%", 100: "foi atingido" };

/**
 * Avalia os orçamentos afetados por um movimento e cria alertas 80/90/100%
 * (um por limiar, por linha, por período — idempotente via dedupeKey).
 */
@Injectable()
export class BudgetAlertsService {
  private log = new Logger(BudgetAlertsService.name);
  constructor(private prisma: PrismaService, private budgets: BudgetsService, private notifications: NotificationsService) {}

  async evaluate(householdId: string, ownerId: string, categoryId: string | null, date: Date) {
    if (!categoryId) return 0;
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const cat = await this.prisma.scoped(householdId, (tx) => tx.category.findUnique({ where: { id: categoryId }, select: { id: true, parentId: true } }));
    const catIds = [categoryId, cat?.parentId].filter(Boolean) as string[];
    const budgets = await this.prisma.scoped(householdId, (tx) =>
      tx.budget.findMany({
        where: {
          householdId, year,
          OR: [{ period: "MONTHLY", month }, { period: "ANNUAL" }],
          AND: [{ OR: [{ scope: "JOINT" }, { ownerId }] }],
          lines: { some: { categoryId: { in: catIds } } },
        },
      }),
    );
    const members = await this.prisma.user.findMany({ where: { householdId }, select: { id: true } });
    let sent = 0;
    for (const b of budgets) {
      const status = await this.budgets.status({ userId: b.ownerId, householdId, platform: "WEB" }, b.id);
      for (const line of status.lines.filter((l) => catIds.includes(l.categoryId) && l.crossedThresholds.length)) {
        const t = Math.max(...line.crossedThresholds);
        const recipients = b.scope === "JOINT" ? members.map((m) => m.id) : [b.ownerId];
        const period = b.period === "MONTHLY" ? `${year}-${String(month).padStart(2, "0")}` : String(year);
        for (const userId of recipients) {
          const ok = await this.notifications.notify({
            userId,
            kind: "budget.threshold",
            title: `${line.category}: orçamento ${LABEL[t] ?? `a ${t}%`}`,
            body: `${formatEUR(toCents(line.actual))} de ${formatEUR(toCents(line.planned))} (${line.usedPct.toLocaleString("pt-PT")}%) em ${b.name}.`,
            data: { budgetId: b.id, categoryId: line.categoryId, threshold: t },
            dedupeKey: `budget:${b.id}:${line.categoryId}:${period}:${t}`,
          });
          if (ok) sent++;
        }
      }
    }
    return sent;
  }

  /** Fire-and-forget: nunca atrasa nem faz falhar o registo do movimento. */
  schedule(householdId: string, ownerId: string, categoryId: string | null, date: Date) {
    this.evaluate(householdId, ownerId, categoryId, date).catch((e) => this.log.error(e));
  }
}
