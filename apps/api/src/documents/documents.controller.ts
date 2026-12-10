import { BadRequestException, Controller, Get, Param, ParseUUIDPipe, Post, Query, UploadedFile, UseInterceptors, Body } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { z } from "zod";
import type { Actor } from "@fc/domain";
import { CurrentActor } from "../auth/decorators";
import { DocumentsService } from "./documents.service";

const DocType = z.enum(["RECEIPT", "INVOICE", "PHOTO", "PDF", "CONTRACT", "WARRANTY"]);
const Search = z.object({
  text: z.string().optional(), from: z.coerce.date().optional(), to: z.coerce.date().optional(),
  minAmount: z.coerce.number().optional(), maxAmount: z.coerce.number().optional(), type: z.string().optional(),
});

@Controller("documents")
export class DocumentsController {
  constructor(private svc: DocumentsService) {}

  /** Mobile: "Fotografar Fatura" → multipart/form-data campo "file". */
  @Post("scan")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 15 * 1024 * 1024 } }))
  scan(@CurrentActor() actor: Actor, @UploadedFile() file: Express.Multer.File, @Body("type") type?: string) {
    if (!file) throw new BadRequestException("Ficheiro em falta (campo 'file')");
    return this.svc.uploadAndScan(actor, file, DocType.parse(type ?? "RECEIPT"));
  }

  @Get()
  search(@CurrentActor() actor: Actor, @Query() q: unknown) {
    return this.svc.search(actor, Search.parse(q));
  }

  @Get(":id")
  one(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.get(actor, id);
  }

  @Get(":id/url")
  url(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.signedUrl(actor, id);
  }
}
