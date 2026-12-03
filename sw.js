// Работа без сети: все файлы приложения кладутся в кеш при первом открытии.
// При выпуске новой версии поменяй номер в CACHE: телефон скачает файлы заново.
const CACHE = 'stupeni-v1.1.0';
const FILES = [
  './', 'index.html', 'app.css', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/golos_regular.ttf', 'fonts/golos_medium.ttf', 'fonts/golos_semibold.ttf', 'fonts/jbmono_medium.ttf', 'fonts/jbmono_bold.ttf',
  'js/main.js', 'js/app.js', 'js/core.js', 'js/kit.js', 'js/lock.js', 'js/store.js',
  'js/domain/books.js', 'js/domain/debt.js', 'js/domain/game.js', 'js/domain/income.js', 'js/domain/knowledge.js',
  'js/domain/nego.js', 'js/domain/savings.js', 'js/domain/spending.js', 'js/domain/validator.js',
  'js/ui/home.js', 'js/ui/income.js', 'js/ui/debts.js', 'js/ui/spend.js', 'js/ui/save.js', 'js/ui/nego.js', 'js/ui/ideas.js', 'js/ui/learn.js',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
