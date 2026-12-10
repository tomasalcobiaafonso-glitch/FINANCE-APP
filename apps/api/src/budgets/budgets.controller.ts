import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, ConflictException } from "@nestjs/common";
import { z } from "zod";
import type { Actor } from "@fc/domain";
import { CurrentActor, WebOnly } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { BudgetsService } from "./budgets.service";

const BudgetDto = z.object({
  name: z.string().min(1),
  scope: z.enum(["PERSONAL", "JOINT"]).default("JOINT"),
  period: z.enum(["MONTHLY", "ANNUAL"]),
  year: z.number().int().min(2000),
  month: z.number().int().min(1).max(12).optional(),
  alertThresholds: z.array(z.number().int().min(1).max(200)).default([80, 90, 100]),
  lines: z.array(z.object({ categoryId: z.string().uuid(), planned: z.number().nonnegative() })).min(1),
});

const BudgetPatch = z.object({
  name: z.string().min(1).optional(),
  alertThresholds: z.array(z.number().int().min(1).max(200)).optional(),
  lines: z.array(z.object({ categoryId: z.string().uuid(), planned: z.number().nonnegative() })).optional(),
});
const CopyDto = z.object({ year: z.number().int().optional(), month: z.number().int().min(1).max(12).optional() });

@Controller("budgets")
export class BudgetsController {
  constructor(private svc: BudgetsService, private prisma: PrismaService) {}

  @Get()
  list(@CurrentActor() actor: Actor) {
    return this.prisma.scoped(actor.householdId, (tx) => tx.budget.findMany({ where: { householdId: actor.householdId }, orderBy: [{ year: "desc" }, { month: "desc" }], include: { lines: true } }));
  }

  @Get(":id/status")
  status(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.status(actor, id);
  }

  @WebOnly()
  @Patch(":id")
  update(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const dto = BudgetPatch.parse(body);
    return this.prisma.scoped(actor.householdId, async (tx) => {
      if (dto.lines) {
        await tx.budgetLine.deleteMany({ where: { budgetId: id, categoryId: { notIn: dto.lines.map((l) => l.categoryId) } } });
        for (const l of dto.lines)
          await tx.budgetLine.upsert({ where: { budgetId_categoryId: { budgetId: id, categoryId: l.categoryId } }, create: { budgetId: id, ...l }, update: { planned: l.planned } });
      }
      return tx.budget.update({ where: { id }, data: { name: dto.name, alertThresholds: dto.alertThresholds }, include: { lines: true } });
    });
  }

  /** Copia um orçamento mensal para o mês seguinte (ou o indicado). */
  @WebOnly()
  @Post(":id/copy")
  copy(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const target = CopyDto.parse(body ?? {});
    return this.prisma.scoped(actor.householdId, async (tx) => {
      const b = await tx.budget.findUniqueOrThrow({ where: { id }, include: { lines: true } });
      const next = b.period === "MONTHLY"
        ? { year: target.year ?? (b.month === 12 ? b.year + 1 : b.year), month: target.month ?? (b.month === 12 ? 1 : (b.month ?? 0) + 1) }
        : { year: target.year ?? b.year + 1, month: null };
      const exists = await tx.budget.findFirst({ where: { householdId: b.householdId, ownerId: actor.userId, scope: b.scope, period: b.period, year: next.year, month: next.month } });
      if (exists) throw new ConflictException("Já existe um orçamento para esse período");
      const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
      return tx.budget.create({
        data: {
          householdId: b.householdId, ownerId: actor.userId, scope: b.scope, period: b.period, ...next, alertThresholds: b.alertThresholds,
          name: next.month ? `${MONTHS[next.month - 1]} ${next.year}` : `Orçamento ${next.year}`,
          lines: { create: b.lines.map((l) => ({ categoryId: l.categoryId, planned: l.planned })) },
        },
        include: { lines: true },
      });
    });
  }

  @WebOnly()
  @Delete(":id")
  remove(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string) {
    return this.prisma.scoped(actor.householdId, (tx) => tx.budget.delete({ where: { id } }));
  }

  @WebOnly()
  @Post()
  create(@CurrentActor() actor: Actor, @Body() body: unknown) {
    const { lines, ...dto } = BudgetDto.parse(body);
    return this.prisma.scoped(actor.householdId, (tx) =>
      tx.budget.create({ data: { ...dto, householdId: actor.householdId, ownerId: actor.userId, lines: { create: lines } }, include: { lines: true } }),
    );
  }
}
