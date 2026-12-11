/**
 * Simulador: regras de divisão do rendimento (p.ex. 60/20/20) e previsões de poupança.
 * Sem interface (testado em simulacao.test.ts). Valores em cêntimos.
 */
import type { RegraBalde } from "./db";

export const TIPOS_BALDE = {
  gastos: { nome: "Gastos", emoji: "🏠" },
  desejos: { nome: "Desejos (supérfluas)", emoji: "🎉" },
  poupanca: { nome: "Poupança", emoji: "🐷" },
  emergencia: { nome: "Emergência", emoji: "🛟" },
} as const;
export type TipoBalde = keyof typeof TIPOS_BALDE;

const b = (id: string, nome: string, pct: number, tipo: RegraBalde["tipo"]): RegraBalde => ({ id, nome, pct, tipo });
export const PREDEFINICOES: { nome: string; regras: RegraBalde[] }[] = [
  { nome: "60 / 20 / 20", regras: [b("g", "Gastar", 60, "gastos"), b("p", "Poupar", 20, "poupanca"), b("e", "Emergência", 20, "emergencia")] },
  { nome: "50 / 30 / 20", regras: [b("g", "Necessidades", 50, "gastos"), b("d", "Desejos", 30, "desejos"), b("p", "Poupança", 20, "poupanca")] },
  { nome: "70 / 20 / 10", regras: [b("g", "Gastar", 70, "gastos"), b("p", "Poupar", 20, "poupanca"), b("e", "Emergência", 10, "emergencia")] },
  { nome: "80 / 20", regras: [b("g", "Gastar", 80, "gastos"), b("p", "Poupar", 20, "poupanca")] },
];
export const REGRAS_PADRAO = PREDEFINICOES[0]!.regras;

export const somaPct = (rs: RegraBalde[]) => rs.reduce((s, r) => s + r.pct, 0);
/** Percentagem guardada (poupança + emergência). */
export const pctGuardado = (rs: RegraBalde[]) => rs.filter((r) => r.tipo === "poupanca" || r.tipo === "emergencia").reduce((s, r) => s + r.pct, 0);

/**
 * Valores reais por balde, a partir do gasto essencial, supérfluo e do que sobrou.
 * Se a regra não tem balde de desejos, os supérfluos contam nos gastos; o que sobra divide-se pelos baldes de guardar
 * na proporção das percentagens.
 */
export function realPorBalde(rs: RegraBalde[], real: { essenciais: number; superfluas: number; poupado: number }) {
  const temDesejos = rs.some((r) => r.tipo === "desejos");
  const total = (t: RegraBalde["tipo"]) => rs.filter((r) => r.tipo === t).reduce((s, r) => s + r.pct, 0);
  const guardar = pctGuardado(rs);
  return rs.map((r) => {
    let v: number;
    if (r.tipo === "gastos") v = ((temDesejos ? real.essenciais : real.essenciais + real.superfluas) * r.pct) / (total("gastos") || 1);
    else if (r.tipo === "desejos") v = (real.superfluas * r.pct) / (total("desejos") || 1);
    else v = guardar ? (Math.max(0, real.poupado) * r.pct) / guardar : 0;
    return { id: r.id, valor: Math.round(v) };
  });
}

export interface Projecao { meses: number; saldos: number[] }

/** Saldo mês a mês: começa em `inicial`, junta `mensal` ao fim de cada mês e rende `retornoAnual` % (composto mensalmente). */
export function projetar(inicial: number, mensal: number, retornoAnual: number, meses: number): number[] {
  const r = retornoAnual / 100 / 12;
  const saldos = [inicial];
  let s = inicial;
  for (let i = 0; i < meses; i++) { s = s * (1 + r) + mensal; saldos.push(Math.round(s)); }
  return saldos;
}

/** Meses até chegar a `alvo` a juntar `mensal` por mês (null se nunca). */
export function mesesAte(atual: number, alvo: number, mensal: number, retornoAnual = 0): number | null {
  if (atual >= alvo) return 0;
  if (mensal <= 0 && retornoAnual <= 0) return null;
  const r = retornoAnual / 100 / 12;
  let s = atual;
  for (let i = 1; i <= 1200; i++) { s = s * (1 + r) + mensal; if (s >= alvo) return i; }
  return null;
}

/** Horizontes da previsão: até ao fim do ano e depois 1, 2, 3, 5 e 10 anos. */
export function horizontes(hoje: string) {
  const ateDezembro = 12 - Number(hoje.slice(5, 7));
  return [
    ...(ateDezembro > 0 ? [{ id: "ano", nome: `Fim de ${hoje.slice(0, 4)}`, meses: ateDezembro }] : []),
    ...[1, 2, 3, 5, 10].map((a) => ({ id: `${a}a`, nome: a === 1 ? "1 ano" : `${a} anos`, meses: a * 12 })),
  ];
}

/**
 * Previsão até ao fim do ano ao ritmo atual: o que já aconteceu este ano + a média mensal dos últimos 3 meses
 * nos meses que faltam.
 */
export function fimDoAno(jaGasto: number, jaRecebido: number, mediaGasto: number, mediaRecebido: number, hoje: string) {
  const faltam = 12 - Number(hoje.slice(5, 7)) + (1 - Number(hoje.slice(8, 10)) / 31);
  const gasto = Math.round(jaGasto + mediaGasto * faltam);
  const recebido = Math.round(jaRecebido + mediaRecebido * faltam);
  return { gasto, recebido, poupado: recebido - gasto };
}
