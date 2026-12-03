// Точка входа: хранилище, экраны, обработка нажатий, блокировка по PIN, работа без сети.
import { createStore } from './store.js';
import { app, register, render, go, back, notice } from './app.js';
import * as lock from './lock.js';
import * as home from './ui/home.js';
import * as incomeUi from './ui/income.js';
import * as debtsUi from './ui/debts.js';
import * as spendUi from './ui/spend.js';
import * as saveUi from './ui/save.js';
import * as negoUi from './ui/nego.js';
import * as ideasUi from './ui/ideas.js';
import * as learnUi from './ui/learn.js';

app.store = createStore({ storage: window.localStorage });
[home, incomeUi, debtsUi, spendUi, saveUi, negoUi, ideasUi, learnUi].forEach(register);

app.actions.back = () => back();
app.actions.tipAnswer = (ds) => {
  app.store.tipAnswer(ds.id, ds.status);
  if (ds.status === 'APPLIED') notice('Совет применён: +10 опыта');
};

const SANITIZE = {
  money: (v) => v.replace(/\D/g, '').slice(0, 10),
  int: (v) => v.replace(/\D/g, ''),
  decimal: (v) => v.replace(/[^\d.,]/g, ''),
  days: (v) => v.replace(/[^\d, ]/g, ''),
};

document.addEventListener('input', (e) => {
  const kind = e.target.dataset && e.target.dataset.kind;
  if (kind && SANITIZE[kind]) { const clean = SANITIZE[kind](e.target.value); if (clean !== e.target.value) e.target.value = clean; }
  const host = e.target.closest('[data-oninput]');
  if (host && app.actions[host.dataset.oninput]) app.actions[host.dataset.oninput](host.dataset, e.target);
});

document.addEventListener('click', (e) => {
  if (app.locked) return;
  const t = e.target;
  const segBtn = t.closest('.seg button');
  if (segBtn) {
    const seg = segBtn.parentElement;
    seg.dataset.value = segBtn.dataset.v;
    seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === segBtn));
    if (seg.dataset.segact && app.actions[seg.dataset.segact]) app.actions[seg.dataset.segact]({ ...seg.dataset, value: segBtn.dataset.v }, seg);
    return;
  }
  const rateBtn = t.closest('.rate button');
  if (rateBtn) {
    const box = rateBtn.parentElement;
    const picked = Number(rateBtn.dataset.v);
    const value = picked === Number(box.dataset.value) && box.dataset.zero === '1' ? 0 : picked;
    box.dataset.value = value;
    box.querySelectorAll('button').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) <= value));
    if (box.dataset.rateact && app.actions[box.dataset.rateact]) app.actions[box.dataset.rateact]({ ...box.dataset, picked, value }, box);
    return;
  }
  const local = t.closest('[data-check]');
  if (local && !local.dataset.act) { local.classList.toggle('on'); local.dispatchEvent(new Event('input', { bubbles: true })); return; }
  const key = t.closest('[data-key]');
  if (key && app.actions.key) { app.actions.key(key.dataset.key); return; }
  const actEl = t.closest('[data-act]');
  if (actEl) { const fn = app.actions[actEl.dataset.act]; if (fn) fn(actEl.dataset, actEl, e); return; }
  const goEl = t.closest('[data-go]');
  if (goEl) go(goEl.dataset.go);
});

window.addEventListener('hashchange', render);
app.store.subscribe(render);
lock.start(render);

// новый день: пересчитать квесты, босса и «можно потратить сегодня»
document.addEventListener('visibilitychange', () => { if (!document.hidden && !app.locked) app.store.settle(); });

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
