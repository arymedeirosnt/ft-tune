/**
 * Service worker do FT-Tune.
 *
 * O afinador precisa abrir sem rede: o casco fica em cache e é servido na hora.
 * Navegação é network-first (para pegar uma versão nova quando há rede) e o
 * resto é stale-while-revalidate — áudio nunca passa por aqui.
 */
const VERSION = 'fttune-v2';

const SHELL = [
  './',
  'index.html',
  'styles.css',
  'pages.css',
  'manifest.webmanifest',
  'js/main.js',
  'js/pages.js',
  'js/ui/knob.js',
  'js/audio/pitch.js',
  'js/audio/mic.js',
  'js/audio/tone.js',
  'termos/index.html',
  'privacidade/index.html',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/flytech-logo.png',
  'icons/flytech-logo-ink.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => Promise.all(SHELL.map((path) => cache.add(path).catch(() => {}))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
          return response;
        })
        .catch(async () => {
          const direct = await caches.match(request);
          if (direct) return direct;

          const url = new URL(request.url);
          if (url.pathname.endsWith('/')) {
            const index = await caches.match(url.pathname + 'index.html');
            if (index) return index;
          }

          return caches.match('index.html');
        }),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
