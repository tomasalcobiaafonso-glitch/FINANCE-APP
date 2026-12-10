import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, BadRequestException, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { Actor, ownersForView } from "@fc/domain";
import { CurrentActor, SessionMfa, WebOnly } from "../auth/decorators";
import { ForbiddenException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { PolicyService } from "../common/policy.service";
import { CryptoService } from "../security/crypto.service";

const CategoryDto = z.object({
  kind: z.enum(["INCOME", "EXPENSE"]), name: z.string().min(1).max(40), parentId: z.string().uuid().optional(),
  icon: z.string().optional(), color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(), isEssential: z.boolean().default(false),
});
const AccountDto = z.object({
  type: z.enum(["BANK", "CARD", "CASH", "INVESTMENT", "LOAN"]), name: z.string().min(1), institution: z.string().optional(),
  iban: z.string().regex(/^PT50\d{21}$|^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/).optional(), currency: z.string().length(3).default("EUR"),
  initialBalance: z.number().default(0), creditLimit: z.number().optional(), currentDebt: z.number().optional(),
  paymentDay: z.number().int().min(1).max(31).optional(), cashKind: z.enum(["WALLET", "SAFE", "PHYSICAL_FUND"]).optional(),
});
const CategoryPatch = z.object({
  name: z.string().min(1).max(40).optional(), icon: z.string().optional(), color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  isEssential: z.boolean().optional(), parentId: z.string().uuid().nullable().optional(), sortOrder: z.number().int().optional(),
});
const Reorder = z.array(z.object({ id: z.string().uuid(), sortOrder: z.number().int(), parentId: z.string().uuid().nullable().optional() })).max(500);
const AccountPatch = z.object({
  name: z.string().min(1).optional(), institution: z.string().nullable().optional(), creditLimit: z.number().nullable().optional(),
  currentDebt: z.number().nullable().optional(), paymentDay: z.number().int().min(1).max(31).nullable().optional(),
  color: z.string().optional(), icon: z.string().optional(), includeInNetWorth: z.boolean().optional(), isArchived: z.boolean().optional(),
  /** Acerto de saldo: define o saldo atual real (ex.: após conferir com o banco). */
  currentBalance: z.number().optional(),
});
const SettingsDto = z.object({ allowMutualEdit: z.boolean().optional(), defaultSplitPctA: z.number().min(0).max(100).optional(), name: z.string().optional() });

const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

@Controller()
export class CatalogController {
  constructor(private prisma: PrismaService, private policy: PolicyService, private crypto: CryptoService) {}

  @Get("me")
  async me(@CurrentActor() a: Actor, @SessionMfa() sessionMfa: boolean) {
    const users = await this.prisma.user.findMany({ where: { householdId: a.householdId }, select: { id: true, name: true, avatarUrl: true, email: true, mfaEnabled: true } });
    const household = await this.prisma.household.findUniqueOrThrow({ where: { id: a.householdId } });
    const me = users.find((u) => u.id === a.userId)!;
    const p = users.find((u) => u.id !== a.userId);
    return { me, partner: p && { id: p.id, name: p.name, avatarUrl: p.avatarUrl }, household, platform: a.platform, sessionMfa };
  }

  @WebOnly()
  @Patch("household/settings")
  settings(@CurrentActor() a: Actor, @SessionMfa() mfa: boolean, @Body() body: unknown) {
    const dto = SettingsDto.parse(body);
    // Ligar a edição mútua dá acesso de escrita aos dados do parceiro → exige sessão com 2FA
    if (dto.allowMutualEdit === true && !mfa) throw new ForbiddenException("Ative a autenticação de dois fatores e volte a entrar para permitir a edição mútua");
    return this.prisma.household.update({ where: { id: a.householdId }, data: dto });
  }

  @Get("categories")
  categories(@CurrentActor() a: Actor) {
    return this.prisma.scoped(a.householdId, (tx) =>
      tx.category.findMany({ where: { householdId: a.householdId, parentId: null, archivedAt: null }, include: { children: { where: { archivedAt: null }, orderBy: { sortOrder: "asc" } } }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }] }),
    );
  }

  @WebOnly()
  @Post("categories")
  createCategory(@CurrentActor() a: Actor, @Body() body: unknown) {
    const dto = CategoryDto.parse(body);
    return this.prisma.scoped(a.householdId, (tx) => tx.category.create({ data: { ...dto, householdId: a.householdId, slug: slugify(dto.name) } }));
  }

  @WebOnly()
  @Patch("categories/:id")
  updateCategory(@CurrentActor() a: Actor, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const dto = CategoryPatch.parse(body);
    return this.prisma.scoped(a.householdId, async (tx) => {
      if (dto.parentId === id) throw new BadRequestException("Uma categoria não pode ser subcategoria de si própria");
      if (dto.parentId) {
        const p = await tx.category.findUnique({ where: { id: dto.parentId } });
        if (!p || p.parentId) throw new BadRequestException("Só são permitidos dois níveis de categorias");
      }
      return tx.category.update({ where: { id }, data: { ...dto, slug: dto.name ? slugify(dto.name) : undefined } });
    });
  }

  @WebOnly()
  @Post("categories/reorder")
  reorder(@CurrentActor() a: Actor, @Body() body: unknown) {
    const items = Reorder.parse(body);
    return this.prisma.scoped(a.householdId, async (tx) => {
      for (const i of items) await tx.category.update({ where: { id: i.id }, data: { sortOrder: i.sortOrder, parentId: i.parentId } });
      return { ok: true, count: items.length };
    });
  }

  /**
   * Arquiva a categoria (e subcategorias). Com ?reassignTo=<id> move movimentos,
   * linhas de orçamento e comerciantes para outra categoria do mesmo tipo.
   */
  @WebOnly()
  @Delete("categories/:id")
  archiveCategory(@CurrentActor() a: Actor, @Param("id", ParseUUIDPipe) id: string, @Query("reassignTo") reassignTo?: string) {
    return this.prisma.scoped(a.householdId, async (tx) => {
      const cat = await tx.category.findUnique({ where: { id }, include: { children: true } });
      if (!cat) throw new NotFoundException();
      const ids = [id, ...cat.children.map((c) => c.id)];
      const used = await tx.transaction.count({ where: { categoryId: { in: ids }, deletedAt: null } });
      if (used && !reassignTo) throw new BadRequestException(`A categoria tem ${used} movimentos: indique ?reassignTo=<categoria>`);
      if (reassignTo) {
        const target = await tx.category.findUnique({ where: { id: reassignTo } });
        if (!target || target.kind !== cat.kind || ids.includes(target.id)) throw new BadRequestException("Categoria de destino inválida");
        await tx.transaction.updateMany({ where: { categoryId: { in: ids } }, data: { categoryId: reassignTo } });
        await tx.merchant.updateMany({ where: { defaultCategoryId: { in: ids } }, data: { defaultCategoryId: reassignTo } });
        await tx.budgetLine.deleteMany({ where: { categoryId: { in: ids } } });
      }
      await tx.category.updateMany({ where: { id: { in: ids } }, data: { archivedAt: new Date() } });
      return { ok: true, moved: used };
    });
  }

  /** Comerciantes mais usados (registo rápido: autocompletar + categoria habitual). */
  @Get("merchants")
  async merchants(@CurrentActor() a: Actor) {
    const rows = await this.prisma.scoped(a.householdId, (tx) =>
      tx.merchant.findMany({
        where: { householdId: a.householdId },
        select: { name: true, defaultCategoryId: true, _count: { select: { transactions: true } }, updatedAt: true },
        orderBy: { updatedAt: "desc" }, take: 200,
      }),
    );
    return rows
      .sort((x, y) => y._count.transactions - x._count.transactions || +y.updatedAt - +x.updatedAt)
      .slice(0, 60)
      .map((m) => ({ name: m.name, categoryId: m.defaultCategoryId, uses: m._count.transactions }));
  }

  @Get("accounts")
  async accounts(@CurrentActor() a: Actor, @Query("view") view: "personal" | "partner" | "joint" = "joint") {
    const owners = ownersForView(view, a.userId, await this.policy.partnerOf(a));
    const rows = await this.prisma.scoped(a.householdId, (tx) =>
      tx.financialAccount.findMany({ where: { householdId: a.householdId, ownerId: { in: owners }, deletedAt: null }, orderBy: [{ type: "asc" }, { name: "asc" }] }),
    );
    return rows.map(({ ibanEnc, ...r }) => r); // IBAN nunca sai em claro na listagem (só ibanLast4)
  }

  @Patch("accounts/:id")
  async updateAccount(@CurrentActor() a: Actor, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const dto = AccountPatch.parse(body);
    const acc = await this.prisma.scoped(a.householdId, (tx) => tx.financialAccount.findFirst({ where: { id, deletedAt: null } }));
    await this.policy.assert(a, "update", acc);
    return this.prisma.scoped(a.householdId, (tx) => tx.financialAccount.update({ where: { id }, data: dto, omit: { ibanEnc: true } }));
  }

  /** Contas com movimentos são arquivadas (histórico preservado); vazias são apagadas (soft). */
  @Delete("accounts/:id")
  async deleteAccount(@CurrentActor() a: Actor, @Param("id", ParseUUIDPipe) id: string) {
    const acc = await this.prisma.scoped(a.householdId, (tx) => tx.financialAccount.findFirst({ where: { id, deletedAt: null } }));
    await this.policy.assert(a, "delete", acc);
    return this.prisma.scoped(a.householdId, async (tx) => {
      const used = await tx.transaction.count({ where: { OR: [{ accountId: id }, { transferToId: id }], deletedAt: null } });
      await tx.financialAccount.update({ where: { id }, data: used ? { isArchived: true } : { deletedAt: new Date() } });
      return { ok: true, archived: used > 0 };
    });
  }

  @Post("accounts")
  createAccount(@CurrentActor() a: Actor, @Body() body: unknown) {
    const { iban, ...dto } = AccountDto.parse(body);
    return this.prisma.scoped(a.householdId, (tx) =>
      tx.financialAccount.create({
        data: { ...dto, householdId: a.householdId, ownerId: a.userId, currentBalance: dto.initialBalance, ibanEnc: iban ? this.crypto.encrypt(iban) : undefined, ibanLast4: iban?.slice(-4) },
        omit: { ibanEnc: true },
      }),
    );
  }
}
