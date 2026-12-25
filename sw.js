/* Service worker Smart Grocery Scanner: офлайн-оболочка, локальные OCR-ассеты и runtime-кэш. */
'use strict';

const CACHE_NAME = 'buyers-list-shell-v1';
const BASE = new URL('./', self.location.href).href;

function resolveUrl(relativePath) {
  return new URL(relativePath, BASE).href;
}

// Ресурсы, обязательные для офлайн-работы: оболочка, манифест, иконки, OCR-движок и модель vie.
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './tesseract/worker.min.js',
  './tesseract/lang/vie.traineddata',
  './tesseract/core/tesseract-core-lstm.wasm.js',
  './tesseract/core/tesseract-core-simd-lstm.wasm.js',
  './tesseract/core/tesseract-core-relaxedsimd-lstm.wasm.js',
].map(resolveUrl);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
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
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // Навигация: сеть → кэш оболочки; офлайн всегда отдаём сохранённый index.html.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(resolveUrl('./index.html'), copy));
          }
          return response;
        })
        .catch(() =>
          caches
            .match(resolveUrl('./index.html'))
            .then((cached) => cached || caches.match(resolveUrl('./'))),
        ),
    );
    return;
  }

  // Ассеты (включая хэшированные Vite-бандлы и OCR-воркер): кэш → сеть с сохранением.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});
