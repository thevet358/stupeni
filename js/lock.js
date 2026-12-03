// Вход по PIN: спрашивается при каждом открытии приложения. Хранится только хеш с солью.
import { app } from './app.js';
import { PIN_KEY } from './store.js';
import { keypad, hero, esc } from './kit.js';

const load = () => { try { return JSON.parse(localStorage.getItem(PIN_KEY) || 'null'); } catch { return null; } };
export const pinSet = () => !!load();

async function hash(pin, salt) {
  const text = `${salt}:${pin}`;
  if (window.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // запасной вариант для открытия без https: простой хеш, только чтобы не хранить PIN открыто
  let h = 5381;
  for (let i = 0; i < text.length * 400; i++) h = ((h << 5) + h + text.charCodeAt(i % text.length) + i) | 0;
  return 'x' + (h >>> 0).toString(16);
}
export async function setPin(pin) {
  const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
  localStorage.setItem(PIN_KEY, JSON.stringify({ salt, hash: await hash(pin, salt) }));
}
export const clearPin = () => localStorage.removeItem(PIN_KEY);
export async function check(pin) { const p = load(); return !p || p.hash === (await hash(pin, p.salt)); }

let entered = '', wrong = 0, onUnlock = () => {};
function draw() {
  const root = document.getElementById('app');
  root.innerHTML = `<div class="lock"><p class="title">Ступени</p><p class="dim">Введи PIN</p>` +
    hero('●'.repeat(entered.length) + '○'.repeat(4 - entered.length), wrong && !entered ? 'amber' : '') +
    `<p class="amber" style="min-height:24px">${wrong && !entered ? esc(`Неверный PIN. Попыток: ${wrong}`) : ''}</p><div style="height:12px"></div>` +
    keypad().replace('data-key="000"', 'data-key="" style="visibility:hidden"') + '</div>';
}
async function press(key) {
  if (key === 'del') entered = entered.slice(0, -1);
  else if (/^\d$/.test(key) && entered.length < 4) entered += key;
  draw();
  if (entered.length === 4) {
    const pin = entered;
    if (await check(pin)) { app.locked = false; entered = ''; wrong = 0; onUnlock(); } else { wrong += 1; entered = ''; draw(); }
  }
}
export function lockNow() {
  if (!pinSet()) return;
  app.locked = true; entered = '';
  document.getElementById('sheet-host').innerHTML = '';
  draw();
}
export function start(render) {
  onUnlock = render;
  document.addEventListener('click', (e) => {
    if (!app.locked) return;
    const k = e.target.closest('[data-key]');
    if (k) press(k.dataset.key);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (app.skipNextLock) { app.skipNextLock = false; return; }
    lockNow();
  });
  if (pinSet()) lockNow(); else render();
}
