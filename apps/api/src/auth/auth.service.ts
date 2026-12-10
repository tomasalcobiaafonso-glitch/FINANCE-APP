import { Injectable, UnauthorizedException } from "@nestjs/common";
import { SignJWT, jwtVerify } from "jose";
import * as argon2 from "argon2";
import { authenticator } from "otplib";
import { createHash, randomBytes } from "node:crypto";
import type { Platform } from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";
import { CryptoService } from "../security/crypto.service";

export interface AccessClaims {
  sub: string;
  hid: string;
  plt: Platform;
  amr?: string[];
}

const secret = () => new TextEncoder().encode(process.env.AUTH_SECRET ?? "dev-secret-change-me");
const ISSUER = process.env.JWT_ISSUER ?? "financas-casal";

/**
 * A plataforma NÃO é escolhida livremente pelo cliente: vem do client_id registado
 * (web = sessão Auth.js trocada por token; mobile = client "mobile" com PKCE + chave de dispositivo).
 */
const CLIENTS: Record<string, Platform> = { web: "WEB", mobile: "MOBILE" };

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private crypto: CryptoService) {}

  async login(email: string, password: string, clientId: string) {
    const platform = CLIENTS[clientId];
    if (!platform) throw new UnauthorizedException("Cliente desconhecido");
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    // Verificação em tempo constante mesmo quando o utilizador não existe
    const ok = user?.passwordHash ? await argon2.verify(user.passwordHash, password) : (await argon2.hash(password), false);
    if (!user || !ok) throw new UnauthorizedException("Credenciais inválidas");

    if (user.mfaEnabled) {
      const mfaToken = await this.sign({ sub: user.id, hid: user.householdId, plt: platform, amr: ["pwd"] }, "5m", "mfa");
      return { mfaRequired: true as const, mfaToken };
    }
    return this.issue(user.id, user.householdId, platform, ["pwd"]);
  }

  async verifyMfa(mfaToken: string, code: string) {
    const { payload } = await jwtVerify(mfaToken, secret(), { issuer: ISSUER, audience: "mfa" });
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: payload.sub! } });
    const totpSecret = user.mfaSecretEnc ? this.crypto.decrypt(user.mfaSecretEnc) : null;
    const valid = totpSecret ? authenticator.check(code, totpSecret) : false;
    const recovery = valid ? null : await this.consumeRecoveryCode(user.id, code);
    if (!valid && !recovery) throw new UnauthorizedException("Código MFA inválido");
    return this.issue(user.id, user.householdId, payload.plt as Platform, ["pwd", "mfa"]);
  }

  async enrollMfa(userId: string) {
    const totpSecret = authenticator.generateSecret();
    const user = await this.prisma.user.update({ where: { id: userId }, data: { mfaSecretEnc: this.crypto.encrypt(totpSecret) } });
    const codes = Array.from({ length: 10 }, () => randomBytes(5).toString("hex"));
    await this.prisma.recoveryCode.createMany({ data: codes.map((c) => ({ userId, codeHash: sha256(c) })) });
    return { otpauthUrl: authenticator.keyuri(user.email, "Finanças Casal", totpSecret), recoveryCodes: codes };
  }

  async verifyAccessToken(token: string): Promise<AccessClaims> {
    const { payload } = await jwtVerify(token, secret(), { issuer: ISSUER, audience: "api" });
    return payload as unknown as AccessClaims;
  }

  private async issue(userId: string, householdId: string, platform: Platform, amr: string[]) {
    await this.prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
    const accessToken = await this.sign({ sub: userId, hid: householdId, plt: platform, amr }, "15m", "api");
    const refreshToken = randomBytes(32).toString("base64url");
    await this.prisma.session.create({
      data: { userId, sessionToken: sha256(refreshToken), platform, expires: new Date(Date.now() + (platform === "MOBILE" ? 90 : 14) * 864e5) },
    });
    return { mfaRequired: false as const, accessToken, refreshToken, expiresIn: 900 };
  }

  private sign(claims: AccessClaims, ttl: string, audience: string) {
    return new SignJWT({ hid: claims.hid, plt: claims.plt, amr: claims.amr })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(claims.sub)
      .setIssuer(ISSUER)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime(ttl)
      .sign(secret());
  }

  private async consumeRecoveryCode(userId: string, code: string) {
    const rc = await this.prisma.recoveryCode.findFirst({ where: { userId, codeHash: sha256(code), usedAt: null } });
    if (!rc) return null;
    return this.prisma.recoveryCode.update({ where: { id: rc.id }, data: { usedAt: new Date() } });
  }
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
