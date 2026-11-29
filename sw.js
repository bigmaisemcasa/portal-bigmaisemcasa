const CACHE_NAME = "portal-bigmais-v3.1.16";
const ARQUIVOS_CACHE = [
  "./",
  "./index.html",
  "./home.html",
  "./manifest.json",
  "./global/base.css",
  "./global/config.js",
  "./global/auth.js",
  "./global/painel.js",
  "./global/icon.sgv",
  "./global/icon-app.png",
  "./global/logo-bigmais.png",
  "./horas/index.html",
  "./horas/horas.js",
  "./horas/estilo.css",
  "./producao/index.html",
  "./producao/painel.js",
  "./producao/estilo.css",
  "./admin/usuarios.html",
  "./admin/usuarios.js",
  "./admin/estilo.css",
  "./solicitacoes/estilo.css",
  "./solicitacoes/index.html",
  "./solicitacoes/painel.js",
  "./solicitacoes/devolucao/index.html",
  "./solicitacoes/devolucao/devolucao.js",
  "./solicitacoes/estorno/index.html",
  "./solicitacoes/estorno/estorno.js",
  "./entregas/estilo.css",
  "./entregas/index.html",
  "./entregas/entregas.js",
  "./entregas/motorista/index.html",
  "./entregas/motorista/motorista.js",
  "./entregas/manifest.json",
  "./entregas/sw.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        ARQUIVOS_CACHE.map((url) =>
          cache.add(url).catch((err) => {
            console.warn("Falha ao cachear arquivo:", url, err);
          })
        )
      )
    )
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.tipo === "ATIVAR_NOVA_VERSAO") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((nomes) =>
        Promise.all(
          nomes
            .filter((nome) => nome !== CACHE_NAME)
            .map((nome) => caches.delete(nome))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((resposta) => {
        if (resposta && resposta.status === 200) {
          const copia = resposta.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copia));
        }
        return resposta;
      })
      .catch(() => caches.match(event.request))
  );
});