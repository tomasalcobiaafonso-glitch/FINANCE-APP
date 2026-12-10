import { Injectable, Logger } from "@nestjs/common";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Produção: Azure Communication Services Email (REST, região UE).
 * Desenvolvimento/testes: escreve cada email em MAIL_OUTBOX_DIR/<timestamp>.json.
 */
@Injectable()
export class MailerService {
  private log = new Logger(MailerService.name);

  async send(mail: Mail) {
    const conn = process.env.ACS_CONNECTION_STRING;
    if (!conn) return this.toOutbox(mail);
    const { EmailClient } = await import("@azure/communication-email");
    const client = new EmailClient(conn);
    const poller = await client.beginSend({
      senderAddress: process.env.MAIL_FROM ?? "DoNotReply@financas-casal.pt",
      recipients: { to: [{ address: mail.to }] },
      content: { subject: mail.subject, plainText: mail.text, html: mail.html },
    });
    await poller.pollUntilDone();
  }

  private toOutbox(mail: Mail) {
    const dir = process.env.MAIL_OUTBOX_DIR ?? join(process.cwd(), ".outbox");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.json`), JSON.stringify(mail, null, 2));
    this.log.log(`Email (outbox) → ${mail.to}: ${mail.subject}`);
  }
}
