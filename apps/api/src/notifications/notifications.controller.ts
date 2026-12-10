import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { z } from "zod";
import type { Actor } from "@fc/domain";
import { CurrentActor } from "../auth/decorators";
import { NotificationsService } from "./notifications.service";

const TokenDto = z.object({ token: z.string().regex(/^Expo(nent)?PushToken\[.+\]$/, "Token Expo inválido"), platform: z.enum(["ios", "android"]) });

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

  @Post("devices/push-token")
  register(@CurrentActor() a: Actor, @Body() body: unknown) {
    const dto = TokenDto.parse(body);
    return this.svc.registerToken(a.userId, dto.token, dto.platform);
  }

  @Delete("devices/push-token")
  remove(@CurrentActor() a: Actor, @Body() body: unknown) {
    return this.svc.removeToken(a.userId, z.object({ token: z.string() }).parse(body).token);
  }
}
