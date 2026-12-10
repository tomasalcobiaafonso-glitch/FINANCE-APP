import { Cents } from "./money";

export interface BudgetLineInput {
  categoryId: string;
  planned: Cents;
}

export interface BudgetLineStatus extends BudgetLineInput {
  actual: Cents;
  deviation: Cents; // actual - planned (>0 = excedeu)
  usedPct: number; // 0..∞
  level: "ok" | "warning" | "danger" | "exceeded";
  crossedThresholds: number[];
}

export function budgetStatus(
  lines: BudgetLineInput[],
  actualByCategory: Record<string, Cents>,
  thresholds: number[] = [80, 90, 100],
): { lines: BudgetLineStatus[]; totals: Omit<BudgetLineStatus, "categoryId"> } {
  const sorted = [...thresholds].sort((a, b) => a - b);
  const toStatus = (categoryId: string, planned: Cents, actual: Cents): BudgetLineStatus => {
    const usedPct = planned > 0 ? (actual / planned) * 100 : actual > 0 ? Infinity : 0;
    const crossed = sorted.filter((t) => usedPct >= t);
    const level: BudgetLineStatus["level"] =
      usedPct > 100 ? "exceeded" : usedPct >= (sorted[sorted.length - 2] ?? 90) ? "danger" : usedPct >= sorted[0] ? "warning" : "ok";
    return { categoryId, planned, actual, deviation: actual - planned, usedPct: Math.round(usedPct * 10) / 10, level, crossedThresholds: crossed };
  };
  const out = lines.map((l) => toStatus(l.categoryId, l.planned, actualByCategory[l.categoryId] ?? 0));
  const planned = out.reduce((s, l) => s + l.planned, 0);
  const actual = out.reduce((s, l) => s + l.actual, 0);
  const { categoryId: _ignored, ...totals } = toStatus("__total__", planned, actual);
  return { lines: out, totals };
}

/**
 * Devolve os limiares acabados de ultrapassar (para disparar alertas só uma vez).
 */
export function newlyCrossed(prevPct: number, nextPct: number, thresholds = [80, 90, 100]): number[] {
  return thresholds.filter((t) => prevPct < t && nextPct >= t);
}
