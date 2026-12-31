import {
  prepararImportacao,
  validarLimitesImportacao,
} from './importador-csv.mjs?v=v740-rc1-20261229';

// Guarda apenas os dois arquivos imutáveis selecionados, em memória desta abertura.
// A normalização e a autorização são refeitas a cada validação, mesmo no reaproveitamento.
export function criarLeitorArquivosImportacao(lerArquivo) {
  let selecao = null;
  function limpar() {
    selecao = null;
  }
  async function obter(completo, rotas) {
    if (selecao && selecao.completo === completo && selecao.rotas === rotas)
      return selecao.leitura;
    const atual = { completo, rotas, leitura: null };
    atual.leitura = Promise.all([
      Promise.resolve().then(() => lerArquivo(completo)),
      Promise.resolve().then(() => lerArquivo(rotas)),
    ]).catch(erro => {
      if (selecao === atual) limpar();
      throw erro;
    });
    selecao = atual;
    return atual.leitura;
  }
  return { obter, limpar };
}

// Conferência local sem envio; validação e gravação dependem da autorização do servidor.
export function abrirPreviaProducao({
  autorizar,
  validarServidor,
  atual,
  onClose,
  host,
  delegado = false,
  pilotoReal = false,
  aoConcluir,
  notificarConsulta = () => {},
}) {
  const el = (tag, txt, cls) => {
    const e = document.createElement(tag);
    if (txt !== undefined) e.textContent = txt;
    if (cls) e.className = cls;
    return e;
  };
  const dlg = el('div', undefined, 'producao-pagina-v615');
  dlg.id = 'previaProducaoV1';
  dlg.setAttribute('aria-labelledby', 'previaProducaoTituloV1');
  const titulo = el('h2', 'Atualizar base de pedidos');
  titulo.id = 'previaProducaoTituloV1';
  const intro = el('p', 'Selecione os relatórios Completo e Rotas da mesma extração.', 'nota');
  const aviso = el(
    'p',
    'Use somente os dois relatórios da mesma extração. A conferência local não envia arquivos. A validação no servidor requer sessão autenticada. Não compartilhe CSVs ou dados de clientes fora dos canais autorizados.',
    'notice'
  );
  if (delegado)
    aviso.textContent +=
      ' A atualização considera somente as lojas autorizadas. O histórico exibe apenas lotes integralmente autorizados.';
  const form = el('form');
  const campos = el('div', undefined, 'producao-importar-campos');
  const labelFile = (rotulo) => {
    const l = el('label', rotulo);
    const f = el('input');
    f.type = 'file';
    f.accept = '.csv,text/csv';
    f.required = true;
    l.append(f);
    campos.append(l);
    return f;
  };
  const completo = labelFile('Completo (CSV) *'),
    rotas = labelFile('Rotas (CSV) *');
  const footer = el('div', undefined, 'producao-importar-acoes');
  const analisar = el('button', 'Conferir arquivos localmente');
  analisar.type = 'submit';
  const analisarServidor = el(
    'button',
    'Validar no servidor',
    'sec'
  );
  analisarServidor.type = 'submit';
  const fechar = el('button', 'Limpar arquivos', 'sec');
  fechar.type = 'button';
  footer.append(analisar, analisarServidor, fechar);
  const estado = el('p');
  estado.setAttribute('role', 'status');
  estado.setAttribute('aria-live', 'polite');
  const resultado = el('section', undefined, 'painel secao-original-dev producao-bloco-v615');
  resultado.hidden = true;
  resultado.setAttribute('aria-label', 'Resumo da importação');
  const historico = el('section', undefined, 'painel secao-original-dev producao-bloco-v615');
  historico.setAttribute('aria-label', 'Histórico de importações');
  const atualizar = el('button', 'Consultar histórico', 'sec');
  atualizar.type = 'button';
  const lotes = el('div');
  historico.append(
    el('h3', 'Histórico de importações'),
    atualizar,
    lotes
  );
  form.className = 'painel secao-original-dev producao-importar-form';
  form.append(campos, footer);
  dlg.append(titulo, intro, aviso, form, estado, resultado, historico);
  host.replaceChildren(dlg);
  let geracao = 0,
    encerrado = false,
    ocupado = false,
    controller = null,
    pendente = null,
    confirmando = false;
  const leitorArquivos = criarLeitorArquivosImportacao(ler);
  const limpar = () => {
    pendente = null;
    geracao++;
    if (controller) controller.abort();
    controller = null;
    resultado.replaceChildren();
    resultado.hidden = true;
    estado.textContent = '';
    estado.classList.remove('erro');
  };
  const encerrar = () => {
    if (encerrado) return;
    encerrado = true;
    limpar();
    leitorArquivos.limpar();
    form.reset();
    dlg.remove();
    onClose?.();
  };
  const vivo = (g) => !encerrado && g === geracao && atual();
  const contextoValido = (c) =>
    c?.modo === 'PREVIA' &&
    c.gravacao_liberada === false &&
    (c.piloto_real === true) === pilotoReal &&
    typeof c.revisao === 'string' &&
    /^\d+$/.test(c.revisao) &&
    Array.isArray(c.lojas) &&
    c.lojas.every(
      (l) =>
        typeof l?.id === 'string' && typeof l.numero === 'string' && typeof l.rotulo === 'string'
    );
  function travar(v) {
    ocupado = v;
    analisar.disabled = v;
    analisarServidor.disabled = v;
    completo.disabled = v;
    rotas.disabled = v;
    atualizar.disabled = v;
    fechar.disabled = v;
  }
  const dataHora = (s) => {
    const d = new Date(s);
    return Number.isFinite(d.getTime())
      ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
      : '—';
  };
  function linhaLote(r) {
    return el(
      'p',
      'Lote ' +
        r.id +
        ' · ' +
        dataHora(r.concluido_em) +
        ' · ' +
        r.responsavel +
        ' · ' +
        r.pedidos +
        ' pedidos / ' +
        r.itens +
        ' itens · ' +
        r.novos +
        ' novos, ' +
        r.alterados +
        ' atualizados, ' +
        r.inalterados +
        ' inalterados',
      'nota'
    );
  }
  async function consultarHistorico() {
    if (ocupado || encerrado || !atual()) return;
    const g = geracao;
    travar(true);
    lotes.textContent = 'Consultando…';
    const ctrl = new AbortController();
    controller = ctrl;
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
      const r = await validarServidor({ op: 'historico' }, ctrl.signal);
      if (!vivo(g)) return;
      if (r.modo !== 'HISTORICO' || !Array.isArray(r.lotes)) throw Error('Histórico inválido.');
      notificarConsulta();
      lotes.replaceChildren(
        ...(r.lotes.length
          ? r.lotes.map(linhaLote)
          : [
              el(
                'p',
                'Nenhum lote gravado.',
                'nota'
              ),
            ])
      );
    } catch (e) {
      if (vivo(g)) lotes.textContent = 'Não foi possível consultar o histórico.';
    } finally {
      clearTimeout(timer);
      if (controller === ctrl) controller = null;
      if (vivo(g)) travar(false);
    }
  }
  atualizar.addEventListener('click', consultarHistorico);
  async function ler(f) {
    if (!f || !f.name.toLowerCase().endsWith('.csv') || f.size < 1 || f.size > 10 * 1024 * 1024)
      throw Error('Selecione um CSV válido de até 10 MiB.');
    const b = await f.arrayBuffer();
    let texto;
    try {
      texto = new TextDecoder('utf-8', { fatal: true }).decode(b);
    } catch {
      throw Error('O CSV deve estar em UTF-8. Exporte novamente o relatório.');
    }
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (x) =>
      x.toString(16).padStart(2, '0')
    ).join('');
    return { texto, hash, bytes: new Uint8Array(b) };
  }
  function base64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 32768)
      s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(s);
  }
  function render(r, c, h1, h2, remoto) {
    const s = r.resumo;
    const h = el(
      'h3',
      remoto ? 'Prévia validada no servidor' : 'Prévia local — sem envio de arquivos'
    );
    const indicadores = el('div', undefined, 'indicadores kpis-dev');
    const kpi = (nome, v) => {
      const b = el('div', undefined, 'painel');
      b.append(el('span', nome), el('strong', Number(v).toLocaleString('pt-BR')));
      indicadores.append(b);
    };
    kpi('Pedidos', s.pedidos);
    kpi('Linhas de produtos', s.itens);
    kpi('Pedidos elegíveis à separação', s.elegiveisProducao);
    if (s.ignorados) kpi('Pedidos ignorados por loja',s.ignorados);
    kpi('Linhas em pedidos elegíveis', s.itensElegiveis);
    if (s.ajustesUnRegularizados > 0)
      kpi('Itens UN regularizados pelo ajuste do CRM', s.ajustesUnRegularizados);
    const tabela = el('table'),
      thead = el('thead'),
      tr = el('tr'),
      tb = el('tbody');
    for (const t of ['Loja', 'Pedidos']) tr.append(el('th', t));
    thead.append(tr);
    tabela.append(thead, tb);
    for (const l of c.lojas) {
      if (!Object.hasOwn(s.porLoja, l.numero)) continue;
      const row = el('tr');
      row.append(el('td', l.rotulo), el('td', String(s.porLoja[l.numero])));
      tb.append(row);
    }
    const lista = el('ul');
    for (const [status, n] of Object.entries(s.porStatus))
      lista.append(el('li', status + ' — ' + n));
    const tipos = el('p', s.entregas + ' entregas · ' + s.retiradas + ' retiradas', 'nota');
    const hash = el(
      'p',
      'Identificação dos arquivos: ' +
        h1.slice(0, 12) +
        ' / ' +
        h2.slice(0, 12) +
        ' · Revisão ' +
        c.revisao,
      'nota'
    );
    const nota = el(
      'p',
      !remoto
        ? 'Conferência de estrutura e escopo local. Nenhum arquivo enviado, nenhum pedido gravado. Não é uma autorização de importação.'
        : remoto.gravacao_liberada === true
          ? 'Prévia aprovada. Confirme a gravação dos pedidos.'
          : 'Prévia aprovada, mas este lote não está autorizado para gravação.',
      'notice'
    );
    resultado.replaceChildren(
      h,
      indicadores,
      tipos,
      tabela,
      el('h3', 'Situação dos pedidos'),
      lista,
      hash,
      nota
    );
    resultado.hidden = false;
    if (remoto?.gravacao_liberada === true) {
      const confirmar = el(
        'button',
        'Confirmar importação'
      );
      confirmar.type = 'button';
      confirmar.addEventListener('click', confirmarLote);
      resultado.append(confirmar);
    }
  }
  async function confirmarLote() {
    if (ocupado || encerrado || !atual() || !pendente) return;
    const p = pendente,
      g = geracao;
    if (Math.floor(Date.now() / 1000) >= p.expira_em) {
      pendente = null;
      estado.textContent = 'Prévia vencida. Valide novamente.';
      return;
    }
    if (
      !window.confirm(
        'Confirmar a gravação deste lote de pedidos? Confira os relatórios e as lojas antes de continuar.'
      )
    )
      return;
    confirmando = true;
    travar(true);
    const botoes = resultado.querySelectorAll('button');
    botoes.forEach((b) => (b.disabled = true));
    estado.classList.remove('erro');
    estado.textContent = 'Confirmando importação…';
    const ctrl = new AbortController();
    controller = ctrl;
    const timer = setTimeout(() => ctrl.abort(), 90000);
    try {
      const r = await validarServidor(
        {
          op: 'confirmar',
          completo: p.completo,
          rotas: p.rotas,
          revisao: p.revisao,
          prova: p.prova,
          confirmacao: 'EXP',
        },
        ctrl.signal
      );
      if (!vivo(g)) return;
      const d = r.resultado;
      if (
        r.modo !== 'CONCLUIDA' ||
        d?.homologacao !== true ||
        (d.piloto_real === true) !== pilotoReal ||
        typeof d.importacao_id !== 'string' ||
        typeof d.reenvio !== 'boolean' ||
        ![d.novos, d.alterados, d.inalterados, d.pedidos, d.itens].every(
          (n) => Number.isSafeInteger(n) && n >= 0
        ) ||
        d.novos + d.alterados + d.inalterados !== d.pedidos
      )
        throw Error('Resultado da gravação não confirmado.');
      pendente = null;
      leitorArquivos.limpar();
      estado.textContent = d.reenvio
        ? 'Reenvio reconhecido. Nenhum pedido duplicado.'
        : 'Importação concluída.';
      resultado.append(
        el('h3', d.reenvio ? 'Resultado do lote original' : 'Resultado da importação'),
        linhaLote({ ...d, id: d.importacao_id })
      );
      botoes.forEach((b) => b.remove());
      lotes.textContent = 'Clique em Consultar histórico para atualizar.';
      aoConcluir?.();
    } catch (e) {
      if (vivo(g)) {
        estado.textContent =
          'Gravação não confirmada. Valide e reenvie os mesmos arquivos; consulte o histórico antes de trocar de lote.';
        estado.classList.add('erro');
        pendente = null;
        botoes.forEach((b) => b.remove());
      }
    } finally {
      clearTimeout(timer);
      if (controller === ctrl) controller = null;
      confirmando = false;
      if (vivo(g)) travar(false);
    }
  }

  const trocarArquivos = () => {
    leitorArquivos.limpar();
    limpar();
  };
  completo.addEventListener('change', trocarArquivos);
  rotas.addEventListener('change', trocarArquivos);
  fechar.addEventListener('click', () => {
    if (ocupado) return;
    form.reset();
    trocarArquivos();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (ocupado || encerrado) return;
    const modoServidor = e.submitter === analisarServidor;
    limpar();
    const g = geracao;
    travar(true);
    estado.textContent = 'Verificando acesso e arquivos…';
    try {
      const ctx = await autorizar();
      if (!vivo(g)) return;
      if (!contextoValido(ctx)) throw Error('Acesso à prévia não confirmado.');
      if ((completo.files[0]?.size || 0) + (rotas.files[0]?.size || 0) > 10 * 1024 * 1024)
        throw Error('Os dois arquivos juntos devem ter até 10 MiB.');
      const [a, b] = await leitorArquivos.obter(completo.files[0], rotas.files[0]);
      if (!vivo(g)) return;
      if (a.hash === b.hash) throw Error('Selecione dois relatórios diferentes.');
      const dados = validarLimitesImportacao(
        prepararImportacao(
          a.texto,
          b.texto,
          modoServidor && !delegado && !pilotoReal ? undefined : ctx.lojas,
          false, undefined, pilotoReal, ctx.status_elegiveis
        )
      );
      const permitido = new Set(ctx.lojas.map((l) => l.id));
      if (dados.pedidos.some((p) => !permitido.has(p.pedido.loja_id)))
        throw Error('Há pedidos de lojas não autorizadas.');
      const final = await autorizar();
      if (!vivo(g)) return;
      if (
        !contextoValido(final) ||
        final.revisao !== ctx.revisao ||
        JSON.stringify(final.lojas) !== JSON.stringify(ctx.lojas) || JSON.stringify(final.status_elegiveis)!==JSON.stringify(ctx.status_elegiveis)
      )
        throw Error('O contexto mudou. Valide os arquivos novamente.');
      if (!modoServidor) {
        render(dados, final, a.hash, b.hash, null);
        estado.textContent = 'Conferência local concluída. Nenhum CSV enviado ou pedido gravado.';
        return;
      }
      estado.textContent = 'Validando os arquivos no servidor…';
      // Codificar uma vez; a confirmação usa exatamente os mesmos bytes da prévia.
      const arquivosCodificados = { completo: base64(a.bytes), rotas: base64(b.bytes) };
      controller = new AbortController();
      const timeout = setTimeout(() => controller?.abort(), 60000);
      let remoto;
      try {
        remoto = await validarServidor(
          { op: 'previa', ...arquivosCodificados },
          controller.signal
        );
      } finally {
        clearTimeout(timeout);
        controller = null;
      }
      if (!vivo(g)) return;
      if (
        remoto?.ok !== true ||
        remoto.modo !== 'PREVIA_SERVIDOR' ||
        typeof remoto.gravacao_liberada !== 'boolean' ||
        (remoto.piloto_real === true) !== pilotoReal ||
        remoto.revisao !== final.revisao ||
        remoto.hash_completo !== a.hash ||
        remoto.hash_rotas !== b.hash ||
        JSON.stringify(remoto.resumo) !== JSON.stringify(dados.resumo)
      )
        throw Error('A prévia do servidor divergiu. Nenhum pedido foi gravado; valide novamente.');
      if (remoto.gravacao_liberada === true) {
        if (
          remoto.homologacao !== true ||
          typeof remoto.prova !== 'string' ||
          !Number.isSafeInteger(remoto.expira_em)
        )
          throw Error('Autorização de importação inválida.');
        pendente = {
          ...arquivosCodificados,
          revisao: remoto.revisao,
          prova: remoto.prova,
          expira_em: remoto.expira_em,
        };
      }
      render(dados, final, a.hash, b.hash, remoto);
      estado.textContent = 'Validação local e no servidor concluída. Nenhum dado gravado.';
    } catch (err) {
      if (vivo(g)) {
        estado.textContent =
          err instanceof Error ? err.message : 'Não foi possível validar os arquivos.';
        estado.classList.add('erro');
      }
    } finally {
      if (vivo(g)) travar(false);
      else if (!encerrado) encerrar();
    }
  });
  encerrar.podeNavegar = () => !ocupado;
  encerrar.atualizarDados = () => consultarHistorico();
  return encerrar;
}
