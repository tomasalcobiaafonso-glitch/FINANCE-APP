import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Actor, allocate, can, fromCents, normalizeMerchant, ownersForView, toCents } from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";
import { PolicyService } from "../common/policy.service";
import { CreateTransaction, ListTransactions, UpdateTransaction } from "./transactions.dto";
import { BudgetAlertsService } from "../budgets/budget-alerts.service";

const INCLUDE = {
  category: { select: { id: true, name: true, icon: true, color: true, parent: { select: { name: true } } } },
  merchant: { select: { id: true, name: true, logoUrl: true } },
  account: { select: { id: true, name: true } },
  splits: { select: { userId: true, percentage: true, amount: true } },
  documents: { select: { documentId: true } },
} satisfies Prisma.TransactionInclude;

@Injectable()
export class TransactionsService {
  constructor(private prisma: PrismaService, private policy: PolicyService, private alerts: BudgetAlertsService) {}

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
        ? [{ description: { contains: q.q, mode: "insensitive" } }, { notes: { contains: q.q, mode: "insensitive" } }, { merchant: { name: { contains: q.q, mode: "insensitive" } } },
            // "12,50" ou "12.5" também encontra pelo valor
            ...(/^\d+([.,]\d{1,2})?$/.test(q.q.trim()) ? [{ amount: Number(q.q.trim().replace(",", ".")) }] : [])]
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

  async get(actor: Actor, id: string) {
    const t = await this.prisma.scoped(actor.householdId, (tx) =>
      tx.transaction.findFirst({ where: { id, deletedAt: null }, include: { ...INCLUDE, documents: { include: { document: { select: { id: true, fileName: true, type: true, mimeType: true, merchantName: true, totalAmount: true } } } } } }),
    );
    await this.policy.assert(actor, "read", t);
    const policy = await this.prisma.household.findUniqueOrThrow({ where: { id: actor.householdId }, select: { allowMutualEdit: true } });
    return { ...t!, editable: can(actor, "update", t!, policy).allowed };
  }

  async create(actor: Actor, dto: CreateTransaction) {
    const created = await this.prisma.scoped(actor.householdId, async (tx) => {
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
    if (created.type === "EXPENSE") this.alerts.schedule(actor.householdId, created.ownerId, created.categoryId, created.date);
    return created;
  }

  async attachDocuments(actor: Actor, id: string, documentIds: string[], detach = false) {
    const t = await this.prisma.scoped(actor.householdId, (tx) => tx.transaction.findFirst({ where: { id, deletedAt: null } }));
    await this.policy.assert(actor, "update", t);
    return this.prisma.scoped(actor.householdId, async (tx) => {
      if (detach) await tx.transactionDocument.deleteMany({ where: { transactionId: id, documentId: { in: documentIds } } });
      else {
        const docs = await tx.document.count({ where: { id: { in: documentIds }, householdId: actor.householdId } });
        if (docs !== documentIds.length) throw new NotFoundException("Documento não encontrado");
        await tx.transactionDocument.createMany({ data: documentIds.map((documentId) => ({ transactionId: id, documentId })), skipDuplicates: true });
      }
      return tx.transaction.findUniqueOrThrow({ where: { id }, include: INCLUDE });
    });
  }

  async update(actor: Actor, id: string, dto: UpdateTransaction) {
    const existing = await this.prisma.scoped(actor.householdId, (tx) => tx.transaction.findFirst({ where: { id, deletedAt: null } }));
    await this.policy.assert(actor, "update", existing);
    return this.prisma.scoped(actor.householdId, async (tx) => {
      await this.applyBalance(tx, existing!.type, existing!.amount, existing!.accountId, existing!.transferToId, -1);
      const amount = dto.amount ?? Number(existing!.amount);
      // Valor alterado numa despesa partilhada sem nova divisão → recalcula as partes com as mesmas percentagens
      let split = dto.shared === false ? undefined : dto.split;
      if (!split && dto.shared !== false && dto.amount != null && existing!.isShared) {
        const current = await tx.transactionSplit.findMany({ where: { transactionId: id } });
        split = Object.fromEntries(current.map((c) => [c.userId, Number(c.percentage)]));
      }
      if (split || dto.shared === false) await tx.transactionSplit.deleteMany({ where: { transactionId: id } });
      const merchant = dto.merchantName ? await this.upsertMerchant(tx, actor.householdId, dto.merchantName, dto.categoryId ?? existing!.categoryId ?? undefined) : null;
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
          merchantId: merchant?.id,
          vatAmount: dto.vatAmount,
          isShared: dto.shared === false ? false : split ? true : undefined,
          splits: split ? { create: this.buildSplits(amount, split) } : undefined,
        },
        include: INCLUDE,
      });
      await this.applyBalance(tx, updated.type, updated.amount, updated.accountId, updated.transferToId, 1);
      return updated;
    }).then((u) => {
      if (u.type === "EXPENSE") this.alerts.schedule(actor.householdId, u.ownerId, u.categoryId, u.date);
      return u;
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
