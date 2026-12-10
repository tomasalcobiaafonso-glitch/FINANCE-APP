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
 * Com SMTP configurado (ex.: Gmail com "palavra-passe de app"), envia o email.
 * Sem SMTP: escreve cada email em MAIL_OUTBOX_DIR/<timestamp>.json e o link fica também no log da API
 * — numa instalação caseira chega para recuperar a password.
 */
@Injectable()
export class MailerService {
  private log = new Logger(MailerService.name);

  async send(mail: Mail) {
    const url = process.env.SMTP_URL; // smtps://utilizador:palavra-passe@smtp.gmail.com:465
    if (!url) return this.toOutbox(mail);
    const nodemailer = await import("nodemailer");
    await nodemailer.createTransport(url).sendMail({ from: process.env.MAIL_FROM ?? new URL(url).username, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html });
  }

  private toOutbox(mail: Mail) {
    const dir = process.env.MAIL_OUTBOX_DIR ?? join(process.cwd(), ".outbox");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.json`), JSON.stringify(mail, null, 2));
    this.log.log(`Email (sem SMTP) → ${mail.to}: ${mail.subject}\n${mail.text}`);
  }
}
