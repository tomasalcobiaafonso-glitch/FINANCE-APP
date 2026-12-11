/**
 * Dados do Wrapped (o resumo animado do mês e do ano). Sem interface: testado em wrapped-dados.test.ts.
 * O do mês fica disponível no último dia desse mês; o do ano a 30 de dezembro.
 */
import { normalizeMerchant } from "@fc/domain";
import type { MovimentoPC } from "./db";
import { diaSemana, diasEntre, mudarMes, somarDias, ultimoDia } from "./analise";

export interface Edicao { chave: string; tipo: "mes" | "ano"; inicio: string; fim: string }

export const edicaoMes = (mes: string): Edicao => ({ chave: mes, tipo: "mes", inicio: `${mes}-01`, fim: ultimoDia(mes) });
export const edicaoAno = (ano: string): Edicao => ({ chave: ano, tipo: "ano", inicio: `${ano}-01-01`, fim: `${ano}-12-31` });
/** Quando abre: o do mês no último dia; o do ano a 30 de dezembro. */
export const abreEm = (e: Edicao) => (e.tipo === "mes" ? e.fim : `${e.chave}-12-30`);
export const disponivel = (e: Edicao, hoje: string) => abreEm(e) <= hoje;
export const edicaoDe = (chave: string) => (chave.length === 4 ? edicaoAno(chave) : edicaoMes(chave));

/** Edições já abertas com despesas, da mais recente para a mais antiga (anos antes dos meses do mesmo período). */
export function edicoesDisponiveis(ms: MovimentoPC[], hoje: string): Edicao[] {
  const meses = [...new Set(ms.filter((m) => m.tipo === "despesa").map((m) => m.data.slice(0, 7)))].sort().reverse();
  const anos = [...new Set(meses.map((m) => m.slice(0, 4)))];
  const r = [...anos.map(edicaoAno), ...meses.map(edicaoMes)].filter((e) => disponivel(e, hoje));
  return r.sort((a, b) => abreEm(b).localeCompare(abreEm(a)) || (a.tipo === "ano" ? -1 : 1));
}

export interface Personalidade { emoji: string; nome: string; texto: string }

export interface DadosWrapped {
  edicao: Edicao;
  gasto: number;
  recebido: number;
  compras: number;
  /** Despesas por categoria (código → valor), da maior para a menor. */
  categorias: { codigo: string; valor: number; vezes: number }[];
  topLoja: { loja: string; vezes: number; total: number } | null;
  lojasDiferentes: number;
  diaMaisCaro: { data: string; valor: number; maior: MovimentoPC } | null;
  cafe: { vezes: number; total: number };
  diasSemGastos: number;
  /** Dias do período com despesas. */
  diasComGastos: string[];
  /** Primeiro dia com registos (antes disso a app ainda não era usada). */
  primeiroRegisto: string;
  diasNoPeriodo: number;
  taxaPoupanca: number | null;
  porPessoa: { pessoaId: string; valor: number }[];
  /** Ano: despesas de cada mês (jan…dez). */
  meses: number[];
  diaSemanaFavorito: number | null;
  personalidade: Personalidade;
  /** Comparação com a edição anterior (mês anterior / ano anterior). */
  variacao: number | null;
}

