import { Controller, Get, Param, ParseUUIDPipe, Query } from "@nestjs/common";
import { z } from "zod";
import { Actor, assetAllocation, holdingPerformance, maxDrawdown, ownersForView, xirr } from "@fc/domain";
import { CurrentActor } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { PolicyService } from "../common/policy.service";

const View = z.object({ view: z.enum(["personal", "partner", "joint"]).default("joint") });

@Controller("investments")
export class InvestmentsController {
  constructor(private prisma: PrismaService, private policy: PolicyService) {}

  @Get("portfolio")
  async portfolio(@CurrentActor() actor: Actor, @Query() q: unknown) {
    const owners = ownersForView(View.parse(q).view, actor.userId, await this.policy.partnerOf(actor));
    return this.prisma.scoped(actor.householdId, async (tx) => {
      const holdings = await tx.investmentHolding.findMany({ where: { householdId: actor.householdId, ownerId: { in: owners }, deletedAt: null }, include: { transactions: true } });
      const rows = holdings.map((h) => {
        const dividends = h.transactions.filter((t) => t.type === "DIVIDEND" || t.type === "INTEREST").reduce((s, t) => s + Number(t.amount), 0);
        const fees = h.transactions.reduce((s, t) => s + Number(t.fees), 0);
        const like = { class: h.class, quantity: Number(h.quantity), avgPrice: Number(h.avgPrice), currentPrice: Number(h.currentPrice), dividends, fees };
        return { id: h.id, ownerId: h.ownerId, name: h.name, ticker: h.ticker, ...like, ...holdingPerformance(like) };
      });

      // XIRR da carteira: compras negativas, vendas/dividendos positivos, valor atual como fluxo final
      const flows = holdings.flatMap((h) =>
        h.transactions.map((t) => ({ date: t.date, amount: ["BUY", "DEPOSIT", "FEE"].includes(t.type) ? -Number(t.amount) : Number(t.amount) })),
      );
      const value = rows.reduce((s, r) => s + r.value, 0);
      let portfolioXirr: number | null = null;
      try { portfolioXirr = flows.length ? xirr([...flows, { date: new Date(), amount: value }]) : null; } catch { portfolioXirr = null; }

      const history = await tx.netWorthSnapshot.findMany({ where: { householdId: actor.householdId, ownerId: owners.length > 1 ? null : owners[0] }, orderBy: { date: "asc" }, select: { investments: true } });
      return {
        holdings: rows,
        totals: { value, cost: rows.reduce((s, r) => s + r.cost, 0), gain: rows.reduce((s, r) => s + r.gain, 0) },
        allocation: assetAllocation(rows),
        xirr: portfolioXirr,
        maxDrawdown: maxDrawdown(history.map((h) => Number(h.investments))),
      };
    });
  }

  @Get(":id")
  async one(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string) {
    return this.prisma.scoped(actor.householdId, (tx) => tx.investmentHolding.findUniqueOrThrow({ where: { id }, include: { transactions: { orderBy: { date: "desc" } } } }));
  }
}
