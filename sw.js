const CACHE_NAME = 'nudge-v1';
const CACHED_ASSETS = ['nudge.html', 'manifest.json', 'nudge-icon.svg'];

// Install: cache app shell
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CACHED_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

// Activate: clean old caches
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Fetch: serve from cache, fall back to network
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request)
      .then(r => r || fetch(e.request).then(response => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(e.request, clone));
        return response;
      }).catch(() => caches.match('nudge.html')))
  );
});

// Notification click: open the app
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      const existing = list.find(c => c.url.includes('nudge.html'));
      if (existing) return existing.focus();
      return clients.openWindow('nudge.html');
    })
  );
});

// Message from main page: schedule a timed notification
self.addEventListener('message', e => {
  if (!e.data) return;

  if (e.data.type === 'SCHEDULE_NOTIF') {
    const { delay, title, body, tag } = e.data;
    if (delay <= 0) {
      self.registration.showNotification(title, {
        body,
        icon: 'nudge-icon.svg',
        badge: 'nudge-icon.svg',
        tag,
        requireInteraction: true,
        vibrate: [200, 100, 200],
      });
    } else {
      // Store timer reference (won't survive SW restart, but works while browser is open)
      setTimeout(() => {
        self.registration.showNotification(title, {
          body,
          icon: 'nudge-icon.svg',
          badge: 'nudge-icon.svg',
          tag,
          requireInteraction: true,
          vibrate: [200, 100, 200],
        });
      }, delay);
    }
  }

  if (e.data.type === 'CHECK_BIRTHDAYS') {
    // Instant birthday check — main page sends contact data
    const contacts = e.data.contacts || [];
    contacts.forEach(({ name, daysUntil, id }) => {
      if (daysUntil === 0) {
        self.registration.showNotification(`🎂 Today is ${name}'s birthday!`, {
          body: `Open Nudge to send them a heartfelt message.`,
          icon: 'nudge-icon.svg',
          tag: `bday-today-${id}`,
          requireInteraction: true,
          vibrate: [300, 100, 300],
        });
      }
    });
  }
});
