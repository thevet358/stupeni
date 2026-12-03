// Кирпичики интерфейса: функции возвращают HTML-строки. Действия вешаются через data-act и data-go.
import { Money } from './core.js';
import * as knowledge from './domain/knowledge.js';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** data-атрибуты из объекта. */
export const data = (o = {}) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
const ICONS = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M9 6h11v12H9l-6-6z"/><path d="M12 10l4 4M16 10l-4 4"/></svg>',
};
export const icon = (name) => ICONS[name];

export function topBar(title, { back = true, close = false, right = '' } = {}) {
  const lead = close ? `<button class="icon" data-act="back" aria-label="Закрыть">${ICONS.close}</button>`
    : back ? `<button class="icon" data-act="back" aria-label="Назад">${ICONS.back}</button>` : '<span style="width:10px"></span>';
  return `<div class="top">${lead}<h1>${esc(title)}</h1>${right}</div>`;
}
/** Страница с прокруткой; foot: закреплённый низ (кнопка «Сохранить»). */
export const page = (top, body, foot = '') => `<div class="page">${top}<div class="scroll" id="scroll">${body}</div>${foot ? `<div class="foot">${foot}</div>` : ''}</div>`;
export const gap = (n = 12) => `<div style="height:${n}px"></div>`;
export const label = (t) => `<p class="label">${esc(t)}</p>`;
export const text = (t, cls = 'dim') => `<p class="${cls}">${esc(t)}</p>`;
export const hero = (v, cls = '') => `<p class="hero ${cls}">${esc(v)}</p>`;
export function card(inner, { act, go, d, tag = '' } = {}) {
  const attrs = (act ? ` data-act="${act}"` : '') + (go ? ` data-go="${esc(go)}"` : '') + data(d) + (tag ? ` data-tag="${esc(tag)}"` : '');
  return act || go ? `<button class="card"${attrs}>${inner}</button>` : `<div class="card"${attrs}>${inner}</div>`;
}
export const lv = (l, v, { strong = false, cls = '' } = {}) => `<div class="lv${strong ? ' strong' : ''}"><span>${esc(l)}</span><span class="${cls}">${esc(v)}</span></div>`;
export const bar = (v, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.round(Math.max(0, Math.min(1, v || 0)) * 100)}%"></i></div>`;
export const btn = (t, act, { primary = false, d, disabled = false, go } = {}) =>
  `<button class="btn${primary ? ' primary' : ''}"${act ? ` data-act="${act}"` : ''}${go ? ` data-go="${esc(go)}"` : ''}${data(d)}${disabled ? ' disabled' : ''}>${esc(t)}</button>`;
export const small = (t, act, { primary = false, d, go } = {}) =>
  `<button class="small${primary ? ' primary' : ''}"${act ? ` data-act="${act}"` : ''}${go ? ` data-go="${esc(go)}"` : ''}${data(d)}>${esc(t)}</button>`;
export const link = (t, act, d) => `<button class="link" data-act="${act}"${data(d)}>${esc(t)}</button>`;
export const chip = (t, on, act, d) => `<button class="chip${on ? ' on' : ''}"${act ? ` data-act="${act}"` : ''}${data(d)}>${esc(t)}</button>`;
/**
 * Переключатель. options: [[value, text]]. Без act работает сам (значение читается через val()),
 * с act сообщает экрану о выборе.
 */
export const seg = (name, options, value, act) =>
  `<div class="seg" data-name="${name}" data-value="${esc(value)}"${act ? ` data-segact="${act}"` : ''}>${options.map(([v, t]) =>
    `<button type="button" data-v="${esc(v)}" class="${String(v) === String(value) ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>`;
/** Оценка от 1 до 5; повторное нажатие снимает её, если allowZero. */
export const rate = (name, value, { act, d, allowZero = true, title = '' } = {}) =>
  `<div class="rate" data-name="${name}" data-value="${value}" data-zero="${allowZero ? 1 : 0}"${act ? ` data-rateact="${act}"` : ''}${data(d)}>${[1, 2, 3, 4, 5].map((n) =>
    `<button type="button" data-v="${n}" class="${n <= value ? 'on' : ''}" aria-label="${esc(title)}: ${n}">${n}</button>`).join('')}</div>`;
export const check = (t, on, { act, d, hint = '', name } = {}) =>
  `<button type="button" class="check${on ? ' on' : ''}"${act ? ` data-act="${act}"` : ''}${name ? ` data-check="${name}"` : ''}${data(d)}>` +
  `<span class="box">${ICONS.check}</span><span><span>${esc(t)}</span>${hint ? `<br><span class="faint">${esc(hint)}</span>` : ''}</span></button>`;
