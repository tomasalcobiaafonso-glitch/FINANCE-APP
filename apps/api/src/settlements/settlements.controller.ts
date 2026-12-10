import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import { z } from "zod";
import type { Actor } from "@fc/domain";
import { CurrentActor } from "../auth/decorators";
import { SettlementsService } from "./settlements.service";

const Period = z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() });
const SettleDto = z.object({ toUserId: z.string().uuid(), amount: z.coerce.number().positive(), date: z.coerce.date().optional(), note: z.string().max(200).optional() });

@Controller("settlements")
export class SettlementsController {
  constructor(private svc: SettlementsService) {}

  @Get("balance")
  balance(@CurrentActor() actor: Actor, @Query() q: unknown) {
    const p = Period.parse(q);
    return this.svc.balance(actor, p.from, p.to);
  }

  @Post()
  settle(@CurrentActor() actor: Actor, @Body() body: unknown) {
    return this.svc.settle(actor, SettleDto.parse(body));
  }
}
