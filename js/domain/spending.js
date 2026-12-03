// Расходы: поиск утечек, приоритет, план на 30 дней, расчёт бюджета.
import { Money, Ru, D, div, clamp, sum } from '../core.js';

export const CAT_ROLES = { NONE: 'Обычная', FOOD: 'Еда', DELIVERY: 'Доставка еды', FEES: 'Комиссии банков', SUBS: 'Подписки' };
export const PRIORITY = { HIGH: 'Высокий', MEDIUM: 'Средний', LOW: 'Низкий' };
/** Мелкая трата: не больше этой суммы. */
export const SMALL_LIMIT = 500_00;
export const SMALL_TIMES = 4;
export const GROWTH = 1.2;
export const DELIVERY_SHARE = 0.25;

/**
 * cats: [{id, name, role, enjoy}], spends: [{amount, catId, day, note, impulsive}],
 * subs: [{id, name, monthly, usedThisMonth, isNew}]
 */
export function findLeaks(today, cats, spends, subs) {
  const byId = new Map(cats.map((c) => [c.id, c]));
  const from = today - 29;
  const recent = spends.filter((s) => s.day >= from && s.day <= today);
  const free = (s) => !byId.get(s.catId)?.enjoy;
  const role = (s) => byId.get(s.catId)?.role;
  const out = [];
  const leak = (key, kind, title, detail, saveMonth, difficulty, subject = '') =>
    out.push({ key, kind, title, detail, saveMonth, saveYear: saveMonth * 12, difficulty, subject });

  for (const s of subs) {
    if (!s.usedThisMonth && !s.isNew && s.monthly > 0) {
      leak(`sub:${s.id}`, 'SUBSCRIPTION', `Подписка «${s.name}»`, 'В этом месяце нет отметки об использовании', s.monthly, 1, s.name);
    }
  }
  const fees = sum(recent.filter((s) => role(s) === 'FEES'), (s) => s.amount);
  if (fees > 0) leak('fees', 'FEES', 'Банковские комиссии', `За 30 дней ушло ${Money.rub(fees)}`, fees, 1);

  const groups = new Map();
  for (const s of recent) {
    if (s.amount > SMALL_LIMIT || !free(s) || role(s) === 'FEES') continue;
    const key = `${s.catId}:${(s.note || '').trim().toLowerCase()}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  for (const [key, list] of groups) {
    if (list.length < SMALL_TIMES) continue;
    const total = sum(list, (s) => s.amount);
    const name = (list[0].note || '').trim() || byId.get(list[0].catId)?.name || 'без категории';
    leak(`small:${key}`, 'SMALL', `Мелкие траты: ${name}`,
      `${list.length} ${Ru.plural(list.length, 'раз', 'раза', 'раз')} за 30 дней, в среднем по ${Money.rub(div(total, list.length))}`, total, 2, name);
  }

  const delivery = sum(recent.filter((s) => role(s) === 'DELIVERY' && free(s)), (s) => s.amount);
  const food = sum(recent.filter((s) => role(s) === 'FOOD'), (s) => s.amount);
  if (delivery > 0 && delivery / (delivery + food) > DELIVERY_SHARE) {
    const share = Math.round(delivery * 100 / (delivery + food));
    leak('delivery', 'DELIVERY', 'Доставка еды', `${share}% расходов на еду за 30 дней. Экономия, если заменить половину заказов`, div(delivery, 2), 2);
  }

  if (spends.length) {
    const ym = D.ym(today);
    const firstMonth = D.ym(Math.min(...spends.map((s) => s.day)));
    const months = [1, 2, 3].map((n) => D.ymAdd(ym, -n)).filter((m) => m >= firstMonth);
    if (months.length) {
      for (const cat of cats) {
        if (cat.enjoy || cat.role === 'FEES' || cat.role === 'DELIVERY') continue;
        const own = spends.filter((s) => s.catId === cat.id);
        const current = sum(own.filter((s) => D.ym(s.day) === ym), (s) => s.amount);
        const average = div(sum(own.filter((s) => months.includes(D.ym(s.day))), (s) => s.amount), months.length);
        if (average > 0 && current > average * GROWTH) {
          const growth = Math.round((current - average) * 100 / average);
          leak(`growth:${cat.id}`, 'GROWTH', `«${cat.name}» растёт`,
            `В этом месяце уже ${Money.rub(current)}, в среднем было ${Money.rub(average)}: +${growth}%`, current - average, 2, cat.name);
        }
      }
    }
  }

  const impulse = recent.filter((s) => s.impulsive && free(s));
  if (impulse.length >= 2) {
    const total = sum(impulse, (s) => s.amount);
    leak('impulse', 'IMPULSE', 'Импульсивные покупки',
      `${impulse.length} за 30 дней на ${Money.rub(total)}. Экономия, если половину отложить на завтра`, div(total, 2), 3);
  }
  return out;
}

/** Экономия в рублях в месяц, делённая на сложность и на влияние на качество жизни. */
export const leakScore = (saveMonth, difficulty, impact) => div(div(saveMonth, 100), clamp(difficulty, 1, 3) * clamp(impact, 1, 3));
export const leakPriority = (score) => (score >= 1000 ? 'HIGH' : score >= 300 ? 'MEDIUM' : 'LOW');

const fillers = [
  'Вноси каждую трату сразу, семь дней подряд',
  'Пройдись по подпискам и отметь те, которые используешь',
  'Собери бюджет следующего месяца до его начала',
  'Выбери, на что тратишь с удовольствием, и не экономь на этом',
];
function action(l) {
  switch (l.kind) {
    case 'SUBSCRIPTION': return `Реши судьбу подписки «${l.subject}»: отмени или отметь, что пользуешься`;
    case 'FEES': return `Напиши в банк или смени тариф, чтобы убрать комиссии (${Money.rub(l.saveMonth)} в месяц)`;
    case 'SMALL': return `«${l.subject}»: на этой неделе на две покупки меньше обычного`;
    case 'DELIVERY': return 'Замени две доставки на этой неделе готовкой или едой по пути';
    case 'GROWTH': return `«${l.subject}»: задай сумму на неделю и сверься в воскресенье`;
    default: return 'Незапланированную покупку откладывай на завтра: если захочется снова, бери';
  }
}
/** План на 30 дней: одно действие в неделю, от самой приоритетной утечки. */
export function leakPlan(leaksByPriority) {
  const steps = leaksByPriority.slice(0, 4).map((l) => ({ text: action(l), leakKey: l.key }));
  const rest = fillers.slice(0, 4 - steps.length).map((text) => ({ text, leakKey: null }));
  return [...steps, ...rest].map((s, i) => ({ week: i + 1, ...s }));
}

export const unassigned = (income, planned, debts) => income - planned - debts;
/** Сколько можно потратить сегодня из гибких категорий. */
export function leftToday(flexPlanned, flexSpentMonth, flexSpentToday, daysLeft) {
  const atDayStart = flexPlanned - (flexSpentMonth - flexSpentToday);
  const perDay = atDayStart <= 0 ? 0 : div(atDayStart, Math.max(1, daysLeft));
  return perDay - flexSpentToday;
}
