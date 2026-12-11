import { mesDe, mudarMes, nomeMes, nomeMesCurto } from "@/comum/util";
import { JUNTOS, nomeDe, type MovimentoPC, type PessoaPC } from "./db";
import { corPessoa } from "./estado";
import type { Serie } from "./graficos";

/** A "visão" é o separador aberto: uma pessoa ou "juntos". */
export const movimentosDa = (visao: string, ms: MovimentoPC[]) => (visao === JUNTOS ? ms : ms.filter((m) => m.pessoaId === visao));
export const pessoasDa = (visao: string, ps: PessoaPC[]) => (visao === JUNTOS ? ps : ps.filter((p) => p.id === visao));
export const seriesDe = (ps: PessoaPC[]) => ps.map((p) => ({ id: p.id, nome: nomeDe(p), cor: corPessoa(p) }));

export function soma(ms: MovimentoPC[], tipo: "despesa" | "receita", filtro?: (m: MovimentoPC) => boolean) {
  let s = 0;
  for (const m of ms) if (m.tipo === tipo && (!filtro || filtro(m))) s += m.valorCentimos;
  return s;
}

export const ultimosMeses = (fim: string, n: number) => Array.from({ length: n }, (_, i) => mudarMes(fim, i - n + 1));
export const rotulosMeses = (meses: string[]) => meses.map((m) => ({ chave: m, curto: nomeMesCurto(m), longo: nomeMes(m) }));

/** Valores por mês para cada pessoa (séries empilhadas). */
export function seriesMensais(ms: MovimentoPC[], ps: PessoaPC[], meses: string[], tipo: "despesa" | "receita"): Serie[] {
  const idx = new Map(meses.map((m, i) => [m, i]));
  return seriesDe(ps).map((s) => {
    const valores = meses.map(() => 0);
    for (const m of ms) {
      if (m.pessoaId !== s.id || m.tipo !== tipo) continue;
      const i = idx.get(mesDe(m.data));
      if (i !== undefined) valores[i]! += m.valorCentimos;
    }
    return { ...s, valores };
  });
}

/** Agrupa (categoria, loja…) e devolve linhas com o valor de cada pessoa, ordenadas pelo total. */
export function agruparPorPessoa(ms: MovimentoPC[], ps: PessoaPC[], chave: (m: MovimentoPC) => string | null) {
  const ordem = new Map(ps.map((p, i) => [p.id, i]));
  const t = new Map<string, number[]>();
  for (const m of ms) {
    const k = chave(m);
    const i = ordem.get(m.pessoaId);
    if (k === null || i === undefined) continue;
    const v = t.get(k) ?? ps.map(() => 0);
    v[i]! += m.valorCentimos;
    t.set(k, v);
  }
  return [...t.entries()].map(([k, valores]) => ({ chave: k, valores, total: valores.reduce((a, b) => a + b, 0) })).sort((a, b) => b.total - a.total);
}

export const variacao = (agora: number, antes: number) => (antes > 0 ? Math.round(((agora - antes) / antes) * 100) : null);
