import { Body, Controller, Get, Put, Query, Param } from "@nestjs/common";
import { z } from "zod";
import type { Actor } from "@fc/domain";
import { CurrentActor, WebOnly } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { DashboardsService } from "./dashboards.service";

const View = z.object({ view: z.enum(["personal", "partner", "joint"]).default("joint") });
const Layout = z.object({ platform: z.enum(["WEB", "MOBILE"]), layout: z.array(z.object({ widget: z.string(), x: z.number(), y: z.number(), w: z.number(), h: z.number(), config: z.any().optional() })) });

@Controller("dashboards")
export class DashboardsController {
  constructor(private svc: DashboardsService, private prisma: PrismaService) {}

  @Get("daily") daily(@CurrentActor() a: Actor, @Query() q: unknown) { return this.svc.daily(a, View.parse(q).view); }
  @Get("monthly") monthly(@CurrentActor() a: Actor, @Query() q: unknown) { return this.svc.monthly(a, View.parse(q).view); }
  @Get("kpis") kpis(@CurrentActor() a: Actor, @Query() q: unknown) { return this.svc.kpis(a, View.parse(q).view); }
  @Get("couple") couple(@CurrentActor() a: Actor) { return this.svc.couple(a); }

  @WebOnly()
  @Put("layouts/:dashboard")
  saveLayout(@CurrentActor() a: Actor, @Param("dashboard") dashboard: string, @Body() body: unknown) {
    const dto = Layout.parse(body);
    return this.prisma.dashboardLayout.upsert({
      where: { userId_dashboard_platform: { userId: a.userId, dashboard, platform: dto.platform } },
      create: { userId: a.userId, dashboard, platform: dto.platform, layout: dto.layout },
      update: { layout: dto.layout },
    });
  }
}
