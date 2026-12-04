// Compatibilidade com instalações antigas. Não registra cache nem intercepta requisições.
// O Service Worker principal do portal passa a atender também Minhas Entregas.
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (event) => {
  event.waitUntil(self.registration.unregister());
});
