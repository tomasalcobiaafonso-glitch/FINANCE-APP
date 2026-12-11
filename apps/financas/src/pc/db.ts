/**
 * Dados do PC: só neste browser (IndexedDB). Chegam pelos ficheiros exportados de cada telemóvel;
 * orçamentos, objetivos e personalizações são criados aqui.
 */
import { openDB, type IDBPDatabase } from "idb";
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import { compararMovimentos, EXTENSAO, sha256Hex, type CategoriaPessoal, type Exportacao, type MimeFatura, type Movimento, type Recorrente, type Resumo } from "@fc/formato";
import { agoraISO, novoId } from "@/comum/util";

export const JUNTOS = "juntos";

export interface PessoaPC {
  id: string;
  /** Nome que vem do telemóvel. */
  nome: string;
  /** Nome escolhido no PC (sobrepõe-se ao do telemóvel). */
  alcunha: string | null;
  /** 1 = azul, 2 = laranja, 3 = verde. */
  cor: number;
  importadoEm: string;
  exportadoEm: string;
  ficheiro: string;
  /** Despesas e receitas fixas do telemóvel (substituídas a cada importação). */
  recorrentes?: Recorrente[];
  /** Dias marcados no telemóvel com "Hoje não gastei nada". */
  diasSemGastos?: string[];
}
export type MovimentoPC = Movimento & { pessoaId: string };
export interface FaturaPC { id: string; pessoaId: string; tipo: MimeFatura; nomeOriginal: string; tamanho: number; sha256: string; criadaEm: string; blob: Blob }
export type FaturaPCMeta = Omit<FaturaPC, "blob">;
export type CategoriaPC = CategoriaPessoal & { pessoaId: string; chave: string };
/** Personalização de uma categoria (base ou pessoal) — só no PC. */
export interface AjusteCategoria { codigo: string; nome?: string; emoji?: string; escondida?: boolean }
/** Orçamento de um âmbito ("juntos" ou id da pessoa) para um mês. Linhas: código da categoria → cêntimos. */
export interface Orcamento { chave: string; ambito: string; mes: string; linhas: Record<string, number> }
export interface Contribuicao { id: string; pessoaId: string | null; valorCentimos: number; data: string; nota: string }
export interface Objetivo {
  id: string; nome: string; emoji: string;
  /** "juntos" ou id da pessoa. */
  dono: string;
  alvoCentimos: number; prazo: string | null; contribuicoes: Contribuicao[]; criadoEm: string; concluidoEm: string | null;
}

export const nomeDe = (p: Pick<PessoaPC, "nome" | "alcunha">) => p.alcunha?.trim() || p.nome;
export const chaveOrcamento = (ambito: string, mes: string) => `${ambito}:${mes}`;

let ligacao: Promise<IDBPDatabase> | null = null;
export const db = () =>
  (ligacao ??= openDB("financas-pc", 2, {
    upgrade(d, antes) {
      if (antes < 1) {
        d.createObjectStore("pessoas", { keyPath: "id" });
        d.createObjectStore("movimentos", { keyPath: "id" }).createIndex("pessoa", "pessoaId");
        d.createObjectStore("faturas", { keyPath: "id" }).createIndex("pessoa", "pessoaId");
        d.createObjectStore("categorias", { keyPath: "chave" }).createIndex("pessoa", "pessoaId");
        d.createObjectStore("ajustes", { keyPath: "codigo" });
        d.createObjectStore("orcamentos", { keyPath: "chave" });
        d.createObjectStore("objetivos", { keyPath: "id" });
      }
      // v2: regras do simulador, classificação das categorias, etc.
      if (antes < 2) d.createObjectStore("config", { keyPath: "chave" });
    },
  }));

const STORES = ["pessoas", "movimentos", "faturas", "categorias", "ajustes", "orcamentos", "objetivos", "config"] as const;

/** Classe de uma categoria de despesa para os indicadores. */
export type Classe = "essencial" | "superflua";
export interface RegraBalde { id: string; nome: string; pct: number; tipo: "gastos" | "desejos" | "poupanca" | "emergencia" }
/** Configuração do PC (loja "config"): tudo opcional, com valores por omissão em quem usa. */
export interface ConfigPC {
  /** Código da categoria → classe (sobrepõe-se à do grupo). */
  classes?: Record<string, Classe>;
  /** Regras do simulador (percentagens que somam 100). */
  regras?: RegraBalde[];
  simulador?: { rendimento?: number | null; poupancaInicial?: number; retorno?: number; mesesEmergencia?: number };
}
export interface LinhaConfig { chave: keyof ConfigPC; valor: unknown }

