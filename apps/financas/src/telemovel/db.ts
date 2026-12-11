/**
 * Dados do telemóvel: tudo fica no próprio aparelho (IndexedDB). Nada é enviado para lado nenhum
 * a não ser pelo botão "Exportar", que gera o ficheiro .zip descrito em docs/formato-exportacao.md.
 */
import { openDB, type IDBPDatabase } from "idb";
import { criarExportacao, sha256Hex, MIME_FATURA, type CategoriaPessoal, type Exportacao, type FaturaGuardada, type MimeFatura, type Movimento, type Pessoa, type Recorrente } from "@fc/formato";
import { agoraISO, novoId } from "@/comum/util";

declare const __APP_VERSAO__: string;
export const APP_VERSAO = typeof __APP_VERSAO__ === "string" ? __APP_VERSAO__ : "dev";

export interface FaturaLocal extends FaturaGuardada {
  blob: Blob;
  /** Quando foi incluída num zip pela última vez (null = ainda não foi exportada). */
  exportadaEm: string | null;
}
export type FaturaMeta = Omit<FaturaLocal, "blob">;

export interface UltimaExportacao { em: string; ficheiro: string; movimentos: number; faturasIncluidas: number }

let ligacao: Promise<IDBPDatabase> | null = null;
export const db = () =>
  (ligacao ??= openDB("financas-telemovel", 2, {
    upgrade(d, antes) {
      if (antes < 1) {
        d.createObjectStore("config");
        d.createObjectStore("movimentos", { keyPath: "id" });
        d.createObjectStore("faturas", { keyPath: "id" });
        d.createObjectStore("categorias", { keyPath: "codigo" });
      }
      if (antes < 2) d.createObjectStore("recorrentes", { keyPath: "id" });
    },
  }));

// ------------------------------------------------------------------ configuração

export const obterPessoa = async () => (await (await db()).get("config", "pessoa")) as Pessoa | undefined;
export async function definirNome(nome: string) {
  const atual = await obterPessoa();
  const pessoa: Pessoa = { id: atual?.id ?? novoId(), nome: nome.trim() };
  await (await db()).put("config", pessoa, "pessoa");
  return pessoa;
}
export const obterUltimaExportacao = async () => (await (await db()).get("config", "ultimaExportacao")) as UltimaExportacao | undefined;

// ------------------------------------------------------------------ movimentos

export async function listarMovimentos(): Promise<Movimento[]> {
  const xs = (await (await db()).getAll("movimentos")) as Movimento[];
  return xs.sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm));
}

export async function guardarMovimento(m: Omit<Movimento, "id" | "criadoEm" | "alteradoEm"> & { id?: string }) {
  const d = await db();
  const antes = m.id ? ((await d.get("movimentos", m.id)) as Movimento | undefined) : undefined;
  const agora = agoraISO();
  const novo: Movimento = { ...m, id: m.id ?? novoId(), loja: m.loja?.trim() || null, nota: m.nota.trim(), criadoEm: antes?.criadoEm ?? agora, alteradoEm: agora };
  await d.put("movimentos", novo);
  // Faturas que deixaram de estar ligadas a este movimento
  if (antes) await apagarFaturasOrfas(antes.faturas.filter((f) => !novo.faturas.includes(f)));
  return novo;
}

/** Apaga e devolve o necessário para "Anular". */
export async function apagarMovimento(id: string) {
  const d = await db();
  const m = (await d.get("movimentos", id)) as Movimento | undefined;
  if (!m) return null;
  const faturas = (await Promise.all(m.faturas.map((f) => d.get("faturas", f)))).filter(Boolean) as FaturaLocal[];
  await d.delete("movimentos", id);
  await apagarFaturasOrfas(m.faturas);
  return { movimento: m, faturas };
}

export async function repor(desfazer: { movimento: Movimento; faturas: FaturaLocal[] }) {
  const tx = (await db()).transaction(["movimentos", "faturas"], "readwrite");
  for (const f of desfazer.faturas) await tx.objectStore("faturas").put(f);
  await tx.objectStore("movimentos").put(desfazer.movimento);
  await tx.done;
}

