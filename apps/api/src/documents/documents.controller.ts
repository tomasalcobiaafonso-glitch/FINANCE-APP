import { BadRequestException, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Res, UploadedFile, UseInterceptors, Body } from "@nestjs/common";
import type { Response } from "express";
import { FileInterceptor } from "@nestjs/platform-express";
import { z } from "zod";
import type { Actor } from "@fc/domain";
import { CurrentActor } from "../auth/decorators";
import { DocumentsService } from "./documents.service";

const DocType = z.enum(["RECEIPT", "INVOICE", "PHOTO", "PDF", "CONTRACT", "WARRANTY"]);
const empty = (v: unknown) => (v === "" ? undefined : v);
const Meta = z.object({
  type: z.preprocess(empty, DocType.default("RECEIPT")),
  merchantName: z.preprocess(empty, z.string().trim().max(120).optional()),
  docDate: z.preprocess(empty, z.coerce.date().optional()),
  totalAmount: z.preprocess((v) => (v === "" || v == null ? undefined : String(v).replace(",", ".")), z.coerce.number().nonnegative().optional()),
  warrantyUntil: z.preprocess(empty, z.coerce.date().optional()),
  note: z.preprocess(empty, z.string().trim().max(500).optional()),
});
const Search = z.object({
  text: z.string().optional(), from: z.coerce.date().optional(), to: z.coerce.date().optional(),
  minAmount: z.coerce.number().optional(), maxAmount: z.coerce.number().optional(), type: z.string().optional(),
});

@Controller("documents")
export class DocumentsController {
  constructor(private svc: DocumentsService) {}

  /** "Fotografar fatura" → multipart/form-data: campo "file" + metadados opcionais para pesquisa. */
  @Post()
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 15 * 1024 * 1024 } }))
  upload(@CurrentActor() actor: Actor, @UploadedFile() file: Express.Multer.File, @Body() body: unknown) {
    if (!file) throw new BadRequestException("Ficheiro em falta (campo 'file')");
    return this.svc.upload(actor, file, Meta.parse(body ?? {}));
  }

  @Get()
  search(@CurrentActor() actor: Actor, @Query() q: unknown) {
    return this.svc.search(actor, Search.parse(q));
  }

  @Get(":id")
  one(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.get(actor, id);
  }

  @Delete(":id")
  remove(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.remove(actor, id);
  }

  /** Ficheiro original (imagem/PDF). A Web faz de proxy com o token da sessão; nunca há URLs públicos. */
  @Get(":id/file")
  async file(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string, @Res() res: Response) {
    const f = await this.svc.file(actor, id);
    res.set({
      "Content-Type": f.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(f.fileName)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    });
    res.send(f.data);
  }
}
