// Игра: опыт, уровни, ступени финансовой свободы, квесты дня, босс недели.
import { D } from '../core.js';

export const XP = {
  DAY_CLOSED: [10, 'Все траты за день внесены'], DEBT_PAYMENT: [20, 'Платёж по долгу'], SAVING: [15, 'Взнос в накопления'],
  LEAK_CLOSED: [25, 'Закрытая утечка'], NEGOTIATION: [30, 'Проведённые переговоры'], IDEA_TEST: [15, 'Тест идеи: разговор с клиентом'],
  LESSON: [20, 'Пройденный урок'], LESSON_TASK: [30, 'Задание из урока'], BOOK_READ: [50, 'Прочитанная книга'],
  TIP_APPLIED: [10, 'Применённый совет'], REVIEW: [40, 'Обзор месяца'], QUEST: [10, 'Квест дня'], BOSS: [100, 'Босс недели'],
};
export const xpOf = (kind) => XP[kind][0];
export const xpTitle = (kind) => (XP[kind] ? XP[kind][1] : kind);

/** Уровень 1 стоит 100 опыта, каждый следующий на 50 дороже. */
export function level(xp) {
  let lv = 1, left = Math.max(0, xp), need = 100;
  while (left >= need) { left -= need; lv += 1; need += 50; }
  return { level: lv, into: left, need, progress: left / need };
}

const STAGES = [
  ['Долги без подушки', 'Собери стартовую подушку: один месяц расходов'],
  ['Стартовая подушка', 'Закрой все долги'],
  ['Долгов нет', 'Собери подушку на шесть месяцев расходов'],
  ['Подушка на 6 месяцев', 'Получай доход минимум из двух источников'],
  ['Два и больше источников дохода', 'Доведи пассивный доход до уровня расходов'],
  ['Пассивный доход покрывает расходы', 'Финансовая свобода: держи систему'],
];
/** Ступень: каждая следующая требует всех предыдущих. */
export function stage(i) {
  const e = i.monthlyExpenses;
  const steps = [e > 0 && i.savings >= e, i.debtTotal <= 0, e > 0 && i.savings >= e * 6, i.earningSources >= 2, e > 0 && i.passiveIncome >= e];
  let n = 0;
  while (n < steps.length && steps[n]) n++;
  return { number: n, title: STAGES[n][0], next: STAGES[n][1] };
}

const ROTATING = [
  ['save', 'Отложи любую сумму в накопления', 'SAVING'], ['lesson', 'Пройди урок или задание в «Обучении»', 'LESSON'],
  ['talk', 'Запиши разговор с клиентом или переговоры', 'IDEA_TEST'], ['lesson', 'Пройди урок или задание в «Обучении»', 'LESSON'],
  ['save', 'Отложи любую сумму в накопления', 'SAVING'], ['talk', 'Запиши разговор с клиентом или переговоры', 'IDEA_TEST'],
  ['lesson', 'Пройди урок или задание в «Обучении»', 'LESSON'],
];
/** kinds: Set видов опыта за день; tipActed: по совету дня принято решение. */
export function quests(day, kinds, tipActed) {
  const [id, title, kind] = ROTATING[D.weekday(day) - 1];
  const has = (...k) => k.some((x) => kinds.has(x));
  const third = kind === 'LESSON' ? has('LESSON', 'LESSON_TASK', 'BOOK_READ') : kind === 'IDEA_TEST' ? has('IDEA_TEST', 'NEGOTIATION') : has(kind);
  return [
    { id: 'close', title: 'Внеси траты и закрой день', done: has('DAY_CLOSED') },
    { id: 'tip', title: 'Реши по совету дня: применить или не сейчас', done: tipActed },
    { id, title, done: third },
  ];
}

export const weekStart = (day) => day - (D.weekday(day) - 1);
/** Номер недели по ISO. */
export function isoWeek(day) {
  const thursday = day - (D.weekday(day) - 1) + 3;
  const y = D.parts(thursday).y;
  return Math.floor((thursday - D.of(y, 1, 1)) / 7) + 1;
}
/** f: {closedDays, impulsive, savings, talks, over} */
export function boss(start, f) {
  const k = isoWeek(start) % 3;
  if (k === 0) {
    const ok = f.impulsive === 0 && f.closedDays >= 5;
    return {
      id: 'no_impulse', title: 'Неделя без импульсивных покупок',
      rule: 'Ни одной траты с отметкой «импульсивная» и минимум пять закрытых дней',
      progress: f.impulsive > 0 ? 0 : Math.min(1, f.closedDays / 5), defeated: ok && f.over,
      status: f.impulsive > 0 ? `Импульсивных покупок: ${f.impulsive}. На этой неделе босс устоял`
        : ok && !f.over ? 'Условия выполнены: продержись до конца недели' : `Закрыто дней: ${f.closedDays} из 5`,
    };
  }
  if (k === 1) {
    return { id: 'savings', title: 'Неделя взносов', rule: 'Два взноса в накопления за неделю, сумма любая',
      progress: Math.min(1, f.savings / 2), defeated: f.savings >= 2, status: `Взносов: ${Math.min(2, f.savings)} из 2` };
  }
  return { id: 'talks', title: 'Неделя разговоров', rule: 'Три разговора с клиентами или переговоров за неделю',
    progress: Math.min(1, f.talks / 3), defeated: f.talks >= 3, status: `Разговоров: ${Math.min(3, f.talks)} из 3` };
}
