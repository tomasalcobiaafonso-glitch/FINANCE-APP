import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from "@nestjs/common";
import { Observable, tap } from "rxjs";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthedRequest } from "../auth/auth.types";

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const REDACT = /password|code|token|iban|secret/i;

/** Regista todas as operações de escrita no AuditLog (append-only). */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private log = new Logger("Audit");
  constructor(private prisma: PrismaService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (!MUTATING.has(req.method) || !req.actor) return next.handle();
    const entity = ctx.getClass().name.replace("Controller", "").toLowerCase();
    return next.handle().pipe(
      tap((result: any) => {
        this.prisma
          .scoped(req.actor.householdId, (tx) => tx.auditLog.create({
            data: {
              householdId: req.actor.householdId,
              userId: req.actor.userId,
              action: `${entity}.${ctx.getHandler().name}`,
              entity,
              entityId: (req.params?.id as string | undefined) ?? result?.id ?? null,
              after: redact(req.body),
              ip: req.ip,
              userAgent: req.headers["user-agent"]?.slice(0, 255),
              platform: req.actor.platform,
            },
          }))
          .catch((e) => this.log.error(e));
      }),
    );
  }
}

function redact(body: unknown): any {
  if (!body || typeof body !== "object") return undefined;
  return Object.fromEntries(Object.entries(body).map(([k, v]) => [k, REDACT.test(k) ? "***" : v]));
}
