// Painel inicial: leitura apenas. Regras de produção e distribuição de tarefas ainda não definidas.
export function abrirPainelProducao({ autorizar, validarServidor, atual, onClose, host, atualizacaoCentral = false, invalidarConsulta = () => {}, navegacaoInicial = null, consultarPendencias = null }) {
  const el = (tag, text, cls) => {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
  const bot = (txt, fn, cls = 'sec') => {
    const b = el('button', txt, cls);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  };
  const fmtNum = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
  const money = (n) =>
    n == null ? '—' : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const data = (s) =>
    typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('/') : '—';
  const hora = (s) => (typeof s === 'string' ? s.slice(0, 5) : '—');
  const status = (s) =>
    ({
      'EM SEPARACAO': 'Em separação',
      'PAGAMENTO AUTORIZADO': 'Pagamento autorizado',
      ENTREGUE: 'Entregue',
      CANCELADO: 'Cancelado',
      'PRONTO PARA ENTREGA': 'Pronto para entrega',
      'EM FATURAMENTO': 'Em faturamento',
      'DISPONIVEL PARA RETIRADA': 'Disponível para retirada',
      'AGUARDANDO LIBERACAO': 'Aguardando liberação',
      'PAGAMENTO PENDENTE': 'Pagamento pendente',
    })[s] ||
    s ||
    '—';
  const dlg = el('div', undefined, 'producao-pagina-v615');
  dlg.id = 'painelProducaoV1';
  dlg.setAttribute('aria-labelledby', 'painelProducaoTituloV1');
  const titulo = el('h2', 'Painel de Produção');
  titulo.id = 'painelProducaoTituloV1';
  const aviso = el(
    'p',
    'Consulta de pedidos. A separação é administrada por departamento.',
    'nota'
  );
  const acoes = el('div', undefined, 'producao-acoes-v615');
  const importar = bot('Atualizar pedidos', () => carregar(0));
  if (!atualizacaoCentral) acoes.append(importar);
  const form = el('form', undefined, 'painel secao-original-dev producao-filtros-card-v615');
  const campos = el('div', undefined, 'producao-filtros-v615');
  const fs = {};

  function campo(key, label, kind, values = []) {
    const l = el('label', label);
    const f = el(kind === 'select' ? 'select' : 'input');
    if (kind !== 'select') {
      f.type = kind;
      f.maxLength = 120;
    } else options(f, values);
    l.append(f);
    campos.append(l);
    fs[key] = f;
    return f;
  }
  function options(f, values) {
    const atual = f.value;
    const opt = (k, v) => {
      const o = el('option', v);
      o.value = k;
      return o;
    };
    f.replaceChildren(opt('', 'Todos'), ...values.map(([k, v]) => opt(k, v)));
    if ([...f.options].some((o) => o.value === atual)) f.value = atual;
  }
  campo('loja', 'Loja', 'select');
  campo('status', 'Situação de origem', 'select');
  campo('modalidade', 'Modalidade', 'select', [
    ['ENTREGA', 'Entrega'],
    ['RETIRADA', 'Retirada'],
  ]);
  campo('turno', 'Turno', 'select');
  campo('inicio', 'Previsão inicial (opcional)', 'date');
  campo('fim', 'Previsão final (opcional)', 'date');
  function dataPrevisaoHoje(agora = new Date()) {
    const partes = Object.fromEntries(
      new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      })
        .formatToParts(agora)
        .map((p) => [p.type, p.value])
    );
    return partes.year + '-' + partes.month + '-' + partes.day;
  }
  // Inicia no dia operacional; limpar filtros também volta para Hoje. Outros períodos exigem escolha explícita.
  const hoje = dataPrevisaoHoje();
  fs.inicio.value = hoje;
  fs.fim.value = hoje;
  const busca = campo('busca', 'Número do pedido', 'search');
  busca.placeholder = 'Buscar pedido';
  const filtrosAcoes = el('div', undefined, 'campos2');
  const consultar = el('button', 'Consultar');
  consultar.type = 'submit';
  const limpar = bot('Limpar filtros', () => {
    form.reset();
    const hojeAtual = dataPrevisaoHoje();
    fs.inicio.value = hojeAtual;
    fs.fim.value = hojeAtual;
    carregar(0);
  });
  filtrosAcoes.append(consultar, limpar);
  form.append(campos, filtrosAcoes);
  const info = el('p');
  info.setAttribute('role', 'status');
  info.setAttribute('aria-live', 'polite');
  const lista = el('section', undefined, 'painel secao-original-dev producao-bloco-v615');
  const detalhe = el('dialog', undefined, 'producao-detalhe-dialog');
  detalhe.setAttribute('aria-labelledby', 'producaoDetalheTitulo');
  const detalheCorpo = el('div', undefined, 'producao-detalhe-corpo');
  detalhe.append(detalheCorpo);
  dlg.append(titulo, aviso, acoes, form, info, lista, detalhe);
  host.replaceChildren(dlg);
  let encerrado = false,
    geracao = 0,
    ctrl = null,
    ocupado = false;
  detalhe.addEventListener('close', () => {
    detalheCorpo.replaceChildren();
    if (!encerrado && atual()) info.textContent = 'Consulta concluída.';
  });
  function encerrar() {
    if (encerrado) return;
    encerrado = true;
    geracao++;
    ctrl?.abort();
    lista.replaceChildren();
    if (detalhe.open) detalhe.close();
    detalheCorpo.replaceChildren();
    dlg.remove();
    onClose?.();
  }
  const vivo = (g) => !encerrado && atual() && g === geracao;
  function travar(v) {
    ocupado = v;
    for (const f of Object.values(fs)) f.disabled = v;
    consultar.disabled = v;
    limpar.disabled = v;
    importar.disabled = v;
    for (const b of lista.querySelectorAll('button')) b.disabled = v;
  }
  async function executar(body, g) {
    const c = new AbortController();
    ctrl = c;
    const timer = setTimeout(() => c.abort(), 30000);
    try {
      const r = await validarServidor(body, c.signal);
      if (!vivo(g)) return null;
      if (r?.ok !== true || r.homologacao !== true) throw Error('Consulta não confirmada.');
      return r;
    } finally {
      clearTimeout(timer);
      if (ctrl === c) ctrl = null;
    }
  }
  function table(headers, rows) {
    const wrap = el('div', undefined, 'table-scroll');
    wrap.style.overflowX = 'auto';
    const t = el('table'),
      head = el('thead'),
      hr = el('tr'),
      b = el('tbody');
    for (const h of headers) {
      const th = el('th', h);
      th.scope = 'col';
      hr.append(th);
    }
    head.append(hr);
    for (const row of rows) {
      const tr = el('tr');
      for (const cell of row) {
        const td = el('td');
        if (typeof cell === 'object' && cell !== null) td.append(cell);
        else td.textContent = cell ?? '—';
        tr.append(td);
      }
      b.append(tr);
    }
    t.append(head, b);
    wrap.append(t);
    return wrap;
  }
  function indicadores(s) {
    const grid = el('div', undefined, 'indicadores kpis-dev');
    for (const [nome, n] of [
      ['Pedidos', s.pedidos],
      ['Linhas de produtos', s.itens],
      ['Elegíveis à separação', s.elegiveis],
      ['Entregas', s.entregas],
      ['Retiradas', s.retiradas],
    ]) {
      const b = el('div', undefined, 'painel');
      b.append(el('span', nome), el('strong', fmtNum(n)));
      grid.append(b);
    }
    return grid;
  }
  let filtrosAplicados = {};
  function render(r) {
    const s = r.resumo;
    if (
      r.modo !== 'PAINEL' ||
      !Array.isArray(r.pedidos) ||
      !s ||
      !Number.isSafeInteger(s.pedidos) ||
      !Number.isSafeInteger(r.offset) ||
      r.limite !== 50
    )
      throw Error('Resumo inválido.');
    options(
      fs.status,
      (r.opcoes?.status || []).map((x) => [x, status(x)])
    );
    options(
      fs.turno,
      (r.opcoes?.turnos || []).map((x) => [x, x])
    );
    const rows = r.pedidos.map((p) => [
      p.pedido_id,
      p.loja,
      status(p.status_origem),
      p.modalidade === 'ENTREGA' ? 'Entrega' : 'Retirada',
      data(p.data_prevista),
      p.turno || '—',
      fmtNum(p.itens),
      bot('Ver produtos', () => ver(p.id)),
    ]);
    const pg = el('div', undefined, 'campos2');
    const ant = bot('Anterior', () => carregar(Math.max(0, r.offset - r.limite), filtrosAplicados)),
      prox = bot('Próxima', () => carregar(r.offset + r.limite, filtrosAplicados));
    ant.disabled = r.offset === 0;
    prox.disabled = r.offset + r.limite >= s.pedidos;
    pg.append(ant, prox);
    lista.replaceChildren(
      indicadores(s),
      el('h3', 'Pedidos'),
      rows.length
        ? table(
            [
              'Pedido',
              'Loja',
              'Situação de origem',
              'Modalidade',
              'Previsão',
              'Turno',
              'Itens',
              '',
            ],
            rows
          )
        : el('p', 'Nenhum pedido encontrado.'),
      el(
        'p',
        s.pedidos
          ? 'Exibindo ' + (r.offset + 1) + ' a ' + (r.offset + rows.length) + ' de ' + s.pedidos
          : '0 pedidos',
        'nota'
      ),
      pg
    );
    // Reaplicar limites de paginação após destravar.
    lista.dataset.anterior = String(r.offset > 0);
    lista.dataset.proxima = String(r.offset + r.limite < s.pedidos);
    ant.dataset.pagina = 'anterior';
    prox.dataset.pagina = 'proxima';
  }
  function liberar() {
    travar(false);
    for (const b of lista.querySelectorAll('[data-pagina]'))
      b.disabled = lista.dataset[b.dataset.pagina] !== 'true';
  }
  async function carregar(offset = 0, fixos = null) {
    if (ocupado || encerrado || !atual()) return;
    const g = ++geracao;
    if (detalhe.open) detalhe.close();
    detalheCorpo.replaceChildren();
    lista.replaceChildren();
    travar(true);
    info.classList.remove('erro');
    info.textContent = 'Consultando pedidos…';
    try {
      const ctx = await autorizar();
      if (!vivo(g)) return;
      options(
        fs.loja,
        ctx.lojas.map((l) => [l.id, l.rotulo])
      );
      const f = {
        ...(fixos || Object.fromEntries(Object.entries(fs).map(([k, v]) => [k, v.value.trim()]))),
        offset: String(offset),
      };
      const retomar = navegacaoInicial;
      if (retomar) {
        navegacaoInicial = null;
        for (const k of ['inicio','fim']) if (retomar[k] === '' || /^\d{4}-\d{2}-\d{2}$/.test(retomar[k] || ''))
          f[k] = fs[k].value = retomar[k];
        for (const k of ['loja','modalidade']) if ([...fs[k].options].some(o=>o.value===retomar[k]))
          f[k] = fs[k].value = retomar[k];
        for (const k of ['status','turno']) if (typeof retomar[k] === 'string') f[k]=retomar[k];
      }
      if (f.inicio && f.fim && f.inicio > f.fim) throw Error('Confira o período previsto.');
      const r = await executar({ op: 'painel', filtros: f }, g);
      if (!r) return;
      filtrosAplicados = f;
      render(r);
      if (retomar) for (const k of ['status','turno'])
        if ([...fs[k].options].some(o=>o.value===f[k])) fs[k].value=f[k];
      info.textContent = 'Consulta concluída.';
    } catch (e) {
      if (vivo(g)) {
        invalidarConsulta();
        info.textContent = e instanceof Error ? e.message : 'Consulta indisponível.';
        info.classList.add('erro');
      }
    } finally {
      if (vivo(g)) liberar();
    }
  }
  async function ver(id) {
    if (ocupado || encerrado || !atual()) return;
    const g = ++geracao;
    travar(true);
    info.classList.remove('erro');
    info.textContent = 'Consultando produtos…';
    if (detalhe.open) detalhe.close();
    detalheCorpo.replaceChildren();
    try {
      const r = await executar({ op: 'detalhe', pedido_pk: id }, g);
      if (!r) return;
      const p = r.pedido;
      if (r.modo !== 'DETALHE' || p?.id !== id || !Array.isArray(r.itens))
        throw Error('Detalhe inválido.');
      const cab = el('h3', 'Pedido ' + p.pedido_id);
      cab.id = 'producaoDetalheTitulo';
      const topo = el('div', undefined, 'producao-detalhe-topo');
      const voltar = bot('Fechar', () => detalhe.close());
      voltar.setAttribute('aria-label', 'Fechar detalhes do pedido');
      topo.append(cab, voltar);
      const linhas = r.itens.map((i) => [
        i.sku,
        i.descricao,
        i.departamento || '—',
        i.unidade,
        i.qtd_original == null ? '—' : fmtNum(i.qtd_original),
        i.qtd_origem == null ? '—' : fmtNum(i.qtd_origem),
        money(i.preco_venda),
        [
          i.item_cortado ? 'Cortado' : '',
          i.item_ajustado ? 'Ajustado' : '',
          i.item_incluido ? 'Incluído' : '',
        ]
          .filter(Boolean)
          .join(' / ') || '—',
        [i.observacao, i.motivo_corte, i.motivo_ajuste].filter(Boolean).join(' · ') || '—',
      ]);
      detalheCorpo.append(
        topo,
        el('p', p.loja + ' · ' + status(p.status_origem) + ' · ' + p.modalidade),
        el(
          'p',
          'Previsão: ' +
            data(p.data_prevista) +
            ' · ' +
            hora(p.hora_prevista_inicio) +
            '–' +
            hora(p.hora_prevista_fim) +
            ' · Turno: ' +
            (p.turno || '—') +
            ' · Rota: ' +
            (p.rota || '—')
        ),
        table(
          [
            'SKU',
            'Produto',
            'Departamento',
            'UN',
            'Qtd. original',
            'Qtd. atual',
            'Preço unitário',
            'Alterações',
            'Observações',
          ],
          linhas
        )
      );
      if (typeof consultarPendencias === 'function') {
        const pendenciasHost = el('div');
        const abrir = bot('Gerenciar pendências', async () => {
          if (!vivo(g) || !detalhe.open) return;
          abrir.disabled = true;
          try {
            const m = await import('./pendencias/staff.mjs?v=20270101-preferencia');
            if (!vivo(g) || !detalhe.open) return;
            m.abrirPendencias({
              host: pendenciasHost,
              pedidoPk: id,
              rpc: consultarPendencias,
              atual: () => vivo(g) && detalhe.open,
            });
            pendenciasHost.scrollIntoView({ block: 'start' });
          } catch {
            if (vivo(g) && detalhe.open) info.textContent = 'Não foi possível abrir as pendências.';
          } finally {
            abrir.disabled = false;
          }
        });
        topo.insertBefore(abrir, voltar);
        detalheCorpo.append(pendenciasHost);
      }
      detalhe.showModal();
      voltar.focus();
      info.textContent = 'Produtos consultados.';
    } catch (e) {
      if (vivo(g)) {
        invalidarConsulta();
        info.textContent = e instanceof Error ? e.message : 'Detalhe indisponível.';
        info.classList.add('erro');
      }
    } finally {
      if (vivo(g)) liberar();
    }
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    carregar(0);
  });
  encerrar.podeNavegar = () => !ocupado;
  encerrar.atualizarDados = () => carregar(0);
  encerrar.estadoNavegacao = () => ({aba:'painel',...Object.fromEntries(['loja','status','modalidade','turno','inicio','fim'].map(k=>[k,fs[k].value]))});
  carregar();
  return encerrar;
}