export async function guardarConfig<K extends keyof ConfigPC>(chave: K, valor: ConfigPC[K] | undefined) {
  const d = await db();
  if (valor === undefined) await d.delete("config", chave); else await d.put("config", { chave, valor } satisfies LinhaConfig);
}

export interface Tudo {
  pessoas: PessoaPC[];
  movimentos: MovimentoPC[];
  faturas: FaturaPCMeta[];
  categorias: CategoriaPC[];
  ajustes: AjusteCategoria[];
  orcamentos: Orcamento[];
  objetivos: Objetivo[];
  config: ConfigPC;
}

export async function carregar(): Promise<Tudo> {
  const d = await db();
  const [pessoas, movimentos, categorias, ajustes, orcamentos, objetivos, config] = await Promise.all([
    d.getAll("pessoas"), d.getAll("movimentos"), d.getAll("categorias"), d.getAll("ajustes"), d.getAll("orcamentos"), d.getAll("objetivos"), d.getAll("config"),
  ]);
  const faturas: FaturaPCMeta[] = [];
  let c = await d.transaction("faturas").store.openCursor();
  while (c) { const { blob: _b, ...meta } = c.value as FaturaPC; faturas.push(meta); c = await c.continue(); }
  return {
    pessoas: (pessoas as PessoaPC[]).sort((a, b) => a.cor - b.cor),
    movimentos: (movimentos as MovimentoPC[]).sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm)),
    faturas, categorias: categorias as CategoriaPC[], ajustes: ajustes as AjusteCategoria[], orcamentos: orcamentos as Orcamento[], objetivos: objetivos as Objetivo[],
    config: Object.fromEntries((config as LinhaConfig[]).map((c) => [c.chave, c.valor])) as ConfigPC,
  };
}

export const obterFatura = async (id: string) => (await (await db()).get("faturas", id)) as FaturaPC | undefined;

// ------------------------------------------------------------------ importar um ficheiro do telemóvel

export interface Analise {
  exportacao: Exportacao;
  pessoaNova: boolean;
  nome: string;
  resumo: Resumo;
  faturasNovas: number;
  /** Faturas que os movimentos referem mas que não vêm no ficheiro nem estão no PC. */
  faturasEmFalta: number;
  /** O ficheiro é mais antigo do que o último importado desta pessoa. */
  maisAntigo: boolean;
}

export async function analisar(e: Exportacao): Promise<Analise> {
  const d = await db();
  const pid = e.dados.pessoa.id;
  const pessoa = (await d.get("pessoas", pid)) as PessoaPC | undefined;
  const antes = ((await d.getAllFromIndex("movimentos", "pessoa", pid)) as MovimentoPC[]).map(({ pessoaId: _p, ...m }) => m);
  const noPC = new Set((await d.getAllKeys("faturas")) as string[]);
  const referidas = new Set(e.dados.movimentos.flatMap((m) => m.faturas));
  let faturasNovas = 0, faturasEmFalta = 0;
  for (const id of referidas) {
    if (noPC.has(id)) continue;
    if (e.faturas.has(id)) faturasNovas++; else faturasEmFalta++;
  }
  return {
    exportacao: e, pessoaNova: !pessoa, nome: pessoa ? nomeDe(pessoa) : e.dados.pessoa.nome,
    resumo: compararMovimentos(pessoa ? antes : null, e.dados.movimentos), faturasNovas, faturasEmFalta,
    maisAntigo: !!pessoa && pessoa.exportadoEm > e.manifesto.exportadoEm,
  };
}

