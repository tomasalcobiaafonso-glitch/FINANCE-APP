import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import { Public } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";

/** Sondas de liveness/readiness das Container Apps e smoke pós-deploy. Não expõe versões nem detalhes internos. */
@Controller("health")
export class HealthController {
  constructor(private prisma: PrismaService) {}

  @Public()
  @SkipThrottle()
  @Get()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({ status: "degraded" });
    }
    return { status: "ok" };
  }
}
