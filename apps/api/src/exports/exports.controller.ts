import { Controller, Get, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import ExcelJS from "exceljs";
import { z } from "zod";
import { Actor, ownersForView } from "@fc/domain";
import { CurrentActor } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { PolicyService } from "../common/policy.service";

const Q = z.object({
  format: z.enum(["csv", "xlsx"]).default("csv"),
  period: z.enum(["month", "quarter", "year"]).default("month"),
  year: z.coerce.number().int(), month: z.coerce.number().int().min(1).max(12).optional(), quarter: z.coerce.number().int().min(1).max(4).optional(),
  view: z.enum(["personal", "partner", "joint"]).default("joint"),
});

const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Previne CSV injection (=, +, -, @) e escapa aspas
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[;"\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Relatórios PDF são gerados no worker (Playwright → HTML do relatório web → PDF) e entregues por SAS URL. */
@Controller("exports")
export class ExportsController {
  constructor(private prisma: PrismaService, private policy: PolicyService) {}

  @Get("transactions")
  async transactions(@CurrentActor() actor: Actor, @Query() query: unknown, @Res() res: Response) {
    const q = Q.parse(query);
    const [from, to] =
      q.period === "year" ? [new Date(q.year, 0, 1), new Date(q.year, 11, 31)]
      : q.period === "quarter" ? [new Date(q.year, ((q.quarter ?? 1) - 1) * 3, 1), new Date(q.year, (q.quarter ?? 1) * 3, 0)]
      : [new Date(q.year, (q.month ?? 1) - 1, 1), new Date(q.year, q.month ?? 1, 0)];
    const owners = ownersForView(q.view, actor.userId, await this.policy.partnerOf(actor));
    const rows = await this.prisma.scoped(actor.householdId, (tx) =>
      tx.transaction.findMany({
        where: { householdId: actor.householdId, ownerId: { in: owners }, deletedAt: null, date: { gte: from, lte: to } },
        include: { category: { include: { parent: true } }, account: true, merchant: true, owner: { select: { name: true } } },
        orderBy: { date: "asc" },
      }),
    );
    const header = ["Data", "Tipo", "Valor", "Moeda", "Categoria", "Subcategoria", "Comerciante", "Conta", "Responsável", "Partilhada", "IVA", "Notas"];
    const data = rows.map((t) => [
      t.date.toISOString().slice(0, 10), t.type === "INCOME" ? "Receita" : t.type === "EXPENSE" ? "Despesa" : "Transferência",
      Number(t.amount), t.currency, t.category?.parent?.name ?? t.category?.name ?? "", t.category?.parent ? t.category.name : "",
      t.merchant?.name ?? t.description ?? "", t.account?.name ?? "", t.owner.name, t.isShared ? "Sim" : "Não", t.vatAmount ? Number(t.vatAmount) : "", t.notes ?? "",
    ]);
    const filename = `movimentos-${q.year}${q.month ? "-" + String(q.month).padStart(2, "0") : q.quarter ? "-T" + q.quarter : ""}`;

    if (q.format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}.csv"`);
      // BOM + ";" para o Excel PT abrir corretamente
      return res.send("﻿" + [header, ...data].map((r) => r.map(csvCell).join(";")).join("\n"));
    }
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Movimentos", { views: [{ state: "frozen", ySplit: 1 }] });
    ws.addRow(header).font = { bold: true };
    data.forEach((r) => ws.addRow(r));
    ws.getColumn(3).numFmt = '#,##0.00 "€"';
    ws.columns.forEach((c) => (c.width = 16));
    ws.autoFilter = { from: "A1", to: "L1" };
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  }
}
