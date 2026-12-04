// Um registro por portal, independentemente da profundidade da página.
(() => {
  if (typeof PORTAL_ENSAIO !== "undefined" && PORTAL_ENSAIO) return;
  const origemScript = document.currentScript?.src;
  if (!origemScript || !("serviceWorker" in navigator) || !window.isSecureContext) return;

  const urlWorker = new URL("../../sw.js", origemScript).href;
  const escopoPortal = new URL("./", urlWorker).href;
  const escopoLegado = new URL("entregas/", escopoPortal).href;
  const workerLegado = new URL("sw.js", escopoLegado).href;
  let controladorAnterior = navigator.serviceWorker.controller;
  let solicitouAtualizacao = false;
  let recarregando = false;
  let cancelarEspera = null;
  let workerSolicitado = null;
  const LIMITE_ATUALIZACAO_MS = 12000;

  function encerrarEspera() {
    cancelarEspera?.();
    cancelarEspera = null;
    solicitouAtualizacao = false;
    workerSolicitado = null;
  }

  function recarregar() {
    if (recarregando) return;
    recarregando = true;
    encerrarEspera();
    window.location.reload();
  }

  function mostrarBanner(texto, acao, atualizar = false) {
    let banner = document.getElementById("banner-atualizacao-portal");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "banner-atualizacao-portal";
      banner.setAttribute("role", "status");
      const mensagem = document.createElement("span");
      const botao = document.createElement("button");
      botao.type = "button";
      botao.id = "btn-aplicar-atualizacao";
      banner.append(mensagem, botao);
      document.body.appendChild(banner);
    }
    const mensagem = banner.querySelector("span");
    const botao = banner.querySelector("button");
    mensagem.textContent = texto;
    botao.disabled = false;
    botao.textContent = atualizar ? "Atualizar" : "Recarregar";
    botao.onclick = () => acao(botao);
  }

  function oferecerRecuperacao(reg, texto) {
    encerrarEspera();
    // Uma nova tentativa só ocorre após ação explícita do usuário.
    // Se não houver worker aguardando, a recarga pode assumir o worker ativo.
    mostrarBanner(texto, (botao) => {
      if (reg.waiting) aplicarAtualizacao(reg, botao);
      else recarregar();
    }, !!reg.waiting);
    const botao = document.getElementById("btn-aplicar-atualizacao");
    botao.textContent = reg.waiting ? "Tentar novamente" : "Recarregar";
  }

  function aplicarAtualizacao(reg, botao) {
    if (solicitouAtualizacao || recarregando) return;
    const worker = reg.waiting;
    if (!worker) return recarregar();
    solicitouAtualizacao = true;
    workerSolicitado = worker;
    botao.disabled = true;
    botao.textContent = "Atualizando...";
    const conferir = () => {
      if (!solicitouAtualizacao) return;
      if (worker.state === "activated") {
        if (navigator.serviceWorker.controller === worker) recarregar();
        else oferecerRecuperacao(reg, "Nova versão ativada. Recarregue para concluir.");
      } else if (worker.state === "redundant") {
        oferecerRecuperacao(reg, "Não foi possível concluir a atualização. Tente novamente ou recarregue.");
      }
    };
    const timer = setTimeout(() => {
      if (!solicitouAtualizacao) return;
      if (navigator.serviceWorker.controller === worker) return recarregar();
      oferecerRecuperacao(reg, "A atualização demorou mais que o esperado. Salve seu trabalho e tente novamente.");
    }, LIMITE_ATUALIZACAO_MS);
    cancelarEspera = () => {
      clearTimeout(timer);
      worker.removeEventListener("statechange", conferir);
    };
    worker.addEventListener("statechange", conferir);
    try {
      worker.postMessage({ tipo: "ATIVAR_NOVA_VERSAO" });
      conferir();
    } catch (erro) {
      console.warn("Não foi possível aplicar a atualização:", erro);
      oferecerRecuperacao(reg, "Não foi possível aplicar a atualização. Tente novamente.");
    }
  }

  function oferecerAtualizacao(reg) {
    if (!reg.waiting || solicitouAtualizacao || recarregando) return;
    mostrarBanner("Nova versão do portal disponível!", (botao) => aplicarAtualizacao(reg, botao), true);
  }

  function oferecerRecarga() {
    if (recarregando) return;
    mostrarBanner("Portal atualizado. Salve seu trabalho e recarregue esta página.", recarregar);
  }

  async function removerRegistroLegado(reg) {
    // Não retira o registro antigo antes de existir um worker principal ativo.
    if (!reg.active || reg.active.state !== "activated") return;
    const registros = await navigator.serviceWorker.getRegistrations();
    for (const antigo of registros) {
      if (antigo.scope !== escopoLegado) continue;
      const workers = [antigo.active, antigo.waiting, antigo.installing].filter(Boolean);
      if (workers.length && workers.every((worker) => worker.scriptURL === workerLegado)) {
        await antigo.unregister();
      }
    }
    if (navigator.serviceWorker.controller?.scriptURL === workerLegado && !solicitouAtualizacao) {
      if (reg.waiting) oferecerAtualizacao(reg);
      else oferecerRecarga();
    }
  }

  async function iniciar() {
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      const atual = navigator.serviceWorker.controller;
      const haviaControlador = !!controladorAnterior;
      controladorAnterior = atual;
      if (!atual) return;
      // Primeira instalação não precisa recarregar. Outras abas nunca são
      // recarregadas automaticamente, para evitar perder formulários abertos.
      if (solicitouAtualizacao) {
        if (atual === workerSolicitado) recarregar();
      } else if (haviaControlador) oferecerRecarga();
    });

    try {
      const reg = await navigator.serviceWorker.register(urlWorker, { updateViaCache: "none" });
      let migracaoEmCurso = null;
      const migrar = () => {
        if (!migracaoEmCurso) migracaoEmCurso = removerRegistroLegado(reg).catch((erro) => {
          console.warn("Falha ao migrar o Service Worker antigo:", erro);
        }).finally(() => { migracaoEmCurso = null; });
        return migracaoEmCurso;
      };
      const observar = (worker) => {
        if (!worker) return;
        const conferir = () => {
          if (worker.state === "installed") oferecerAtualizacao(reg);
          if (worker.state === "activated") migrar();
        };
        worker.addEventListener("statechange", conferir);
        conferir();
      };
      reg.addEventListener("updatefound", () => observar(reg.installing));
      observar(reg.installing);
      observar(reg.active);
      oferecerAtualizacao(reg);
      await migrar();

      const verificar = () => reg.update().catch((erro) => {
        // Desconexão temporária não impede o uso da interface em cache.
        console.warn("Não foi possível verificar atualização do portal:", erro);
      });
      setInterval(verificar, 5 * 60 * 1000);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") verificar();
      });
    } catch (erro) {
      console.warn("Falha ao registrar o Service Worker do portal:", erro);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciar, { once: true });
  } else {
    iniciar();
  }
})();

