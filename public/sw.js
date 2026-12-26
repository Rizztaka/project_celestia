/* global self, caches, fetch, URL, Response */
/**
 * Project Celestia — Minimal, Cache-Safe Service Worker
 *
 * Privacy & Freshness Guarantees:
 * - Strictly same-origin only: NEVER intercepts or caches cross-origin calls
 *   (enka.network, api.allorigins.win, Google Fonts, HoYoverse images/CDNs).
 * - NEVER reads or mutates localStorage.
 * - Navigation HTML: network-first, falling back to cached app shell when offline.
 * - Same-origin hashed /assets/*: cache-first.
 * - Same-origin /manifest.webmanifest and /icon.svg: stale-while-revalidate.
 * - Old cache versions are purged during activate.
 */
const CACHE_NAME = 'celestia-static-v1';
const SHELL_URLS = ['/', '/manifest.webmanifest', '/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_URLS))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Hard privacy & freshness boundary: never intercept cross-origin or non-HTTP(S) requests
  if (url.origin !== self.location.origin) return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never cache API endpoints
  if (url.pathname.startsWith('/api/')) return;

  // 1. Navigation HTML — network-first with offline app shell fallback
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() =>
          caches.open(CACHE_NAME).then((cache) => cache.match('/')).then((cached) => cached || Response.error()),
        ),
    );
    return;
  }

  // 2. Content-hashed same-origin Vite static bundles (/assets/*) — cache-first
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request).then((response) => {
            if (response && response.ok && response.type === 'basic') {
              cache.put(request, response.clone()).catch(() => undefined);
            }
            return response;
          });
        }),
      ),
    );
    return;
  }

  // 3. Manifest & app icon — stale-while-revalidate
  if (url.pathname === '/manifest.webmanifest' || url.pathname === '/icon.svg') {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          const networkPromise = fetch(request)
            .then((response) => {
              if (response && response.ok && response.type === 'basic') {
                cache.put(request, response.clone()).catch(() => undefined);
              }
              return response;
            })
            .catch(() => cached);
          return cached || networkPromise.then((r) => r || Response.error());
        }),
      ),
    );
  }
});
