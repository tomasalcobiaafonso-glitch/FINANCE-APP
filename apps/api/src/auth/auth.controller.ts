import { Body, Controller, Post } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import type { Actor } from "@fc/domain";
import { AuthService } from "./auth.service";
import { CurrentActor, Public } from "./decorators";

const LoginDto = z.object({ email: z.string().email(), password: z.string().min(8), clientId: z.enum(["web", "mobile"]) });
const MfaDto = z.object({ mfaToken: z.string(), code: z.string().min(6).max(12) });

@Controller("auth")
export class AuthController {
  constructor(private auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("login")
  login(@Body() body: unknown) {
    const dto = LoginDto.parse(body);
    return this.auth.login(dto.email, dto.password, dto.clientId);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("mfa/verify")
  mfa(@Body() body: unknown) {
    const dto = MfaDto.parse(body);
    return this.auth.verifyMfa(dto.mfaToken, dto.code);
  }

  @Post("mfa/enroll")
  enroll(@CurrentActor() actor: Actor) {
    return this.auth.enrollMfa(actor.userId);
  }
}
