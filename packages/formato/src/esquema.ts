/**
 * Formato do ficheiro de exportação do telemóvel (versão 1).
 * Especificação legível: docs/formato-exportacao.md — qualquer mudança aqui obriga a mudar a versão e o documento.
 */
import { z } from "zod";

export const NOME_FORMATO = "financas-casal";
export const VERSAO_FORMATO = 1;

const uuid = z.string().uuid();
const dataISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "data deve ser AAAA-MM-DD").refine((s) => !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) && new Date(`${s}T12:00:00Z`).toISOString().startsWith(s), "data inválida");
const instante = z.string().datetime({ offset: true });
const sha256 = z.string().regex(/^[0-9a-f]{64}$/, "sha256 inválido");

export const PessoaZ = z.object({ id: uuid, nome: z.string().trim().min(1).max(60) });

export const CategoriaRefZ = z.object({
  codigo: z.string().regex(/^[a-z0-9-]{1,60}$/, "código de categoria inválido"),
  nome: z.string().min(1).max(60),
});

export const MovimentoZ = z.object({
  id: uuid,
  tipo: z.enum(["despesa", "receita"]),
  /** Sempre em cêntimos inteiros (12,40 € → 1240): sem erros de arredondamento. */
  valorCentimos: z.number().int().positive().max(99_999_999_99),
  data: dataISO,
  loja: z.string().max(120).nullable(),
  categoria: CategoriaRefZ,
  nota: z.string().max(2000),
  faturas: z.array(uuid).max(20),
  criadoEm: instante,
  alteradoEm: instante,
});

export const CategoriaPessoalZ = z.object({
  codigo: z.string().regex(/^pessoal-[a-z0-9-]{1,40}$/),
  nome: z.string().min(1).max(60),
  tipo: z.enum(["despesa", "receita"]),
  emoji: z.string().min(1).max(16),
});

/** Despesa ou receita que se repete todos os meses (renda, ordenado…). O telemóvel lembra no dia e regista com um toque. */
export const RecorrenteZ = z.object({
  id: uuid,
  tipo: z.enum(["despesa", "receita"]),
  valorCentimos: z.number().int().positive().max(99_999_999_99),
  loja: z.string().max(120).nullable(),
  categoria: CategoriaRefZ,
  nota: z.string().max(2000),
  /** Dia do mês (1–31; em meses mais curtos passa para o último dia). */
  dia: z.number().int().min(1).max(31),
  ativo: z.boolean(),
  /** Último mês já tratado (registado ou saltado), "AAAA-MM". */
  ultimoMes: z.string().regex(/^\d{4}-\d{2}$/).nullable(),
  criadoEm: instante,
  alteradoEm: instante,
});

export const DadosZ = z.object({
  versao: z.literal(VERSAO_FORMATO),
  pessoa: PessoaZ,
  movimentos: z.array(MovimentoZ),
  categorias: z.array(CategoriaPessoalZ),
  /** Acrescentado mais tarde (opcional: ficheiros antigos continuam válidos). */
  recorrentes: z.array(RecorrenteZ).max(200).optional(),
  /** Dias marcados com "Hoje não gastei nada" (contam para os dias seguidos). */
  diasSemGastos: z.array(dataISO).max(5000).optional(),
});

export const MIME_FATURA = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"] as const;
export const EXTENSAO: Record<(typeof MIME_FATURA)[number], string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "application/pdf": "pdf",
};

export const FaturaInfoZ = z.object({
  id: uuid,
  /** Caminho dentro do zip, p.ex. "faturas/<id>.jpg". */
  ficheiro: z.string().regex(/^faturas\/[0-9a-f-]{36}\.(jpg|png|webp|heic|pdf)$/),
  tipo: z.enum(MIME_FATURA),
  nomeOriginal: z.string().max(200),
  tamanho: z.number().int().nonnegative(),
  sha256,
  criadaEm: instante,
  /** false = já enviada numa exportação anterior (o ficheiro não vem neste zip). */
  incluida: z.boolean(),
});

export const ManifestoZ = z.object({
  formato: z.literal(NOME_FORMATO),
  versao: z.number().int().positive(),
  app: z.literal("telemovel"),
  appVersao: z.string(),
  exportadoEm: instante,
  pessoa: PessoaZ,
  contagens: z.object({ movimentos: z.number().int().nonnegative(), faturas: z.number().int().nonnegative(), faturasIncluidas: z.number().int().nonnegative() }),
  dadosSha256: sha256,
  faturas: z.array(FaturaInfoZ),
});

export type Pessoa = z.infer<typeof PessoaZ>;
export type Movimento = z.infer<typeof MovimentoZ>;
export type CategoriaPessoal = z.infer<typeof CategoriaPessoalZ>;
export type Recorrente = z.infer<typeof RecorrenteZ>;
export type Dados = z.infer<typeof DadosZ>;
export type FaturaInfo = z.infer<typeof FaturaInfoZ>;
export type Manifesto = z.infer<typeof ManifestoZ>;
export type MimeFatura = (typeof MIME_FATURA)[number];
