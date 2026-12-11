import { strToU8, zipSync, type Zippable } from "fflate";
import { DadosZ, EXTENSAO, ManifestoZ, NOME_FORMATO, VERSAO_FORMATO, type CategoriaPessoal, type FaturaInfo, type Manifesto, type MimeFatura, type Movimento, type Pessoa, type Recorrente } from "./esquema";

export const sha256Hex = async (bytes: Uint8Array) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>))].map((b) => b.toString(16).padStart(2, "0")).join("");

export interface FaturaGuardada {
  id: string;
  tipo: MimeFatura;
  nomeOriginal: string;
  tamanho: number;
  sha256: string;
  criadaEm: string;
}

export interface PedidoExportacao {
  pessoa: Pessoa;
  movimentos: Movimento[];
  categorias: CategoriaPessoal[];
  recorrentes?: Recorrente[];
  diasSemGastos?: string[];
  /** Todas as faturas referenciadas pelos movimentos (só metadados). */
  faturas: FaturaGuardada[];
  /** Conteúdo das faturas a incluir neste zip (normalmente: as que ainda não foram exportadas). */
  ficheiros: Map<string, Uint8Array>;
  appVersao: string;
  agora?: Date;
}

const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "pessoa";
const dataLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

/** CSV para abrir no Excel em português (separador ";", vírgula decimal, UTF-8 com BOM). Só informativo: a app lê o JSON. */
export function movimentosCsv(movimentos: Movimento[]) {
  const q = (s: string) => (/[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const linhas = [["data", "tipo", "valor", "loja", "categoria", "nota", "faturas", "id"].join(";")];
  for (const m of [...movimentos].sort((a, b) => a.data.localeCompare(b.data)))
    linhas.push([m.data, m.tipo, (m.valorCentimos / 100).toFixed(2).replace(".", ","), q(m.loja ?? ""), q(m.categoria.nome), q(m.nota), String(m.faturas.length), m.id].join(";"));
  return "﻿" + linhas.join("\r\n") + "\r\n";
}

/** Cria o .zip: manifesto.json + dados.json + movimentos.csv + faturas/. */
export async function criarExportacao(p: PedidoExportacao): Promise<{ zip: Uint8Array; nomeFicheiro: string; manifesto: Manifesto }> {
  const agora = p.agora ?? new Date();
  const movimentos = [...p.movimentos].sort((a, b) => a.data.localeCompare(b.data) || a.criadoEm.localeCompare(b.criadoEm));
  const dados = DadosZ.parse({ versao: VERSAO_FORMATO, pessoa: p.pessoa, movimentos, categorias: p.categorias, recorrentes: p.recorrentes ?? [], diasSemGastos: [...new Set(p.diasSemGastos ?? [])].sort() });
  const dadosBytes = strToU8(JSON.stringify(dados, null, 2));

  const referenciadas = new Set(movimentos.flatMap((m) => m.faturas));
  const porId = new Map(p.faturas.map((f) => [f.id, f]));
  const faltam = [...referenciadas].filter((id) => !porId.has(id));
  if (faltam.length) throw new Error(`Faturas sem registo: ${faltam.join(", ")}`);

  const ficheiros: Zippable = {};
  const faturas: FaturaInfo[] = [];
  for (const id of referenciadas) {
    const f = porId.get(id)!;
    const caminho = `faturas/${f.id}.${EXTENSAO[f.tipo]}`;
    const bytes = p.ficheiros.get(id);
    if (bytes) {
      const h = await sha256Hex(bytes);
      if (h !== f.sha256 || bytes.length !== f.tamanho) throw new Error(`A fatura ${f.nomeOriginal} mudou desde que foi guardada`);
      ficheiros[caminho] = [bytes, { level: 0 }]; // imagens e PDFs já vêm comprimidos
    }
    faturas.push({ id: f.id, ficheiro: caminho, tipo: f.tipo, nomeOriginal: f.nomeOriginal, tamanho: f.tamanho, sha256: f.sha256, criadaEm: f.criadaEm, incluida: !!bytes });
  }

  const manifesto = ManifestoZ.parse({
    formato: NOME_FORMATO,
    versao: VERSAO_FORMATO,
    app: "telemovel",
    appVersao: p.appVersao,
    exportadoEm: agora.toISOString(),
    pessoa: p.pessoa,
    contagens: { movimentos: movimentos.length, faturas: faturas.length, faturasIncluidas: faturas.filter((f) => f.incluida).length },
    dadosSha256: await sha256Hex(dadosBytes),
    faturas,
  } satisfies Manifesto);

  const zip = zipSync({
    "manifesto.json": strToU8(JSON.stringify(manifesto, null, 2)),
    "dados.json": dadosBytes,
    "movimentos.csv": strToU8(movimentosCsv(movimentos)),
    ...ficheiros,
  }, { level: 6, mtime: agora });

  return { zip, nomeFicheiro: `financas-${slug(p.pessoa.nome)}-${dataLocal(agora)}.zip`, manifesto };
}
