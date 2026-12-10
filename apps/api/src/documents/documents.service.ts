import { ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit, UnsupportedMediaTypeException } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { Actor } from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";

export interface DocMeta {
  type: "RECEIPT" | "INVOICE" | "PHOTO" | "PDF" | "CONTRACT" | "WARRANTY";
  merchantName?: string; docDate?: Date; totalAmount?: number; warrantyUntil?: Date; note?: string;
}

const ALLOWED = new Set(["image/jpeg", "image/png", "image/heic", "image/webp", "application/pdf"]);

@Injectable()
export class DocumentsService implements OnModuleInit {
  private log = new Logger(DocumentsService.name);
  /** Faturas guardadas no disco do servidor de casa (volume Docker com cópia de segurança). */
  private root = resolve(process.env.DOCUMENTS_DIR ?? "./data/documentos");

  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    await mkdir(this.root, { recursive: true });
  }

  /** Caminho absoluto de um ficheiro, garantindo que nunca sai da pasta de documentos. */
  private filePath(rel: string) {
    const abs = resolve(this.root, rel);
    if (!abs.startsWith(this.root + sep)) throw new NotFoundException();
    return abs;
  }

  /**
   * "Fotografar fatura": guarda uma cópia digital (sem leitura automática). Metadados opcionais
   * (comerciante, data, total, nota) servem só para pesquisar no arquivo. Fotografias repetidas são detetadas (SHA-256).
   */
  async upload(actor: Actor, file: { buffer: Buffer; mimetype: string; originalname: string; size: number }, meta: DocMeta) {
    if (!ALLOWED.has(file.mimetype)) throw new UnsupportedMediaTypeException("Formato não suportado (JPEG, PNG, HEIC, WebP ou PDF)");
    const sha256 = createHash("sha256").update(file.buffer).digest("hex");

    const dup = await this.prisma.scoped(actor.householdId, (tx) => tx.document.findUnique({ where: { householdId_sha256: { householdId: actor.householdId, sha256 } } }));
    if (dup) return { document: dup, duplicate: true };

    const now = new Date();
    const ext = (file.originalname.split(".").pop()?.toLowerCase() ?? "bin").replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
    const blobPath = `${actor.householdId}/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${randomUUID()}.${ext}`;
    const abs = this.filePath(blobPath);
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, file.buffer, { mode: 0o600 });

    const document = await this.prisma.scoped(actor.householdId, (tx) =>
      tx.document.create({
        data: {
          householdId: actor.householdId, ownerId: actor.userId, type: meta.type, fileName: file.originalname.slice(0, 200), mimeType: file.mimetype,
          sizeBytes: file.size, sha256, blobPath, ocrStatus: "SKIPPED",
          merchantName: meta.merchantName, docDate: meta.docDate, totalAmount: meta.totalAmount, warrantyUntil: meta.warrantyUntil,
          searchText: [meta.merchantName, meta.note].filter(Boolean).join(" · ") || undefined,
        },
      }),
    );
    return { document, duplicate: false };
  }

  /** Conteúdo do ficheiro original (só para quem é do mesmo agregado — RLS + filtro). */
  async file(actor: Actor, id: string) {
    const doc = await this.prisma.scoped(actor.householdId, (tx) => tx.document.findFirst({ where: { id, householdId: actor.householdId, deletedAt: null } }));
    if (!doc) throw new NotFoundException();
    const data = await readFile(this.filePath(doc.blobPath)).catch(() => { throw new NotFoundException("Ficheiro em falta no disco"); });
    return { data, mimeType: doc.mimeType, fileName: doc.fileName };
  }

  /** Apaga a cópia digital (registo e ficheiro). Só quem a guardou; as ligações a movimentos desaparecem. */
  async remove(actor: Actor, id: string) {
    const doc = await this.prisma.scoped(actor.householdId, (tx) => tx.document.findFirst({ where: { id, householdId: actor.householdId } }));
    if (!doc) throw new NotFoundException();
    if (doc.ownerId !== actor.userId) throw new ForbiddenException("Só quem guardou a fatura a pode apagar");
    await this.prisma.scoped(actor.householdId, (tx) => tx.document.delete({ where: { id } }));
    await unlink(this.filePath(doc.blobPath)).catch(() => undefined);
    return { ok: true };
  }

  get(actor: Actor, id: string) {
    return this.prisma.scoped(actor.householdId, (tx) =>
      tx.document.findFirstOrThrow({
        where: { id, deletedAt: null },
        omit: { ocrRaw: true },
        include: { transactions: { include: { transaction: { select: { id: true, amount: true, date: true, description: true, category: { select: { name: true } } } } } } },
      }),
    );
  }

  search(actor: Actor, q: { text?: string; from?: Date; to?: Date; minAmount?: number; maxAmount?: number; type?: string }) {
    return this.prisma.scoped(actor.householdId, (tx) =>
      tx.document.findMany({
        where: {
          householdId: actor.householdId, deletedAt: null, type: q.type as any,
          docDate: { gte: q.from, lte: q.to }, totalAmount: { gte: q.minAmount, lte: q.maxAmount },
          OR: q.text ? [{ merchantName: { contains: q.text, mode: "insensitive" } }, { searchText: { contains: q.text, mode: "insensitive" } }, { fileName: { contains: q.text, mode: "insensitive" } }] : undefined,
        },
        orderBy: { docDate: "desc" }, take: 100,
        include: { transactions: { include: { transaction: { select: { id: true, amount: true, category: { select: { name: true } } } } } } },
      }),
    );
  }
}
