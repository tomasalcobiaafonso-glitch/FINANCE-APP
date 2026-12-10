import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from "@nestjs/common";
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

@Controller("budgets")
export class BudgetsController {
  constructor(private svc: BudgetsService, private prisma: PrismaService) {}

  @Get()
  list(@CurrentActor() actor: Actor) {
    return this.prisma.scoped(actor.householdId, (tx) => tx.budget.findMany({ where: { householdId: actor.householdId }, orderBy: [{ year: "desc" }, { month: "desc" }] }));
  }

  @Get(":id/status")
  status(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.status(actor, id);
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