// Instalação dos dois aplicativos, sem recarregar nem interferir nos formulários.
(() => {
  if (typeof PORTAL_ENSAIO !== "undefined" && PORTAL_ENSAIO) return;
  let pedido = null;
  let instalado = false;
  const modoApp = () => instalado || navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  const elementos = () => [document.getElementById('pwa-instalar'), document.getElementById('pwa-ajuda'), document.getElementById('pwa-controles')];
  const atualizar = () => {
    const [botao, ajuda, controles] = elementos();
    if (!botao || !ajuda || !controles) return;
    controles.hidden = modoApp();
    botao.textContent = 'Instalar aplicativo';
    if (modoApp()) ajuda.hidden = true;
  };
  window.addEventListener('beforeinstallprompt', (evento) => {
    if (!document.getElementById('pwa-instalar')) return;
    evento.preventDefault();
    pedido = evento;
    atualizar();
  });
  window.addEventListener('appinstalled', () => { instalado = true; pedido = null; atualizar(); });
  const iniciar = () => {
    const [botao, ajuda] = elementos();
    if (!botao || !ajuda) return;
    atualizar();
    botao.addEventListener('click', async () => {
      if (modoApp()) return atualizar();
      if (!pedido) {
        ajuda.hidden = !ajuda.hidden;
        return;
      }
      const evento = pedido;
      pedido = null;
      botao.disabled = true;
      try {
        await evento.prompt();
        const escolha = await evento.userChoice;
        if (escolha?.outcome !== 'accepted') ajuda.hidden = false;
      } catch (_) { ajuda.hidden = false; }
      finally { botao.disabled = false; atualizar(); }
    });
    const media = window.matchMedia('(display-mode: standalone)');
    if (media.addEventListener) media.addEventListener('change', atualizar);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar, {once:true});
  else iniciar();
})();