async function apagarFaturasOrfas(ids: string[]) {
  if (!ids.length) return;
  const d = await db();
  const usadas = new Set(((await d.getAll("movimentos")) as Movimento[]).flatMap((m) => m.faturas));
  for (const id of ids) if (!usadas.has(id)) await d.delete("faturas", id);
}

// ------------------------------------------------------------------ faturas

export async function guardarFatura(ficheiro: File): Promise<FaturaMeta> {
  const tipo = (MIME_FATURA as readonly string[]).includes(ficheiro.type) ? (ficheiro.type as MimeFatura) : null;
  if (!tipo) throw new Error("Formato não suportado. Use uma fotografia (JPEG, PNG, WebP, HEIC) ou um PDF.");
  const bytes = new Uint8Array(await ficheiro.arrayBuffer());
  const f: FaturaLocal = {
    id: novoId(), tipo, nomeOriginal: ficheiro.name.slice(0, 200) || "fatura", tamanho: bytes.length, sha256: await sha256Hex(bytes),
    criadaEm: agoraISO(), blob: new Blob([bytes], { type: tipo }), exportadaEm: null,
  };
  await (await db()).put("faturas", f);
  const { blob: _b, ...meta } = f;
  return meta;
}

export const obterFatura = async (id: string) => (await (await db()).get("faturas", id)) as FaturaLocal | undefined;

export async function listarFaturasMeta(): Promise<FaturaMeta[]> {
  const d = await db();
  const out: FaturaMeta[] = [];
  let c = await d.transaction("faturas").store.openCursor();
  while (c) {
    const { blob: _b, ...meta } = c.value as FaturaLocal;
    out.push(meta);
    c = await c.continue();
  }
  return out;
}

// ------------------------------------------------------------------ categorias pessoais

export const listarCategorias = async () => (await (await db()).getAll("categorias")) as CategoriaPessoal[];
export const guardarCategoria = async (c: CategoriaPessoal) => (await db()).put("categorias", c);

// ------------------------------------------------------------------ despesas e receitas fixas

export const listarRecorrentes = async () => ((await (await db()).getAll("recorrentes")) as Recorrente[]).sort((a, b) => a.dia - b.dia || a.criadoEm.localeCompare(b.criadoEm));

export async function guardarRecorrente(r: Omit<Recorrente, "id" | "criadoEm" | "alteradoEm"> & { id?: string }) {
  const d = await db();
  const antes = r.id ? ((await d.get("recorrentes", r.id)) as Recorrente | undefined) : undefined;
  const agora = agoraISO();
  const novo: Recorrente = { ...r, id: r.id ?? novoId(), loja: r.loja?.trim() || null, nota: r.nota.trim(), criadoEm: antes?.criadoEm ?? agora, alteradoEm: agora };
  await d.put("recorrentes", novo);
  return novo;
}

export const apagarRecorrente = async (id: string) => (await db()).delete("recorrentes", id);

/** Marca o mês como tratado (registado ou "este mês não"). */
export async function tratarMes(id: string, mes: string) {
  const d = await db();
  const r = (await d.get("recorrentes", id)) as Recorrente | undefined;
  if (r) await d.put("recorrentes", { ...r, ultimoMes: mes, alteradoEm: agoraISO() });
}

// ------------------------------------------------------------------ dias sem gastos e NIF das lojas

export const obterDiasSemGastos = async () => ((await (await db()).get("config", "diasSemGastos")) as string[] | undefined) ?? [];
export async function marcarSemGastos(dia: string, sim: boolean) {
  const d = await db();
  const xs = new Set(await obterDiasSemGastos());
  if (sim) xs.add(dia); else xs.delete(dia);
  await d.put("config", [...xs].sort(), "diasSemGastos");
}

/** NIF do QR da fatura → nome da loja (aprendido neste telemóvel: o QR não traz o nome). */
export const obterNifs = async () => ((await (await db()).get("config", "nifs")) as Record<string, string> | undefined) ?? {};
export async function aprenderNif(nif: string, loja: string) {
  const d = await db();
  await d.put("config", { ...(await obterNifs()), [nif]: loja.trim() }, "nifs");
}

