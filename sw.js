// Definiamo nuovo nome per la cache
const CACHE_NAME = 'condo-hub-v1.59';

// Elenco dei file fondamentali da salvare per il funzionamento offline
const URLS_TO_CACHE = [
  './',
  './index.html',
  './icons.js',
  './assemblee.js',
  './fonts/poppins.css',
  './fonts/poppins-400.woff2',
  './fonts/poppins-500.woff2',
  './fonts/poppins-600.woff2',
  './fonts/poppins-700.woff2',
  './fonts/poppins-800.woff2',
  './libs/jspdf.umd.min.js',
  './libs/jspdf.plugin.autotable.min.js',
  './libs/xlsx.full.min.js',
  './libs/qrcode.min.js',
  './libs/html5-qrcode.min.js',
  // Libreria Firebase: senza, offline l'app non parte. Stessa versione scritta in index.html.
  'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js',
  'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/13.5.1/firebase-functions.js',
  'https://www.gstatic.com/firebasejs/13.5.1/firebase-app-check.js',
  'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js',
  'https://www.gstatic.com/firebasejs/13.5.1/firebase-storage.js',
  'https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging.js'
];

// Quando il service worker viene installato, apriamo la cache e salviamo i file
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        return Promise.allSettled(
          URLS_TO_CACHE.map(url => cache.add(url).catch(err => console.warn('SW Cache skip:', url, err)))
        );
      })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Strategia Network-First per navigazione e index.html per mostrare subito le modifiche
self.addEventListener('fetch', event => {
  if (event.request.mode === 'navigate' || event.request.url.includes('index.html')) {
    event.respondWith(
      fetch(event.request).then(response => {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
        return response;
      }).catch(() => caches.match(event.request))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request)
      .then(response => response || fetch(event.request))
  );
});

// ============================================================================
// GESTIONE NOTIFICHE PUSH WEB (FUNZIONA ANCHE A BROWSER / PWA CHIUSA)
// ============================================================================
// Cartella in cui è pubblicata l'app (es. /PWA-CONDO-APP/ su GitHub Pages, / su Firebase Hosting)
const APP_BASE = self.registration.scope;

self.addEventListener('push', event => {
  let title = "Con-bridge Notifica";
  let body = "Hai una nuova notifica condominiale.";
  let icon = new URL('icons/icon-192x192.png', APP_BASE).href;
  let badge = icon;
  let targetPage = "dashboard";
  let condominio = ""; // condominio della notifica: l'app lo apre al clic

  if (event.data) {
    try {
      const payload = event.data.json();
      
      if (payload.notification) {
        title = payload.notification.title || title;
        body = payload.notification.body || body;
      }
      
      if (payload.data) {
        targetPage = payload.data.page || targetPage;
        condominio = payload.data.condominio || "";
        if (payload.data.title) title = payload.data.title;
        if (payload.data.body) body = payload.data.body;
      }
    } catch (e) {
      body = event.data.text();
    }
  }

  const options = {
    body: body,
    icon: icon,
    badge: badge,
    vibrate: [100, 50, 100],
    data: {
      url: `${APP_BASE}${condominio ? `?condominio=${encodeURIComponent(condominio)}` : ""}#${targetPage}`
    }
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

// ============================================================================
// CLICK SULLA NOTIFICA (Apertura PWA sulla pagina richiesta)
// ============================================================================
self.addEventListener('notificationclick', event => {
  event.notification.close();

  const targetUrl = event.notification.data && event.notification.data.url 
    ? event.notification.data.url 
    : `${APP_BASE}#dashboard`;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windowClients => {
      for (let client of windowClients) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