/** Поле ввода. kind: text, money (целые рубли), int, decimal, days (числа через запятую), date, area. */
export function field(name, title, value = '', { kind = 'text', suffix = '', hint = '', max = 60, hintCls = '' } = {}) {
  const im = { money: 'numeric', int: 'numeric', decimal: 'decimal', days: 'numbers' }[kind];
  const input = kind === 'area'
    ? `<textarea name="${name}" rows="3" maxlength="${max}" aria-label="${esc(title)}">${esc(value)}</textarea>`
    : `<input name="${name}" value="${esc(value)}" maxlength="${max}" aria-label="${esc(title)}" autocomplete="off" autocapitalize="sentences"` +
      (kind === 'date' ? ' type="date"' : ' type="text"') + (im ? ` inputmode="${im === 'numbers' ? 'text' : im}"` : '') + ` data-kind="${kind}">`;
  return `<label class="field"><span>${esc(title)}</span><span class="box">${input}${suffix ? `<span class="suffix">${esc(suffix)}</span>` : ''}</span>` +
    `<small class="${hintCls}" data-hint="${name}">${esc(hint)}</small></label>`;
}
export const navRow = (title, status, go, { warn = false, tag = '' } = {}) =>
  card(`<p class="strong">${esc(title)}</p><p class="${warn ? 'amber' : 'dim'}">${esc(status)}</p>`, { go, tag });
export const rubInput = (kop) => (kop > 0 ? String(Math.round(kop / 100)) : '');

/** Карточка совета для экрана: не больше двух разных карточек в день. */
export function tipSlot(d, place, title = 'Совет из книги') {
  const c = d.game.tip(place);
  if (!c) return '';
  const b = knowledge.book(c.bookId);
  return gap(12) + `<div class="card" data-tip="${c.id}"><p class="label">${esc(title)}</p>${gap(4)}<p class="lead">${esc(c.text)}</p>${gap(6)}` +
    `<p class="faint">${esc(knowledge.signature(b))}</p>${gap(10)}<div class="wrap">` +
    small('Применить', 'tipAnswer', { d: { id: c.id, status: 'APPLIED' } }) + small('Не сейчас', 'tipAnswer', { d: { id: c.id, status: 'LATER' } }) +
    small('Больше не показывать', 'tipAnswer', { d: { id: c.id, status: 'NEVER' } }) + '</div></div>';
}

/** Простой линейный график. series: [{name, points[], color, dash}] */
export function chart(series, { top = '', start = '', end = '' } = {}) {
  const W = 320, H = 150, max = Math.max(1, ...series.flatMap((s) => s.points));
  const n = Math.max(2, ...series.map((s) => s.points.length));
  const path = (pts) => pts.map((v, i) => `${i ? 'L' : 'M'}${(i * W / (n - 1)).toFixed(1)},${(H - 6 - (v / max) * (H - 14)).toFixed(1)}`).join(' ');
  return `<svg class="chart" viewBox="0 0 ${W} ${H + 22}" role="img" aria-label="График">` +
    `<line x1="0" y1="${H - 6}" x2="${W}" y2="${H - 6}" stroke="#2D3948"/>` +
    series.map((s) => `<path d="${path(s.points)}" fill="none" stroke="${s.color}" stroke-width="${s.bold ? 3 : 2}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''} stroke-linecap="round" stroke-linejoin="round"/>`).join('') +
    `<text x="0" y="12" fill="#8D97A6" font-size="12" font-family="JBMono, monospace">${esc(top)}</text>` +
    `<text x="0" y="${H + 14}" fill="#8D97A6" font-size="12" font-family="JBMono, monospace">${esc(start)}</text>` +
    `<text x="${W}" y="${H + 14}" fill="#8D97A6" font-size="12" text-anchor="end" font-family="JBMono, monospace">${esc(end)}</text></svg>` +
    series.map((s) => `<div class="row" style="padding:2px 0"><svg width="28" height="8"><line x1="0" y1="4" x2="28" y2="4" stroke="${s.color}" stroke-width="${s.bold ? 3 : 2}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/></svg><span class="dim">${esc(s.name)}</span></div>`).join('');
}

export const keypad = () => `<div class="keypad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del'].map((k) =>
  `<button type="button" data-key="${k}" aria-label="${k === 'del' ? 'Стереть' : 'Клавиша ' + k}">${k === 'del' ? ICONS.del.replace('<svg', '<svg width="24" height="24" style="stroke:#E3E7EC;fill:none;stroke-width:2;vertical-align:middle"') : k}</button>`).join('')}</div>`;
/** Ввод целых рублей с клавиатуры приложения: до 9 цифр. */
export function keyApply(digits, key) {
  if (key === 'del') return digits.slice(0, -1);
  const next = (digits + key).replace(/^0+/, '');
  return next.length > 9 ? digits : next;
}
export const digitsToKop = (digits) => (digits ? Number(digits) * 100 : 0);
export const money = Money;
