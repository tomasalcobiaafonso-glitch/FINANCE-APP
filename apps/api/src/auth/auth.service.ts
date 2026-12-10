import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { SignJWT, jwtVerify } from "jose";
import * as argon2 from "argon2";
import { authenticator } from "otplib";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, type Platform } from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";
import { CryptoService } from "../security/crypto.service";
import { MailerService } from "../mail/mailer.service";

export interface AccessClaims {
  sub: string;
  hid: string;
  plt: Platform;
  amr?: string[];
}

interface ClientInfo {
  ip?: string;
  userAgent?: string;
  deviceName?: string;
}

const secret = () => new TextEncoder().encode(process.env.AUTH_SECRET ?? "dev-secret-change-me");
const ISSUER = process.env.JWT_ISSUER ?? "financas-casal";
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const CLIENTS: Record<string, Platform> = { web: "WEB", mobile: "MOBILE" };
const REFRESH_DAYS: Record<Platform, number> = { WEB: 14, MOBILE: 90 };
const RESET_TTL_MIN = 30;
/** Validade do access token (curta; configurável para testes de expiração). */
const ACCESS_TTL = () => process.env.ACCESS_TOKEN_TTL ?? "15m";
const ACCESS_TTL_SECONDS = () => {
  const m = ACCESS_TTL().match(/^(\d+)([smh])$/);
  return m ? Number(m[1]) * { s: 1, m: 60, h: 3600 }[m[2] as "s" | "m" | "h"] : 900;
};
/**
 * Janela em que um refresh token acabado de rodar ainda é aceite (pedidos paralelos do browser
 * com o mesmo cookie). Fora dela, a reutilização é tratada como roubo e revoga a família.
 */
