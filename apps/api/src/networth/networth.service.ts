import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Actor, growthPct, ownersForView, ViewMode, toCents, fromCents } from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";
import { PolicyService } from "../common/policy.service";

const n = (d: Prisma.Decimal | null | undefined) => (d ? Number(d) : 0);
const share = (value: Prisma.Decimal, pct: Prisma.Decimal) => (n(value) * n(pct)) / 100;

@Injectable()
export class NetWorthService {
  constructor(private prisma: PrismaService, private policy: PolicyService) {}

  async current(actor: Actor, view: ViewMode) {
    const owners = ownersForView(view, actor.userId, await this.policy.partnerOf(actor));
    return this.prisma.scoped(actor.householdId, async (tx) => {
      const where = { householdId: actor.householdId, ownerId: { in: owners }, deletedAt: null };
      const [accounts, holdings, assets, liabilities] = await Promise.all([
        tx.financialAccount.findMany({ where: { ...where, includeInNetWorth: true, isArchived: false } }),
        tx.investmentHolding.findMany({ where }),
        tx.asset.findMany({ where }),
        tx.liability.findMany({ where }),
      ]);
      const cash = accounts.filter((a) => a.type === "BANK" || a.type === "CASH").reduce((s, a) => s + n(a.currentBalance), 0);
      const cardDebt = accounts.filter((a) => a.type === "CARD").reduce((s, a) => s + n(a.currentDebt), 0);
      const investments = holdings.reduce((s, h) => s + n(h.quantity) * n(h.currentPrice), 0);
      const realEstate = assets.filter((a) => a.type === "REAL_ESTATE").reduce((s, a) => s + share(a.currentValue, a.ownershipPct), 0);
      const otherAssets = assets.filter((a) => a.type !== "REAL_ESTATE").reduce((s, a) => s + share(a.currentValue, a.ownershipPct), 0);
      const debts = liabilities.reduce((s, l) => s + share(l.outstanding, l.ownershipPct), 0) + cardDebt;
      const totalAssets = cash + investments + realEstate + otherAssets;
      const round = (x: number) => fromCents(toCents(x));
      return {
        assets: { cash: round(cash), investments: round(investments), realEstate: round(realEstate), other: round(otherAssets), total: round(totalAssets) },
        liabilities: { total: round(debts), items: liabilities.map((l) => ({ id: l.id, name: l.name, type: l.type, outstanding: n(l.outstanding) })) },
        netWorth: round(totalAssets - debts),
      };
    });
  }

  async history(actor: Actor, view: ViewMode, months = 24) {
    const ownerId = view === "joint" ? null : view === "personal" ? actor.userId : await this.policy.partnerOf(actor);
    const since = new Date(); since.setMonth(since.getMonth() - months);
    const rows = await this.prisma.scoped(actor.householdId, (tx) =>
      tx.netWorthSnapshot.findMany({ where: { householdId: actor.householdId, ownerId, date: { gte: since } }, orderBy: { date: "asc" } }),
    );
    const first = rows[0], last = rows[rows.length - 1];
    const yearAgo = rows.find((r) => r.date >= new Date(new Date().setFullYear(new Date().getFullYear() - 1)));
    return {
      points: rows.map((r) => ({ date: r.date, netWorth: n(r.netWorth), assets: n(r.cash) + n(r.investments) + n(r.realEstate) + n(r.otherAssets), liabilities: n(r.liabilities) })),
      growthTotalPct: first && last ? growthPct(toCents(n(first.netWorth)), toCents(n(last.netWorth))) : 0,
      growth12mPct: yearAgo && last ? growthPct(toCents(n(yearAgo.netWorth)), toCents(n(last.netWorth))) : 0,
    };
  }

  /** Job mensal (dia 1, 02:00 Europe/Lisbon): grava snapshots pessoais e conjunto. */
  async snapshotAll(householdId: string, users: string[]) {
    for (const [ownerId, view] of [...users.map((u) => [u, "personal"] as const), [null, "joint"] as const]) {
      const actor: Actor = { userId: ownerId ?? users[0], householdId, platform: "WEB" };
      const c = await this.current(actor, view);
      const date = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      await this.prisma.scoped(householdId, (tx) =>
        tx.netWorthSnapshot.upsert({
          where: { householdId_ownerId_date: { householdId, ownerId: ownerId as string, date } },
          create: { householdId, ownerId, date, cash: c.assets.cash, investments: c.assets.investments, realEstate: c.assets.realEstate, otherAssets: c.assets.other, liabilities: c.liabilities.total, netWorth: c.netWorth },
          update: { cash: c.assets.cash, investments: c.assets.investments, realEstate: c.assets.realEstate, otherAssets: c.assets.other, liabilities: c.liabilities.total, netWorth: c.netWorth },
        }),
      );
    }
  }
}
