// Каркас: маршруты, перерисовка, нижние листы с формами, сообщения, общие действия.
import { D } from './core.js';
import { esc, btn, link } from './kit.js';

export const APP_VERSION = '1.1 (веб)';
export const app = { store: null, routes: [], actions: {}, ui: {}, locked: false, skipNextLock: false };

// ---------- маршруты ----------
export function register(mod) {
  for (const [pattern, view] of Object.entries(mod.routes || {})) {
    const names = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '$');
    app.routes.push({ pattern, re, names, view });
  }
  Object.assign(app.actions, mod.actions || {});
}
export const route = () => decodeURIComponent(location.hash.replace(/^#\/?/, ''));
export function go(path) { location.hash = '#/' + path; }
export function back() { if (history.length > 1 && route() !== '') history.back(); else go(''); }
/** Заменить текущий экран другим, не оставляя его в истории. */
export function replace(path) { history.replaceState(null, '', '#/' + path); render(); }

function match(path) {
  for (const r of app.routes) {
    const m = r.re.exec(path);
    if (m) { const params = {}; r.names.forEach((n, i) => { params[n] = /^\d+$/.test(m[i + 1]) ? Number(m[i + 1]) : m[i + 1]; }); return { r, params }; }
  }
  return null;
}

let lastPath = null;
export function render() {
  if (app.locked) return;
  const root = document.getElementById('app');
  const path = route();
  const found = match(path) || match('');
  const keep = path === lastPath ? document.getElementById('scroll')?.scrollTop : 0;
  if (path !== lastPath) app.ui = {};
  lastPath = path;
  app.d = app.store.derived();
  app.params = found.params;
  const html = found.r.view(app.d, found.params);
  if (html == null) return; // экран сам перенаправил на другой
  root.innerHTML = html;
  const sc = document.getElementById('scroll');
  if (sc && keep) sc.scrollTop = keep;
  // показанная карточка совета занимает одно из двух мест дня
  root.querySelectorAll('[data-tip]').forEach((el) => app.store.tipShown(el.dataset.tip));
}

// ---------- чтение форм ----------
/** Возвращает функцию name → значение поля, переключателя, оценки или галочки внутри root. */
export function reader(root) {
  return (name) => {
    const input = root.querySelector(`[name="${name}"]`);
    if (input) return input.value.trim();
    const sel = root.querySelector(`[data-name="${name}"]`);
    if (sel) return sel.dataset.value;
    const chk = root.querySelector(`[data-check="${name}"]`);
    if (chk) return chk.classList.contains('on');
    return '';
  };
}
export const pageReader = () => reader(document.getElementById('app'));
export const toKop = (text) => { const n = parseInt(String(text).replace(/\D/g, ''), 10); return Number.isFinite(n) ? n * 100 : 0; };
export const toInt = (text) => { const n = parseInt(String(text).replace(/\D/g, ''), 10); return Number.isFinite(n) ? n : 0; };
export const toNum = (text) => { const n = parseFloat(String(text).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
export function setHint(root, name, text, cls = '') {
  const el = root.querySelector(`[data-hint="${name}"]`);
  if (el) { el.textContent = text || ''; el.className = cls; }
}

// ---------- сообщения ----------
let noticeTimer = 0;
export function notice(text) {
  const host = document.getElementById('notice');
  host.innerHTML = `<div>${esc(text)}</div>`;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { host.innerHTML = ''; }, 2600);
}

// ---------- нижний лист ----------
/**
 * Лист с формой. body: HTML; valid(f): можно ли подтверждать; onConfirm(f): вернуть false, чтобы не закрывать;
 * onChange(f, el): пересчёт подсказок при вводе; extra: {text, run} дополнительная ссылка (например «Удалить»).
 */
export function sheet({ title, body = '', confirm = 'Сохранить', cancel = 'Отмена', valid, onConfirm, onChange, extra, focus = false }) {
  const host = document.getElementById('sheet-host');
  host.innerHTML = `<div class="scrim"><div class="sheet" data-testid="sheet" role="dialog" aria-label="${esc(title)}"><h2>${esc(title)}</h2>` +
    `<div class="stack14">${body}</div><div style="height:16px"></div>` +
    btn(confirm, null, { primary: true }).replace('<button', '<button data-sheet="ok"') + '<div style="height:8px"></div>' +
    btn(cancel, null).replace('<button', '<button data-sheet="cancel"') +
    (extra ? `<div style="text-align:center">${link(extra.text, '').replace('data-act=""', 'data-sheet="extra"')}</div>` : '') + '</div></div>';
  const el = host.querySelector('.sheet');
  const f = reader(el);
  const ok = el.querySelector('[data-sheet="ok"]');
  const refresh = () => { if (valid) ok.disabled = !valid(f); if (onChange) onChange(f, el); };
  const close = () => { host.innerHTML = ''; };
  refresh();
  el.addEventListener('input', refresh);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sheet]');
    setTimeout(refresh, 0);
    if (!b) return;
    if (b.dataset.sheet === 'cancel') close();
    else if (b.dataset.sheet === 'extra') { close(); extra.run(); }
    else if (!ok.disabled) { if (onConfirm(f) !== false) close(); }
  });
  host.querySelector('.scrim').addEventListener('click', (e) => { if (e.target.classList.contains('scrim')) close(); });
  if (focus) el.querySelector('input, textarea')?.focus();
}
export const closeSheet = () => { document.getElementById('sheet-host').innerHTML = ''; };
export function confirmDialog({ title, text = '', confirm = 'Удалить', cancel = 'Отмена', run }) {
  sheet({ title, body: text ? `<p class="dim">${esc(text)}</p>` : '', confirm, cancel, onConfirm: () => { run(); } });
}

// ---------- буфер обмена и файлы ----------
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); } catch {
    const t = document.createElement('textarea');
    t.value = text; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } finally { t.remove(); }
  }
  notice('Скопировано');
}
/** Отдать файл: на iPhone через «Поделиться» (Сохранить в Файлы), иначе обычной загрузкой. */
export async function saveFile(name, text, type) {
  app.skipNextLock = true;
  const file = new File([text], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true; } catch (e) { if (e && e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}
export function pickFile(accept, onText) {
  app.skipNextLock = true;
  const input = document.createElement('input');
  input.type = 'file'; input.accept = accept; input.style.display = 'none';
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    input.remove();
    if (file) onText(await file.text());
  });
  document.body.appendChild(input);
  input.click();
}
export const todayIso = () => D.iso(app.store.today());
