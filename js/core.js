// Общие вещи: деньги (в копейках), даты (номер дня от 1970-01-01), русские подписи.
const NBSP = ' ';
const MINUS = '−';
export const div = (a, b) => Math.trunc(a / b);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const sum = (list, f = (x) => x) => list.reduce((s, x) => s + f(x), 0);

export const Money = {
  /** Целые рубли с разделителями разрядов: 1 234 567 */
  num(kop) {
    const rub = Math.round(Math.abs(kop) / 100);
    const s = String(rub).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
    return kop < 0 && rub !== 0 ? MINUS + s : s;
  },
  rub(kop) { return Money.num(kop) + NBSP + '₽'; },
  /** Короткая запись для графиков: 1,2 млн, 350 тыс. */
  short(kop) {
    const rub = Math.abs(kop) / 100;
    let s;
    if (rub >= 1_000_000) {
      const r = Math.round(rub / 100_000);
      s = (r % 10 === 0 ? String(r / 10) : `${div(r, 10)},${r % 10}`) + NBSP + 'млн';
    } else if (rub >= 10_000) s = Math.round(rub / 1000) + NBSP + 'тыс.';
    else s = Money.num(Math.abs(kop));
    return kop < 0 ? MINUS + s : s;
  },
  /** Разбор ввода: "12 450", "12450,50" → копейки; null, если не число. */
  parse(text) {
    const clean = String(text ?? '').replace(/[\s ]/g, '').replace(',', '.');
    if (!clean) return null;
    const v = Number(clean);
    if (!Number.isFinite(v) || v < 0 || v > 1e12) return null;
    return Math.round(v * 100);
  },
};

// ---------- даты ----------
const DAY = 86400000;
export const D = {
  of(y, m, d) { return Math.floor(Date.UTC(y, m - 1, d) / DAY); },
  today() { const n = new Date(); return D.of(n.getFullYear(), n.getMonth() + 1, n.getDate()); },
  parts(day) { const t = new Date(day * DAY); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; },
  /** 1 понедельник … 7 воскресенье */
  weekday(day) { const w = new Date(day * DAY).getUTCDay(); return w === 0 ? 7 : w; },
  /** Месяц как число yyyymm. */
  ym(day) { const p = D.parts(day); return p.y * 100 + p.m; },
  ymAdd(ym, n) { const t = div(ym, 100) * 12 + (ym % 100) - 1 + n; return div(t, 12) * 100 + (t % 12) + 1; },
  ymDiff(a, b) { return (div(a, 100) * 12 + (a % 100)) - (div(b, 100) * 12 + (b % 100)); },
  monthLength(ym) { return new Date(Date.UTC(div(ym, 100), ym % 100, 0)).getUTCDate(); },
  /** Дата платежа в месяце: день обрезается по длине месяца. */
  payDate(ym, dayOfMonth) { return D.of(div(ym, 100), ym % 100, clamp(dayOfMonth, 1, D.monthLength(ym))); },
  addMonths(day, n) {
    const p = D.parts(day); const ym = D.ymAdd(p.y * 100 + p.m, n);
    return D.of(div(ym, 100), ym % 100, Math.min(p.d, D.monthLength(ym)));
  },
  iso(day) { const p = D.parts(day); return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; },
  fromIso(text) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || '');
    return m ? D.of(+m[1], +m[2], +m[3]) : null;
  },
};

const monthsNom = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const monthsGen = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const monthsShortGen = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const monthsShortNom = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const weekdays = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];

export const Ru = {
  plural(n, one, few, many) {
    const a = Math.abs(n) % 100; const b = a % 10;
    if (a >= 11 && a <= 14) return many;
    if (b === 1) return one;
    if (b >= 2 && b <= 4) return few;
    return many;
  },
  days(n) { return `${n} ${Ru.plural(n, 'день', 'дня', 'дней')}`; },
  months(n) { return `${n} ${Ru.plural(n, 'месяц', 'месяца', 'месяцев')}`; },
  monthsShort(n) { return `${n} мес.`; },
  dayMonth(day) { const p = D.parts(day); return `${p.d} ${monthsGen[p.m - 1]}`; },
  dayMonthShort(day) { const p = D.parts(day); return `${p.d} ${monthsShortGen[p.m - 1]}`; },
  full(day) { return `${Ru.dayMonth(day)} ${D.parts(day).y}`; },
  weekdayDate(day) { return `${weekdays[D.weekday(day) - 1]}, ${Ru.dayMonth(day)}`; },
  monthYear(ym) { return `${monthsNom[(ym % 100) - 1]} ${div(ym, 100)}`; },
  monthName(ym) { return monthsNom[(ym % 100) - 1]; },
  monthYearShort(ym) { return `${monthsShortNom[(ym % 100) - 1]} ${div(ym, 100)}`; },
  monthTitle(ym) { const s = monthsNom[(ym % 100) - 1]; return s[0].toUpperCase() + s.slice(1); },
  decimal(v, digits = 1) {
    const p = digits === 1 ? 10 : 100;
    const r = Math.round(v * p);
    const whole = Math.trunc(r / p); const frac = Math.abs(r % p);
    if (frac === 0) return String(whole);
    return `${whole},${String(frac).padStart(digits, '0').replace(/0+$/, '')}`;
  },
  percent(v) { return Ru.decimal(v, 1) + '%'; },
  relativeDay(day, today) {
    if (day === today) return 'Сегодня';
    if (day === today - 1) return 'Вчера';
    return D.parts(day).y === D.parts(today).y ? Ru.dayMonth(day) : Ru.full(day);
  },
};
