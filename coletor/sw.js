// Cache exclusivo dos arquivos estáticos do coletor; nunca cacheia chamadas de autenticação/API.
const CACHE = 'bigmais-coletor-prod-static-v740-pendencias-20270101';
const ASSETS = [
  './index.html',
  './manifest.json',
  '../global/js/pwa-entrada.js?v=20270101-isolamento',
  './acougue.html',
  './manifest-acougue.json',
  './app.mjs?v=v740-pendencias-20270101',
  './orientacao.mjs?v=v7.2.5',
  './estilo.css?v=v740-rc1-20261229',
  '../global/css/foco-formularios.css?v=v7.0.0',
  '../global/css/conforto-visual.css?v=v7.0.0',
  './offline.mjs?v=v740-egress-hotfix-20261230',
  '../producao/coletor-ui.mjs?v=v740-pendencias-20270101',
  '../producao/pendencias/preferencia.mjs?v=20270101',
  './acougue.css?v=v7.3.2-r11',
  '../producao/acougue-ui.mjs?v=v740-consumo-20270101',
  '../producao/acougue-periodo.mjs?v=2',
  '../producao/mapas-producao.mjs?v=v7.3.0-r9',
  '../producao/grupos-separacao.mjs?v=v7.0.0',
  '../global/assets/logo-bigmais.png',
  '../global/assets/icon.svg',
  '../global/assets/icon-192.png',
  '../global/assets/icon-512.png',
];
const urls = new Set(ASSETS.map((p) => new URL(p, self.registration.scope).href));
self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(ASSETS.map(p => new Request(new URL(p, self.registration.scope), { cache: 'reload' }))))
  )
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('bigmais-coletor-prod-static-') && k !== CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  )
);
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  if (
    e.request.mode === 'navigate' &&
    new URL(e.request.url).pathname.startsWith(new URL(self.registration.scope).pathname)
  ) {
    const url = new URL(e.request.url);
    const destinoAcougue = new URL('./acougue.html',self.registration.scope);
    const base = new URL('./',self.registration.scope).pathname;
    const destinoColetor = new URL('./index.html',self.registration.scope).pathname;
    if (![base,destinoColetor,destinoAcougue.pathname].includes(url.pathname)) return;
    if(url.pathname!==destinoAcougue.pathname&&url.searchParams.get('modo')==='acougue'){
      destinoAcougue.searchParams.set('modo','acougue');
      e.respondWith(Promise.resolve(Response.redirect(destinoAcougue.href,302)));return;
    }
    const entrada = url.pathname===destinoAcougue.pathname?'./acougue.html':'./index.html';
    e.respondWith(
      // O HTML deve pertencer à mesma versão dos módulos em cache, mesmo durante F5.
      caches.open(CACHE).then(async c =>
        (await c.match(new URL(entrada, self.registration.scope).href)) ||
        fetch(e.request, { cache: 'no-store' })
      )
    );
    return;
  }
  if (urls.has(e.request.url))
    e.respondWith(
      caches.open(CACHE).then(async (c) => (await c.match(e.request)) || fetch(e.request))
    );
});
