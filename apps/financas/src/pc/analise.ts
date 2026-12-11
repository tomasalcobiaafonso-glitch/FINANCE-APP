/**
 * Contas dos indicadores do PC, sem interface (testadas em analise.test.ts).
 * Datas "AAAA-MM-DD" (dia do calendário local) e valores em cêntimos, como no resto da app.
 */
import { normalizeMerchant } from "@fc/domain";
import type { Recorrente } from "@fc/formato";
import type { Classe, MovimentoPC, Objetivo, Orcamento } from "./db";

// ------------------------------------------------------------------ datas

export const somarDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
export const diasNoMes = (mes: string) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();
export const ultimoDia = (mes: string) => `${mes}-${String(diasNoMes(mes)).padStart(2, "0")}`;
export const mudarMes = (mes: string, n: number) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);
/** 0 = segunda … 6 = domingo. */
export const diaSemana = (dia: string) => (new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7;
export const NOMES_DIA = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const mesDe = (d: string) => d.slice(0, 7);
const mesesEntre = (inicio: string, fim: string) => {
  const r: string[] = [];
  for (let m = mesDe(inicio); m <= mesDe(fim); m = mudarMes(m, 1)) r.push(m);
  return r;
};

// ------------------------------------------------------------------ períodos

export type TipoPeriodo = "mes" | "3m" | "6m" | "12m" | "ano";
export interface Periodo { tipo: TipoPeriodo; inicio: string; fim: string; meses: string[]; dias: number; completo: boolean }

/** Período que acaba no mês escolhido (o ano é o ano civil desse mês). Nunca passa de hoje. */
export function periodoDe(tipo: TipoPeriodo, mes: string, hoje: string): Periodo {
  const n = { mes: 1, "3m": 3, "6m": 6, "12m": 12, ano: 0 }[tipo];
  const inicio = tipo === "ano" ? `${mes.slice(0, 4)}-01-01` : `${mudarMes(mes, 1 - n)}-01`;
  const fimNatural = tipo === "ano" ? `${mes.slice(0, 4)}-12-31` : ultimoDia(mes);
  const fim = fimNatural < hoje ? fimNatural : hoje;
  return { tipo, inicio, fim, meses: mesesEntre(inicio, fim), dias: Math.max(1, diasEntre(inicio, fim) + 1), completo: fimNatural <= hoje };
}

// ------------------------------------------------------------------ classes das categorias

const GRUPOS_ESSENCIAIS = new Set(["habitacao", "transportes", "saude", "educacao"]);
const CATEGORIAS_ESSENCIAIS = new Set(["supermercado"]);

/** Classe por omissão: casa, transportes, saúde, educação e supermercado são essenciais; o resto é supérfluo. */
export const classePadrao = (codigo: string, grupo: string): Classe =>
  CATEGORIAS_ESSENCIAIS.has(codigo) || GRUPOS_ESSENCIAIS.has(grupo) ? "essencial" : "superflua";

// ------------------------------------------------------------------ indicadores

export interface Contexto {
  /** Movimentos da visão (uma pessoa ou os dois). */
  movimentos: MovimentoPC[];
  /** Pessoas da visão, pela ordem dos separadores. */
  pessoas: { id: string }[];
  /** Fixas de cada pessoa da visão. */
  recorrentes: (Recorrente & { pessoaId: string })[];
  periodo: Periodo;
  hoje: string;
  grupoDe: (codigo: string) => string;
  classeDe: (codigo: string) => Classe;
  /** Orçamento da visão para o mês (só conta em períodos de um mês). */
  orcamento?: Orcamento;
  objetivos: Objetivo[];
  /** Valor guardado para emergências (do objetivo de emergência ou do simulador). */
  fundoEmergencia: number | null;
}

const LIMITE_CAFE = 500;
const LIMITE_GRANDE = 5000;
const SALARIO = "salario";

const somaV = (ms: { valorCentimos: number }[]) => ms.reduce((s, m) => s + m.valorCentimos, 0);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null);
const media = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/** Está numa fixa da pessoa (mesma categoria, loja e valor)? */
export function ehFixa(m: MovimentoPC, recorrentes: Contexto["recorrentes"]) {
  return recorrentes.some((r) => r.pessoaId === m.pessoaId && r.tipo === m.tipo && r.categoria.codigo === m.categoria.codigo && (r.loja ?? "") === (m.loja ?? "") && r.valorCentimos === m.valorCentimos);
}

