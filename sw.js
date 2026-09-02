/* ============================================================
   PEPP — Service Worker (PWA-Grundlage: Installierbar + Offline-Shell)
   ------------------------------------------------------------
   Strategie (bewusst simpel & robust):
   - App-Shell (CSS/JS/Logo/Icons): Cache-first
   - HTML-Seiten: Network-first, Fallback auf Cache (offline lesbar)
   - Supabase-API/CDNs: immer Netzwerk (nie cachen — Live-Daten!)
   ============================================================ */
const CACHE_NAME = 'pepp-shell-v1';
const SHELL = [
  './', 'index.html', 'login.html', 'pepp.css',
  'brand.js', 'auth-guards.js', 'supabase-init.js',
  'wuensche-util.js', 'einstellungen.js', 'benachrichtigungen.js', 'fehler.js',
  'fonts/fonts.css', 'fonts/dm-sans-latin.woff2', 'fonts/dm-sans-latin-ext.woff2',
  'fonts/fraunces-latin.woff2', 'fonts/fraunces-latin-ext.woff2',
  'logo.webp', 'logo.png', 'icon-192.png', 'icon-512.png',
  'manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Supabase & externe CDNs: immer Netzwerk (Live-Daten, Auth, Libs)
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/rest/') || url.pathname.startsWith('/auth/') || url.pathname.startsWith('/functions/')) return;

  // HTML: Network-first mit Cache-Fallback (offline bleibt der letzte Stand lesbar)
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname === '/') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const kopie = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, kopie));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('index.html')))
    );
    return;
  }

  // Statisches: Cache-first, Fallback Netzwerk
  event.respondWith(
    caches.match(req).then((treffer) => treffer || fetch(req))
  );
});
