import { Module } from "@nestjs/common";
import { APP_GUARD, APP_INTERCEPTOR, APP_FILTER } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { PrismaService } from "./prisma/prisma.service";
import { HealthController } from "./health/health.controller";
import { AuthGuard } from "./auth/auth.guard";
import { AuthController } from "./auth/auth.controller";
import { AuthService } from "./auth/auth.service";
import { AuditInterceptor } from "./common/audit.interceptor";
import { ZodExceptionFilter } from "./common/zod.filter";
import { PolicyService } from "./common/policy.service";
import { CryptoService } from "./security/crypto.service";
import { TransactionsController } from "./transactions/transactions.controller";
import { TransactionsService } from "./transactions/transactions.service";
import { SettlementsController } from "./settlements/settlements.controller";
import { SettlementsService } from "./settlements/settlements.service";
import { BudgetsController } from "./budgets/budgets.controller";
import { BudgetsService } from "./budgets/budgets.service";
import { GoalsController } from "./goals/goals.controller";
import { DashboardsController } from "./dashboards/dashboards.controller";
import { DashboardsService } from "./dashboards/dashboards.service";
import { NetWorthService } from "./networth/networth.service";
import { NetWorthController } from "./networth/networth.controller";
import { InvestmentsController } from "./investments/investments.controller";
import { DocumentsController } from "./documents/documents.controller";
import { DocumentsService } from "./documents/documents.service";
import { OcrService } from "./documents/ocr.service";
import { CopilotController } from "./copilot/copilot.controller";
import { CopilotService } from "./copilot/copilot.service";
import { CopilotTools } from "./copilot/copilot.tools";
import { ExportsController } from "./exports/exports.controller";
import { CatalogController } from "./catalog/catalog.controller";
import { MailerService } from "./mail/mailer.service";
import { NotificationsService } from "./notifications/notifications.service";
import { NotificationsController } from "./notifications/notifications.controller";
import { BudgetAlertsService } from "./budgets/budget-alerts.service";

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: Number(process.env.RATE_LIMIT ?? 120) }])],
  controllers: [
    HealthController,
    AuthController, TransactionsController, SettlementsController, BudgetsController, GoalsController,
    DashboardsController, NetWorthController, InvestmentsController, DocumentsController, CopilotController, ExportsController, CatalogController, NotificationsController,
  ],
  providers: [
    PrismaService, AuthService, MailerService, NotificationsService, BudgetAlertsService, PolicyService, CryptoService, TransactionsService, SettlementsService, BudgetsService,
    DashboardsService, NetWorthService, DocumentsService, OcrService, CopilotService, CopilotTools,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_FILTER, useClass: ZodExceptionFilter },
  ],
})
export class AppModule {}
