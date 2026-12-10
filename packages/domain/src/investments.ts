/** Métricas de investimento. Valores em euros (number) — precisão suficiente para indicadores. */

export interface CashFlow {
  date: Date;
  /** Negativo = saída (compra/aporte); positivo = entrada (venda/dividendo/valor final). */
  amount: number;
}

const YEAR_MS = 365 * 24 * 3600 * 1000;

/** XIRR — taxa interna de rentabilidade anualizada para fluxos irregulares (Newton + bisseção). */
export function xirr(flows: CashFlow[], guess = 0.1): number {
  if (flows.length < 2) throw new Error("XIRR precisa de pelo menos 2 fluxos");
  if (!flows.some((f) => f.amount < 0) || !flows.some((f) => f.amount > 0)) throw new Error("XIRR precisa de fluxos positivos e negativos");
  const t0 = Math.min(...flows.map((f) => f.date.getTime()));
  const years = flows.map((f) => (f.date.getTime() - t0) / YEAR_MS);
  const npv = (r: number) => flows.reduce((s, f, i) => s + f.amount / Math.pow(1 + r, years[i]), 0);
  const dnpv = (r: number) => flows.reduce((s, f, i) => s - (years[i] * f.amount) / Math.pow(1 + r, years[i] + 1), 0);

  let r = guess;
  for (let k = 0; k < 100; k++) {
    const v = npv(r);
    const d = dnpv(r);
    if (Math.abs(v) < 1e-7) return r;
    if (d === 0) break;
    const next = r - v / d;
    if (!Number.isFinite(next) || next <= -1) break;
    if (Math.abs(next - r) < 1e-10) return next;
    r = next;
  }
  // Fallback robusto: bisseção em [-0.9999, 10]
  let lo = -0.9999;
  let hi = 10;
  for (let k = 0; k < 300; k++) {
    const mid = (lo + hi) / 2;
    if (npv(lo) * npv(mid) <= 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

/** CAGR = (final / inicial)^(1/anos) - 1 */
export const cagr = (start: number, end: number, years: number) => (start > 0 && years > 0 ? Math.pow(end / start, 1 / years) - 1 : 0);

/** Máximo drawdown de uma série de valores (ex.: valor diário da carteira). Devolve fração negativa. */
export function maxDrawdown(series: number[]): number {
  let peak = -Infinity;
  let mdd = 0;
  for (const v of series) {
    peak = Math.max(peak, v);
    if (peak > 0) mdd = Math.min(mdd, (v - peak) / peak);
  }
  return mdd;
}

export interface HoldingLike {
  class: string;
  quantity: number;
  avgPrice: number;
  currentPrice: number;
  dividends?: number;
  fees?: number;
}

export function holdingPerformance(h: HoldingLike) {
  const cost = h.quantity * h.avgPrice + (h.fees ?? 0);
  const value = h.quantity * h.currentPrice;
  const gain = value - cost + (h.dividends ?? 0);
  return { cost, value, gain, returnPct: cost > 0 ? gain / cost : 0 };
}

/** Asset allocation por classe — percentagens que somam 100. */
export function assetAllocation(holdings: HoldingLike[]): Record<string, number> {
  const byClass: Record<string, number> = {};
  for (const h of holdings) byClass[h.class] = (byClass[h.class] ?? 0) + h.quantity * h.currentPrice;
  const total = Object.values(byClass).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(byClass).map(([k, v]) => [k, total > 0 ? Math.round((v / total) * 10000) / 100 : 0]));
}
