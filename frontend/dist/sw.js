// All.Connect Healthcare Service Worker
// Safe, PWA-compliant caching of static UI shell assets ONLY.
// STRICT PRIVACY POLICY: Never cache /api/*, private health records, prescriptions, or tokens.

const CACHE_NAME = 'allconnect-patient-shell-v1';
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/pwa-icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(SHELL_ASSETS).catch((err) => {
        console.warn('Pre-caching shell assets warning:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const requestUrl = new URL(event.request.url);

  // STRICT PRIVACY PROTECTION:
  // 1. Never intercept or cache API requests (contains patient EHR, prescriptions, appointments)
  // 2. Never cache authentication endpoints or non-GET requests
  if (
    requestUrl.pathname.startsWith('/api') ||
    requestUrl.pathname.startsWith('/uploads') ||
    event.request.method !== 'GET'
  ) {
    return; // Pass through to live network
  }

  // Network-first strategy with fallback to cached shell for navigation and static assets
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        // If response is valid and is a static asset (js/css/image/font), optionally cache copy
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          (event.request.destination === 'script' ||
            event.request.destination === 'style' ||
            event.request.destination === 'image' ||
            event.request.destination === 'font')
        ) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        const cachedResponse = await caches.match(event.request);
        if (cachedResponse) {
          return cachedResponse;
        }
        // Fallback to shell index.html for navigation requests
        if (event.request.mode === 'navigate') {
          return caches.match('/index.html') || caches.match('/');
        }
      })
  );
});

// Listen for update message from app client
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
