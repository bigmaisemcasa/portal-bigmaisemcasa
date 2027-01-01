// Um registro por portal, independentemente da profundidade da página.
(() => {
  if (typeof PORTAL_ENSAIO !== 'undefined' && PORTAL_ENSAIO) return;
  const origemScript = document.currentScript?.src;
  if (!origemScript || !window.isSecureContext) return;

  const urlWorker = new URL('../../sw.js', origemScript).href;
  const escopoPortal = new URL('./', urlWorker).href;
  const escopoLegado = new URL('entregas/', escopoPortal).href;
  const workerLegado = new URL('sw.js', escopoLegado).href;
  let controladorAnterior = navigator.serviceWorker?.controller;
  let registroPortal = null,
    versaoDisponivel = null,
    versaoAdiada = null,
    adiadoAte = 0,
    verificandoVersao = false,
    ultimaVerificacao = 0,
    formularioAlterado = false;
  const versaoLocal = document.querySelector('meta[name="portal-versao"]')?.content;
  const urlVersao = new URL('versao.json', escopoPortal).href;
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
    // Uma navegação com URL inédita evita que HTML antigo permaneça em cache.
    const destino = new URL(window.location.href);
    destino.searchParams.set('_portal', versaoDisponivel || versaoLocal || 'atualizar');
    destino.searchParams.set('_at', String(Date.now()));
    window.location.replace(destino.href);
  }

  function mostrarBanner(texto, acao, atualizar = false, adiar = null) {
    let banner = document.getElementById('banner-atualizacao-portal');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'banner-atualizacao-portal';
      banner.setAttribute('role', 'status');
      const mensagem = document.createElement('span');
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.id = 'btn-aplicar-atualizacao';
      const depois = document.createElement('button');
      depois.type = 'button';
      depois.id = 'btn-adiar-atualizacao';
      depois.textContent = 'Mais tarde';
      banner.append(mensagem, depois, botao);
      document.body.appendChild(banner);
    }
    const mensagem = banner.querySelector('span');
    const botao = banner.querySelector('#btn-aplicar-atualizacao');
    const depois = banner.querySelector('#btn-adiar-atualizacao');
    depois.hidden = !adiar;
    depois.onclick = adiar || null;
    banner.hidden = false;
    mensagem.textContent = texto;
    botao.disabled = false;
    botao.textContent = atualizar ? 'Atualizar portal' : 'Recarregar';
    botao.onclick = () => {
      if (autorizarRecarga()) acao(botao);
    };
  }

  function oferecerRecuperacao(reg, texto) {
    encerrarEspera();
    // Uma nova tentativa só ocorre após ação explícita do usuário.
    // Se não houver worker aguardando, a recarga pode assumir o worker ativo.
    mostrarBanner(
      texto,
      (botao) => {
        if (reg.waiting) aplicarAtualizacao(reg, botao);
        else recarregar();
      },
      !!reg.waiting
    );
    const botao = document.getElementById('btn-aplicar-atualizacao');
    botao.textContent = reg.waiting ? 'Tentar novamente' : 'Recarregar';
  }

  function aplicarAtualizacao(reg, botao) {
    if (solicitouAtualizacao || recarregando) return;
    const worker = reg.waiting;
    if (!worker) return recarregar();
    solicitouAtualizacao = true;
    workerSolicitado = worker;
    botao.disabled = true;
    botao.textContent = 'Atualizando...';
    const conferir = () => {
      if (!solicitouAtualizacao) return;
      if (worker.state === 'activated') {
        if (navigator.serviceWorker.controller === worker) recarregar();
        else oferecerRecuperacao(reg, 'Nova versão ativada. Recarregue para concluir.');
      } else if (worker.state === 'redundant') {
        oferecerRecuperacao(
          reg,
          'Não foi possível concluir a atualização. Tente novamente ou recarregue.'
        );
      }
    };
    const timer = setTimeout(() => {
      if (!solicitouAtualizacao) return;
      if (navigator.serviceWorker.controller === worker) return recarregar();
      oferecerRecuperacao(
        reg,
        'A atualização demorou mais que o esperado. Salve seu trabalho e tente novamente.'
      );
    }, LIMITE_ATUALIZACAO_MS);
    cancelarEspera = () => {
      clearTimeout(timer);
      worker.removeEventListener('statechange', conferir);
    };
    worker.addEventListener('statechange', conferir);
    try {
      worker.postMessage({ tipo: 'ATIVAR_NOVA_VERSAO' });
      conferir();
    } catch (erro) {
      console.warn('Não foi possível aplicar a atualização:', erro);
      oferecerRecuperacao(reg, 'Não foi possível aplicar a atualização. Tente novamente.');
    }
  }

  // Verificação independente do Service Worker. Nenhuma recarga automática.
  function autorizarRecarga() {
    if ((typeof busy !== 'undefined' && busy) || window.bigmaisConsultaOcupada6?.()) {
      window.alert('Há uma operação em andamento. Conclua antes de atualizar.');
      return false;
    }
    const consulta = document.getElementById('painel');
    if (
      formularioAlterado ||
      document.querySelector('dialog[open]') ||
      (consulta && document.getElementById('sim-acesso') && !consulta.hidden)
    ) {
      return window.confirm(
        'A atualização recarrega esta página. Salve as alterações pendentes. Em Minhas Entregas, pode ser necessário consultar novamente. Continuar?'
      );
    }
    return true;
  }
  function apresentarVersao(reg = registroPortal) {
    if (!versaoDisponivel || solicitouAtualizacao || recarregando) return false;
    if (versaoAdiada === versaoDisponivel && Date.now() < adiadoAte) return true;
    mostrarBanner(
      'Nova versão do portal disponível! (' + versaoDisponivel + ')',
      (botao) => {
        if (reg?.waiting) aplicarAtualizacao(reg, botao);
        else recarregar();
      },
      true,
      () => {
        versaoAdiada = versaoDisponivel;
        adiadoAte = Date.now() + 15 * 60 * 1000;
        const banner = document.getElementById('banner-atualizacao-portal');
        if (banner) banner.hidden = true;
      }
    );
    return true;
  }
  // Versões oficiais usam vMAJOR.MINOR.PATCH; revisões Supabase-r são anteriores à v6.0.0.
  function compararVersoes(remota, local) {
    const parse = (v) => {
      const oficial = /^v?(\d+)\.(\d+)\.(\d+)(?:-rc(\d+))?$/i.exec(v);
      if (oficial) return [...oficial.slice(1,4).map(Number), oficial[4] ? Number(oficial[4]) : Number.MAX_SAFE_INTEGER];
      const revisao = /^Supabase-r(\d+(?:\.\d+)*)$/i.exec(v);
      if (revisao) return [5, 1, ...revisao[1].split('.').map(Number)];
      return null;
    };
    if (remota === local) return 0;
    const a = parse(remota),
      b = parse(local);
    if (!a || !b) return null;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const dif = (a[i] || 0) - (b[i] || 0);
      if (dif) return Math.sign(dif);
    }
    return 0;
  }
  async function verificarVersao(forcar = false) {
    if (
      !versaoLocal ||
      verificandoVersao ||
      recarregando ||
      (forcar !== true && Date.now() - ultimaVerificacao < 15000)
    )
      return null;
    verificandoVersao = true;
    ultimaVerificacao = Date.now();
    const controle = new AbortController();
    const limite = setTimeout(() => controle.abort(), 8000);
    try {
      const url = new URL(urlVersao);
      url.searchParams.set('_', String(Date.now()));
      const r = await fetch(url.href, {
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        signal: controle.signal,
      });
      if (!r.ok) return null;
      const d = await r.json();
      if (!d || typeof d.versao !== 'string' || !/^[A-Za-z0-9 ._-]{1,80}$/.test(d.versao))
        return null;
      const comparacao = compararVersoes(d.versao, versaoLocal);
      if (comparacao === null) return null;
      if (comparacao <= 0) {
        versaoDisponivel = null;
        const banner = document.getElementById('banner-atualizacao-portal');
        if (banner && !solicitouAtualizacao) banner.hidden = true;
        return false;
      }
      versaoDisponivel = d.versao;
      if (forcar === true) {
        versaoAdiada = null;
        adiadoAte = 0;
      }
      apresentarVersao();
      return true;
    } catch (_) {
      return null; /* Sem conexão: preserve a página atual. */
    } finally {
      clearTimeout(limite);
      verificandoVersao = false;
    }
  }
  function iniciarVerificacaoVersao() {
    // Standalone calculator inside the portal inherits its parent's update controls.
    if (window.parent !== window) return;
    const cab = document.querySelector('.acoes-cabecalho') || document.querySelector('footer');
    if (cab && versaoLocal) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-cabecalho-secundario';
      b.textContent = 'Verificar versão';
      b.id = 'verificarVersao6';
      b.title = 'Verificar atualização do sistema (não dos dados)';
      const estado = document.createElement('span');
      estado.className = 'nota';
      estado.setAttribute('role', 'status');
      estado.id = 'estadoVersao6';
      cab.append(b, estado);
      b.addEventListener('click', async () => {
        b.disabled = true;
        estado.textContent = 'Verificando…';
        try {
          const r = await verificarVersao(true);
          estado.textContent =
            r === true
              ? 'Nova versão disponível.'
              : r === false
                ? 'Portal atualizado.'
                : 'Não foi possível verificar agora. Tente novamente.';
        } finally {
          b.disabled = false;
        }
      });
    }
    const marcar = (e) => {
      if (e.isTrusted && e.target?.matches?.('input,select,textarea')) formularioAlterado = true;
    };
    document.addEventListener('input', marcar, true);
    document.addEventListener('change', marcar, true);
    verificarVersao();
  }

  function oferecerAtualizacao(reg) {
    if (!reg.waiting || solicitouAtualizacao || recarregando || apresentarVersao(reg)) return;
    // Só o manifesto de versão determina se há código novo.
    verificarVersao(true);
  }

  function oferecerRecarga() {
    if (recarregando || apresentarVersao()) return;
    verificarVersao(true);
  }

  async function removerRegistroLegado(reg) {
    // Não retira o registro antigo antes de existir um worker principal ativo.
    if (!reg.active || reg.active.state !== 'activated') return;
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
    if (window.parent !== window) return;
    iniciarVerificacaoVersao();
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      const atual = navigator.serviceWorker.controller;
      const haviaControlador = !!controladorAnterior;
      controladorAnterior = atual;
      if (!atual || atual.scriptURL !== urlWorker) return;
      // Primeira instalação não precisa recarregar. Outras abas nunca são
      // recarregadas automaticamente, para evitar perder formulários abertos.
      if (solicitouAtualizacao) {
        if (atual === workerSolicitado) recarregar();
      } else if (haviaControlador) oferecerRecarga();
    });

    try {
      const reg = await navigator.serviceWorker.register(urlWorker, { updateViaCache: 'none' });
      registroPortal = reg;
      let migracaoEmCurso = null;
      const migrar = () => {
        if (!migracaoEmCurso)
          migracaoEmCurso = removerRegistroLegado(reg)
            .catch((erro) => {
              console.warn('Falha ao migrar o Service Worker antigo:', erro);
            })
            .finally(() => {
              migracaoEmCurso = null;
            });
        return migracaoEmCurso;
      };
      const observar = (worker) => {
        if (!worker) return;
        const conferir = () => {
          if (worker.state === 'installed') oferecerAtualizacao(reg);
          if (worker.state === 'activated') migrar();
        };
        worker.addEventListener('statechange', conferir);
        conferir();
      };
      reg.addEventListener('updatefound', () => observar(reg.installing));
      observar(reg.installing);
      observar(reg.active);
      oferecerAtualizacao(reg);
      await migrar();
    } catch (erro) {
      console.warn('Falha ao registrar o Service Worker do portal:', erro);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar, { once: true });
  } else {
    iniciar();
  }
})();