/** Despesa total por mês (para médias e linhas pequenas). */
export function gastoPorMes(ms: MovimentoPC[], meses: string[]) {
  const t = new Map(meses.map((m) => [m, 0]));
  for (const m of ms) if (m.tipo === "despesa" && t.has(mesDe(m.data))) t.set(mesDe(m.data), t.get(mesDe(m.data))! + m.valorCentimos);
  return meses.map((m) => t.get(m)!);
}

export function calcularIndicadores(c: Contexto) {
  const { periodo: p, hoje } = c;
  const dentro = c.movimentos.filter((m) => m.data >= p.inicio && m.data <= p.fim);
  const despesas = dentro.filter((m) => m.tipo === "despesa");
  const receitas = dentro.filter((m) => m.tipo === "receita");
  const gasto = somaV(despesas), recebido = somaV(receitas);
  const nMeses = p.meses.length;

  // ---- ritmo
  const mesAtual = mesDe(hoje);
  const doMesAtual = p.tipo === "mes" && p.meses[0] === mesAtual;
  let previsaoMes: number | null = null;
  if (doMesAtual) {
    const variaveis = somaV(despesas.filter((m) => !ehFixa(m, c.recorrentes)));
    const feitas = new Set(despesas.filter((m) => ehFixa(m, c.recorrentes)).map((m) => `${m.pessoaId}:${m.categoria.codigo}:${m.loja ?? ""}:${m.valorCentimos}`));
    const emFalta = somaV(c.recorrentes.filter((r) => r.ativo && r.tipo === "despesa" && (r.ultimoMes ?? "") < mesAtual && !feitas.has(`${r.pessoaId}:${r.categoria.codigo}:${r.loja ?? ""}:${r.valorCentimos}`)));
    const passados = Number(hoje.slice(8, 10));
    previsaoMes = Math.round(gasto + (variaveis / passados) * (diasNoMes(mesAtual) - passados) + emFalta);
  }

  // ---- hábitos
  const porDia = new Map<string, number>();
  for (const m of despesas) porDia.set(m.data, (porDia.get(m.data) ?? 0) + m.valorCentimos);
  let diasUteis = 0, diasFds = 0, gastoUteis = 0, gastoFds = 0;
  const porDiaSemana = Array.from({ length: 7 }, () => ({ total: 0, dias: 0 }));
  for (let d = p.inicio; d <= p.fim; d = somarDias(d, 1)) {
    const ds = diaSemana(d), v = porDia.get(d) ?? 0;
    porDiaSemana[ds]!.total += v; porDiaSemana[ds]!.dias++;
    if (ds >= 5) { diasFds++; gastoFds += v; } else { diasUteis++; gastoUteis += v; }
  }
  // Dia mais caro sem as fixas (senão seria sempre o dia da renda)
  const porDiaVariavel = new Map<string, number>();
  for (const m of despesas) if (!ehFixa(m, c.recorrentes)) porDiaVariavel.set(m.data, (porDiaVariavel.get(m.data) ?? 0) + m.valorCentimos);
  const maisCaro = [...porDiaVariavel.entries()].sort((a, b) => b[1] - a[1])[0];
  const semanaMaisCara = porDiaSemana.map((x, i) => ({ dia: i, media: x.dias ? Math.round(x.total / x.dias) : 0 })).sort((a, b) => b.media - a.media)[0]!;

  const lojas = new Map<string, { loja: string; vezes: number; total: number }>();
  for (const m of despesas) {
    if (!m.loja) continue;
    const k = normalizeMerchant(m.loja);
    const l = lojas.get(k) ?? { loja: m.loja, vezes: 0, total: 0 };
    l.vezes++; l.total += m.valorCentimos;
    lojas.set(k, l);
  }
  const lojasFrequentes = [...lojas.values()].sort((a, b) => b.vezes - a.vezes || b.total - a.total).slice(0, 5);
  const pequenas = despesas.filter((m) => m.valorCentimos < LIMITE_CAFE);
  const delivery = despesas.filter((m) => m.categoria.codigo === "delivery");

  // ---- estrutura
  const fixas = somaV(despesas.filter((m) => ehFixa(m, c.recorrentes)));
  const essenciais = somaV(despesas.filter((m) => c.classeDe(m.categoria.codigo) === "essencial"));
  const superfluas = gasto - essenciais;
  const casa = somaV(despesas.filter((m) => c.grupoDe(m.categoria.codigo) === "habitacao"));

  // ---- tendência: gasto mensal do período vs meses anteriores
  const mensalAgora = doMesAtual && previsaoMes !== null ? previsaoMes : Math.round(gasto / nMeses);
  const antesDe = (n: number) => gastoPorMes(c.movimentos, Array.from({ length: n }, (_, i) => mudarMes(p.meses[0]!, -n + i))).filter((v) => v > 0);
  const medias = ([3, 6, 12] as const).map((n) => {
    const m = media(antesDe(n));
    return { meses: n, media: m, variacao: m ? Math.round(((mensalAgora - m) / m) * 100) : null };
  });

  // Categoria que mais subiu: média mensal no período vs média dos 3 meses antes
  const anteriores = Array.from({ length: 3 }, (_, i) => mudarMes(p.meses[0]!, -3 + i));
  const porCat = (ms: MovimentoPC[]) => { const t = new Map<string, number>(); for (const m of ms) if (m.tipo === "despesa") t.set(m.categoria.codigo, (t.get(m.categoria.codigo) ?? 0) + m.valorCentimos); return t; };
  const agoraCat = porCat(despesas);
  const antesMs = c.movimentos.filter((m) => anteriores.includes(mesDe(m.data)));
  const mesesAntesComDados = anteriores.filter((m) => antesMs.some((x) => mesDe(x.data) === m)).length;
  const antesCat = porCat(antesMs);
  let subiu: { codigo: string; agora: number; antes: number; diferenca: number } | null = null;
  if (mesesAntesComDados) {
    for (const [codigo, total] of agoraCat) {
      const agora = Math.round(total / nMeses), antes = Math.round((antesCat.get(codigo) ?? 0) / mesesAntesComDados);
      const diferenca = agora - antes;
      if (diferenca >= 1000 && (!subiu || diferenca > subiu.diferenca)) subiu = { codigo, agora, antes, diferenca };
    }
  }

  const inflacao = inflacaoPessoal(c.movimentos, p);

  // ---- casal
  const pagoPor = c.pessoas.map((x) => {
    const v = somaV(despesas.filter((m) => m.pessoaId === x.id));
    return { pessoaId: x.id, valor: v, pct: pct(v, gasto) ?? 0 };
  });
  const contribuicoes = new Map<string | null, number>();
  for (const o of c.objetivos) for (const k of o.contribuicoes) if (k.data >= p.inicio && k.data <= p.fim) contribuicoes.set(k.pessoaId, (contribuicoes.get(k.pessoaId) ?? 0) + k.valorCentimos);

  // ---- metas
  let orcamento: { previsto: number; usado: number; usadoPct: number; tempoPct: number; emRisco: { codigo: string; previsto: number; projetado: number }[] } | null = null;
  if (c.orcamento && p.tipo === "mes") {
    const previsto = Object.values(c.orcamento.linhas).reduce((a, b) => a + b, 0);
    const dias = diasNoMes(p.meses[0]!);
    const passados = Math.min(dias, Number(p.fim.slice(8, 10)));
    const fator = dias / passados;
    const emRisco = Object.entries(c.orcamento.linhas)
      .map(([codigo, prev]) => ({ codigo, previsto: prev, projetado: Math.round((agoraCat.get(codigo) ?? 0) * (p.completo ? 1 : fator)) }))
      .filter((l) => l.projetado > l.previsto).sort((a, b) => b.projetado / b.previsto - a.projetado / a.previsto);
    orcamento = { previsto, usado: gasto, usadoPct: pct(gasto, previsto) ?? 0, tempoPct: Math.round((passados / dias) * 100), emRisco };
  }

  const objetivos = c.objetivos.filter((o) => !o.concluidoEm).map((o) => previsaoObjetivo(o, hoje));

  // Fundo de emergência: quantos meses de despesas essenciais aguenta
  const ultimos3 = Array.from({ length: 3 }, (_, i) => mudarMes(mesAtual, -3 + i));
  const essencialMensal = media(ultimos3.map((m) => somaV(c.movimentos.filter((x) => x.tipo === "despesa" && mesDe(x.data) === m && c.classeDe(x.categoria.codigo) === "essencial"))).filter((v) => v > 0));
  const emergencia = c.fundoEmergencia !== null && essencialMensal ? { fundo: c.fundoEmergencia, mensal: essencialMensal, meses: Math.round((c.fundoEmergencia / essencialMensal) * 10) / 10 } : null;

  // ---- faturas
  const grandesSemFatura = despesas.filter((m) => m.valorCentimos >= LIMITE_GRANDE && m.faturas.length === 0).sort((a, b) => b.valorCentimos - a.valorCentimos);

  return {
    gasto, recebido, compras: despesas.length,
    ritmo: {
      mediaDiaria: Math.round(gasto / p.dias),
      previsaoMes,
      diasAteOrdenado: doMesAtual || p.fim === hoje ? diasAteOrdenado(c.movimentos, c.recorrentes, hoje) : null,
    },
    habitos: {
      ticketMedio: despesas.length ? Math.round(gasto / despesas.length) : 0,
      uteis: { dias: diasUteis, total: gastoUteis, media: diasUteis ? Math.round(gastoUteis / diasUteis) : 0 },
      fimDeSemana: { dias: diasFds, total: gastoFds, media: diasFds ? Math.round(gastoFds / diasFds) : 0 },
      diaMaisCaro: maisCaro ? { data: maisCaro[0], valor: maisCaro[1] } : null,
      diaSemanaMaisCaro: semanaMaisCara.media > 0 ? semanaMaisCara : null,
      lojasFrequentes,
      cafe: { vezes: pequenas.length, total: somaV(pequenas), porMes: Math.round(somaV(pequenas) / nMeses) },
      delivery: { vezes: delivery.length, total: somaV(delivery), pct: pct(somaV(delivery), gasto) },
    },
    estrutura: {
      fixas, variaveis: gasto - fixas, temFixas: c.recorrentes.some((r) => r.tipo === "despesa"),
      essenciais, superfluas,
      regra: recebido > 0 ? { necessidades: pct(essenciais, recebido)!, desejos: pct(superfluas, recebido)!, poupanca: pct(recebido - gasto, recebido)! } : null,
      casaPct: pct(casa, recebido), casa,
    },
    tendencia: { mensalAgora, medias, subiu, inflacao },
    casal: { pagoPor, contribuicoes: [...contribuicoes.entries()].map(([pessoaId, valor]) => ({ pessoaId, valor })) },
    metas: { orcamento, objetivos, emergencia },
    faturas: {
      comFatura: pct(despesas.filter((m) => m.faturas.length > 0).length, despesas.length),
      grandesSemFatura: { vezes: grandesSemFatura.length, total: somaV(grandesSemFatura), lista: grandesSemFatura.slice(0, 5) },
    },
  };
}
export type Indicadores = ReturnType<typeof calcularIndicadores>;

