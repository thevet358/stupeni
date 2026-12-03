// База знаний: выбор карточки совета для экрана, вопросы обзора месяца.
import { BOOKS } from './books.js';

export const BRANCHES = {
  FINANCE: 'Финансовая грамотность', BUSINESS: 'Предпринимательство', MARKETING: 'Маркетинг',
  MANAGEMENT: 'Ведение бизнеса', INVESTING: 'Финансы и инвестиции',
};
export const MAX_PER_DAY = 2;
/** «Не сейчас»: карточка вернётся через столько дней. */
export const LATER_DAYS = 7;
/** Ступень, с которой появляются советы о вложении денег. */
export const INVEST_STAGE = 2;

const CARDS = BOOKS.flatMap((b) => b.cards.map((c) => ({ ...c, bookId: b.id })));
const BY_ID = new Map(CARDS.map((c) => [c.id, c]));
export const books = () => BOOKS;
export const book = (id) => BOOKS.find((b) => b.id === id) || null;
export const card = (id) => BY_ID.get(id) || null;
export const signature = (b) => `${b.title}, ${b.author}`;
export const ideas = (b) => b.cards.slice(0, 6);

function available(c, conds, stageNumber, marks, day) {
  if (c.cond && !conds.has(c.cond)) return false;
  if (c.invest && stageNumber < INVEST_STAGE) return false;
  const m = marks[c.id];
  if (!m) return true;
  if (m.status === 'APPLIED' || m.status === 'NEVER') return false;
  if (m.status === 'LATER') return day - m.day >= LATER_DAYS;
  return true;
}

/**
 * Какую карточку показать на экране. Не больше двух разных карточек в день.
 * marks: {cardId: {status, day}}; conds: Set сработавших условий.
 */
export function pick(place, conds, stageNumber, marks, day) {
  const pool = CARDS.filter((c) => (place === 'HOME' || c.places.includes(place)) && available(c, conds, stageNumber, marks, day));
  if (!pool.length) return null;
  const shownToday = Object.keys(marks).filter((id) => marks[id].day === day);
  const kept = pool.find((c) => shownToday.includes(c.id) && marks[c.id].status === 'SHOWN');
  if (kept) return kept;
  if (shownToday.length >= MAX_PER_DAY) return null;
  const urgent = pool.filter((c) => c.cond);
  const from = urgent.length ? urgent : pool;
  return from[day % from.length];
}

export const REVIEW = [
  ['Что было главным ограничением дохода в этом месяце?', 18],
  ['Какая трата не принесла радости?', 4],
  ['Какое допущение удалось проверить и что это показало?', 6],
  ['Какое обязательство от клиента получено: деньги, время или рекомендация?', 7],
  ['Какая из пяти частей бизнеса была самой слабой?', 16],
  ['Что делалось руками, хотя можно было описать и передать?', 17],
  ['Отложена ли хотя бы десятая доля дохода? Если нет, что помешало?', 1],
  ['Где результат был удачей, а где навыком?', 25],
  ['Какой клиент вернулся или дал рекомендацию, и почему?', 19],
  ['Чему сказано «нет», чтобы успеть главное?', 10],
].map(([text, bookId]) => ({ text, bookId }));
