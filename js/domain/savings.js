// Накопления: иерархия целей, взнос, сценарии, пауза перед снятием, напоминания.
import { Ru, D, div } from '../core.js';

export const MIN_PERCENT = 10;
export const WITHDRAW_PAUSE_MS = 24 * 60 * 60 * 1000;

/** goals: [{id, kind: START|DEBTS|CUSHION|CUSTOM, name, target}] сверху вниз. */
export function allocate(total, expenses, cushionMonths, debtTotal, debtStart, goals) {
  let left = Math.max(0, total), cushion = 0;
  return goals.map((g) => {
    const mk = (name, target, saved, done) => ({
      id: g.id, kind: g.kind, name, target, saved, done, left: Math.max(0, target - saved),
      progress: target <= 0 ? (done ? 1 : 0) : Math.min(1, Math.max(0, saved / target)),
    });
    if (g.kind === 'START' || g.kind === 'CUSHION') {
      const months = g.kind === 'START' ? 1 : cushionMonths;
      const target = expenses * months;
      const add = Math.min(left, Math.max(0, target - cushion));
      left -= add; cushion += add;
      const saved = Math.min(cushion, target);
      return mk(g.kind === 'START' ? 'Стартовая подушка: 1 месяц расходов' : `Подушка на ${Ru.months(cushionMonths)}`, target, saved, target > 0 && saved >= target);
    }
    if (g.kind === 'DEBTS') {
      const top = Math.max(debtStart, debtTotal);
      return mk('Ускоренное погашение долгов', top, Math.max(0, top - debtTotal), debtTotal <= 0);
    }
    const add = Math.min(left, Math.max(0, g.target));
    left -= add;
    return mk(g.name, g.target, add, g.target > 0 && add >= g.target);
  });
}

export const contribution = (income, percent, extra) => div(Math.max(0, income) * percent, 100) + Math.max(0, extra);
export const growthHalf = (base, income) => (base > 0 && income > base ? div(income - base, 2) : 0);
/** Пора предложить поднять процент: прошло два месяца с последнего изменения. */
export const raiseDue = (sinceDay, today, percent) => percent < 50 && D.addMonths(sinceDay, 2) <= today;
export const simulate = (start, monthly, months) => Array.from({ length: months + 1 }, (_, i) => start + monthly * i);
export function monthsToReach(start, monthly, target) {
  if (start >= target) return 0;
  if (monthly <= 0) return null;
  return div(target - start + monthly - 1, monthly);
}
export function scenarios(start, income, percent, extra, months) {
  return [['Малый', 1], ['Умеренный', 2], ['Агрессивный', 3]].map(([title, k]) => {
    const monthly = contribution(income, percent * k, extra);
    const points = simulate(start, monthly, months);
    return { title, percent: percent * k, monthly, points, end: points[points.length - 1] };
  });
}
export const withdrawReady = (availableAt, now) => now >= availableAt;
export function parseDays(text) {
  const out = String(text || '').split(/[,; ]+/).map((s) => parseInt(s, 10)).filter((n) => n >= 1 && n <= 31);
  return [...new Set(out)].sort((a, b) => a - b);
}
