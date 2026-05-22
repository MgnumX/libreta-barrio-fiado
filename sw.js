/**
 * LIBRETA: CUADERNO DE FIADO // SERVICE WORKER
 * Implements offline caching strategies for web assets.
 */

const CACHE_NAME = "libreta-fiado-cache-v1";
const ASSETS_TO_CACHE = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./db.js",
  "./parser.js",
  "./ui.js",
  "./manifest.json",
  "https://unpkg.com/lucide@latest",
  "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"
];

// Cache all core application assets during install stage
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log("[Service Worker] Caching app assets...");
      return cache.addAll(ASSETS_TO_CACHE).catch(err => {
        console.warn("[Service Worker] Some assets failed to cache during installation:", err);
      });
    })
  );
  // Force active service worker to take control immediately
  self.skipWaiting();
});

// Clean up older caches on activation
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            console.log("[Service Worker] Removing old cache:", cache);
            return caches.delete(cache);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Cache-first falling back to Network fetching strategy
self.addEventListener("fetch", (event) => {
  // Avoid intercepting non-HTTP requests (e.g. chrome-extension or yape:// links)
  if (!event.request.url.startsWith("http")) return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        // Return cached resource, but fetch in the background to refresh the cache (stale-while-revalidate)
        fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse.status === 200) {
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkResponse));
            }
          })
          .catch(() => { /* ignore background sync fetch errors offline */ });
          
        return cachedResponse;
      }

      // Fallback directly to network request
      return fetch(event.request).then((networkResponse) => {
        // If valid, cache it for future requests
        if (networkResponse.status === 200) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      });
    })
  );
});
