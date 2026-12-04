const CACHE_NAME = "bigmais-em-casa-v5.0.7";
const ARQUIVOS_CACHE = [
  "./index.html",
  "./home.html",
  "./home/home.js",
  "./login/login.js",
  "./manifest.json",
  "./entregas/motorista/estilo.css",
  "./global/css/base.css",
  "./global/css/componentes.css",
  "./global/css/layout.css",
  "./global/css/variaveis.css",
  "./global/css/painel-dev.css",
  "./global/css/pwa.css",
  "./global/css/acabamento-dev.css",
  "./global/js/paginacao-dev.js",
  "./home/estilo.css",
  "./login/estilo.css",
  "./global/assets/icon-192.png",
  "./global/assets/icon-512.png",
  "./global/js/config.js",
  "./global/js/cadastros-dev.js",
  "./global/js/auth.js",
  "./global/js/auth-dev.js",
  "./global/js/api.js",
  "./global/js/sessao.js",
  "./global/js/permissoes.js",
  "./global/js/pwa.js",
  "./global/js/mascaras.js",
  "./global/js/validacoes.js",
  "./global/js/formatadores.js",
  "./global/assets/icon.svg",
  "./global/assets/icon-app.png",
  "./global/assets/logo-bigmais.png",
  "./horas/index.html",
  "./horas/horas.js",
  "./horas/estilo.css",
  "./admin/usuarios.html",
  "./admin/admin.js",
  "./admin/estilo.css",
  "./solicitacoes/index.html",
  "./solicitacoes/consulta-dev.js",
  "./solicitacoes/comunicacoes-dev.js",
  "./solicitacoes/canhoto-dev.js",
  "./solicitacoes/consulta-dev.css",
  "./solicitacoes/devolucao/index.html",
  "./solicitacoes/estorno/index.html",
  "./entregas/estilo.css",
  "./entregas/index.html",
  "./entregas/cadastro-dev.js",
  "./entregas/lancamentos-dev.html",
  "./entregas/lancamentos-dev.js",
  "./entregas/relatorios-dev.js",
  "./entregas/rh-dev.js",
  "./entregas/relatorios-dev.css",
  "./entregas/motorista/index.html",
  "./entregas/motorista/motorista.js",
  "./entregas/manifest.json",
  "./entregas/motorista/manifest.json"
];

const ESCOPO_PORTAL = new URL(self.registration.scope);
const RECURSOS_PUBLICOS = new Map();
for (const arquivo of ARQUIVOS_CACHE) {
  const url = new URL(arquivo, ESCOPO_PORTAL).href;
  RECURSOS_PUBLICOS.set(url, url);
  if (url.endsWith("/index.html")) {
    RECURSOS_PUBLICOS.set(url.slice(0, -"index.html".length), url);
  }
}

self.addEventListener("install", (event) => {
  // Uma instalação só é concluída se todos os recursos essenciais existirem.
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(ARQUIVOS_CACHE.map((arquivo) =>
        new Request(new URL(arquivo, ESCOPO_PORTAL), { cache: "reload" })
      ))
    )
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.tipo === "ATIVAR_NOVA_VERSAO") {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // A troca de controlador não depende da limpeza de caches antigos.
    // Falhas de limpeza não devem impedir a ativação da versão instalada.
    try {
      const nomes = await caches.keys();
      await Promise.all(nomes
        .filter((nome) => /^(?:portal-bigmais-(?:dev-v\d+\.\d+\.\d+|v5-rc\d+)|bigmais-em-casa-v5\.\d+\.\d+)$/.test(nome) && nome !== CACHE_NAME)
        .map((nome) => caches.delete(nome)));
    } catch (erro) {
      console.warn("Não foi possível limpar caches antigos do portal:", erro);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== ESCOPO_PORTAL.origin || !url.href.startsWith(ESCOPO_PORTAL.href)) return;

  // Parâmetros de formulários não entram no cache. Somente o HTML estático
  // conhecido pode ser servido para uma navegação com parâmetros (ex.: ?dev=...).
  if (url.search && event.request.mode !== "navigate") return;
  url.search = "";
  url.hash = "";
  const relativo = url.pathname.slice(ESCOPO_PORTAL.pathname.length);
  if (relativo.startsWith("solicitacoes/js/") || relativo.startsWith("entregas/js/") || ["solicitacoes/painel.js", "solicitacoes/devolucao/devolucao.js", "solicitacoes/estorno/estorno.js", "entregas/entregas.js", "producao/producao.js"].includes(relativo)) {
    event.respondWith(Promise.resolve(new Response("Recurso legado desativado. Utilize a versão atual do portal.", {status:410,headers:{"Content-Type":"text/plain;charset=utf-8","Cache-Control":"no-store"}})));
    return;
  }
  const recurso = RECURSOS_PUBLICOS.get(url.href);
  if (!recurso) return;
  if (event.request.mode === "navigate" && !recurso.endsWith(".html")) return;

  // Mantém HTML, CSS e JS da mesma versão até a atualização ser aceita.
  // Não grava respostas em tempo de execução (API, consultas ou dados pessoais).
  event.respondWith((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      const resposta = await cache.match(recurso);
      if (resposta) return resposta;
    } catch (erro) {
      console.warn("Falha ao consultar cache do portal:", erro);
    }
    return fetch(event.request);
  })());
});