const REUSE_GRACE_MS = () => Number(process.env.REFRESH_REUSE_GRACE_S ?? 10) * 1000;
// ±1 passo de 30 s para tolerar relógios dessincronizados
authenticator.options = { window: 1 };
const INVITE_TTL_DAYS = 7;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const token = () => randomBytes(32).toString("base64url");

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private crypto: CryptoService, private mailer: MailerService) {}

  // ------------------------------------------------------------------ login

  async login(email: string, password: string, clientId: string, info: ClientInfo = {}) {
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
    return this.issue(user.id, user.householdId, platform, ["pwd"], info);
  }

  async verifyMfa(mfaToken: string, code: string, info: ClientInfo = {}) {
    const { payload } = await jwtVerify(mfaToken, secret(), { issuer: ISSUER, audience: "mfa" }).catch(() => {
      throw new UnauthorizedException("Sessão MFA expirada");
    });
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: payload.sub! } });
    if (!(await this.checkSecondFactor(user, code))) throw new UnauthorizedException("Código MFA inválido");
    return this.issue(user.id, user.householdId, payload.plt as Platform, ["pwd", "mfa"], info);
  }

  // ------------------------------------------------------------------ sessões (refresh rotativo)

  /**
   * Roda o refresh token. Se for apresentado um token já rodado (possível roubo),
   * revoga toda a família de sessões e obriga a novo login.
   */
  async refresh(refreshToken: string, info: ClientInfo = {}) {
    const session = await this.prisma.session.findUnique({ where: { sessionToken: sha256(refreshToken) }, include: { user: true } });
    if (!session || session.revokedAt || session.expires < new Date()) throw new UnauthorizedException("Sessão inválida");
    if (session.rotatedAt && Date.now() - session.rotatedAt.getTime() > REUSE_GRACE_MS()) {
      await this.prisma.session.updateMany({ where: { familyId: session.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit(session.user.householdId, session.userId, "auth.refresh_reuse_detected", { familyId: session.familyId }, info);
      throw new UnauthorizedException("Sessão revogada por segurança");
    }
    const amr = session.mfa ? ["pwd", "mfa"] : ["pwd"];
    const next = token();
    await this.prisma.$transaction([
      this.prisma.session.update({ where: { id: session.id }, data: { rotatedAt: session.rotatedAt ?? new Date() } }),
      this.prisma.session.create({
        data: {
          userId: session.userId, familyId: session.familyId, platform: session.platform, mfa: session.mfa, sessionToken: sha256(next),
          expires: session.expires, deviceName: session.deviceName, ip: info.ip, userAgent: info.userAgent,
        },
      }),
    ]);
    const accessToken = await this.sign({ sub: session.userId, hid: session.user.householdId, plt: session.platform, amr }, ACCESS_TTL(), "api");
    return { accessToken, refreshToken: next, expiresIn: ACCESS_TTL_SECONDS() };
  }

  async logout(refreshToken: string) {
    const s = await this.prisma.session.findUnique({ where: { sessionToken: sha256(refreshToken) } });
    if (s) await this.prisma.session.updateMany({ where: { familyId: s.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
    return { ok: true };
  }

  async listSessions(userId: string) {
    const rows = await this.prisma.session.findMany({
      where: { userId, revokedAt: null, rotatedAt: null, expires: { gt: new Date() } },
      // Uma linha por dispositivo: renovações paralelas dentro da janela de tolerância criam irmãos na mesma família
      distinct: ["familyId"],
      orderBy: [{ lastUsedAt: "desc" }, { createdAt: "desc" }],
      select: { id: true, familyId: true, platform: true, deviceName: true, ip: true, userAgent: true, createdAt: true, lastUsedAt: true },
    });
    return rows;
  }

  async revokeSession(userId: string, familyId: string) {
    await this.prisma.session.updateMany({ where: { userId, familyId, revokedAt: null }, data: { revokedAt: new Date() } });
    return { ok: true };
  }

  // ------------------------------------------------------------------ MFA

  async enrollMfa(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.mfaEnabled) throw new ConflictException("MFA já está ativo");
    const totpSecret = authenticator.generateSecret();
    await this.prisma.user.update({ where: { id: userId }, data: { mfaSecretEnc: this.crypto.encrypt(totpSecret) } });
    return { otpauthUrl: authenticator.keyuri(user.email, "Finanças Casal", totpSecret), secret: totpSecret };
  }

  /** Confirma o primeiro código, ativa o MFA e devolve 10 códigos de recuperação (mostrados uma vez). */
  async activateMfa(userId: string, code: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.mfaSecretEnc || !(await this.checkSecondFactor(user, code))) throw new BadRequestException("Código inválido");
    const codes = Array.from({ length: 10 }, () => randomBytes(5).toString("hex"));
    await this.prisma.$transaction([
      this.prisma.recoveryCode.deleteMany({ where: { userId } }),
      this.prisma.recoveryCode.createMany({ data: codes.map((c) => ({ userId, codeHash: sha256(c) })) }),
      this.prisma.user.update({ where: { id: userId }, data: { mfaEnabled: true } }),
    ]);
    return { recoveryCodes: codes };
  }

  async disableMfa(userId: string, code: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await this.checkSecondFactor(user, code))) throw new BadRequestException("Código inválido");
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { mfaEnabled: false, mfaSecretEnc: null, mfaLastStep: null } }),
      this.prisma.recoveryCode.deleteMany({ where: { userId } }),
      // Edição mútua exige MFA de ambos → desliga-se automaticamente
      this.prisma.household.update({ where: { id: user.householdId }, data: { allowMutualEdit: false } }),
    ]);
    return { ok: true };
  }

  // ------------------------------------------------------------------ password

  /** Resposta sempre igual (não revela se o email existe). */
  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (user) {
      const t = token();
      await this.prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash: sha256(t), expiresAt: new Date(Date.now() + RESET_TTL_MIN * 60_000) } });
      await this.mailer.send({
        to: user.email,
        subject: "Recuperar password — Finanças Casal",
        text: `Olá ${user.name},\n\nPara definir uma nova password abra:\n${APP_URL}/recuperar/${t}\n\nO link expira em ${RESET_TTL_MIN} minutos. Se não pediu isto, ignore este email.`,
      });
    }
    return { ok: true };
  }

  async resetPassword(t: string, password: string) {
    const row = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(t) }, include: { user: true } });
    if (!row || row.usedAt || row.expiresAt < new Date()) throw new BadRequestException("Link inválido ou expirado");
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: row.userId }, data: { passwordHash: await argon2.hash(password) } }),
      this.prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
      // Invalida todas as sessões existentes
      this.prisma.session.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit(row.user.householdId, row.userId, "auth.password_reset", {}, {});
    return { ok: true };
  }

  async changePassword(userId: string, current: string, next: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.passwordHash || !(await argon2.verify(user.passwordHash, current))) throw new BadRequestException("Password atual incorreta");
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await argon2.hash(next) } });
    return { ok: true };
  }

  // ------------------------------------------------------------------ onboarding

  /** Cria o agregado, o primeiro utilizador e as categorias PT por defeito. */
  async register(dto: { name: string; email: string; password: string; householdName?: string; clientId: string }, info: ClientInfo = {}) {
    const platform = CLIENTS[dto.clientId];
    if (!platform) throw new UnauthorizedException("Cliente desconhecido");
    // App privada: só a primeira pessoa se regista; a segunda entra por convite (ALLOW_REGISTRATION=1 reabre, p.ex. nos testes)
    if (process.env.ALLOW_REGISTRATION !== "1" && (await this.prisma.user.count()) > 0)
      throw new ForbiddenException("O registo está fechado. Peça um convite a quem já usa a app.");
    const email = dto.email.toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) throw new ConflictException("Já existe uma conta com este email");
    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.$transaction(async (tx) => {
      const household = await tx.household.create({ data: { name: dto.householdName ?? `Casa de ${dto.name}` } });
      await tx.$executeRaw`SELECT set_config('app.household_id', ${household.id}, true)`;
      await seedCategories(tx, household.id);
      const u = await tx.user.create({ data: { householdId: household.id, email, name: dto.name, passwordHash } });
      await tx.financialAccount.create({ data: { householdId: household.id, ownerId: u.id, type: "CASH", name: "Carteira", cashKind: "WALLET" } });
      return u;
    });
    return this.issue(user.id, user.householdId, platform, ["pwd"], info);
  }

  async invite(actor: { userId: string; householdId: string }, email: string) {
    const members = await this.prisma.user.count({ where: { householdId: actor.householdId } });
    if (members >= 2) throw new ConflictException("O agregado já tem dois membros");
    const inviter = await this.prisma.user.findUniqueOrThrow({ where: { id: actor.userId } });
    const t = token();
    await this.prisma.householdInvite.create({
      data: { householdId: actor.householdId, invitedById: actor.userId, email: email.toLowerCase(), tokenHash: sha256(t), expiresAt: new Date(Date.now() + INVITE_TTL_DAYS * 864e5) },
    });
    await this.mailer.send({
      to: email,
      subject: `${inviter.name} convidou-te para o Finanças Casal`,
      text: `${inviter.name} convidou-te para gerirem juntos as vossas finanças.\n\nAceita aqui: ${APP_URL}/convite/${t}\n\nO convite expira em ${INVITE_TTL_DAYS} dias.`,
    });
    return { ok: true };
  }

  async acceptInvite(dto: { token: string; name: string; password: string; clientId: string }, info: ClientInfo = {}) {
    const platform = CLIENTS[dto.clientId];
    if (!platform) throw new UnauthorizedException("Cliente desconhecido");
    const inv = await this.prisma.householdInvite.findUnique({ where: { tokenHash: sha256(dto.token) } });
    if (!inv || inv.acceptedAt || inv.expiresAt < new Date()) throw new BadRequestException("Convite inválido ou expirado");
    if (await this.prisma.user.findUnique({ where: { email: inv.email } })) throw new ConflictException("Já existe uma conta com este email");
    if ((await this.prisma.user.count({ where: { householdId: inv.householdId } })) >= 2) throw new ConflictException("O agregado já está completo");
    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.create({ data: { householdId: inv.householdId, email: inv.email, name: dto.name, passwordHash } });
      await tx.householdInvite.update({ where: { id: inv.id }, data: { acceptedAt: new Date() } });
      return u;
    });
    return this.issue(user.id, user.householdId, platform, ["pwd"], info);
  }

  // ------------------------------------------------------------------ tokens

  async verifyAccessToken(t: string): Promise<AccessClaims> {
    const { payload } = await jwtVerify(t, secret(), { issuer: ISSUER, audience: "api" });
    return payload as unknown as AccessClaims;
  }

  private async issue(userId: string, householdId: string, platform: Platform, amr: string[], info: ClientInfo) {
    await this.prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
    const accessToken = await this.sign({ sub: userId, hid: householdId, plt: platform, amr }, ACCESS_TTL(), "api");
    const refreshToken = token();
    await this.prisma.session.create({
      data: {
        userId, familyId: randomUUID(), platform, mfa: amr.includes("mfa"), sessionToken: sha256(refreshToken),
        expires: new Date(Date.now() + REFRESH_DAYS[platform] * 864e5), deviceName: info.deviceName, ip: info.ip, userAgent: info.userAgent?.slice(0, 255),
      },
    });
    return { mfaRequired: false as const, accessToken, refreshToken, expiresIn: ACCESS_TTL_SECONDS() };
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

  /** TOTP com proteção anti-replay (cada passo só pode ser usado uma vez) ou código de recuperação de uso único. */
  private async checkSecondFactor(user: { id: string; mfaSecretEnc: string | null; mfaLastStep?: number | null }, code: string) {
    const s = user.mfaSecretEnc ? this.crypto.decrypt(user.mfaSecretEnc) : null;
    if (s && /^\d{6}$/.test(code)) {
      const delta = authenticator.checkDelta(code, s);
      if (delta === null) return false;
      const step = Math.floor(Date.now() / 30_000) + delta;
      // Atualização condicional: falha se este passo (ou posterior) já tiver sido usado — também sob concorrência
      const { count } = await this.prisma.user.updateMany({
        where: { id: user.id, OR: [{ mfaLastStep: null }, { mfaLastStep: { lt: step } }] },
        data: { mfaLastStep: step },
      });
      return count === 1;
    }
    const rc = await this.prisma.recoveryCode.findFirst({ where: { userId: user.id, codeHash: sha256(code), usedAt: null } });
    if (!rc) return false;
    await this.prisma.recoveryCode.update({ where: { id: rc.id }, data: { usedAt: new Date() } });
    return true;
  }

  private audit(householdId: string, userId: string, action: string, after: object, info: ClientInfo) {
    return this.prisma.scoped(householdId, (tx) => tx.auditLog.create({ data: { householdId, userId, action, after, ip: info.ip, userAgent: info.userAgent?.slice(0, 255) } }));
  }

  assertMfa(mfa: boolean) {
    if (!mfa) throw new ForbiddenException("Esta ação exige sessão com autenticação de dois fatores");
  }
}

export async function seedCategories(tx: Prisma.TransactionClient, householdId: string) {
  await tx.category.createMany({
    data: INCOME_CATEGORIES.map((c, i) => ({ householdId, kind: "INCOME" as const, name: c.name, slug: c.slug, icon: c.icon, isSystem: true, sortOrder: i })),
  });
  for (const [i, g] of EXPENSE_CATEGORIES.entries()) {
    const parent = await tx.category.create({
      data: { householdId, kind: "EXPENSE", name: g.name, slug: g.slug, icon: g.icon, color: g.color, isSystem: true, sortOrder: i, isEssential: g.essential ?? false },
    });
    if (g.children?.length)
      await tx.category.createMany({
        data: g.children.map((c, j) => ({ householdId, kind: "EXPENSE" as const, name: c.name, slug: c.slug, parentId: parent.id, isSystem: true, sortOrder: j, isEssential: g.essential ?? false })),
      });
  }
}
