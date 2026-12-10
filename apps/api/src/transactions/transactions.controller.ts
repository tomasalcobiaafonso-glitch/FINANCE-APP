import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import type { Actor } from "@fc/domain";
import { CurrentActor } from "../auth/decorators";
import { TransactionsService } from "./transactions.service";
import { z } from "zod";
import { CreateTransactionDto, ListTransactionsQuery, UpdateTransactionDto } from "./transactions.dto";

const DocIds = z.object({ documentIds: z.array(z.string().uuid()).min(1) });

@Controller("transactions")
export class TransactionsController {
  constructor(private svc: TransactionsService) {}

  @Get()
  list(@CurrentActor() actor: Actor, @Query() q: unknown) {
    return this.svc.list(actor, ListTransactionsQuery.parse(q));
  }

  @Get(":id")
  get(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.get(actor, id);
  }

  @Post(":id/documents")
  attach(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.svc.attachDocuments(actor, id, DocIds.parse(body).documentIds);
  }

  @Delete(":id/documents")
  detach(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.svc.attachDocuments(actor, id, DocIds.parse(body).documentIds, true);
  }

  @Post()
  create(@CurrentActor() actor: Actor, @Body() body: unknown) {
    return this.svc.create(actor, CreateTransactionDto.parse(body));
  }

  @Patch(":id")
  update(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.svc.update(actor, id, UpdateTransactionDto.parse(body));
  }

  @Delete(":id")
  remove(@CurrentActor() actor: Actor, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.remove(actor, id);
  }
}
