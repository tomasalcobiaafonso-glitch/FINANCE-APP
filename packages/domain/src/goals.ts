import { Cents } from "./money";

export interface GoalProgress {
  pct: number;
  remaining: Cents;
  /** Contribuição mensal necessária para cumprir a data objetivo. */
  requiredMonthly: Cents | null;
  /** Data prevista ao ritmo médio atual de contribuições. */
  projectedDate: Date | null;
  onTrack: boolean | null;
}

const monthsBetween = (a: Date, b: Date) =>
  (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + (b.getDate() >= a.getDate() ? 0 : -1);

export function goalProgress(
  target: Cents,
  current: Cents,
  opts: { targetDate?: Date | null; avgMonthlyContribution?: Cents; today?: Date } = {},
): GoalProgress {
  const today = opts.today ?? new Date();
  const remaining = Math.max(0, target - current);
  const pct = target > 0 ? Math.min(100, Math.round((current / target) * 1000) / 10) : 0;

  let requiredMonthly: Cents | null = null;
  if (opts.targetDate) {
    const months = Math.max(1, monthsBetween(today, opts.targetDate));
    requiredMonthly = Math.ceil(remaining / months);
  }

  let projectedDate: Date | null = null;
  if (remaining === 0) projectedDate = today;
  else if (opts.avgMonthlyContribution && opts.avgMonthlyContribution > 0) {
    const months = Math.ceil(remaining / opts.avgMonthlyContribution);
    projectedDate = new Date(today.getFullYear(), today.getMonth() + months, today.getDate());
  }

  const onTrack = opts.targetDate && projectedDate ? projectedDate <= opts.targetDate : remaining === 0 ? true : null;
  return { pct, remaining, requiredMonthly, projectedDate, onTrack };
}
