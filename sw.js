// ---------- service worker ----------
// Při každé změně souborů aplikace zvyš CACHE_V. Nový soubor přidej do FILES (hlídá tests/run.js).
// Soubory se berou jen z cache dané verze – nová verze přijde celá najednou, nikdy napůl.
const CACHE_V = 'kviz-6';
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/style.css',
  './js/app.js', './js/board.js', './js/data.js', './js/game.js', './js/net.js', './js/online.js',
  './js/pwa.js', './js/store.js', './js/ui.js', './js/util.js', './js/topics.js', './js/sound.js', './js/editor.js',
  './otazky/cs.js', './lib/peerjs.min.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' obejde mezipaměť prohlížeče (GitHub Pages posílá max-age 10 min)
  e.waitUntil(caches.open(CACHE_V).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
  // nečeká se na skipWaiting – nová verze se aktivuje až na pokyn z lišty v aplikaci
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kviz-') && k !== CACHE_V).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

// nejdřív z cache; co v ní není, stáhne se a uloží. Cizí adresy (PeerJS) se necachují.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE_V).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') c.put(req, res.clone());
    return res;
  }));
});
