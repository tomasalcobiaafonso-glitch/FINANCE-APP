import { Injectable } from "@nestjs/common";
import { BlobServiceClient, BlobSASPermissions } from "@azure/storage-blob";
import { createHash, randomUUID } from "node:crypto";
import { Actor } from "@fc/domain";
import { PrismaService } from "../prisma/prisma.service";
import { OcrService } from "./ocr.service";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/heic", "image/webp", "application/pdf"]);

@Injectable()
export class DocumentsService {
  private container = BlobServiceClient.fromConnectionString(process.env.AZURE_STORAGE_CONNECTION_STRING ?? "UseDevelopmentStorage=true")
    .getContainerClient(process.env.AZURE_STORAGE_CONTAINER ?? "documentos");

  constructor(private prisma: PrismaService, private ocr: OcrService) {}

  /** Fluxo "Fotografar Fatura": upload → OCR → rascunho de movimento (o utilizador valida). */
  async uploadAndScan(actor: Actor, file: { buffer: Buffer; mimetype: string; originalname: string; size: number }, type: "RECEIPT" | "INVOICE" | "PHOTO" | "PDF" | "CONTRACT" | "WARRANTY" = "RECEIPT") {
    if (!ALLOWED.has(file.mimetype)) throw new Error("Formato não suportado");
    const sha256 = createHash("sha256").update(file.buffer).digest("hex");

    const dup = await this.prisma.scoped(actor.householdId, (tx) => tx.document.findUnique({ where: { householdId_sha256: { householdId: actor.householdId, sha256 } } }));
    if (dup) return { document: dup, draft: null, duplicate: true };

    const now = new Date();
    const ext = file.originalname.split(".").pop()?.toLowerCase() ?? "bin";
    const blobPath = `households/${actor.householdId}/users/${actor.userId}/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${randomUUID()}.${ext}`;
    await this.container.getBlockBlobClient(blobPath).uploadData(file.buffer, { blobHTTPHeaders: { blobContentType: file.mimetype } });

    const merchants = await this.prisma.scoped(actor.householdId, (tx) => tx.merchant.findMany({ where: { householdId: actor.householdId, defaultCategoryId: { not: null } }, include: { defaultCategory: { select: { slug: true } } } }));
    const history = Object.fromEntries(merchants.map((m) => [m.normalizedName, m.defaultCategory!.slug]));

    const draft = type === "RECEIPT" || type === "INVOICE" ? await this.ocr.extract(file.buffer, file.mimetype, history) : null;
    const category = draft?.suggestedCategory
      ? await this.prisma.scoped(actor.householdId, (tx) => tx.category.findFirst({ where: { householdId: actor.householdId, slug: draft.suggestedCategory! }, select: { id: true, name: true } }))
      : null;

    const document = await this.prisma.scoped(actor.householdId, (tx) =>
      tx.document.create({
        data: {
          householdId: actor.householdId, ownerId: actor.userId, type, fileName: file.originalname, mimeType: file.mimetype, sizeBytes: file.size, sha256, blobPath,
          ocrStatus: draft ? "DONE" : "SKIPPED", ocrProvider: draft?.provider, ocrRaw: (draft?.raw as any) ?? undefined,
          merchantName: draft?.merchant, merchantNif: draft?.merchantNif, docDate: draft?.date ? new Date(draft.date) : undefined, docTime: draft?.time,
          totalAmount: draft?.total ?? undefined, vatAmount: draft?.vat ?? undefined, currency: draft?.currency, atcud: draft?.atcud,
          suggestedCategorySlug: draft?.suggestedCategory, searchText: (draft?.raw as any)?.content?.slice(0, 20000),
        },
      }),
    );

    // Rascunho pronto a confirmar no ecrã de validação (POST /transactions com documentIds)
    return {
      document,
      duplicate: false,
      draft: draft && {
        type: "EXPENSE", amount: draft.total, date: draft.date, time: draft.time, merchantName: draft.merchant, vatAmount: draft.vat,
        categoryId: category?.id, categoryName: category?.name, documentIds: [document.id], source: "OCR", ocrConfidence: draft.confidence,
      },
    };
  }

  /** URL temporária (5 min, só leitura) — os blobs nunca são públicos. */
  async signedUrl(actor: Actor, id: string) {
    const doc = await this.prisma.scoped(actor.householdId, (tx) => tx.document.findUniqueOrThrow({ where: { id } }));
    const url = await this.container.getBlobClient(doc.blobPath).generateSasUrl({ permissions: BlobSASPermissions.parse("r"), expiresOn: new Date(Date.now() + 5 * 60_000) });
    return { url, expiresIn: 300 };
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