// ------------------------------------------------------------------ exportar / restaurar

/** Gera o .zip. Por omissão só leva as faturas ainda não exportadas; `todas` leva todas (p.ex. para um PC novo). */
export async function exportar(todas = false) {
  const pessoa = await obterPessoa();
  if (!pessoa) throw new Error("Defina primeiro o seu nome.");
  const d = await db();
  const movimentos = (await d.getAll("movimentos")) as Movimento[];
  const faturas = (await d.getAll("faturas")) as FaturaLocal[];
  const usadas = new Set(movimentos.flatMap((m) => m.faturas));
  const ficheiros = new Map<string, Uint8Array>();
  for (const f of faturas) if (usadas.has(f.id) && (todas || !f.exportadaEm)) ficheiros.set(f.id, new Uint8Array(await f.blob.arrayBuffer()));
  const r = await criarExportacao({
    pessoa, movimentos, categorias: await listarCategorias(), recorrentes: await listarRecorrentes(), diasSemGastos: await obterDiasSemGastos(),
    faturas: faturas.filter((f) => usadas.has(f.id)).map(({ blob: _b, exportadaEm: _e, ...meta }) => meta),
    ficheiros, appVersao: APP_VERSAO,
  });
  return { ...r, idsIncluidos: [...ficheiros.keys()] };
}

/** Chamado depois de o ficheiro ter sido partilhado/guardado com sucesso. */
export async function marcarExportado(r: Awaited<ReturnType<typeof exportar>>) {
  const tx = (await db()).transaction(["faturas", "config"], "readwrite");
  const em = r.manifesto.exportadoEm;
  for (const id of r.idsIncluidos) {
    const f = (await tx.objectStore("faturas").get(id)) as FaturaLocal | undefined;
    if (f) await tx.objectStore("faturas").put({ ...f, exportadaEm: em });
  }
  const u: UltimaExportacao = { em, ficheiro: r.nomeFicheiro, movimentos: r.manifesto.contagens.movimentos, faturasIncluidas: r.manifesto.contagens.faturasIncluidas };
  await tx.objectStore("config").put(u, "ultimaExportacao");
  await tx.done;
}

/**
 * Restaurar num telemóvel novo (ou depois de limpar o browser) a partir de um ficheiro exportado.
 * Substitui tudo o que está no telemóvel. Faturas que não vierem no ficheiro ficam em falta (são indicadas).
 */
export async function restaurar(e: Exportacao) {
  const tx = (await db()).transaction(["config", "movimentos", "faturas", "categorias", "recorrentes"], "readwrite");
  await Promise.all([tx.objectStore("movimentos").clear(), tx.objectStore("faturas").clear(), tx.objectStore("categorias").clear(), tx.objectStore("recorrentes").clear()]);
  await tx.objectStore("config").put(e.dados.pessoa, "pessoa");
  await tx.objectStore("config").put(e.dados.diasSemGastos ?? [], "diasSemGastos");
  for (const r of e.dados.recorrentes ?? []) await tx.objectStore("recorrentes").put(r);
  for (const m of e.dados.movimentos) await tx.objectStore("movimentos").put(m);
  for (const c of e.dados.categorias) await tx.objectStore("categorias").put(c);
  for (const { info, bytes } of e.faturas.values()) {
    const f: FaturaLocal = { id: info.id, tipo: info.tipo, nomeOriginal: info.nomeOriginal, tamanho: info.tamanho, sha256: info.sha256, criadaEm: info.criadaEm, blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: info.tipo }), exportadaEm: e.manifesto.exportadoEm };
    await tx.objectStore("faturas").put(f);
  }
  await tx.done;
  // Movimentos cujas faturas não vieram: a ligação mantém-se, o ficheiro fica em falta
  return { movimentos: e.dados.movimentos.length, faturas: e.faturas.size, emFalta: e.manifesto.faturas.length - e.faturas.size };
}