/**
 * Inflação pessoal: quanto mudou o preço médio de cada compra nas mesmas lojas, ponderado pelo gasto.
 * Compara com o mesmo período do ano anterior; sem dados de há um ano, com o período imediatamente antes.
 */
export function inflacaoPessoal(ms: MovimentoPC[], p: Periodo): { pct: number; base: "ano" | "anterior"; lojas: number } | null {
  const comparar = (inicio: string, fim: string) => {
    const t = new Map<string, { n: number; total: number }>();
    for (const m of ms) {
      if (m.tipo !== "despesa" || !m.loja || m.data < inicio || m.data > fim) continue;
      const k = normalizeMerchant(m.loja);
      const x = t.get(k) ?? { n: 0, total: 0 };
      x.n++; x.total += m.valorCentimos;
      t.set(k, x);
    }
    return t;
  };
  // Pelo menos 3 meses: num mês só há poucas compras repetidas na mesma loja
  const inicio = p.dias < 90 ? somarDias(p.fim, -89) : p.inicio, dias = Math.max(p.dias, 90);
  const agora = comparar(inicio, p.fim);
  const ano = (d: string) => `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`;
  const tentativas: [string, string, "ano" | "anterior"][] = [
    [ano(inicio), ano(p.fim), "ano"],
    [somarDias(inicio, -dias), somarDias(inicio, -1), "anterior"],
  ];
  for (const [i, f, base] of tentativas) {
    const antes = comparar(i, f);
    let peso = 0, soma = 0, lojas = 0;
    for (const [k, a] of agora) {
      const b = antes.get(k);
      if (!b || a.n < 2 || b.n < 2) continue;
      const variacao = a.total / a.n / (b.total / b.n) - 1;
      soma += variacao * a.total; peso += a.total; lojas++;
    }
    if (lojas) return { pct: Math.round((soma / peso) * 1000) / 10, base, lojas };
  }
  return null;
}

