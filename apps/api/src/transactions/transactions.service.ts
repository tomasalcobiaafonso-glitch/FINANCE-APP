import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Actor, allocate, can, fromCents, normalizeMerchant, ownersForView, toCents } from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";
import { PolicyService } from "../common/policy.service";
import { CreateTransaction, ListTransactions } from "./transactions.dto";

const INCLUDE = {
  category: { select: { id: true, name: true, icon: true, color: true, parent: { select: { name: true } } } },
  merchant: { select: { id: true, name: true, logoUrl: true } },
  account: { select: { id: true, name: true } },
  splits: { select: { userId: true, percentage: true, amount: true } },
  documents: { select: { documentId: true } },
} satisfies Prisma.TransactionInclude;

@Injectable()
export class TransactionsService {
  constructor(private prisma: PrismaService, private policy: PolicyService) {}

  async list(actor: Actor, q: ListTransactions) {
    const partner = await this.policy.partnerOf(actor);
    const where: Prisma.TransactionWhereInput = {
      householdId: actor.householdId,
      deletedAt: null,
      ownerId: { in: ownersForView(q.view, actor.userId, partner) },
      type: q.type,
      categoryId: q.categoryId,
      isShared: q.shared,
      date: { gte: q.from, lte: q.to },
      amountBase: { gte: q.minAmount, lte: q.maxAmount },
      merchant: q.merchant ? { normalizedName: { contains: normalizeMerchant(q.merchant) } } : undefined,
      documents: q.hasDocument === undefined ? undefined : q.hasDocument ? { some: {} } : { none: {} },
      OR: q.q
        ? [{ description: { contains: q.q, mode: "insensitive" } }, { notes: { contains: q.q, mode: "insensitive" } }, { merchant: { name: { contains: q.q, mode: "insensitive" } } }]
        : undefined,
    };
    const items = await this.prisma.scoped(actor.householdId, (tx) =>
      tx.transaction.findMany({
        where,
        include: INCLUDE,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: q.limit + 1,
        ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
      }),
    );
    const policy = await this.prisma.household.findUniqueOrThrow({ where: { id: actor.householdId }, select: { allowMutualEdit: true } });
    const hasMore = items.length > q.limit;
    const page = items.slice(0, q.limit);
    return {
      items: page.map((t) => ({ ...t, editable: can(actor, "update", t, policy).allowed })),
      nextCursor: hasMore ? page[page.length - 1].id : null,
    };
  }

  async create(actor: Actor, dto: CreateTransaction) {
    return this.prisma.scoped(actor.householdId, async (tx) => {
      const merchant = dto.merchantName ? await this.upsertMerchant(tx, actor.householdId, dto.merchantName, dto.categoryId) : null;
      const fxRate = 1; // TODO fase 3: taxas BCE diárias para moedas ≠ EUR
      const created = await tx.transaction.create({
        data: {
          householdId: actor.householdId,
          ownerId: actor.userId,
          paidById: dto.paidById ?? actor.userId,
          type: dto.type,
          amount: dto.amount,
          currency: dto.currency,
          amountBase: fromCents(Math.round(toCents(dto.amount) * fxRate)),
          fxRate,
          date: dto.date,
          time: dto.time,
          description: dto.description ?? dto.merchantName,
          categoryId: dto.categoryId,
          accountId: dto.accountId,
          transferToId: dto.transferToId,
          merchantId: merchant?.id,
          paymentMethod: dto.paymentMethod,
          isShared: !!dto.split,
          locationLabel: dto.location?.label,
          latitude: dto.location?.lat,
          longitude: dto.location?.lng,
          vatAmount: dto.vatAmount,
          notes: dto.notes,
          tags: dto.tags,
          source: dto.source,
          ocrConfidence: dto.ocrConfidence,
          splits: dto.split ? { create: this.buildSplits(dto.amount, dto.split) } : undefined,
          documents: { create: dto.documentIds.map((documentId) => ({ documentId })) },
        },
        include: INCLUDE,
      });
      await this.applyBalance(tx, created.type, created.amount, created.accountId, created.transferToId, 1);
      return created;
    });
  }

  async update(actor: Actor, id: string, dto: Partial<CreateTransaction>) {
    const existing = await this.prisma.scoped(actor.householdId, (tx) => tx.transaction.findFirst({ where: { id, deletedAt: null } }));
    await this.policy.assert(actor, "update", existing);
    return this.prisma.scoped(actor.householdId, async (tx) => {
      await this.applyBalance(tx, existing!.type, existing!.amount, existing!.accountId, existing!.transferToId, -1);
      if (dto.split) await tx.transactionSplit.deleteMany({ where: { transactionId: id } });
      const amount = dto.amount ?? Number(existing!.amount);
      const updated = await tx.transaction.update({
        where: { id },
        data: {
          amount,
          amountBase: amount * Number(existing!.fxRate),
          date: dto.date,
          categoryId: dto.categoryId,
          accountId: dto.accountId,
          description: dto.description,
          notes: dto.notes,
          paymentMethod: dto.paymentMethod,
          tags: dto.tags,
          isShared: dto.split ? true : undefined,
          splits: dto.split ? { create: this.buildSplits(amount, dto.split) } : undefined,
        },
        include: INCLUDE,
      });
      await this.applyBalance(tx, updated.type, updated.amount, updated.accountId, updated.transferToId, 1);
      return updated;
    });
  }

  async remove(actor: Actor, id: string) {
    const existing = await this.prisma.scoped(actor.householdId, (tx) => tx.transaction.findFirst({ where: { id, deletedAt: null } }));
    await this.policy.assert(actor, "delete", existing);
    return this.prisma.scoped(actor.householdId, async (tx) => {
      await this.applyBalance(tx, existing!.type, existing!.amount, existing!.accountId, existing!.transferToId, -1);
      return tx.transaction.update({ where: { id }, data: { deletedAt: new Date() } }); // soft delete (recuperável 30 dias)
    });
  }

  private buildSplits(amount: number, split: Record<string, number>) {
    const users = Object.keys(split);
    const parts = allocate(toCents(amount), users.map((u) => split[u]));
    return users.map((userId, i) => ({ userId, percentage: split[userId], amount: fromCents(parts[i]) }));
  }

  private async upsertMerchant(tx: Prisma.TransactionClient, householdId: string, name: string, categoryId?: string) {
    const normalizedName = normalizeMerchant(name);
    return tx.merchant.upsert({
      where: { householdId_normalizedName: { householdId, normalizedName } },
      create: { householdId, name, normalizedName, defaultCategoryId: categoryId },
      // Aprendizagem: a última categoria escolhida passa a ser a sugestão para o comerciante
      update: categoryId ? { defaultCategoryId: categoryId } : {},
    });
  }

  /** Mantém FinancialAccount.currentBalance coerente (sign = +1 aplicar, -1 reverter). */
  private async applyBalance(
    tx: Prisma.TransactionClient, type: string, amount: Prisma.Decimal | number, accountId: string | null, transferToId: string | null, sign: 1 | -1,
  ) {
    const v = Number(amount) * sign;
    if (accountId) {
      const delta = type === "INCOME" ? v : -v;
      await tx.financialAccount.update({ where: { id: accountId }, data: { currentBalance: { increment: delta } } });
    }
    if (type === "TRANSFER" && transferToId) {
      await tx.financialAccount.update({ where: { id: transferToId }, data: { currentBalance: { increment: v } } });
    }
  }
}