/** Substitui os dados dessa pessoa pelos do ficheiro (tudo numa transação: ou entra tudo, ou nada). */
export async function aplicar(e: Exportacao, nomeFicheiro: string) {
  const d = await db();
  const tx = d.transaction(["pessoas", "movimentos", "faturas", "categorias"], "readwrite");
  const pid = e.dados.pessoa.id;
  const st = (n: "pessoas" | "movimentos" | "faturas" | "categorias") => tx.objectStore(n);

  const existente = (await st("pessoas").get(pid)) as PessoaPC | undefined;
  const cores = ((await st("pessoas").getAll()) as PessoaPC[]).filter((p) => p.id !== pid).map((p) => p.cor);
  const cor = existente?.cor ?? [1, 2, 3, 4].find((c) => !cores.includes(c)) ?? cores.length + 1;
  const pessoa: PessoaPC = {
    id: pid, nome: e.dados.pessoa.nome, alcunha: existente?.alcunha ?? null, cor,
    importadoEm: agoraISO(), exportadoEm: e.manifesto.exportadoEm, ficheiro: nomeFicheiro,
    recorrentes: e.dados.recorrentes ?? [], diasSemGastos: e.dados.diasSemGastos ?? [],
  };
  await st("pessoas").put(pessoa);

  for (const k of await st("movimentos").index("pessoa").getAllKeys(pid)) await st("movimentos").delete(k);
  for (const m of e.dados.movimentos) await st("movimentos").put({ ...m, pessoaId: pid } satisfies MovimentoPC);

  for (const k of await st("categorias").index("pessoa").getAllKeys(pid)) await st("categorias").delete(k);
  for (const c of e.dados.categorias) await st("categorias").put({ ...c, pessoaId: pid, chave: `${pid}:${c.codigo}` } satisfies CategoriaPC);

  // Faturas: junta as novas; apaga as desta pessoa que já nenhum movimento usa
  const usadas = new Set(e.dados.movimentos.flatMap((m) => m.faturas));
  for (const k of (await st("faturas").index("pessoa").getAllKeys(pid)) as string[]) if (!usadas.has(k)) await st("faturas").delete(k);
  for (const { info, bytes } of e.faturas.values()) {
    if (!usadas.has(info.id)) continue;
    const f: FaturaPC = {
      id: info.id, pessoaId: pid, tipo: info.tipo, nomeOriginal: info.nomeOriginal, tamanho: info.tamanho, sha256: info.sha256, criadaEm: info.criadaEm,
      blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: info.tipo }),
    };
    await st("faturas").put(f);
  }
  await tx.done;
  return pessoa;
}

// ------------------------------------------------------------------ pessoas e personalização

export async function atualizarPessoa(id: string, mudar: Partial<Pick<PessoaPC, "alcunha" | "cor">>) {
  const d = await db();
  const p = (await d.get("pessoas", id)) as PessoaPC | undefined;
  if (!p) return;
  const tx = d.transaction("pessoas", "readwrite");
  // Trocar de cor com a outra pessoa, para nunca ficarem iguais
  if (mudar.cor && mudar.cor !== p.cor) {
    for (const o of (await tx.store.getAll()) as PessoaPC[]) if (o.id !== id && o.cor === mudar.cor) await tx.store.put({ ...o, cor: p.cor });
  }
  await tx.store.put({ ...p, ...mudar });
  await tx.done;
}

/** Apaga tudo o que veio do telemóvel dessa pessoa (e os orçamentos/objetivos só dela). */
export async function apagarPessoa(id: string) {
  const d = await db();
  const tx = d.transaction(["pessoas", "movimentos", "faturas", "categorias", "orcamentos", "objetivos"], "readwrite");
  await tx.objectStore("pessoas").delete(id);
  for (const n of ["movimentos", "faturas", "categorias"] as const)
    for (const k of await tx.objectStore(n).index("pessoa").getAllKeys(id)) await tx.objectStore(n).delete(k);
  for (const o of (await tx.objectStore("orcamentos").getAll()) as Orcamento[]) if (o.ambito === id) await tx.objectStore("orcamentos").delete(o.chave);
  for (const o of (await tx.objectStore("objetivos").getAll()) as Objetivo[]) {
    if (o.dono === id) await tx.objectStore("objetivos").delete(o.id);
    else if (o.contribuicoes.some((c) => c.pessoaId === id)) await tx.objectStore("objetivos").put({ ...o, contribuicoes: o.contribuicoes.map((c) => (c.pessoaId === id ? { ...c, pessoaId: null } : c)) });
  }
  await tx.done;
}

export async function guardarAjuste(a: AjusteCategoria) {
  const d = await db();
  const limpo = Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined && v !== "" && v !== false)) as AjusteCategoria;
  if (Object.keys(limpo).length <= 1) await d.delete("ajustes", a.codigo); else await d.put("ajustes", limpo);
}

// ------------------------------------------------------------------ orçamentos e objetivos

export async function guardarOrcamento(ambito: string, mes: string, linhas: Record<string, number>) {
  const limpas = Object.fromEntries(Object.entries(linhas).filter(([, v]) => Number.isInteger(v) && v > 0));
  const d = await db();
  if (!Object.keys(limpas).length) await d.delete("orcamentos", chaveOrcamento(ambito, mes));
  else await d.put("orcamentos", { chave: chaveOrcamento(ambito, mes), ambito, mes, linhas: limpas } satisfies Orcamento);
}

