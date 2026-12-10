import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { z } from "zod";
import type { Actor } from "@fc/domain";
import { AuthService } from "./auth.service";
import { CurrentActor, Public } from "./decorators";
import type { AuthedRequest } from "./auth.types";

const password = z.string().min(10, "A password deve ter pelo menos 10 caracteres").max(200);
const clientId = z.enum(["web", "mobile"]);
const LoginDto = z.object({ email: z.string().email(), password: z.string().min(1), clientId, deviceName: z.string().max(80).optional() });
const MfaDto = z.object({ mfaToken: z.string(), code: z.string().min(6).max(12) });
const RefreshDto = z.object({ refreshToken: z.string().min(20) });
const RegisterDto = z.object({ name: z.string().min(1).max(60), email: z.string().email(), password, householdName: z.string().max(80).optional(), clientId });
const AcceptDto = z.object({ token: z.string().min(20), name: z.string().min(1).max(60), password, clientId });
const ResetDto = z.object({ token: z.string().min(20), password });
const ChangeDto = z.object({ current: z.string(), next: password });
const CodeDto = z.object({ code: z.string().min(6).max(12) });

/** Limite por IP para rotas de autenticação (configurável para CI: AUTH_RATE_LIMIT). */
const authLimit = (n: number) => () => Number(process.env.AUTH_RATE_LIMIT ?? n);

const info = (req: Request, deviceName?: string) => ({ ip: req.ip, userAgent: req.headers["user-agent"], deviceName });

@Controller("auth")
export class AuthController {
  constructor(private auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: authLimit(5), ttl: 60_000 } })
  @Post("login")
  login(@Body() body: unknown, @Req() req: Request) {
    const dto = LoginDto.parse(body);
    return this.auth.login(dto.email, dto.password, dto.clientId, info(req, dto.deviceName));
  }

  @Public()
  @Throttle({ default: { limit: authLimit(5), ttl: 60_000 } })
  @Post("mfa/verify")
  mfa(@Body() body: unknown, @Req() req: Request) {
    const dto = MfaDto.parse(body);
    return this.auth.verifyMfa(dto.mfaToken, dto.code, info(req));
  }

  @Public()
  @Throttle({ default: { limit: authLimit(30), ttl: 60_000 } })
  @Post("refresh")
  refresh(@Body() body: unknown, @Req() req: Request) {
    return this.auth.refresh(RefreshDto.parse(body).refreshToken, info(req));
  }

  @Public()
  @Post("logout")
  logout(@Body() body: unknown) {
    return this.auth.logout(RefreshDto.parse(body).refreshToken);
  }

  @Public()
  @Throttle({ default: { limit: authLimit(3), ttl: 60_000 } })
  @Post("register")
  register(@Body() body: unknown, @Req() req: Request) {
    return this.auth.register(RegisterDto.parse(body), info(req));
  }

  @Public()
  @Throttle({ default: { limit: authLimit(5), ttl: 60_000 } })
  @Post("invites/accept")
  accept(@Body() body: unknown, @Req() req: Request) {
    return this.auth.acceptInvite(AcceptDto.parse(body), info(req));
  }

  @Public()
  @Throttle({ default: { limit: authLimit(3), ttl: 60_000 } })
  @Post("password/forgot")
  forgot(@Body() body: unknown) {
    return this.auth.forgotPassword(z.object({ email: z.string().email() }).parse(body).email);
  }

  @Public()
  @Throttle({ default: { limit: authLimit(5), ttl: 60_000 } })
  @Post("password/reset")
  reset(@Body() body: unknown) {
    const dto = ResetDto.parse(body);
    return this.auth.resetPassword(dto.token, dto.password);
  }

  @Post("password/change")
  change(@CurrentActor() a: Actor, @Body() body: unknown) {
    const dto = ChangeDto.parse(body);
    return this.auth.changePassword(a.userId, dto.current, dto.next);
  }

  @Post("mfa/enroll")
  enroll(@CurrentActor() a: Actor) {
    return this.auth.enrollMfa(a.userId);
  }

  @Post("mfa/activate")
  activate(@CurrentActor() a: Actor, @Body() body: unknown) {
    return this.auth.activateMfa(a.userId, CodeDto.parse(body).code);
  }

  @Post("mfa/disable")
  disable(@CurrentActor() a: Actor, @Body() body: unknown) {
    return this.auth.disableMfa(a.userId, CodeDto.parse(body).code);
  }

  @Post("invites")
  invite(@CurrentActor() a: Actor, @Body() body: unknown) {
    return this.auth.invite(a, z.object({ email: z.string().email() }).parse(body).email);
  }

  @Get("sessions")
  sessions(@CurrentActor() a: Actor) {
    return this.auth.listSessions(a.userId);
  }

  @Delete("sessions/:familyId")
  revoke(@CurrentActor() a: Actor, @Param("familyId", ParseUUIDPipe) familyId: string) {
    return this.auth.revokeSession(a.userId, familyId);
  }
}

export type { AuthedRequest };
