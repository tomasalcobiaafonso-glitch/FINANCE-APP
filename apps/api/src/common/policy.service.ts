import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Action, Actor, can, OwnedRecord } from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class PolicyService {
  constructor(private prisma: PrismaService) {}

  async assert(actor: Actor, action: Action, record: OwnedRecord | null) {
    if (!record) throw new NotFoundException();
    const household = await this.prisma.household.findUniqueOrThrow({ where: { id: actor.householdId }, select: { allowMutualEdit: true } });
    const d = can(actor, action, record, household);
    if (!d.allowed) {
      // Registos de outro agregado respondem 404 (não revelar existência)
      if (record.householdId !== actor.householdId) throw new NotFoundException();
      throw new ForbiddenException(d.reason);
    }
  }

  async partnerOf(actor: Actor): Promise<string> {
    const p = await this.prisma.user.findFirst({ where: { householdId: actor.householdId, id: { not: actor.userId } }, select: { id: true } });
    return p?.id ?? actor.userId;
  }
}