export async function guardarObjetivo(o: Omit<Objetivo, "id" | "criadoEm" | "contribuicoes" | "concluidoEm"> & Partial<Pick<Objetivo, "id" | "criadoEm" | "contribuicoes" | "concluidoEm">>) {
  const obj: Objetivo = { contribuicoes: [], concluidoEm: null, ...o, id: o.id ?? novoId(), criadoEm: o.criadoEm ?? agoraISO() };
  await (await db()).put("objetivos", obj);
  return obj;
}
export const apagarObjetivo = async (id: string) => (await db()).delete("objetivos", id);

// ------------------------------------------------------------------ cópia de segurança do PC

const FORMATO_BACKUP = "financas-casal-pc";

/** Um .zip com tudo o que está no PC (incluindo orçamentos, objetivos e faturas) — para mudar de PC ou guardar no Google Drive. */
export async function criarBackup() {
  const d = await db();
  const t = await carregar();
  const ficheiros: Zippable = {};
  const faturas = [];
  for (const meta of t.faturas) {
    const f = (await d.get("faturas", meta.id)) as FaturaPC;
    const caminho = `faturas/${f.id}.${EXTENSAO[f.tipo]}`;
    ficheiros[caminho] = [new Uint8Array(await f.blob.arrayBuffer()), { level: 0 }];
    faturas.push({ ...meta, ficheiro: caminho });
  }
  const { config, ...resto } = t;
  const dados = { formato: FORMATO_BACKUP, versao: 1, criadoEm: agoraISO(), ...resto, config: Object.entries(config).map(([chave, valor]) => ({ chave, valor })), faturas };
  ficheiros["backup.json"] = strToU8(JSON.stringify(dados, null, 1));
  const zip = zipSync(ficheiros, { level: 6 });
  return { zip, nome: `financas-pc-backup-${dados.criadoEm.slice(0, 10)}.zip` };
}

export async function restaurarBackup(bytes: Uint8Array) {
  let ficheiros: Record<string, Uint8Array>;
  try { ficheiros = unzipSync(bytes); } catch { throw new Error("Este ficheiro não é uma cópia de segurança válida (zip danificado)."); }
  const json = Object.keys(ficheiros).find((k) => k.endsWith("backup.json"));
  if (!json) throw new Error("Este ficheiro não é uma cópia de segurança do PC. (Para dados do telemóvel, use Importar.)");
  const raiz = json.slice(0, -"backup.json".length);
  const b = JSON.parse(strFromU8(ficheiros[json]!)) as Omit<Tudo, "config"> & { formato: string; versao: number; faturas: (FaturaPCMeta & { ficheiro: string })[]; config?: LinhaConfig[] };
  if (b.formato !== FORMATO_BACKUP) throw new Error("Este ficheiro não é uma cópia de segurança do PC.");
  if (b.versao > 1) throw new Error("Esta cópia foi feita por uma versão mais recente da app. Atualize a página (Ctrl+F5).");
  const faturas: FaturaPC[] = [];
  for (const { ficheiro, ...meta } of b.faturas) {
    const fb = ficheiros[raiz + ficheiro];
    if (!fb || fb.length !== meta.tamanho || (await sha256Hex(fb)) !== meta.sha256) throw new Error(`A fatura ${meta.nomeOriginal} está em falta ou danificada na cópia — nada foi alterado.`);
    faturas.push({ ...meta, blob: new Blob([fb as Uint8Array<ArrayBuffer>], { type: meta.tipo }) });
  }
  const d = await db();
  const tx = d.transaction([...STORES], "readwrite");
  for (const n of STORES) await tx.objectStore(n).clear();
  for (const n of ["pessoas", "movimentos", "categorias", "ajustes", "orcamentos", "objetivos"] as const) for (const x of b[n]) await tx.objectStore(n).put(x);
  for (const f of faturas) await tx.objectStore("faturas").put(f);
  // Cópias antigas não têm configuração
  for (const c of b.config ?? []) await tx.objectStore("config").put(c);
  await tx.done;
  return { pessoas: b.pessoas.length, movimentos: b.movimentos.length, faturas: faturas.length };
}

export async function apagarTudo() {
  const d = await db();
  const tx = d.transaction([...STORES], "readwrite");
  for (const n of STORES) await tx.objectStore(n).clear();
  await tx.done;
}
