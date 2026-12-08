/**
 * RepairPro service worker -- stage 1 of offline support: the app shell only.
 *
 * The server prepends two lines to this file when it serves /sw.js
 * (backend/services/appShell.js):
 *   self.SHELL_VERSION  a hash of every shell file's content
 *   self.SHELL_FILES    the shell's paths, read from disk
 * So any change to a shell file changes this script's bytes, which is what
 * makes the browser install a new worker. Never bump a version by hand.
 *
 * What it does NOT do, on purpose: cache anything under /api. Offline, data
 * views stay empty with the offline notice; showing stale prices or stock
 * without marking them stale is unsafe for invoicing.
 *
 * Updates: the new worker installs its own cache next to the old one and then
 * waits. The page shows an "update" notice and sends 'skip-waiting' when the
 * user accepts (or straight away on the sign-in screen), then reloads. Until
 * then the open page keeps getting files from its own, consistent version.
 */
const CACHE_PREFIX = 'rp-shell-';
const CACHE_NAME   = CACHE_PREFIX + (self.SHELL_VERSION || 'dev');
const SHELL_FILES  = self.SHELL_FILES || [];
const SHELL        = new Set(SHELL_FILES);

self.addEventListener('install', (event) => {
  // addAll is all-or-nothing: if one file fails, this worker is discarded and
  // the previous one (with its complete cache) stays in charge.
  // cache: 'reload' skips the HTTP cache so a new version never stores old bytes.
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      cache.addAll(SHELL_FILES.map(url => new Request(url, { cache: 'reload' }))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    // The first install takes over the page that registered it, so it works
    // offline without a second visit.
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;  // fonts etc.: browser default
  if (url.pathname.startsWith('/api/')) return;      // never cache data in stage 1

  let path = url.pathname;
  if (req.mode === 'navigate') {
    // Only the app itself; /track/..., pricing, terms and privacy go to the network.
    if (path !== '/' && path !== '/index.html') return;
    path = '/index.html';
  }
  if (!SHELL.has(path)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    return (await cache.match(path)) || fetch(req);
  })());
});
