/*
 * Service worker.
 *
 * Due politiche diverse, per due tipi di risorsa molto diversi:
 *
 *   guscio (html, css, js, indice)  -> "network first" con ricaduta sulla
 *       cache. Cosi' un aggiornamento del sito arriva subito, ma senza rete
 *       l'app parte lo stesso.
 *
 *   media (jpg, gif) e dettagli     -> "cache first". Sono immutabili: il
 *       nome del file contiene l'id, quindi se c'e' in cache va bene. Vengono
 *       messi in cache man mano che li guardi, non tutti in anticipo: le gif
 *       pesano 128 MB in totale e precaricarle sarebbe inaccettabile.
 */

const VERSIONE = 'v1';
const GUSCIO = `palestra-guscio-${VERSIONE}`;
const MEDIA = `palestra-media-${VERSIONE}`;

const DA_PRECARICARE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/app.css',
  './assets/js/app.js',
  './assets/js/ui.js',
  './assets/js/store.js',
  './assets/js/data.js',
  './assets/js/views/catalog.js',
  './assets/js/views/routines.js',
  './assets/js/views/session.js',
  './assets/js/views/history.js',
  './assets/js/views/stats.js',
  './assets/js/views/settings.js',
  './data/index.json',
  './icons/icon-180.png',
  './icons/icon-192.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(GUSCIO)
      // addAll fallisce in blocco se un singolo file manca: qui li aggiungo
      // uno a uno cosi' un errore isolato non impedisce l'installazione.
      .then((c) => Promise.allSettled(DA_PRECARICARE.map((u) => c.add(u))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((chiavi) => Promise.all(
        chiavi
          .filter((k) => k.startsWith('palestra-') && !k.endsWith(VERSIONE))
          .map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const immutabile = /\/(images|videos)\//.test(url.pathname)
    || url.pathname.endsWith('details.json');

  if (immutabile) {
    e.respondWith(
      caches.match(request).then((hit) =>
        hit || fetch(request).then((res) => {
          if (res.ok) {
            const copia = res.clone();
            caches.open(MEDIA).then((c) => c.put(request, copia));
          }
          return res;
        }),
      ),
    );
    return;
  }

  e.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok) {
          const copia = res.clone();
          caches.open(GUSCIO).then((c) => c.put(request, copia));
        }
        return res;
      })
      .catch(() =>
        caches.match(request).then((hit) => hit || caches.match('./index.html')),
      ),
  );
});
