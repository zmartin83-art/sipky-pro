/* VAM TAXI customer Web Push service worker */
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = typeof data.title === 'string' ? data.title.slice(0, 80) : 'VAM TAXI';
  const body = typeof data.body === 'string' ? data.body.slice(0, 180) : 'Stav tvojej objednávky sa zmenil.';
  const url = typeof data.url === 'string' ? data.url : '/';
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: typeof data.tag === 'string' ? data.tag : 'vam-taxi-update',
    renotify: false,
    data: { url },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification?.data?.url;
  event.waitUntil((async () => {
    let destination = '/';
    try {
      const parsed = new URL(target || '/', self.location.origin);
      if (parsed.origin === self.location.origin) destination = parsed.href;
    } catch { /* use app root */ }
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
        await client.navigate(destination);
        return client.focus();
      }
    }
    return self.clients.openWindow(destination);
  })());
});
