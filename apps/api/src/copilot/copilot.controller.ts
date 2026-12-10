import { Body, Controller, Post } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import type { Actor } from "@fc/domain";
import { CurrentActor } from "../auth/decorators";
import { CopilotService } from "./copilot.service";

const Ask = z.object({ question: z.string().min(2).max(1000), threadId: z.string().uuid().optional() });

@Controller("copilot")
export class CopilotController {
  constructor(private svc: CopilotService) {}

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post("ask")
  ask(@CurrentActor() actor: Actor, @Body() body: unknown) {
    const dto = Ask.parse(body);
    return this.svc.ask(actor, dto.question, dto.threadId);
  }
}
