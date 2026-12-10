import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { canConfigure } from "@fc/domain";
import { AuthService } from "./auth.service";
import { IS_PUBLIC, WEB_ONLY } from "./decorators";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private reflector: Reflector, private auth: AuthService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) throw new UnauthorizedException();
    const claims = await this.auth.verifyAccessToken(header.slice(7)).catch(() => {
      throw new UnauthorizedException("Token inválido ou expirado");
    });
    req.actor = { userId: claims.sub, householdId: claims.hid, platform: claims.plt };
    req.mfa = claims.amr?.includes("mfa") ?? false;

    if (this.reflector.getAllAndOverride<boolean>(WEB_ONLY, targets)) {
      const d = canConfigure(req.actor);
      if (!d.allowed) throw new ForbiddenException(d.reason);
    }
    return true;
  }
}