/** Quando se chega ao objetivo ao ritmo das contribuições dos últimos 3 meses. */
export function previsaoObjetivo(o: Objetivo, hoje: string) {
  const atual = o.contribuicoes.reduce((s, c) => s + c.valorCentimos, 0);
  const falta = Math.max(0, o.alvoCentimos - atual);
  const desde = somarDias(hoje, -91);
  const porMes = Math.round(o.contribuicoes.filter((c) => c.data > desde && c.data <= hoje).reduce((s, c) => s + c.valorCentimos, 0) / 3);
  const meses = falta === 0 ? 0 : porMes > 0 ? Math.ceil(falta / porMes) : null;
  const data = meses === null ? null : mudarMes(mesDe(hoje), meses);
  return { id: o.id, nome: o.nome, emoji: o.emoji, atual, falta, porMes, meses, mesPrevisto: data, prazo: o.prazo, aTempo: o.prazo && data ? data <= mesDe(o.prazo) : null };
}

function diasAteOrdenado(ms: MovimentoPC[], rs: Contexto["recorrentes"], hoje: string): number | null {
  const proxima = (dia: number, ultimoMes: string | null) => {
    const mes = mesDe(hoje);
    const m = (ultimoMes ?? "") < mes ? mes : mudarMes(mes, 1);
    return `${m}-${String(Math.min(dia, diasNoMes(m))).padStart(2, "0")}`;
  };
  const datas: string[] = [];
  for (const r of rs) if (r.ativo && r.tipo === "receita" && r.categoria.codigo === SALARIO) datas.push(proxima(r.dia, r.ultimoMes));
  if (!datas.length) {
    const ultimo = ms.filter((m) => m.tipo === "receita" && m.categoria.codigo === SALARIO).sort((a, b) => b.data.localeCompare(a.data))[0];
    if (ultimo) datas.push(proxima(Number(ultimo.data.slice(8, 10)), mesDe(ultimo.data)));
  }
  if (!datas.length) return null;
  return Math.max(0, Math.min(...datas.map((d) => diasEntre(hoje, d))));
}
