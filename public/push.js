// Part of the service worker (see scripts/build-pwa.mjs). A push from the game server carries no text;
// the app has left the words and the way back here (src/shared/friends/callBack.ts).
const read = async () => (await (await caches.open('call-back')).match('/note'))?.json();

self.addEventListener('push', (event) => {
  event.waitUntil(
    read()
      .catch(() => null)
      .then((note) =>
        self.registration.showNotification(note?.title ?? 'Keloynaymiz', {
          body: note?.body,
          tag: 'call-back', // a new one replaces the old one
          icon: 'icons/192.png',
          data: { url: note?.url ?? self.registration.scope },
        }),
      ),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { url } = event.notification.data;
  const room = new URL(url).searchParams.get('room');
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => room && new URL(w.url).searchParams.get('room') === room);
      return open ? open.focus() : self.clients.openWindow(url);
    }),
  );
});
