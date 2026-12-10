import { Body, Controller, Get, Patch, Post, Query } from "@nestjs/common";
import { z } from "zod";
import { Actor, ownersForView } from "@fc/domain";
import { CurrentActor, WebOnly } from "../auth/decorators";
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
const SettingsDto = z.object({ allowMutualEdit: z.boolean().optional(), defaultSplitPctA: z.number().min(0).max(100).optional(), name: z.string().optional() });

const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

@Controller()
export class CatalogController {
  constructor(private prisma: PrismaService, private policy: PolicyService, private crypto: CryptoService) {}

  @Get("me")
  async me(@CurrentActor() a: Actor) {
    const users = await this.prisma.user.findMany({ where: { householdId: a.householdId }, select: { id: true, name: true, avatarUrl: true } });
    const household = await this.prisma.household.findUniqueOrThrow({ where: { id: a.householdId } });
    return { me: users.find((u) => u.id === a.userId), partner: users.find((u) => u.id !== a.userId), household, platform: a.platform };
  }

  @WebOnly()
  @Patch("household/settings")
  settings(@CurrentActor() a: Actor, @Body() body: unknown) {
    return this.prisma.household.update({ where: { id: a.householdId }, data: SettingsDto.parse(body) });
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

  @Get("accounts")
  async accounts(@CurrentActor() a: Actor, @Query("view") view: "personal" | "partner" | "joint" = "joint") {
    const owners = ownersForView(view, a.userId, await this.policy.partnerOf(a));
    const rows = await this.prisma.scoped(a.householdId, (tx) =>
      tx.financialAccount.findMany({ where: { householdId: a.householdId, ownerId: { in: owners }, deletedAt: null }, orderBy: [{ type: "asc" }, { name: "asc" }] }),
    );
    return rows.map(({ ibanEnc, ...r }) => r); // IBAN nunca sai em claro na listagem (só ibanLast4)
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
