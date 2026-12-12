'use strict';

// Canal privado de notificações. O controlador conserva estado, autorização,
// execução de consultas e coordenação das atualizações.

function portalEncerrarEventos(e) {
  clearTimeout(e.heartbeat);
  clearTimeout(e.reconectar);
  clearTimeout(e.debounce);
  const ws = e.socket;
  e.socket = null;
  e.sessao = null;
  e.pronto = false;
  e.join = null;
  e.heartbeatRef = null;
  e.pendentes.clear();
  e.tentativas = 0;
  if (ws)
    try {
      ws.close(1000, 'sessao encerrada');
    } catch {}
}

function portalConectarEventos(e, obterToken, base, chave, encerrar, reconectar, sinalizar) {
  if (e.sessao !== obterToken()) {
    encerrar();
    e.sessao = obterToken();
  }
  const uid = portalLerUidEventos(obterToken());
  if (
    !uid ||
    !obterToken() ||
    !window.WebSocket ||
    e.socket ||
    e.reconectar ||
    navigator.onLine === false
  )
    return;
  const sessao = obterToken(),
    topico = 'realtime:bigmais-r7:' + uid;
  let ws;
  try {
    const url = new URL(base.replace(/^https:/, 'wss:') + '/realtime/v1/websocket');
    url.searchParams.set('apikey', chave);
    url.searchParams.set('vsn', '1.0.0');
    ws = new WebSocket(url.href);
  } catch {
    return;
  }
  e.socket = ws;
  e.pronto = false;
  const atual = () => e.socket === ws && obterToken() === sessao;
  const enviar = (topic, event, payload) => {
    if (!atual() || ws.readyState !== 1) return null;
    const ref = String(++e.ref);
    ws.send(JSON.stringify({ topic, event, payload, ref }));
    return ref;
  };
  const manterConexao = () => {
    clearTimeout(e.heartbeat);
    e.heartbeat = setTimeout(() => {
      if (!atual()) return;
      if (e.heartbeatRef !== null) {
        ws.close(4000, 'heartbeat sem resposta');
        return;
      }
      e.heartbeatRef = enviar('phoenix', 'heartbeat', {});
      manterConexao();
    }, 25000);
  };
  ws.onopen = () => {
    if (!atual()) return;
    e.join = enviar(topico, 'phx_join', {
      config: {
        broadcast: { ack: false, self: false },
        presence: { key: '' },
        postgres_changes: [],
        private: true,
      },
      access_token: sessao,
    });
    manterConexao();
  };
  ws.onmessage = (ev) => {
    if (!atual()) return;
    let d;
    try {
      d = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (d.event === 'phx_reply' && d.topic === 'phoenix' && d.ref === e.heartbeatRef) {
      e.heartbeatRef = null;
      return;
    }
    if (d.topic !== topico) return;
    if (d.event === 'phx_reply' && d.ref === e.join) {
      if (d.payload?.status === 'ok') {
        e.pronto = true;
        e.tentativas = 0;
      } else ws.close(4001, 'canal indisponivel');
      return;
    }
    if (d.event === 'phx_error' || d.event === 'phx_close') {
      ws.close(4002, 'canal encerrado');
      return;
    }
    if (e.pronto && d.event === 'broadcast' && d.payload?.event === 'dados_alterados')
      sinalizar(d.payload.payload?.modulo);
  };
  ws.onerror = () => {
    if (atual())
      try {
        ws.close();
      } catch {}
  };
  ws.onclose = () => {
    if (!atual()) return;
    clearTimeout(e.heartbeat);
    e.heartbeatRef = null;
    e.socket = null;
    e.pronto = false;
    e.join = null;
    // Reconexão do canal, não consulta de dados. Limita tentativas até ação do usuário ou reconexão da rede.
    if (++e.tentativas <= 3 && navigator.onLine !== false) {
      e.reconectar = setTimeout(
        () => {
          e.reconectar = null;
          reconectar();
        },
        Math.min(30000, 1000 * 2 ** e.tentativas)
      );
    }
  };
}

function portalBloqueioAtualizacao(m, auto, estado) {
  if (!m || estado.busy || estado.emCurso || document.body.hasAttribute('data-inicializando'))
    return 'Há uma operação em andamento.';
  if (
    document.querySelector('dialog[open]:not(.inline57)') ||
    document.querySelector('details[open]') ||
    (m === 'ent' && (estado.editor?.uncertain || estado.editor?.original))
  )
    return 'Conclua a edição ou feche a janela antes de atualizar.';
  if (auto && m === 'ent' && estado.editor?.rascunhoAtualizacao6)
    return 'Atualização automática adiada.';
  if (
    auto &&
    (document.visibilityState !== 'visible' ||
      navigator.onLine === false ||
      document.activeElement?.matches('input,select,textarea,[contenteditable=true]'))
  )
    return 'Atualização automática adiada.';
  if (
    (m === 'sol' && estado.filtrosSolicitacoes()) ||
    (m === 'ent' && estado.filtrosEntregas()) ||
    (m === 'min' &&
      estado.filtrosMin &&
      !portalFiltrosIguais(
        { p_inicio: estado.obter('minInicio').value, p_fim: estado.obter('minFim').value },
        estado.filtrosMin,
        ['p_inicio', 'p_fim']
      ))
  )
    return 'Há filtros pendentes. Clique em Buscar ou Consultar para aplicar.';
  return '';
}
