import { strFromU8, unzipSync } from "fflate";
import type { ZodError } from "zod";
import { DadosZ, ManifestoZ, NOME_FORMATO, VERSAO_FORMATO, type Dados, type FaturaInfo, type Manifesto } from "./esquema";
import { sha256Hex } from "./exportar";

/** Erro com mensagem pronta a mostrar (português). Nada é importado quando isto acontece. */
export class ErroFormato extends Error {
  constructor(message: string, public detalhes: string[] = []) {
    super(message);
    this.name = "ErroFormato";
  }
}

export interface Exportacao {
  manifesto: Manifesto;
  dados: Dados;
  /** Faturas que vieram neste ficheiro (já verificadas). */
  faturas: Map<string, { info: FaturaInfo; bytes: Uint8Array }>;
}

const detalhesZod = (e: ZodError) => e.issues.slice(0, 8).map((i) => `${i.path.join(".") || "(raiz)"}: ${i.message}`);
const ehZip = (b: Uint8Array) => b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5);

/**
 * Lê um ficheiro de exportação: o .zip tal como chega no email, ou os ficheiros de uma pasta
 * descomprimida (caminho relativo → conteúdo; pode vir com uma pasta à volta, p.ex. "financas-tomas-2026-12-11/manifesto.json").
 * Verifica tudo antes de devolver: versão, impressões digitais (SHA-256), contagens e ligações às faturas.
 */
export async function lerExportacao(entrada: Uint8Array | Map<string, Uint8Array>): Promise<Exportacao> {
  let ficheiros: Map<string, Uint8Array>;
  if (entrada instanceof Uint8Array) {
    if (!ehZip(entrada)) throw new ErroFormato("Este ficheiro não é uma exportação da app (não é um .zip).");
    try {
      ficheiros = new Map(Object.entries(unzipSync(entrada)));
    } catch {
      throw new ErroFormato("O ficheiro .zip está danificado ou incompleto. Volte a exportar no telemóvel e a enviar.");
    }
  } else ficheiros = entrada;

  // Normaliza caminhos e retira uma eventual pasta à volta
  const norm = new Map<string, Uint8Array>();
  for (const [k, v] of ficheiros) if (!k.endsWith("/")) norm.set(k.replace(/\\/g, "/").replace(/^\.?\//, ""), v);
  const raiz = [...norm.keys()].find((k) => k === "manifesto.json" || k.endsWith("/manifesto.json"));
  if (!raiz) throw new ErroFormato("Falta o manifesto.json: este ficheiro não foi criado pelo botão «Exportar» da app.");
  const prefixo = raiz.slice(0, -"manifesto.json".length);
  const ler = (nome: string) => norm.get(prefixo + nome);

  // 1. Manifesto
  let bruto: unknown;
  try {
    bruto = JSON.parse(strFromU8(ler("manifesto.json")!));
  } catch {
    throw new ErroFormato("O manifesto.json está danificado.");
  }
  const cabecalho = bruto as { formato?: unknown; versao?: unknown };
  if (cabecalho?.formato !== NOME_FORMATO) throw new ErroFormato("Este ficheiro não é uma exportação da app Finanças Casal.");
  if (typeof cabecalho.versao === "number" && cabecalho.versao > VERSAO_FORMATO)
    throw new ErroFormato(`Este ficheiro foi criado por uma versão mais recente da app (formato ${cabecalho.versao}). Atualize a página do PC (Ctrl+F5) e tente de novo.`);
  const m = ManifestoZ.safeParse(bruto);
  if (!m.success) throw new ErroFormato("O manifesto.json não está no formato esperado.", detalhesZod(m.error));
  const manifesto = m.data;

  // 2. Dados (com verificação da impressão digital)
  const dadosBytes = ler("dados.json");
  if (!dadosBytes) throw new ErroFormato("Falta o dados.json dentro do ficheiro.");
  if ((await sha256Hex(dadosBytes)) !== manifesto.dadosSha256) throw new ErroFormato("O dados.json foi alterado ou chegou incompleto (a impressão digital não confere). Volte a exportar.");
  let dadosBrutos: unknown;
  try {
    dadosBrutos = JSON.parse(strFromU8(dadosBytes));
  } catch {
    throw new ErroFormato("O dados.json está danificado.");
  }
  const d = DadosZ.safeParse(dadosBrutos);
  if (!d.success) throw new ErroFormato("O dados.json não está no formato esperado.", detalhesZod(d.error));
  const dados = d.data;

  // 3. Coerência
  const problemas: string[] = [];
  if (dados.pessoa.id !== manifesto.pessoa.id) problemas.push("a pessoa do dados.json não é a do manifesto");
  if (dados.movimentos.length !== manifesto.contagens.movimentos) problemas.push(`esperados ${manifesto.contagens.movimentos} movimentos, encontrados ${dados.movimentos.length}`);
  if (manifesto.faturas.length !== manifesto.contagens.faturas) problemas.push("contagem de faturas não confere");
  const ids = new Set<string>();
  for (const mv of dados.movimentos) {
    if (ids.has(mv.id)) problemas.push(`movimento repetido: ${mv.id}`);
    ids.add(mv.id);
  }
  const infos = new Map(manifesto.faturas.map((f) => [f.id, f]));
  for (const mv of dados.movimentos) for (const f of mv.faturas) if (!infos.has(f)) problemas.push(`o movimento de ${mv.data} refere uma fatura que não está no manifesto`);

  // 4. Faturas incluídas: existem e têm a impressão digital certa
  const faturas = new Map<string, { info: FaturaInfo; bytes: Uint8Array }>();
  for (const info of manifesto.faturas) {
    if (!info.incluida) continue;
    const bytes = ler(info.ficheiro);
    if (!bytes) { problemas.push(`falta o ficheiro ${info.ficheiro} (${info.nomeOriginal})`); continue; }
    if (bytes.length !== info.tamanho || (await sha256Hex(bytes)) !== info.sha256) { problemas.push(`a fatura ${info.nomeOriginal} chegou danificada`); continue; }
    faturas.set(info.id, { info, bytes });
  }
  if (faturas.size !== manifesto.contagens.faturasIncluidas && !problemas.length) problemas.push("número de faturas incluídas não confere");

  if (problemas.length) throw new ErroFormato("O ficheiro está incompleto ou danificado — nada foi importado.", problemas.slice(0, 10));
  return { manifesto, dados, faturas };
}
