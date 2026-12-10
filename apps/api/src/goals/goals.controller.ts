import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { z } from "zod";
import { Actor, fromCents, goalProgress, toCents } from "@fc/domain";
import { CurrentActor, WebOnly } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { PolicyService } from "../common/policy.service";

const GoalDto = z.object({
  name: z.string().min(1), scope: z.enum(["PERSONAL", "JOINT"]).default("JOINT"),
  targetAmount: z.number().positive(), currentAmount: z.number().nonnegative().default(0), targetDate: z.coerce.date().optional(),
});
const ContributionDto = z.object({ amount: z.number().positive(), date: z.coerce.date().default(() => new Date()), note: z.string().optional() });

@Controller("goals")
export class GoalsController {
  constructor(private prisma: PrismaService, private policy: PolicyService) {}

  @Get()
  async list(@CurrentActor() actor: Actor) {
    return this.prisma.scoped(actor.householdId, async (tx) => {
      const goals = await tx.goal.findMany({ where: { householdId: actor.householdId }, include: { contributions: { orderBy: { date: "desc" }, take: 12 } } });
      return goals.map((g) => {
        // Ritmo médio = média das contribuições dos últimos 6 meses
        const since = new Date(); since.setMonth(since.getMonth() - 6);
        const recent = g.contributions.filter((c) => c.date >= since).reduce((s, c) => s + toCents(c.amount.toString()), 0);
        const p = goalProgress(toCents(g.targetAmount.toString()), toCents(g.currentAmount.toString()), { targetDate: g.targetDate, avgMonthlyContribution: Math.round(recent / 6) });
        return { ...g, progress: { ...p, remaining: fromCents(p.remaining), requiredMonthly: p.requiredMonthly == null ? null : fromCents(p.requiredMonthly) } };
      });
    });
  }

  @WebOnly()
  @Post()
  create(@CurrentActor() actor: Actor, @Body() body: unknown) {
    const dto = GoalDto.parse(body);
    return this.prisma.scoped(actor.householdId, (tx) => tx.goal.create({ data: { ...dto, householdId: actor.householdId, ownerId: actor.userId } }));
  }

  /** Contribuir para um objetivo é permitido a ambos (objetivos conjuntos), também no mobile. */
  @Post(":id/contributions")
  async contribute(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const dto = ContributionDto.parse(body);
    const goal = await this.prisma.scoped(actor.householdId, (tx) => tx.goal.findUnique({ where: { id } }));
    if (goal?.scope === "PERSONAL") await this.policy.assert(actor, "update", goal);
    else await this.policy.assert(actor, "read", goal);
    return this.prisma.scoped(actor.householdId, async (tx) => {
      await tx.goalContribution.create({ data: { goalId: id, userId: actor.userId, ...dto } });
      return tx.goal.update({ where: { id }, data: { currentAmount: { increment: dto.amount } } });
    });
  }
}
