// Валидатор идей: критерии, взвешенный балл, рейтинг, план запуска.
export const CRITERIA = [
  { id: 'EASE', title: 'Лёгкость старта', low: 'нужны месяцы и деньги', high: 'можно начать завтра' },
  { id: 'SPEED', title: 'Скорость до первого дохода', low: 'больше полугода', high: 'в первую неделю' },
  { id: 'DEMAND', title: 'Спрос', low: 'никто не ищет', high: 'люди уже платят за это' },
  { id: 'COMPETITION', title: 'Конкуренция', low: 'рынок забит', high: 'конкурентов мало' },
  { id: 'MARGIN', title: 'Маржа', low: 'почти всё уходит в расходы', high: 'почти всё остаётся мне' },
  { id: 'SCALE', title: 'Масштабируемость', low: 'доход упирается в мои часы', high: 'растёт без моих часов' },
  { id: 'SKILLS', title: 'Требуемые навыки', low: 'всему учиться с нуля', high: 'всё уже умею' },
  { id: 'RISK', title: 'Риск', low: 'можно потерять много', high: 'терять почти нечего' },
];
export const CRIT = Object.fromEntries(CRITERIA.map((c, i) => [c.id, i]));
export const MAX_IDEAS = 5;
export const DEFAULT_WEIGHT = 3;
export const defaultWeights = () => CRITERIA.map(() => DEFAULT_WEIGHT);

export function score(scores, weights) {
  let s = 0, total = 0;
  scores.forEach((v, i) => { if (v >= 1 && v <= 5) { const w = weights[i] ?? DEFAULT_WEIGHT; s += v * w; total += w; } });
  return total === 0 ? null : s / total;
}
const commitments = (i) => (i.prepay || 0) + (i.meeting || 0) + (i.referral || 0);
/** Рейтинг: по баллу, при равенстве выше идея с реальными обязательствами клиентов. */
export function rank(ideas, weights) {
  return ideas.map((i) => ({ idea: i, score: score(i.scores, weights) }))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || commitments(b.idea) - commitments(a.idea) || a.idea.id - b.idea.id)
    .map((x, n) => ({
      id: x.idea.id, name: x.idea.name, score: x.score, place: n + 1, commitments: commitments(x.idea),
      rated: x.idea.scores.filter((v) => v >= 1 && v <= 5).length, complete: x.idea.scores.every((v) => v >= 1 && v <= 5),
    }));
}
/** Самый слабый критерий: оценка 1-2, при равенстве тот, у которого вес больше. */
export function weakest(scores, weights) {
  let best = null;
  scores.forEach((v, i) => {
    if (v < 1 || v > 5) return;
    if (best === null || v < scores[best] || (v === scores[best] && (weights[i] ?? 3) > (weights[best] ?? 3))) best = i;
  });
  return best !== null && scores[best] <= 2 ? CRITERIA[best] : null;
}
export function launchPlan(name, test) {
  const check = (test || '').trim() || 'придумай способ проверить его за неделю без больших затрат';
  return [
    [1, `Оффер «${name}» одной фразой: кому, какой результат, за сколько`],
    [1, 'Список из 20 людей, у которых эта проблема есть сейчас'],
    [1, 'Пять разговоров: спрашивай о прошлых случаях, идею не презентуй'],
    [1, `Проверка самого рискованного допущения: ${check}`],
    [2, 'Минимальная версия: только то, без чего нельзя продать'],
    [2, 'Сообщение или страница с оффером и ценой'],
    [2, 'Показать десяти людям из списка и попросить предоплату или встречу'],
    [3, 'Пять новых контактов каждый день'],
    [3, 'Записать все возражения и свои ответы на них'],
    [3, 'Первое обязательство клиента: предоплата, встреча или рекомендация'],
    [3, 'Первая продажа'],
    [4, 'Отдать результат первому клиенту и взять отзыв'],
    [4, 'Посчитать часы, расходы и доход'],
    [4, 'Решение: продолжать, менять курс или закрыть'],
  ].map(([week, text]) => ({ week, text }));
}
