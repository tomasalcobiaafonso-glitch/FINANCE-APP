import { Cents } from "./money";

export interface MonthTotals {
  month: string; // "2026-12"
  income: Cents;
  expenses: Cents;
  invested: Cents; // fluxos para investimento (compras/aportes)
}

const ratio = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 10000) / 100 : 0);

/** Taxa de poupança = (receitas - despesas) / receitas */
export const savingsRate = (m: Pick<MonthTotals, "income" | "expenses">) => ratio(m.income - m.expenses, m.income);

/** Taxa de investimento = investido / receitas */
export const investmentRate = (m: Pick<MonthTotals, "income" | "invested">) => ratio(m.invested, m.income);

export const averageMonthlyExpenses = (months: MonthTotals[]): Cents =>
  months.length ? Math.round(months.reduce((s, m) => s + m.expenses, 0) / months.length) : 0;

/** Meses de despesas cobertos pelo fundo de emergência. */
export const emergencyFundMonths = (liquidSavings: Cents, avgMonthlyExpenses: Cents) =>
  avgMonthlyExpenses > 0 ? Math.round((liquidSavings / avgMonthlyExpenses) * 10) / 10 : Infinity;

/**
 * Progresso FIRE (regra dos 4% → múltiplo de 25x as despesas anuais, configurável).
 */
export function fireProgress(investableNetWorth: Cents, annualExpenses: Cents, multiplier = 25) {
  const fireNumber = annualExpenses * multiplier;
  return { fireNumber, pct: fireNumber > 0 ? Math.min(100, ratio(investableNetWorth, fireNumber)) : 0 };
}

export function monthWithHighestSavings(months: MonthTotals[]): MonthTotals | null {
  return months.reduce<MonthTotals | null>((best, m) => (!best || m.income - m.expenses > best.income - best.expenses ? m : best), null);
}

/** Variação percentual entre dois valores (ex.: património há 12 meses vs hoje). */
export const growthPct = (from: Cents, to: Cents) => (from !== 0 ? Math.round(((to - from) / Math.abs(from)) * 10000) / 100 : 0);
