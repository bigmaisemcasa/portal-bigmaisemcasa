// v6.0.16: network only; navigations and version manifest bypass the browser HTTP cache.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(
      e.request.mode === 'navigate' || new URL(e.request.url).pathname.endsWith('/versao.json')
        ? new Request(e.request, { cache: 'no-store' })
        : e.request
    )
  );
});
self.addEventListener('message', (e) => {
  if (e.data?.tipo === 'ATIVAR_NOVA_VERSAO') self.skipWaiting();
});