/** `fixa` diz que despesas são fixas (renda…): não contam para o dia mais caro, que seria sempre o da renda. */
export function dadosWrapped(ms: MovimentoPC[], pessoas: { id: string }[], e: Edicao, grupoDe: (codigo: string) => string, fixa: (m: MovimentoPC) => boolean = () => false): DadosWrapped {
  const dentro = ms.filter((m) => m.data >= e.inicio && m.data <= e.fim);
  const despesas = dentro.filter((m) => m.tipo === "despesa");
  const gasto = despesas.reduce((s, m) => s + m.valorCentimos, 0);
  const recebido = dentro.filter((m) => m.tipo === "receita").reduce((s, m) => s + m.valorCentimos, 0);

  const cats = new Map<string, { valor: number; vezes: number }>();
  for (const m of despesas) { const c = cats.get(m.categoria.codigo) ?? { valor: 0, vezes: 0 }; c.valor += m.valorCentimos; c.vezes++; cats.set(m.categoria.codigo, c); }
  const categorias = [...cats.entries()].map(([codigo, c]) => ({ codigo, ...c })).sort((a, b) => b.valor - a.valor);

  const lojas = new Map<string, { loja: string; vezes: number; total: number }>();
  for (const m of despesas) {
    if (!m.loja) continue;
    const k = normalizeMerchant(m.loja);
    const l = lojas.get(k) ?? { loja: m.loja, vezes: 0, total: 0 };
    l.vezes++; l.total += m.valorCentimos;
    lojas.set(k, l);
  }
  const topLoja = [...lojas.values()].sort((a, b) => b.vezes - a.vezes || b.total - a.total)[0] ?? null;

  const porDia = new Map<string, number>();
  for (const m of despesas) porDia.set(m.data, (porDia.get(m.data) ?? 0) + m.valorCentimos);
  const variaveis = new Map<string, number>();
  for (const m of despesas) if (!fixa(m)) variaveis.set(m.data, (variaveis.get(m.data) ?? 0) + m.valorCentimos);
  const caro = [...variaveis.entries()].sort((a, b) => b[1] - a[1])[0];
  const diaMaisCaro = caro ? { data: caro[0], valor: caro[1], maior: despesas.filter((m) => m.data === caro[0] && !fixa(m)).sort((a, b) => b.valorCentimos - a.valorCentimos)[0]! } : null;

  const diasNoPeriodo = diasEntre(e.inicio, e.fim) + 1;
  // Dias sem despesas desde o primeiro registo (antes disso a app ainda não era usada)
  const primeiro = ms.reduce((min, m) => (m.data < min ? m.data : min), "9999");
  let diasSemGastos = 0;
  for (let d = e.inicio > primeiro ? e.inicio : primeiro; d <= e.fim; d = somarDias(d, 1)) if (!porDia.has(d)) diasSemGastos++;

  const pequenas = despesas.filter((m) => m.valorCentimos < 500);
  const contagem = Array(7).fill(0) as number[];
  for (const m of despesas) contagem[diaSemana(m.data)]!++;
  const diaSemanaFavorito = despesas.length ? contagem.indexOf(Math.max(...contagem)) : null;

  const anterior = e.tipo === "mes" ? edicaoMes(mudarMes(e.chave, -1)) : edicaoAno(String(Number(e.chave) - 1));
  const gastoAnterior = ms.filter((m) => m.tipo === "despesa" && m.data >= anterior.inicio && m.data <= anterior.fim).reduce((s, m) => s + m.valorCentimos, 0);
  const taxaPoupanca = recebido > 0 ? Math.round(((recebido - gasto) / recebido) * 100) : null;

  const meses = Array(12).fill(0) as number[];
  if (e.tipo === "ano") for (const m of despesas) meses[Number(m.data.slice(5, 7)) - 1]! += m.valorCentimos;

  return {
    edicao: e, gasto, recebido, compras: despesas.length, categorias, topLoja, lojasDiferentes: lojas.size, diaMaisCaro,
    cafe: { vezes: pequenas.length, total: pequenas.reduce((s, m) => s + m.valorCentimos, 0) },
    diasSemGastos, diasComGastos: [...porDia.keys()].sort(), primeiroRegisto: primeiro, diasNoPeriodo, taxaPoupanca,
    porPessoa: pessoas.map((p) => ({ pessoaId: p.id, valor: despesas.filter((m) => m.pessoaId === p.id).reduce((s, m) => s + m.valorCentimos, 0) })),
    meses, diaSemanaFavorito,
    personalidade: personalidade({ plural: pessoas.length > 1, gasto, categorias, grupoDe, taxaPoupanca, topLoja, compras: despesas.length, cafe: pequenas.length }),
    // Só se compara com um período anterior registado por inteiro (a primeira semana pode faltar)
    variacao: gastoAnterior > 0 && primeiro <= somarDias(anterior.inicio, 7) ? Math.round(((gasto - gastoAnterior) / gastoAnterior) * 100) : null,
  };
}

/** A "personalidade financeira": a primeira regra que se aplica, por ordem. Textos no plural (casal) ou singular. */
export function personalidade(x: { plural: boolean; gasto: number; categorias: { codigo: string; valor: number }[]; grupoDe: (c: string) => string; taxaPoupanca: number | null; topLoja: { vezes: number } | null; compras: number; cafe: number }): Personalidade {
  const parte = (f: (codigo: string) => boolean) => (x.gasto ? x.categorias.filter((c) => f(c.codigo)).reduce((s, c) => s + c.valor, 0) / x.gasto : 0);
  const P = (emoji: string, nome: string, um: string, dois: string): Personalidade => ({ emoji, nome, texto: x.plural ? dois : um });
  if (x.taxaPoupanca !== null && x.taxaPoupanca >= 35) return P("🐿️", "Esquilo Poupador", "Guardou mais de um terço do que entrou. O inverno não assusta.", "Guardaram mais de um terço do que entrou. O inverno não vos assusta.");
  if (parte((c) => c === "restaurantes" || c === "delivery") >= 0.2) return P("🍽️", "Gourmet", "Restaurantes e entregas foram uma fatia grande. A vida é para ser saboreada!", "Restaurantes e entregas foram uma fatia grande. A vida é para ser saboreada a dois!");
  if (parte((c) => x.grupoDe(c) === "lazer") >= 0.2) return P("✈️", "Explorador", "Férias, eventos e hobbies: gasta em experiências, não em coisas.", "Férias, eventos e hobbies: gastam em experiências, não em coisas.");
  if (x.compras && x.cafe / x.compras >= 0.35) return P("☕", "Rei do Café", "Muitas compras pequeninas. Cada cafezinho conta (e soma)!", "Muitas compras pequeninas. Cada cafezinho conta (e soma)!");
  if (parte((c) => x.grupoDe(c) === "compras") >= 0.2) return P("🛍️", "Caçador de Novidades", "Roupa e tecnologia marcaram o período. Estilo não se discute.", "Roupa e tecnologia marcaram o período. Estilo não se discute.");
  if (parte((c) => x.grupoDe(c) === "transportes") >= 0.2) return P("🚗", "Sempre na Estrada", "Combustível, portagens e transportes: sempre de um lado para o outro.", "Combustível, portagens e transportes: sempre de um lado para o outro.");
  if (parte((c) => x.grupoDe(c) === "habitacao") >= 0.45) return P("🏡", "Caseiro", "A casa leva a maior parte. Lar, doce lar.", "A casa leva a maior parte. Lar, doce lar.");
  if (x.topLoja && x.compras && x.topLoja.vezes / x.compras >= 0.25) return P("💘", "Cliente Fiel", "Tem uma loja preferida e não a larga.", "Têm uma loja preferida e não a largam.");
  return P("⚖️", "Equilibrado", "Nada em excesso: um pouco de tudo, na medida certa.", "Nada em excesso: um pouco de tudo, na medida certa.");
}
