import { z } from "zod";

const money = z.coerce.number().positive().multipleOf(0.01);

export const CreateTransactionDto = z
  .object({
    type: z.enum(["INCOME", "EXPENSE", "TRANSFER"]),
    amount: money,
    currency: z.string().length(3).default("EUR"),
    date: z.coerce.date(),
    time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    description: z.string().max(200).optional(),
    categoryId: z.string().uuid().optional(),
    accountId: z.string().uuid().optional(),
    transferToId: z.string().uuid().optional(),
    merchantName: z.string().max(120).optional(),
    paymentMethod: z.enum(["DEBIT_CARD", "CREDIT_CARD", "MB_WAY", "MULTIBANCO", "TRANSFER", "DIRECT_DEBIT", "CASH", "OTHER"]).optional(),
    paidById: z.string().uuid().optional(),
    /** Divisão partilhada: { userId: percentagem }. Ausente = despesa individual. */
    split: z.record(z.string().uuid(), z.number().min(0).max(100)).optional(),
    location: z.object({ label: z.string().optional(), lat: z.number(), lng: z.number() }).optional(),
    vatAmount: z.coerce.number().nonnegative().optional(),
    notes: z.string().max(2000).optional(),
    tags: z.array(z.string().max(30)).max(10).default([]),
    documentIds: z.array(z.string().uuid()).default([]),
    source: z.enum(["MANUAL", "OCR", "IMPORT", "RECURRING", "AI"]).default("MANUAL"),
    ocrConfidence: z.number().min(0).max(1).optional(),
  })
  .refine((d) => !d.split || Math.abs(Object.values(d.split).reduce((a, b) => a + b, 0) - 100) < 1e-6, {
    message: "A divisão deve somar 100%",
    path: ["split"],
  })
  .refine((d) => d.type !== "TRANSFER" || (d.accountId && d.transferToId), { message: "Transferências exigem conta origem e destino" });

export const UpdateTransactionDto = CreateTransactionDto.innerType().innerType().partial()
  .extend({ shared: z.literal(false).optional() }) // { shared: false } → deixa de ser partilhada
  .refine((d) => !d.split || Math.abs(Object.values(d.split).reduce((a, b) => a + b, 0) - 100) < 1e-6, { message: "A divisão deve somar 100%", path: ["split"] });
export type UpdateTransaction = z.infer<typeof UpdateTransactionDto>;

export const ListTransactionsQuery = z.object({
  view: z.enum(["personal", "partner", "joint"]).default("joint"),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  type: z.enum(["INCOME", "EXPENSE", "TRANSFER"]).optional(),
  categoryId: z.string().uuid().optional(),
  merchant: z.string().optional(),
  minAmount: z.coerce.number().optional(),
  maxAmount: z.coerce.number().optional(),
  q: z.string().optional(),
  shared: z.coerce.boolean().optional(),
  hasDocument: z.coerce.boolean().optional(),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().min(1).max(200).default(50),
});

export type CreateTransaction = z.infer<typeof CreateTransactionDto>;
export type ListTransactions = z.infer<typeof ListTransactionsQuery>;
