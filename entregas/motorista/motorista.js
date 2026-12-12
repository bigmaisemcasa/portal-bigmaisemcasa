(() => {
  'use strict';
  const $ = (id) => document.getElementById(id),
    base = 'https://vhjmucuhtgljqskxuhim.supabase.co',
    key = 'sb_publishable_VrgM4wlYYBrB48E6fAnHjw_8Qlgmc6d',
    money = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
    fmt = (v) => v.split('-').reverse().join('/');
  const CHAVE_SESSAO = 'bigmais:minhas-entregas:dev:session:v1';
  let expira = 0,
    sessao = '',
    busy = false,
    epoch = 0,
    timer,
    filters = null,
    cursors = [null],
    next = null,
    nomesProntos = false,
    ultimaAtualizacao6 = 0;
  const msg = (t) => ($('mensagem').textContent = t);
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  $('sim-inicio').value = today.slice(0, 8) + '01';
  $('sim-fim').value = today;
  $('versao').textContent =
    'Portal Bigmais em Casa • ' + document.querySelector('meta[name="portal-versao"]').content;
  function controls() {
    for (const el of document.querySelectorAll('form input,form button,form select'))
      el.disabled = busy;
    $('sim-consultar').disabled = busy || !nomesProntos;
    $('sim-nome').disabled = busy || !nomesProntos;
    $('anterior').disabled = busy || cursors.length <= 1;
    $('proxima').disabled = busy || !next;
    $('sair').disabled = busy;
    $('sim-recarregar').disabled = busy;
    $('atualizarMotorista6').disabled = busy || !sessao;
  }
  window.bigmaisConsultaOcupada6 = () => busy;
  async function call(name, body) {
    const r = await fetch(base + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json', 'Content-Profile': 'public' },
      body: JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok)
      throw Object.assign(Error('Consulta indisponível. Confira os dados ou tente novamente.'), {
        status: r.status,
      });
    return r.json();
  }
  async function nomes() {
    if (busy) return;
    busy = true;
    nomesProntos = false;
    controls();
    try {
      const n = await call('bigmais_exp_nomes_entregadores_dev812', {});
      if (
        !Array.isArray(n) ||
        !n.every((v) => v && typeof v.id === 'string' && typeof v.nome === 'string')
      )
        throw Error('Lista indisponível.');
      $('sim-nome').replaceChildren(
        new Option('Selecione seu nome', ''),
        ...n
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }))
          .map((v) => new Option(v.nome, v.id))
      );
      nomesProntos = true;
      $('sim-recarregar').hidden = true;
      msg('');
    } catch (e) {
      $('sim-nome').replaceChildren(new Option('Lista indisponível', ''));
      $('sim-recarregar').hidden = false;
      msg(e.message);
    } finally {
      busy = false;
      controls();
    }
  }
  function range(a, b) {
    const start = $(a).value,
      end = $(b).value;
    if (
      !start ||
      !end ||
      start < '2000-01-01' ||
      end > '2100-12-31' ||
      end < start ||
      Date.parse(end) - Date.parse(start) > 365 * 86400000
    )
      throw Error('Confira o período (até 366 dias).');
    return { p_inicio: start, p_fim: end, p_limite: 10 };
  }
  const element = (tag, t, cls) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (t != null) e.textContent = t;
    return e;
  };
  function render(d, f, cs) {
    if (
      !d?.entregador ||
      !Array.isArray(d.registros) ||
      !Number.isSafeInteger(d.totalLancamentos) ||
      !Number.isSafeInteger(d.totalEntregas) ||
      !Number.isFinite(Number(d.totalComissao)) ||
      d.registros.length > 10
    )
      throw Error('Resposta inválida.');
    $('nome').textContent = d.entregador.nome;
    $('resumo').replaceChildren();
    for (const [label, val] of [
      ['Entregas no período', d.totalEntregas],
      ['Comissão do período', money(d.totalComissao)],
      ['Lançamentos', d.totalLancamentos],
    ]) {
      const box = element('div');
      box.append(element('small', label), element('strong', val));
      $('resumo').append(box);
    }
    $('lista').replaceChildren();
    for (const r of d.registros) {
      const item = element('li', null, 'item-entrega'),
        i = element('div', null, 'item-entrega-info'),
        v = element('div', null, 'item-entrega-valores');
      i.append(
        element('strong', fmt(r.data)),
        element(
          'small',
          r.loja + ' • ' + r.funcao + (r.competencia_fechada ? ' • Competência fechada' : '')
        )
      );
      v.append(
        element('span', r.quantidade + ' entregas', 'qtd-badge'),
        element('strong', money(r.valor_comissao), 'valor-com')
      );
      item.append(i, v);
      $('lista').append(item);
    }
    if (!d.registros.length)
      $('lista').append(element('li', 'Nenhum lançamento encontrado.', 'vazio-msg'));
    filters = f;
    cursors = cs;
    if (sessao && expira > Date.now()) try {
      sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify({sessao, expira, filters: f}));
    } catch {}
    next = d.proximoCursor || null;
    $('resultado-inicio').value = f.p_inicio;
    $('resultado-fim').value = f.p_fim;
    $('pagina').textContent =
      'Página ' + cs.length + ' de ' + Math.max(1, Math.ceil(d.totalLancamentos / 10));
    $('sim-acesso').hidden = true;
    $('painel').hidden = false;
    ultimaAtualizacao6 = Date.now();
    $('statusMotorista6').textContent =
      'Última atualização: ' + new Date().toLocaleTimeString('pt-BR');
    msg('');
  }
  async function page(f, cs) {
    const active = sessao,
      e = epoch,
      c = cs.at(-1);
    const d = await call('bigmais_exp_minhas_entregas_dev812', {
      ...f,
      p_nome: null,
      p_chapa: null,
      p_sessao: active,
      p_cursor_data: c?.data ?? null,
      p_cursor_id: c?.id ?? null,
    });
    if (epoch !== e || sessao !== active) return;
    if (!d) {
      reset('Consulta expirada. Selecione seu nome e informe a chapa novamente.');
      return;
    }
    render(d, f, cs);
  }
  function reset(message = '') {
    try { sessionStorage.removeItem(CHAVE_SESSAO); } catch {}
    expira = 0;
    ultimaAtualizacao6 = 0;
    $('statusMotorista6').textContent = '';
    epoch++;
    clearTimeout(timer);
    sessao = '';
    filters = null;
    cursors = [null];
    next = null;
    busy = false;
    $('sim-chapa').value = '';
    $('sim-nome').value = '';
    $('lista').replaceChildren();
    $('resumo').replaceChildren();
    $('nome').textContent = '';
    $('painel').hidden = true;
    $('sim-acesso').hidden = false;
    msg(message);
    controls();
  }
  $('sim-login').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (busy || !nomesProntos) return;
    const nome = $('sim-nome').value,
      chapa = $('sim-chapa').value.trim().toUpperCase();
    let f;
    try {
      f = range('sim-inicio', 'sim-fim');
      if (!nome || !/^[A-Za-z0-9]{1,40}$/.test(chapa))
        throw Error('Selecione seu nome e informe sua chapa.');
    } catch (e) {
      msg(e.message);
      return;
    }
    const e = ++epoch;
    busy = true;
    controls();
    msg('Consultando...');
    $('sim-chapa').value = '';
    try {
      const a = await call('bigmais_exp_minhas_entregas_dev812', {
        ...f,
        p_nome: nome,
        p_chapa: chapa,
        p_sessao: null,
        p_cursor_data: null,
        p_cursor_id: null,
      });
      if (e !== epoch) return;
      if (!a || typeof a.sessao !== 'string' || !/^[a-f0-9]{64}$/.test(a.sessao))
        throw Error(
          'Nome e chapa não confirmados ou limite de tentativas atingido. Confira os dados.'
        );
      sessao = a.sessao;
      expira = Date.now() + 590000;
      timer = setTimeout(() => reset('Consulta expirada. Consulte novamente.'), 590000);
      render(a, f, [null]);
    } catch (err) {
      if (e === epoch) {
        if (sessao) reset(err.message);
        else msg(err.message);
      }
    } finally {
      if (e === epoch) {
        busy = false;
        controls();
      }
    }
  });
  async function refresh(f, cs) {
    if (busy || !sessao) return;
    const e = epoch;
    busy = true;
    controls();
    msg('Consultando...');
    try {
      await page(f, cs);
    } catch (err) {
      if (e === epoch) {
        if (err.status === 401 || err.status === 403)
          reset('Consulta indisponível. Consulte novamente.');
        else msg(err.message);
      }
    } finally {
      if (e === epoch) {
        busy = false;
        controls();
      }
    }
  }
  $('sim-nome').addEventListener('change', () => {
    if ($('sim-nome').value) $('sim-chapa').focus();
  });
  $('sim-recarregar').onclick = nomes;
  $('periodo-resultado').addEventListener('submit', (ev) => {
    ev.preventDefault();
    try {
      refresh(range('resultado-inicio', 'resultado-fim'), [null]);
    } catch (e) {
      msg(e.message);
    }
  });
  $('anterior').onclick = () => refresh(filters, cursors.slice(0, -1));
  $('proxima').onclick = () => next && refresh(filters, [...cursors, next]);
  $('sair').onclick = () => reset();
  function atualizarMotorista6(auto = false) {
    if (busy || !sessao || !filters) return;
    if (
      $('resultado-inicio').value !== filters.p_inicio ||
      $('resultado-fim').value !== filters.p_fim
    ) {
      if (!auto) msg('Clique em Consultar período para aplicar as datas alteradas.');
      return;
    }
    if (
      auto &&
      (document.visibilityState !== 'visible' ||
        navigator.onLine === false ||
        document.activeElement?.matches('input,select,textarea'))
    )
      return;
    ultimaAtualizacao6 = Date.now();
    return refresh({ ...filters }, cursors.slice());
  }
  $('atualizarMotorista6').onclick = () => atualizarMotorista6(false);
  async function restaurarConsulta() {
    let v;
    try { v = JSON.parse(sessionStorage.getItem(CHAVE_SESSAO)); } catch {}
    if (!v || !/^[a-f0-9]{64}$/.test(v.sessao || '') || !Number.isSafeInteger(v.expira) ||
        v.expira <= Date.now() || v.expira > Date.now() + 590000 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(v.filters?.p_inicio || '') ||
        !/^\d{4}-\d{2}-\d{2}$/.test(v.filters?.p_fim || '')) {
      reset();
      return nomes();
    }
    $('sim-inicio').value = v.filters.p_inicio;
    $('sim-fim').value = v.filters.p_fim;
    let f;
    try { f = range('sim-inicio', 'sim-fim'); } catch { reset(); return nomes(); }
    sessao = v.sessao;
    expira = v.expira;
    timer = setTimeout(() => reset('Consulta expirada. Consulte novamente.'), expira-Date.now());
    await refresh(f, [null]);
    if ($('painel').hidden) { reset('Não foi possível restaurar a consulta.'); await nomes(); }
  }
  controls();
  void restaurarConsulta();
})();
