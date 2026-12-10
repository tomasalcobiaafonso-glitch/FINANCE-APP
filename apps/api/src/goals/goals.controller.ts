import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from "@nestjs/common";
import { z } from "zod";
import { Actor, fromCents, goalProgress, toCents } from "@fc/domain";
import { CurrentActor, WebOnly } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { PolicyService } from "../common/policy.service";

const GoalDto = z.object({
  name: z.string().min(1), scope: z.enum(["PERSONAL", "JOINT"]).default("JOINT"),
  targetAmount: z.number().positive(), currentAmount: z.number().nonnegative().default(0), targetDate: z.coerce.date().optional(),
  icon: z.string().max(8).optional(), color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
});
const GoalPatch = GoalDto.omit({ currentAmount: true }).partial().extend({ targetDate: z.coerce.date().nullable().optional() });
// Valor negativo = retirar dinheiro do objetivo
const ContributionDto = z.object({ amount: z.number().refine((v) => v !== 0, "Valor não pode ser 0"), date: z.coerce.date().default(() => new Date()), note: z.string().optional() });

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

  @Patch(":id")
  async update(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const dto = GoalPatch.parse(body);
    const goal = await this.prisma.scoped(actor.householdId, (tx) => tx.goal.findUnique({ where: { id } }));
    await this.policy.assert(actor, "update", goal);
    return this.prisma.scoped(actor.householdId, async (tx) => {
      const g = await tx.goal.update({ where: { id }, data: dto });
      return this.syncAchieved(tx, g);
    });
  }

  @Delete(":id")
  async remove(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string) {
    const goal = await this.prisma.scoped(actor.householdId, (tx) => tx.goal.findUnique({ where: { id } }));
    await this.policy.assert(actor, "delete", goal);
    await this.prisma.scoped(actor.householdId, async (tx) => {
      await tx.goalContribution.deleteMany({ where: { goalId: id } });
      await tx.goal.delete({ where: { id } });
    });
    return { ok: true };
  }

  /** Contribuir (ou retirar, com valor negativo) é permitido a ambos nos objetivos conjuntos. */
  @Post(":id/contributions")
  async contribute(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const dto = ContributionDto.parse(body);
    const goal = await this.prisma.scoped(actor.householdId, (tx) => tx.goal.findUnique({ where: { id } }));
    if (goal?.scope === "PERSONAL") await this.policy.assert(actor, "update", goal);
    else await this.policy.assert(actor, "read", goal);
    if (Number(goal!.currentAmount) + dto.amount < 0) throw new BadRequestException("Não pode retirar mais do que o valor acumulado");
    return this.prisma.scoped(actor.householdId, async (tx) => {
      const c = await tx.goalContribution.create({ data: { goalId: id, userId: actor.userId, ...dto } });
      const g = await tx.goal.update({ where: { id }, data: { currentAmount: { increment: dto.amount } } });
      return { ...(await this.syncAchieved(tx, g)), contributionId: c.id };
    });
  }

  /** Anular uma contribuição (botão "Anular" logo a seguir a contribuir). Só quem a fez. */
  @Delete(":id/contributions/:cid")
  async undo(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string, @Param("cid", ParseUUIDPipe) cid: string) {
    return this.prisma.scoped(actor.householdId, async (tx) => {
      const c = await tx.goalContribution.findFirst({ where: { id: cid, goalId: id, userId: actor.userId, goal: { householdId: actor.householdId } } });
      if (!c) throw new BadRequestException("Contribuição não encontrada");
      await tx.goalContribution.delete({ where: { id: cid } });
      const g = await tx.goal.update({ where: { id }, data: { currentAmount: { decrement: c.amount } } });
      return this.syncAchieved(tx, g);
    });
  }

  /** Marca/desmarca o objetivo como atingido conforme o valor acumulado. */
  private async syncAchieved(tx: any, g: { id: string; currentAmount: any; targetAmount: any; achievedAt: Date | null }) {
    const done = Number(g.currentAmount) >= Number(g.targetAmount);
    if (done === !!g.achievedAt) return g;
    return tx.goal.update({ where: { id: g.id }, data: { achievedAt: done ? new Date() : null } });
  }
}
