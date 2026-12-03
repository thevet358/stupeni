// Источники дохода: доли, доход за час, деление поступления, порядок внедрения идей.
import { div, sum } from '../core.js';

export const SOURCE_TYPES = {
  SALARY: 'Зарплата', SERVICES: 'Услуги', BUSINESS: 'Бизнес', INVESTMENTS: 'Инвестиции',
  RENT: 'Аренда', DIGITAL: 'Цифровые продукты', AFFILIATE: 'Партнёрки',
};
/** Для услуг и бизнеса каждое поступление предлагается разделить. */
export const splits = (type) => type === 'SERVICES' || type === 'BUSINESS';
export const PASSIVE_TYPES = ['INVESTMENTS', 'RENT', 'DIGITAL', 'AFFILIATE'];
export const FUNNEL_STATUS = { IDEA: 'Идея', TEST: 'Тест', LAUNCHED: 'Запущен', EARNING: 'Приносит деньги' };
export const STABILITY = ['Низкая', 'Средняя', 'Высокая'];
/** Пять частей бизнеса по книге «Сам себе MBA» (Джош Кауфман). */
export const BUSINESS_PARTS = ['Ценность', 'Маркетинг', 'Продажи', 'Доставка ценности', 'Финансы'];
const WEEKS = 52 / 12;

export function perHour(monthly, hoursWeek) {
  return hoursWeek <= 0 || monthly <= 0 ? null : Math.round(monthly / (hoursWeek * WEEKS));
}

export function summary(sources) {
  const pos = (s) => Math.max(0, s.monthly);
  const total = sum(sources, pos);
  const stats = {};
  for (const s of sources) stats[s.id] = { share: total > 0 ? pos(s) / total : null, perHour: perHour(s.monthly, s.hoursWeek) };
  let top = null;
  for (const s of sources) if (s.monthly > 0 && (!top || s.monthly > top.monthly)) top = s;
  const timed = sources.filter((s) => s.monthly > 0 && s.hoursWeek > 0);
  const hours = sum(timed, (s) => s.hoursWeek);
  return {
    total, stats,
    topId: top ? top.id : null, topName: top ? top.name : null, topShare: top ? top.monthly / total : null,
    perHour: hours > 0 ? Math.round(sum(timed, (s) => s.monthly) / (hours * WEEKS)) : null,
    earning: sources.filter((s) => s.monthly > 0).length,
    stable: sum(sources.filter((s) => s.stability >= 2), pos),
  };
}

export const splitValid = (s) => [s.profit, s.owner, s.tax, s.opex].every((v) => v >= 0) && s.profit + s.owner + s.tax + s.opex === 100;

/** Деление поступления. Копейки округления уходят в расходы, чтобы сумма сходилась. */
export function split(amount, s) {
  const profit = div(amount * s.profit, 100), owner = div(amount * s.owner, 100), tax = div(amount * s.tax, 100);
  return { profit, owner, tax, opex: amount - profit - owner - tax };
}

/** Оценка идеи нового источника, от 5 до 25: чем выше, тем раньше стоит внедрять. */
export function funnelScore(f) {
  const c = (v) => Math.min(5, Math.max(1, v));
  const speed = f.daysToIncome <= 14 ? 5 : f.daysToIncome <= 30 ? 4 : f.daysToIncome <= 60 ? 3 : f.daysToIncome <= 120 ? 2 : 1;
  const cost = f.startCost <= 0 ? 5 : f.startCost <= 10_000_00 ? 4 : f.startCost <= 50_000_00 ? 3 : f.startCost <= 150_000_00 ? 2 : 1;
  return (6 - c(f.difficulty)) + (6 - c(f.risk)) + c(f.scalability) + speed + cost;
}

/** Порядок внедрения: id идеи → место, начиная с 1. */
export function funnelOrder(list) {
  const sorted = [...list].sort((a, b) => funnelScore(b) - funnelScore(a) || a.startCost - b.startCost || a.id - b.id);
  const out = {};
  sorted.forEach((f, i) => { out[f.id] = i + 1; });
  return out;
}
