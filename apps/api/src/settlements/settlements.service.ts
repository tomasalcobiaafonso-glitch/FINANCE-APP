import { Injectable } from "@nestjs/common";
import { Actor, computeSettlement, describeDebts, formatEUR, fromCents, toCents } from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class SettlementsService {
  constructor(private prisma: PrismaService) {}

  /** Quem pagou, quem beneficiou e quem deve a quem — desde sempre ou num período. */
  async balance(actor: Actor, from?: Date, to?: Date) {
    return this.prisma.scoped(actor.householdId, async (tx) => {
      const users = await tx.user.findMany({ where: { householdId: actor.householdId }, select: { id: true, name: true } });
      const shared = await tx.transaction.findMany({
        where: { householdId: actor.householdId, isShared: true, deletedAt: null, type: "EXPENSE", date: { gte: from, lte: to } },
        select: { id: true, amountBase: true, paidById: true, ownerId: true, splits: { select: { userId: true, percentage: true } } },
      });
      const payments = await tx.settlement.findMany({ where: { householdId: actor.householdId, date: { gte: from, lte: to } } });

      const summary = computeSettlement(
        users.map((u) => u.id),
        shared.map((t) => ({
          id: t.id,
          amount: toCents(t.amountBase.toString()),
          paidBy: t.paidById ?? t.ownerId,
          split: Object.fromEntries(t.splits.map((s) => [s.userId, Number(s.percentage)])),
        })),
        payments.map((p) => ({ from: p.fromUserId, to: p.toUserId, amount: toCents(p.amount.toString()) })),
      );
      const names = Object.fromEntries(users.map((u) => [u.id, u.name]));
      const euros = (r: Record<string, number>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, fromCents(v)]));
      return {
        users,
        paid: euros(summary.paid),
        share: euros(summary.share),
        net: euros(summary.net),
        debts: summary.debts.map((d) => ({ ...d, amount: fromCents(d.amount) })),
        message: describeDebts(summary.debts, names, formatEUR),
        sharedCount: shared.length,
      };
    });
  }

  /** Regista que o acerto foi pago (fora da app — a app não move dinheiro). */
  async settle(actor: Actor, body: { toUserId: string; amount: number; date?: Date; note?: string }) {
    return this.prisma.scoped(actor.householdId, (tx) =>
      tx.settlement.create({
        data: { householdId: actor.householdId, fromUserId: actor.userId, toUserId: body.toUserId, amount: body.amount, date: body.date ?? new Date(), note: body.note },
      }),
    );
  }
}