// Instalação dos dois aplicativos, sem recarregar nem interferir nos formulários.
(() => {
  if (typeof PORTAL_ENSAIO !== 'undefined' && PORTAL_ENSAIO) return;
  let pedido = null;
  let instalado = false;
  const modosApp = ['standalone', 'minimal-ui', 'fullscreen', 'window-controls-overlay'].map(
    (modo) => window.matchMedia('(display-mode: ' + modo + ')')
  );
  const modoApp = () =>
    instalado || navigator.standalone === true || modosApp.some((media) => media.matches);
  const elementos = () => [
    document.getElementById('pwa-instalar'),
    document.getElementById('pwa-ajuda'),
    document.getElementById('pwa-controles'),
  ];
  const atualizar = () => {
    const [botao, ajuda, controles] = elementos();
    if (!botao || !ajuda || !controles) return;
    controles.hidden = modoApp() || !pedido;
    botao.textContent = 'Instalar aplicativo';
    if (controles.hidden) ajuda.hidden = true;
  };
  window.addEventListener('beforeinstallprompt', (evento) => {
    if (!document.getElementById('pwa-instalar')) return;
    evento.preventDefault();
    pedido = evento;
    atualizar();
  });
  window.addEventListener('appinstalled', () => {
    instalado = true;
    pedido = null;
    atualizar();
  });
  const iniciar = () => {
    const [botao, ajuda] = elementos();
    if (!botao || !ajuda) return;
    atualizar();
    botao.addEventListener('click', async () => {
      if (modoApp()) return atualizar();
      if (!pedido) return atualizar();
      const evento = pedido;
      pedido = null;
      botao.disabled = true;
      try {
        await evento.prompt();
        const escolha = await evento.userChoice;
        if (escolha?.outcome === 'accepted') instalado = true;
      } catch (_) {
        ajuda.hidden = false;
      } finally {
        botao.disabled = false;
        atualizar();
      }
    });
    for (const media of modosApp) {
      if (media.addEventListener) media.addEventListener('change', atualizar);
      else if (media.addListener) media.addListener(atualizar);
    }
    window.addEventListener('pageshow', atualizar);
    document.addEventListener('visibilitychange', atualizar);
  };
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', iniciar, { once: true });
  else iniciar();
})();
