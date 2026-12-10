import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export interface NewNotification {
  userId: string;
  kind: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  dedupeKey?: string;
}

const EXPO_PUSH_URL = process.env.EXPO_PUSH_URL ?? "https://exp.host/--/api/v2/push/send";

@Injectable()
export class NotificationsService {
  private log = new Logger(NotificationsService.name);
  constructor(private prisma: PrismaService) {}

  /** Cria a notificação (idempotente por dedupeKey) e envia push para os dispositivos do utilizador. */
  async notify(n: NewNotification): Promise<boolean> {
    try {
      const created = await this.prisma.notification.create({
        data: { userId: n.userId, kind: n.kind, title: n.title, body: n.body, data: n.data as Prisma.InputJsonValue, dedupeKey: n.dedupeKey },
      });
      await this.push(n.userId, created.id, n);
      return true;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false; // já notificado
      throw e;
    }
  }

  private async push(userId: string, notificationId: string, n: NewNotification) {
    const tokens = await this.prisma.pushToken.findMany({ where: { userId } });
    if (!tokens.length || process.env.PUSH_DISABLED === "1") return;
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(tokens.map((t) => ({ to: t.token, title: n.title, body: n.body, data: { ...n.data, notificationId }, sound: "default" }))),
      });
      const json: any = await res.json().catch(() => ({}));
      // Remove tokens inválidos (app desinstalada)
      const dead = (json.data ?? []).map((r: any, i: number) => (r?.details?.error === "DeviceNotRegistered" ? tokens[i].token : null)).filter(Boolean);
      if (dead.length) await this.prisma.pushToken.deleteMany({ where: { token: { in: dead } } });
      await this.prisma.notification.update({ where: { id: notificationId }, data: { pushedAt: new Date() } });
    } catch (e) {
      this.log.warn(`Push falhou: ${(e as Error).message}`);
    }
  }

  list(userId: string, unreadOnly = false) {
    return this.prisma.notification.findMany({ where: { userId, readAt: unreadOnly ? null : undefined }, orderBy: { createdAt: "desc" }, take: 50 });
  }

  markRead(userId: string, id?: string) {
    return this.prisma.notification.updateMany({ where: { userId, id, readAt: null }, data: { readAt: new Date() } });
  }

  registerToken(userId: string, token: string, platform: string) {
    return this.prisma.pushToken.upsert({ where: { token }, create: { userId, token, platform }, update: { userId, platform, lastSeenAt: new Date() } });
  }

  removeToken(userId: string, token: string) {
    return this.prisma.pushToken.deleteMany({ where: { userId, token } });
  }
}
