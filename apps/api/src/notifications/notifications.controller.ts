import { Body, Controller, Delete, Get, Headers, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { z } from "zod";
import type { Actor } from "@fc/domain";
import { CurrentActor } from "../auth/decorators";
import { NotificationsService } from "./notifications.service";

// Subscrição Web Push tal como o browser a devolve (PushSubscription.toJSON()). Só endpoints HTTPS.
const SubscriptionDto = z.object({
  endpoint: z.string().url().startsWith("https://", "Endpoint de push inválido").max(1000),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
});

@Controller()
export class NotificationsController {
  constructor(private svc: NotificationsService) {}

  @Get("notifications")
  list(@CurrentActor() a: Actor, @Query("unread") unread?: string) {
    return this.svc.list(a.userId, unread === "true");
  }

  @Post("notifications/:id/read")
  read(@CurrentActor() a: Actor, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.markRead(a.userId, id);
  }

  @Post("notifications/read-all")
  readAll(@CurrentActor() a: Actor) {
    return this.svc.markRead(a.userId);
  }

  @Get("push/key")
  key() {
    return this.svc.publicKey();
  }

  @Post("push/subscriptions")
  subscribe(@CurrentActor() a: Actor, @Body() body: unknown, @Headers("user-agent") ua?: string) {
    return this.svc.subscribe(a.userId, SubscriptionDto.parse(body), ua);
  }

  @Delete("push/subscriptions")
  unsubscribe(@CurrentActor() a: Actor, @Body() body: unknown) {
    return this.svc.unsubscribe(a.userId, z.object({ endpoint: z.string() }).parse(body).endpoint);
  }

  @Post("push/test")
  test(@CurrentActor() a: Actor) {
    return this.svc.test(a.userId);
  }
}
