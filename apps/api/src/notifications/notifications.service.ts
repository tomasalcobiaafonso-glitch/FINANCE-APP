import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import webpush from "web-push";
import { PrismaService } from "../prisma/prisma.service";

export interface NewNotification {
  userId: string;
  kind: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  dedupeKey?: string;
}

/** Chaves VAPID (geradas uma vez: `npx web-push generate-vapid-keys`). Sem elas, as notificações ficam só na caixa da app. */
const vapid = () => {
  const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  return pub && priv ? { pub, priv, subject: process.env.VAPID_SUBJECT ?? "mailto:admin@financas.local" } : null;
};

export interface WebPushSubscription { endpoint: string; keys: { p256dh: string; auth: string } }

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
    const keys = vapid();
    if (!keys || process.env.PUSH_DISABLED === "1") return;
    const subs = await this.prisma.pushToken.findMany({ where: { userId, p256dh: { not: null } } });
    if (!subs.length) return;
    const payload = JSON.stringify({ title: n.title, body: n.body, url: (n.data?.url as string) ?? "/", tag: n.dedupeKey ?? notificationId });
    let delivered = false;
    await Promise.all(subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.token, keys: { p256dh: s.p256dh!, auth: s.auth! } }, payload, {
          vapidDetails: { subject: keys.subject, publicKey: keys.pub, privateKey: keys.priv }, TTL: 60 * 60 * 24,
        });
        delivered = true;
      } catch (e: any) {
        // 404/410: subscrição expirada (app desinstalada ou permissões retiradas) → remover
        if (e?.statusCode === 404 || e?.statusCode === 410) await this.prisma.pushToken.delete({ where: { id: s.id } }).catch(() => {});
        else this.log.warn(`Push falhou: ${e?.message}`);
      }
    }));
    if (delivered) await this.prisma.notification.update({ where: { id: notificationId }, data: { pushedAt: new Date() } });
  }

  publicKey() {
    return { publicKey: vapid()?.pub ?? null };
  }

  list(userId: string, unreadOnly = false) {
    return this.prisma.notification.findMany({ where: { userId, readAt: unreadOnly ? null : undefined }, orderBy: { createdAt: "desc" }, take: 50 });
  }

  markRead(userId: string, id?: string) {
    return this.prisma.notification.updateMany({ where: { userId, id, readAt: null }, data: { readAt: new Date() } });
  }

  subscribe(userId: string, sub: WebPushSubscription, userAgent?: string) {
    const data = { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth, platform: "web", userAgent: userAgent?.slice(0, 200), lastSeenAt: new Date() };
    return this.prisma.pushToken.upsert({ where: { token: sub.endpoint }, create: { token: sub.endpoint, ...data }, update: data, select: { id: true } });
  }

  unsubscribe(userId: string, endpoint: string) {
    return this.prisma.pushToken.deleteMany({ where: { userId, token: endpoint } });
  }

  /** Envia uma notificação de teste (botão nas Definições). */
  async test(userId: string) {
    await this.notify({ userId, kind: "test", title: "Notificações ativas ✅", body: "Vais receber aqui os alertas de orçamento.", data: { url: "/orcamentos" } });
    return { ok: true, push: !!vapid() };
  }
}
