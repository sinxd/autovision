// Service worker AutoVision — menampilkan notifikasi push (26 Nov 2026).
// Hanya menangani push & klik notifikasi; tidak menyimpan cache halaman.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'AutoVision', body: event.data ? event.data.text() : '' };
  }

  event.waitUntil((async () => {
    // Bila AutoVision sedang dibuka & dilihat, kabar sudah tampil di lonceng
    // notifikasi website, jadi notifikasi sistem tidak perlu muncul lagi.
    const jendela = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const sedangDilihat = jendela.some((c) => c.visibilityState === 'visible' && c.focused);
    if (sedangDilihat && !data.paksa) {
      jendela.forEach((c) => c.postMessage({ jenis: 'push', data }));
      return;
    }
    await self.registration.showNotification(data.title || 'AutoVision', {
      body: data.body || '',
      icon: '/ikon-192.png',
      badge: '/ikon-badge-96.png',
      tag: data.tag || undefined,
      renotify: !!data.tag,
      lang: 'id',
      data: { url: data.url || '/' },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const tujuan = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;

  event.waitUntil((async () => {
    const jendela = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of jendela) {
      if (new URL(c.url).origin === self.location.origin) {
        await c.focus();
        if ('navigate' in c) {
          try { await c.navigate(tujuan); } catch (e) { /* abaikan */ }
        }
        return;
      }
    }
    await self.clients.openWindow(tujuan);
  })());
});
