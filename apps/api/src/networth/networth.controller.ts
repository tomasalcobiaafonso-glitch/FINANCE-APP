import { Controller, Get, Query } from "@nestjs/common";
import { z } from "zod";
import type { Actor } from "@fc/domain";
import { CurrentActor } from "../auth/decorators";
import { NetWorthService } from "./networth.service";

const View = z.object({ view: z.enum(["personal", "partner", "joint"]).default("joint"), months: z.coerce.number().default(24) });

@Controller("net-worth")
export class NetWorthController {
  constructor(private svc: NetWorthService) {}

  @Get()
  current(@CurrentActor() actor: Actor, @Query() q: unknown) {
    return this.svc.current(actor, View.parse(q).view);
  }

  @Get("history")
  history(@CurrentActor() actor: Actor, @Query() q: unknown) {
    const v = View.parse(q);
    return this.svc.history(actor, v.view, v.months);
  }
}
