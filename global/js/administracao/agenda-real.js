'use strict';

// Consulta operacional mínima. Nenhum registro privado é utilizado neste módulo.
function portalPeriodoAgendaReal(agora = new Date()) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(agora)
      .map((p) => [p.type, p.value])
  );
  const inicio = [partes.year, partes.month, partes.day].join('-');
  const fim = new Date(inicio + 'T00:00:00Z');
  fim.setUTCDate(fim.getUTCDate() + 29);
  return { inicio, fim: fim.toISOString().slice(0, 10) };
}
function portalDataAgendaValida(v) {
  return (
    typeof v === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v
  );
}
function portalValidarFiltroAgenda(f, contexto) {
  if (
    !portalDataAgendaValida(f.inicio) ||
    !portalDataAgendaValida(f.fim) ||
    f.fim < f.inicio ||
    Date.parse(f.fim) - Date.parse(f.inicio) > 366 * 86400000 ||
    !['todos', 'evento', 'ferias', 'folga', 'feriado', 'facultativo'].includes(f.categoria) ||
    (f.loja && !contexto.lojas.some((l) => l.id === f.loja))
  )
    throw Error('Confira o período (até 367 dias), a loja e a categoria.');
  return { p_inicio: f.inicio, p_fim: f.fim, p_loja: f.loja || null, p_categoria: f.categoria };
}
function portalValidarAgendaReal(d, f, contexto) {
  const permitidos = [
    'reuniao',
    'alinhamento',
    'treinamento',
    'reconhecimento',
    'compromisso',
    'demanda',
  ];
  const freq = ['unica', 'diaria', 'semanal', 'quinzenal', 'mensal', 'anual'];
  const hora = (v) => typeof v === 'string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(v);
  const chaves = [
    'registro',
    'nome',
    'loja',
    'categoria',
    'titulo',
    'tipo',
    'inicio',
    'fim',
    'hora_inicio',
    'hora_fim',
    'frequencia',
    'repetir_ate',
    'pode_editar',
    'revisao',
    'pessoa_externa',
  ];
  if (
    !d ||
    d.inicio !== f.p_inicio ||
    d.fim !== f.p_fim ||
    !portalDataAgendaValida(d.hoje) ||
    !Array.isArray(d.lojas) ||
    !d.lojas.length ||
    d.lojas.some(
      (l) =>
        !l ||
        typeof l.id !== 'string' ||
        typeof l.rotulo !== 'string' ||
        !contexto.lojas.some((x) => x.id === l.id)
    ) ||
    new Set(d.lojas.map((l) => l.id)).size !== d.lojas.length ||
    !Array.isArray(d.itens) ||
    d.itens.length > 2000 ||
    d.itens.some(
      (i) =>
        !i ||
        Object.keys(i).some((k) => !chaves.includes(k)) ||
        typeof i.registro !== 'string' ||
        ('pessoa_externa' in i && (typeof i.pessoa_externa !== 'string' || !i.pessoa_externa || i.categoria !== 'evento' || i.pode_editar !== false || !i.registro.startsWith('google:'))) ||
        typeof i.nome !== 'string' ||
        typeof i.titulo !== 'string' ||
        !d.lojas.some((l) => l.id === i.loja) ||
        (f.p_loja && i.loja !== f.p_loja) ||
        (f.p_categoria !== 'todos' && i.categoria !== f.p_categoria) ||
        !portalDataAgendaValida(i.inicio) ||
        !portalDataAgendaValida(i.fim) ||
        i.fim < i.inicio ||
        i.inicio > f.p_fim ||
        i.fim < f.p_inicio ||
        typeof i.pode_editar !== 'boolean' ||
        (i.pode_editar
          ? i.categoria !== 'evento' ||
            i.inicio < d.hoje ||
            !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(i.revisao || '')
          : i.revisao !== null) ||
        !freq.includes(i.frequencia) ||
        (i.repetir_ate !== null && !portalDataAgendaValida(i.repetir_ate)) ||
        (i.categoria === 'evento'
          ? !permitidos.includes(i.tipo)
          : !['ferias', 'folga'].includes(i.categoria) ||
            i.tipo !== i.categoria ||
            i.frequencia !== 'unica') ||
        (i.hora_inicio === null) !== (i.hora_fim === null) ||
        (i.hora_inicio !== null && (!hora(i.hora_inicio) || !hora(i.hora_fim)))
    )
  )
    throw Error('Resposta da agenda inválida ou fora do escopo autorizado.');
  return d;
}
function portalPrepararAlteracaoAgenda(i, campos) {
  if (
    !i?.pode_editar ||
    i.categoria !== 'evento' ||
    !['ocorrencia', 'serie'].includes(campos.escopo) ||
    (campos.escopo === 'serie' && i.frequencia === 'unica') ||
    !['editar', 'cancelar'].includes(campos.acao)
  )
    throw Error('Operação não autorizada.');
  const cancelar = campos.acao === 'cancelar',
    titulo = cancelar ? null : String(campos.titulo || '').trim(),
    hi = cancelar ? null : campos.hora_inicio || null,
    hf = cancelar ? null : campos.hora_fim || null;
  const hora = (v) => /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(v);
  if (
    !cancelar &&
    (!titulo ||
      titulo.length > 120 ||
      !!hi !== !!hf ||
      (hi && (!hora(hi) || !hora(hf) || (i.inicio === i.fim && hf <= hi))))
  )
    throw Error('Confira título e horários.');
  return {
    p_registro: i.registro,
    p_revisao: i.revisao,
    p_data: i.inicio,
    p_escopo: campos.escopo,
    p_acao: campos.acao,
    p_titulo: titulo,
    p_hora_inicio: hi,
    p_hora_fim: hf,
  };
}
function portalMesAgenda(data, deslocamento = 0) {
  const d = new Date(data.slice(0, 7) + '-01T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + deslocamento);
  const inicio = d.toISOString().slice(0, 10);
  const fim = new Date(d);
  fim.setUTCMonth(fim.getUTCMonth() + 1);
  fim.setUTCDate(0);
  return { inicio, fim: fim.toISOString().slice(0, 10) };
}
// Calendário civil de Governador Valadares, calculado localmente em UTC.
// Não cria registros de colaboradores nem altera regras de jornada.
function portalFeriadosAgenda(inicio, fim) {
  const itens = [];
  for (let ano = Number(inicio.slice(0, 4)); ano <= Number(fim.slice(0, 4)); ano++) {
    // Algoritmo gregoriano de Meeus/Jones/Butcher.
    const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
    const pascoa = Date.UTC(ano, Math.floor(n / 31) - 1, n % 31 + 1);
    const movel = (dias) => new Date(pascoa + dias * 86400000).toISOString().slice(0, 10);
    const fixo = (dia) => ano + '-' + dia;
    const datas = [
      ['01-01', 'Confraternização Universal'], ['04-21', 'Tiradentes'],
      ['05-01', 'Dia do Trabalho'], ['09-07', 'Independência do Brasil'],
      ['10-12', 'Nossa Senhora Aparecida'], ['11-02', 'Finados'],
      ['11-15', 'Proclamação da República'], ['11-20', 'Consciência Negra'],
      ['12-25', 'Natal'],
    ].map(([dia, titulo]) => [fixo(dia), titulo, 'Nacional']);
    datas.push(
      [fixo('01-30'), 'Aniversário de Governador Valadares', 'Municipal'],
      [fixo('06-13'), 'Santo Antônio — Padroeiro da cidade', 'Municipal'],
      [movel(-2), 'Sexta-feira da Paixão', 'Municipal'],
      [movel(60), 'Corpus Christi', 'Municipal'],
      [movel(-48), 'Segunda-feira de Carnaval', 'Facultativo'],
      [movel(-47), 'Carnaval', 'Facultativo'],
      [movel(-46), 'Quarta-feira de Cinzas', 'Facultativo']
    );
    for (const [dia, titulo, tipo] of datas) {
      if (dia < inicio || dia > fim) continue;
      itens.push({
        registro: 'calendario-' + dia + '-' + titulo, nome: '—', loja: 'Todas (Governador Valadares)',
        categoria: tipo === 'Facultativo' ? 'facultativo' : 'feriado',
        titulo: titulo + ' · ' + (tipo === 'Facultativo' ? 'Referência federal' : tipo),
        tipo, inicio: dia, fim: dia,
        hora_inicio: null, hora_fim: null, frequencia: 'unica', repetir_ate: null,
        pode_editar: false, revisao: null,
      });
    }
  }
  return itens.sort((a, b) => a.inicio.localeCompare(b.inicio));
}

function portalFiltroAgendaServidor(f) {
  return ['feriado','facultativo'].includes(f.p_categoria) ? {...f,p_categoria:'todos'} : f;
}
function portalAgendaExibicao(d,f,contexto) {
  const validada=portalValidarAgendaReal(d,portalFiltroAgendaServidor(f),contexto);
  if (!['todos','feriado','facultativo'].includes(f.p_categoria)) return validada;
  const civis=portalFeriadosAgenda(f.p_inicio,f.p_fim);
  const itens=f.p_categoria==='todos'?[...validada.itens,...civis]:civis.filter(i=>i.categoria===f.p_categoria);
  return {...validada,itens:itens.sort((a,b)=>a.inicio.localeCompare(b.inicio)||(a.hora_inicio||'').localeCompare(b.hora_inicio||''))};
}
function portalLojaAgenda(i,lojas) {
  if (['feriado','facultativo'].includes(i.categoria)) return 'Governador Valadares';
  return lojas.find(l=>l.id===i.loja)?.rotulo || i.loja;
}
// Identifica o dia civil atual independentemente do dia selecionado.
function portalCabecalhoDiaAgenda(botao, dia, hoje) {
  const numero = document.createElement('strong');
  numero.textContent = String(Number(dia.slice(-2)));
  if (dia === hoje) {
    botao.classList.add('agenda-dia-hoje');
    botao.setAttribute('aria-current', 'date');
    const marcador = document.createElement('span');
    marcador.className = 'agenda-dia-hoje-marcador';
    marcador.textContent = 'Hoje';
    marcador.setAttribute('aria-hidden', 'true');
    numero.append(marcador);
  }
  botao.append(numero);
}

function portalOcorrenciasDia(itens, dia) {
  return itens.filter((i) => i.inicio <= dia && i.fim >= dia);
}
// Tabela compartilhada pela agenda completa e pela aba de colaboradores.
function portalTabelaAgendaReal(itens, lojas, editar, detalhar) {
  const data = (v) => v.split('-').reverse().join('/');
  const frequencias = {
    unica: '',
    diaria: 'Diária',
    semanal: 'Semanal',
    quinzenal: 'A cada 15 dias',
    mensal: 'Mensal',
    anual: 'Anual',
  };
  const table = document.createElement('table'),
    head = table.createTHead().insertRow(),
    body = table.createTBody();
  const gerenciar = typeof editar === 'function' && itens.some((i) => i.pode_editar);
  const verDetalhes = typeof detalhar === 'function';
  for (const titulo of [
    'Data',
    'Horário',
    'Evento / descanso',
    'Colaborador',
    'Loja',
    'Frequência',
    ...(gerenciar || verDetalhes ? ['Ações'] : []),
  ]) {
    const th = document.createElement('th');
    th.textContent = titulo;
    head.append(th);
  }
  for (const i of itens) {
    const tr = body.insertRow();
    const valores = [
      data(i.inicio) + (i.fim !== i.inicio ? ' a ' + data(i.fim) : ''),
      i.hora_inicio ? i.hora_inicio + ' às ' + i.hora_fim : '—',
      i.titulo,
      i.nome,
      lojas.find((l) => l.id === i.loja)?.rotulo || i.loja,
      frequencias[i.frequencia] + (i.repetir_ate ? ' até ' + data(i.repetir_ate) : '') || '—',
    ];
    for (const [pos, v] of valores.entries()) {
      const td = tr.insertCell();
      if (pos === 2) {
        const tag = document.createElement('span');
        tag.className = 'agenda-categoria-tag';
        tag.dataset.corRegistro = i.categoria;
        tag.textContent = v;
        td.append(tag);
      } else td.textContent = v;
    }
    if (gerenciar || verDetalhes) {
      const td = tr.insertCell();
      if (verDetalhes && i.categoria === 'evento') {
        const detalhes = document.createElement('button');
        detalhes.type = 'button';
        detalhes.className = 'sec';
        detalhes.textContent = 'Detalhes';
        detalhes.onclick = () => detalhar(i);
        td.append(detalhes);
      }
      if (gerenciar && i.pode_editar) {
        const acoes = document.createElement('div');
        acoes.className = 'col-agenda-acoes';
        for (const [acao, nome, icone] of [
          ['editar', 'Editar', 'editar'],
          ['cancelar', 'Excluir', 'excluir'],
        ]) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'sec' + (acao === 'cancelar' ? ' col-acao-risco' : '');
          b.textContent = nome;
          b.prepend(portalIconeRegistro(icone));
          b.onclick = () => editar(i, acao);
          acoes.append(b);
        }
        td.append(acoes);
      }
    }
  }

  return table;
}
function portalCriarAgendaReal({ post, sessao, contexto, podeAcessar, ocupado, definirOcupado }) {
  const $ = (id) => document.getElementById(id),
    painel = $('painelAgendaReal'),
    form = $('agendaRealForm'),
    lista = $('agendaRealLista');
  const dlg = $('agendaEditarDialog'),
    editor = $('agendaEditarForm');
  let dados = null,
    pagina = 0,
    geracao = 0,
    emCurso = false,
    assinatura = '',
    alvo = null,
    mes = '',
    diaSelecionado = '',
    origemExterna = null;
  const calendario = $('agendaCalendario');
  let calendarioGeracao = -1;
  const itensLista = () =>
    dados ? (diaSelecionado ? portalOcorrenciasDia(dados.itens, diaSelecionado) : dados.itens) : [];
  const escopo = () => JSON.stringify([contexto()?.perfil, contexto()?.acoes, contexto()?.lojas]);
  const vigente = (t, g) =>
    sessao() === t && geracao === g && !painel.hidden && podeAcessar() && assinatura === escopo();
  const data = (v) => v.split('-').reverse().join('/');
  const frequencias = {
    unica: '',
    diaria: 'Diária',
    semanal: 'Semanal',
    quinzenal: 'A cada 15 dias',
    mensal: 'Mensal',
    anual: 'Anual',
  };
  function limpar() {
    geracao++;
    dados = null;
    pagina = 0;
    assinatura = '';
    mes = '';
    diaSelecionado = '';
    calendario.replaceChildren();
    $('agendaMesTitulo').textContent = 'Calendário';
    $('agendaListaTodos').hidden = true;
    $('agendaListaTitulo').textContent = 'Eventos em lista';
    fecharEditor();
    if(detalheDialog?.open)detalheDialog.close();
    lista.replaceChildren();
    $('agendaRealMsg').textContent = '';
    $('agendaRealResumo').textContent = '';
    $('agendaRealPagina').textContent = '';
    form.reset();
    $('agendaRealLoja').replaceChildren(new Option('Todas as lojas habilitadas', ''));
  }
  function sync() {
    if (origemExterna) {
      if (!podeAcessar() || !origemExterna.valida()) {
        fecharEditor();
      } else
        for (const el of editor.querySelectorAll('input,select,button'))
          el.disabled = ocupado() || emCurso;
    }
    if (painel.hidden) return;
    if (!podeAcessar() || (assinatura && assinatura !== escopo())) {
      limpar();
      $('agendaRealMsg').textContent =
        'A autorização mudou. Consulte novamente ou volte ao início.';
    }
    const bloqueado = !podeAcessar() || ocupado() || emCurso;
    for (const el of form.querySelectorAll('input,select,button')) el.disabled = bloqueado;
    for (const b of lista.querySelectorAll('button')) b.disabled = bloqueado;
    for (const el of editor.querySelectorAll('input,select,button')) el.disabled = bloqueado;
    $('agendaRealAnterior').disabled = bloqueado || pagina === 0;
    $('agendaRealProxima').disabled =
      bloqueado || !dados || (pagina + 1) * 20 >= itensLista().length;
    for (const id of [
      'agendaMesAnterior',
      'agendaMesProximo',
      'agendaMesHoje',
      'agendaListaTodos',
      'agendaRealNovo',
    ])
      $(id).disabled = bloqueado;
    for (const b of calendario.querySelectorAll('button'))
      b.disabled = bloqueado || b.dataset.fora === 'true';
  }
  function renderCalendario() {
    if (!dados || !mes) {
      calendario.replaceChildren();
      calendarioGeracao = -1;
      return;
    }
    // A paginação e a seleção de um dia não modificam as ocorrências carregadas.
    // Preserva os botões existentes, inclusive o foco de teclado.
    if (calendarioGeracao === geracao && calendario.childElementCount) {
      for (const b of calendario.querySelectorAll('button[data-dia]')) {
        b.setAttribute('aria-pressed', String(b.dataset.dia === diaSelecionado));
      }
      return;
    }
    calendario.replaceChildren();
    const p = portalMesAgenda(mes),
      inicio = new Date(p.inicio + 'T00:00:00Z');
    $('agendaMesTitulo').textContent = new Intl.DateTimeFormat('pt-BR', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(inicio);
    for (const nome of ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']) {
      const el = document.createElement('div');
      el.className = 'agenda-dia-semana';
      el.textContent = nome;
      calendario.append(el);
    }
    for (let i = 0; i < inicio.getUTCDay(); i++) {
      const el = document.createElement('div');
      el.className = 'agenda-dia-vazio';
      calendario.append(el);
    }
    for (
      let d = new Date(inicio);
      d.toISOString().slice(0, 10) <= p.fim;
      d.setUTCDate(d.getUTCDate() + 1)
    ) {
      const dia = d.toISOString().slice(0, 10),
        itens = portalOcorrenciasDia(dados.itens, dia);
      const fora = dia < dados.inicio || dia > dados.fim;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'agenda-dia';
      b.dataset.fora = String(fora);
      b.dataset.dia = dia;
      b.setAttribute('aria-pressed', String(dia === diaSelecionado));
      b.setAttribute(
        'aria-label',
        data(dia) +
          (dia === dados.hoje ? ' · Hoje' : '') +
          (fora ? ' · fora do período consultado' : ' · ' + itens.length + ' ocorrência(s)')
      );
      portalCabecalhoDiaAgenda(b, dia, dados.hoje);
      if (!fora) {
        for (const i of [...itens].sort((a, b) => Number(['feriado', 'facultativo'].includes(b.categoria)) - Number(['feriado', 'facultativo'].includes(a.categoria))).slice(0, 2)) {
          const el = document.createElement('span');
          el.className = 'agenda-dia-evento';
          el.dataset.categoria = i.categoria;
          el.dataset.corRegistro = i.categoria;
          el.textContent = (i.hora_inicio ? i.hora_inicio + ' ' : '') + i.titulo;
          b.append(el);
        }
        if (itens.length) {
          const el = document.createElement('small');
          el.className = 'agenda-dia-total';
          el.textContent = itens.length + ' evento(s)';
          b.append(el);
        }
      }
      b.disabled = fora;
      b.onclick = () => {
        diaSelecionado = diaSelecionado === dia ? '' : dia;
        pagina = 0;
        render();
      };
      calendario.append(b);
    }
    calendarioGeracao = geracao;
  }
  function render() {
    lista.replaceChildren();
    if (!dados) return;
    renderCalendario();
    const itens = itensLista();
    $('agendaListaTitulo').textContent = diaSelecionado
      ? 'Eventos de ' + data(diaSelecionado)
      : 'Eventos em lista';
    $('agendaListaTodos').hidden = !diaSelecionado;
    $('agendaRealResumo').textContent =
      itens.length + ' ocorrência(s) no período · ' + data(dados.inicio) + ' a ' + data(dados.fim);
    $('agendaRealPagina').textContent =
      'Página ' + (pagina + 1) + ' de ' + Math.max(1, Math.ceil(itens.length / 20));
    if (!itens.length) {
      lista.textContent = 'Nenhuma ocorrência no período selecionado.';
      sync();
      return;
    }
    lista.append(
      portalTabelaAgendaReal(itens.slice(pagina * 20, (pagina + 1) * 20), dados.lojas, abrirEditor, abrirDetalhes)
    );
    sync();
  }
  async function consultar(diaRestaurado = '') {
    if (!podeAcessar() || painel.hidden || ocupado() || emCurso) return;
    let f;
    try {
      f = portalValidarFiltroAgenda(
        {
          inicio: $('agendaRealInicio').value,
          fim: $('agendaRealFim').value,
          loja: $('agendaRealLoja').value,
          categoria: $('agendaRealCategoria').value,
        },
        contexto()
      );
    } catch (err) {
      dados = null;
      calendario.replaceChildren();
      lista.replaceChildren();
      $('agendaRealResumo').textContent = '';
      $('agendaRealPagina').textContent = '';
      $('agendaRealMsg').textContent = err.message;
      sync();
      return;
    }
    dados = null;
    pagina = 0;
    diaSelecionado = '';
    mes = f.p_inicio;
    lista.replaceChildren();
    calendario.replaceChildren();
    $('agendaRealResumo').textContent = '';
    $('agendaRealPagina').textContent = '';
    $('agendaListaTodos').hidden = true;
    $('agendaListaTitulo').textContent = 'Eventos em lista';
    assinatura = escopo();
    const t = sessao(),
      g = ++geracao;
    emCurso = true;
    definirOcupado(true);
    $('agendaRealMsg').textContent = 'Consultando agenda...';
    try {
      const { data: res } = await post(
        '/rest/v1/rpc/bigmais_exp_agenda_operacional_listar_v1',
        { ...f, p_categoria: ['feriado', 'facultativo'].includes(f.p_categoria) ? 'todos' : f.p_categoria },
        true
      );
      if (!vigente(t, g)) return;
      const apenasCalendario = ['feriado', 'facultativo'].includes(f.p_categoria);
      const filtroServidor = { ...f, p_categoria: apenasCalendario ? 'todos' : f.p_categoria };
      dados = portalValidarAgendaReal(res, filtroServidor, contexto());
      if (f.p_categoria === 'todos' || apenasCalendario) {
        const feriados = portalFeriadosAgenda(f.p_inicio, f.p_fim);
        dados = { ...dados, itens: [
          ...(apenasCalendario ? [] : dados.itens),
          ...feriados.filter(i => !apenasCalendario || i.categoria === f.p_categoria),
        ].sort((a, b) => a.inicio.localeCompare(b.inicio)) };
      }
      const select = $('agendaRealLoja');
      select.replaceChildren(new Option('Todas as lojas habilitadas', ''));
      for (const l of dados.lojas) select.add(new Option(l.rotulo, l.id));
      select.value = f.p_loja || '';
      if (portalDataAgendaValida(diaRestaurado) && diaRestaurado >= f.p_inicio && diaRestaurado <= f.p_fim)
        diaSelecionado = diaRestaurado;
      $('agendaRealMsg').textContent = '';
      render();
    } catch (err) {
      if (vigente(t, g)) $('agendaRealMsg').textContent = err.message || 'Consulta indisponível.';
    } finally {
      emCurso = false;
      definirOcupado(false);
      sync();
    }
  }
  function abrir(categoria = 'todos', retomar = null) {
    limpar();
    if (['todos', 'evento', 'ferias', 'folga', 'feriado', 'facultativo'].includes(categoria))
      $('agendaRealCategoria').value = categoria;
    const p = portalMesAgenda(portalPeriodoAgendaReal().inicio);
    $('agendaRealInicio').value = p.inicio;
    $('agendaRealFim').value = p.fim;
    if (retomar) {
      try {
        const f = portalValidarFiltroAgenda(retomar, contexto());
        $('agendaRealInicio').value = f.p_inicio;
        $('agendaRealFim').value = f.p_fim;
        $('agendaRealCategoria').value = f.p_categoria;
        const loja = contexto().lojas.find(l=>l.id===f.p_loja);
        if (loja) {
          $('agendaRealLoja').add(new Option(loja.rotulo,loja.id));
          $('agendaRealLoja').value=loja.id;
        }
        return consultar(retomar.dia);
      } catch {}
    }
    return consultar();
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    consultar();
  };
  $('agendaRealAnterior').onclick = () => {
    if (pagina > 0) {
      pagina--;
      render();
    }
  };
  $('agendaRealProxima').onclick = () => {
    if (dados && (pagina + 1) * 20 < itensLista().length) {
      pagina++;
      render();
    }
  };
  function navegarMes(deslocamento, hoje = false) {
    if (!podeAcessar() || ocupado() || emCurso) return;
    const base = hoje
      ? portalPeriodoAgendaReal().inicio
      : mes || $('agendaRealInicio').value || portalPeriodoAgendaReal().inicio;
    const p = portalMesAgenda(base, deslocamento);
    // Reutiliza a consulta autorizada e mantém loja e categoria selecionadas.
    $('agendaRealInicio').value = p.inicio;
    $('agendaRealFim').value = p.fim;
    consultar();
  }
  $('agendaMesAnterior').onclick = () => navegarMes(-1);
  $('agendaMesProximo').onclick = () => navegarMes(1);
  $('agendaMesHoje').onclick = () => navegarMes(0, true);
  $('agendaListaTodos').onclick = () => {
    diaSelecionado = '';
    pagina = 0;
    render();
  };
  function fecharEditor() {
    alvo = null;
    origemExterna = null;
    if (dlg.open) dlg.close();
    editor.reset();
    $('agendaEditarNome').textContent = '';
    $('agendaEditarMsg').textContent = '';
  }
  function atualizarEditor() {
    const cancelar = $('agendaEditarAcao').value === 'cancelar';
    $('agendaEditarCampos').hidden = cancelar;
    $('agendaEditarTitulo').required = !cancelar;
    $('agendaEditarCabecalho').textContent = cancelar ? 'Excluir evento' : 'Editar evento';
    $('agendaEditarConfirmar').textContent = cancelar ? 'Excluir evento' : 'Salvar alterações';
    $('agendaEditarConfirmar').classList.toggle('col-confirmar-exclusao', cancelar);
    $('agendaEditarAviso').textContent =
      $('agendaEditarEscopo').value === 'serie'
        ? 'Aplica a todas as ocorrências de hoje em diante. Exceções individuais permanecem; o passado não muda.'
        : 'Aplica apenas à data selecionada. As demais ocorrências permanecem.';
  }
  let detalheDialog=null, detalheCorpo=null, detalheAviso=null;
  function detalheLinha(label,valor,alvo) {
    const p=document.createElement('p'),strong=document.createElement('strong');
    strong.textContent=label+': ';p.append(strong,document.createTextNode(String(valor||'—')));alvo.append(p);
  }
  async function abrirDetalhes(i, origem=null) {
    const origemValida=()=>origem?origem.valida():!painel.hidden&&dados?.itens.includes(i);
    if(!podeAcessar()||!origemValida()||i.categoria!=='evento')return;
    if(!detalheDialog){
      detalheDialog=document.createElement('dialog');
      detalheDialog.className='agenda-detalhes-dialog dialogAmplo modal-operacional-dev';
      detalheDialog.setAttribute('aria-labelledby','agendaDetalhesTitulo');
      const titulo=document.createElement('h2');titulo.id='agendaDetalhesTitulo';titulo.textContent='Detalhes do evento';
      detalheCorpo=document.createElement('div');detalheCorpo.className='agenda-detalhes-conteudo';
      detalheAviso=document.createElement('p');detalheAviso.setAttribute('role','status');detalheAviso.setAttribute('aria-live','polite');
      const fechar=document.createElement('button');fechar.type='button';fechar.className='sec';fechar.textContent='Fechar';
      fechar.onclick=()=>detalheDialog.close();
      detalheDialog.append(titulo,detalheCorpo,detalheAviso,fechar);document.body.append(detalheDialog);
    }
    detalheCorpo.replaceChildren();
    detalheLinha('Evento',i.titulo,detalheCorpo);
    detalheLinha('Data',data(i.inicio)+(i.fim!==i.inicio?' a '+data(i.fim):''),detalheCorpo);
    detalheLinha('Horário',i.hora_inicio?i.hora_inicio+' às '+i.hora_fim:'Dia inteiro',detalheCorpo);
    detalheLinha('Responsável principal',i.nome,detalheCorpo);
    detalheLinha('Loja',(origem?.lojas||dados?.lojas||[]).find(l=>l.id===i.loja)?.rotulo||i.loja,detalheCorpo);
    detalheLinha('Frequência',frequencias[i.frequencia]||'Única',detalheCorpo);
    detalheAviso.textContent='';
    detalheDialog.showModal();
    if(String(i.registro).startsWith('google:')){
      detalheAviso.textContent='Evento sincronizado com a agenda externa. Para alterar, utilize a agenda de origem.';
      return;
    }
    const momento=geracao,perfil=escopo(),original=sessao();
    detalheAviso.textContent='Consultando participantes...';
    try{
      const {data:r}=await post('/rest/v1/rpc/bigmais_exp_agenda_participantes_v1',
        {p_registro:i.registro,p_acao:'consultar',p_pessoas:[],p_revisao:null},true);
      if(!detalheDialog.open||(!origem&&geracao!==momento)||!origemValida()||escopo()!==perfil||sessao()!==original)return;
      if(!r||r.registro!==i.registro||!Array.isArray(r.participantes))throw Error('Participantes não confirmados.');
      const participantes=document.createElement('section'),h=document.createElement('h3');
      h.textContent='Participantes adicionais';participantes.append(h);
      if(!r.participantes.length)participantes.append(document.createTextNode('Nenhum participante adicional registrado.'));
      else {
        const p=document.createElement('p');p.className='agenda-participantes-lista-resumo';
        p.textContent=r.participantes.slice(0,5).map(x=>x.nome).join(' · ')+(r.participantes.length>5?' · +'+(r.participantes.length-5)+' pessoas':'');
        participantes.append(p);
        if(r.participantes.length>5){
          const detalhes=document.createElement('details'),sum=document.createElement('summary');
          sum.textContent='Ver todos os participantes';detalhes.append(sum);
          const ul=document.createElement('ul');
          for(const x of r.participantes){const li=document.createElement('li');li.textContent=x.nome;ul.append(li);}
          detalhes.append(ul);participantes.append(detalhes);
        }
      }
      detalheCorpo.append(participantes);
      detalheAviso.textContent=r.pode_editar?'É possível alterar os participantes deste evento.':'Este evento está disponível somente para consulta.';
      if(r.pode_editar&&i.pode_editar&&Array.isArray(r.disponiveis)){
        const box=document.createElement('section'),subtitle=document.createElement('h3');
        subtitle.textContent='Vincular colaboradores';box.append(subtitle);
        const form=document.createElement('form');form.className='agenda-participantes-form';
        const host=document.createElement('div');form.append(host);
        const seletor=portalSeletorParticipantes({host,opcoes:r.disponiveis,selecionados:r.participantes.map(x=>x.id)});
        const salvar=document.createElement('button');salvar.type='submit';salvar.textContent='Salvar participantes';
        form.append(salvar);
        form.onsubmit=async e=>{
          e.preventDefault();
          if(!detalheDialog.open||ocupado()||emCurso||!podeAcessar()||!origemValida())return;
          const pessoas=seletor.obter();
          if(pessoas.length>30)return detalheAviso.textContent='Selecione até 30 participantes adicionais.';
          if(!confirm('Salvar participantes adicionais deste evento? O responsável principal será mantido.'))return;
          salvar.disabled=true;detalheAviso.textContent='Salvando participantes...';
          try{
            const {data:resp}=await post('/rest/v1/rpc/bigmais_exp_agenda_participantes_v1',
              {p_registro:i.registro,p_acao:'salvar',p_pessoas:pessoas,p_revisao:r.revisao},true);
            if(!resp||resp.registro!==i.registro)throw Error('Alteração não confirmada.');
            detalheDialog.close();
            if(origem)await origem.atualizar('');
            else {$('agendaRealMsg').textContent='Participantes atualizados.';await consultar(diaSelecionado);}
          }catch(err){detalheAviso.textContent=(err.message||'Gravação não confirmada.')+' Reabra os detalhes e confira o evento.';}
          finally{salvar.disabled=false;}
        };
        box.append(form);detalheCorpo.append(box);
      }
    }catch(err){
      if(detalheDialog.open)detalheAviso.textContent='Não foi possível carregar os participantes: '+(err.message||'erro na consulta.');
    }
  }
  function abrirEditor(i, acao = 'editar', origem = null) {
    if (
      !podeAcessar() ||
      ocupado() ||
      emCurso ||
      !i.pode_editar ||
      !['editar', 'cancelar'].includes(acao) ||
      !(origem ? origem.valida() : !painel.hidden && dados?.itens.includes(i))
    )
      return;
    fecharEditor();
    alvo = i;
    origemExterna = origem;
    $('agendaEditarAcao').value = acao;
    $('agendaEditarEscopoWrap').hidden = i.frequencia === 'unica';
    $('agendaEditarNome').textContent = i.nome + ' · ' + data(i.inicio) + ' · ' + i.titulo;
    $('agendaEditarTitulo').value = i.titulo;
    $('agendaEditarInicio').value = i.hora_inicio || '';
    $('agendaEditarFim').value = i.hora_fim || '';
    $('agendaEditarEscopo').replaceChildren(new Option('Somente esta ocorrência', 'ocorrencia'));
    if (i.frequencia !== 'unica')
      $('agendaEditarEscopo').add(new Option('Série inteira a partir de hoje', 'serie'));
    atualizarEditor();
    dlg.showModal();
    sync();
  }
  $('agendaEditarAcao').onchange = atualizarEditor;
  $('agendaEditarEscopo').onchange = atualizarEditor;
  $('agendaEditarFechar').onclick = () => {
    if (!emCurso) fecharEditor();
  };
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (!emCurso) fecharEditor();
  });
  editor.onsubmit = async (e) => {
    e.preventDefault();
    if (
      !dlg.open ||
      !alvo ||
      !podeAcessar() ||
      ocupado() ||
      emCurso ||
      !(origemExterna ? origemExterna.valida() : !painel.hidden && dados?.itens.includes(alvo))
    )
      return;
    let payload;
    try {
      payload = portalPrepararAlteracaoAgenda(alvo, {
        acao: $('agendaEditarAcao').value,
        escopo: $('agendaEditarEscopo').value,
        titulo: $('agendaEditarTitulo').value,
        hora_inicio: $('agendaEditarInicio').value,
        hora_fim: $('agendaEditarFim').value,
      });
    } catch (err) {
      $('agendaEditarMsg').textContent = err.message;
      return;
    }
    if (
      payload.p_acao === 'cancelar' &&
      !confirm(
        payload.p_escopo === 'serie'
          ? 'Excluir todas as ocorrências desta série de hoje em diante? O histórico será preservado.'
          : 'Excluir somente a ocorrência selecionada? O histórico será preservado.'
      )
    )
      return;
    if (
      payload.p_acao === 'editar' &&
      payload.p_escopo === 'serie' &&
      !confirm('Alterar a série de hoje em diante? As exceções individuais permanecem.')
    )
      return;
    const t = sessao(),
      g = geracao,
      origem = origemExterna;
    const atual = () =>
      sessao() === t && podeAcessar() && (origem ? origem.valida() : vigente(t, g));
    let atualizar = false,
      falha = '';
    emCurso = true;
    definirOcupado(true);
    $('agendaEditarMsg').textContent = 'Salvando...';
    try {
      const { data: res } = await post(
        '/rest/v1/rpc/bigmais_exp_agenda_evento_alterar_v1',
        payload,
        true
      );
      if (!atual()) return;
      if (
        res?.registro !== payload.p_registro ||
        res.acao !== payload.p_acao ||
        res.escopo !== payload.p_escopo
      )
        throw Error('Alteração não confirmada.');
      fecharEditor();
      atualizar = true;
    } catch (err) {
      if (atual()) {
        fecharEditor();
        if (origem) {
          falha =
            (err.message || 'Alteração não confirmada.') +
            ' Confira a lista atualizada antes de tentar novamente.';
        } else {
          dados = null;
          calendario.replaceChildren();
          lista.replaceChildren();
          $('agendaRealResumo').textContent = '';
          $('agendaRealPagina').textContent = '';
          $('agendaRealMsg').textContent =
            (err.message || 'Alteração não confirmada.') +
            ' Consulte novamente antes de tentar outra vez.';
        }
      }
    } finally {
      emCurso = false;
      definirOcupado(false);
      sync();
    }
    if (origem && atual() && (atualizar || falha)) await origem.atualizar(falha);
    else if (atualizar && vigente(t, g)) await consultar();
  };
  return {
    abrir,
    limpar,
    sync,
    consultar,
    estadoNavegacao: () => dados ? {inicio:$('agendaRealInicio').value,fim:$('agendaRealFim').value,
      loja:$('agendaRealLoja').value,categoria:$('agendaRealCategoria').value,dia:diaSelecionado} : null,
    abrirEditorExterno: (i, acao, origem) => abrirEditor(i, acao, origem),
    abrirDetalhesExterno: (i, origem) => abrirDetalhes(i, origem),
  };
}

// Planejamento de consultas da tela inicial. Desktop mantém os dois blocos;
// celular consulta apenas a aba visível, sem alterar as regras de acesso.
function portalDemandasPreviaHome(agenda, solicitacoes, compacto, aba) {
  return {
    agenda: !!agenda && (!compacto || aba === 'agenda'),
    solicitacoes: !!solicitacoes && (!compacto || aba === 'solicitacoes'),
  };
}
// Prévia independente: não bloqueia a navegação nem expõe dados privados.
function portalCriarPreviaAgenda({ post, sessao, contexto, podeAcessar, abrir }) {
  const painel = document.getElementById('homeAgendaPrevia');
  const lista = document.getElementById('homeAgendaLista');
  const msg = document.getElementById('homeAgendaMsg');
  const botao = document.getElementById('homeAgendaAbrir');
  const controles = document.getElementById('homeAgendaDiaControles');
  const anterior = document.getElementById('homeAgendaDiaAnterior');
  const proximo = document.getElementById('homeAgendaDiaProximo');
  const tituloDia = document.getElementById('homeAgendaDiaTitulo');
  let geracao = 0,
    chave = null,
    dadosDia = null,
    dia = '';
  function limpar() {
    geracao++;
    chave = null;
    dadosDia = null;
    dia = '';
    if (controles) controles.hidden = true;
    painel.hidden = true;
    lista.replaceChildren();
    msg.textContent = '';
  }
  function assinatura() {
    return JSON.stringify([contexto()?.perfil, contexto()?.acoes, contexto()?.lojas]);
  }
  async function sync({ adiar = false } = {}) {
    if (!podeAcessar()) {
      limpar();
      return;
    }
    const t = sessao(),
      escopo = assinatura();
    const periodo = portalPeriodoAgendaReal();
    const atual = JSON.stringify([t, escopo, periodo.inicio]);
    painel.hidden = false;
    if (chave === atual) return;
    if (adiar) {
      // Uma troca de sessão, perfil, lojas ou dia invalida a prévia mesmo oculta.
      if (chave !== null) limpar();
      painel.hidden = false;
      return;
    }
    chave = atual;
    dadosDia = null;
    dia = '';
    if (controles) controles.hidden = true;
    const g = ++geracao;
    lista.replaceChildren();
    msg.textContent = 'Consultando próximos eventos...';
    const vigente = () =>
      g === geracao && t === sessao() && podeAcessar() && escopo === assinatura();
    try {
      const f = portalValidarFiltroAgenda({ ...periodo, loja: '', categoria: 'todos' }, contexto());
      const { data } = await post('/rest/v1/rpc/bigmais_exp_agenda_operacional_listar_v1', f, true);
      if (!vigente()) return;
      const dados = portalValidarAgendaReal(data, f, contexto());
      dadosDia = {
        ...dados,
        itens: [...dados.itens, ...portalFeriadosAgenda(f.p_inicio, f.p_fim)],
      };
      renderDia();
    } catch {
      if (vigente()) msg.textContent = 'Prévia indisponível. Consulte a agenda completa.';
    }
  }
  function renderDia() {
    if (!dadosDia || !podeAcessar()) return;
    const dados = dadosDia;
    lista.replaceChildren();
    if (controles) controles.hidden = false;
    if (tituloDia)
      tituloDia.textContent = dia
        ? new Intl.DateTimeFormat('pt-BR', {
            weekday: 'short',
            day: '2-digit',
            month: '2-digit',
            timeZone: 'UTC',
          }).format(new Date(dia + 'T00:00:00Z'))
        : 'Próximos 30 dias';
    if (anterior) anterior.disabled = !dia || dia <= dados.inicio;
    if (proximo) proximo.disabled = !!dia && dia >= dados.fim;
    const itens = [...(dia ? portalOcorrenciasDia(dados.itens, dia) : dados.itens)]
      .sort(
        (a, b) =>
          a.inicio.localeCompare(b.inicio) ||
          (a.hora_inicio || '').localeCompare(b.hora_inicio || '')
      )
      .slice(0, 5);
    msg.textContent = dia
      ? itens.length
        ? 'Até 5 ocorrências do dia'
        : 'Nenhum evento, férias, folga ou feriado neste dia.'
      : itens.length
        ? 'Próximos 30 dias · até 5 ocorrências'
        : 'Nenhum evento, férias, folga ou feriado nos próximos 30 dias.';
    for (const i of itens) {
      const linha = document.createElement('div');
      linha.className = 'home-agenda-linha';
      linha.dataset.corRegistro = i.categoria;
      const dataEvento = document.createElement('span');
      dataEvento.className = 'home-agenda-data';
      const referencia = dia || (i.inicio < dados.inicio ? dados.inicio : i.inicio);
      const [ano, mes, numero] = referencia.split('-');
      const meses = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
      const diaNumero = document.createElement('b'), mesNome = document.createElement('small');
      diaNumero.textContent = numero;
      mesNome.textContent = meses[Number(mes) - 1];
      dataEvento.setAttribute('aria-label', numero + '/' + mes + '/' + ano);
      dataEvento.append(diaNumero, mesNome);
      const detalhe = document.createElement('div');
      detalhe.className = 'home-agenda-detalhe';
      const titulo = document.createElement('strong'), horario = document.createElement('small'), info = document.createElement('small');
      const externo = typeof i.pessoa_externa === 'string' && i.registro.startsWith('google:');
      titulo.textContent = externo ? i.titulo.replace(/ · Google Agenda$/, '') : i.titulo;
      horario.className = 'home-agenda-periodo';
      const periodo = i.inicio !== i.fim
        ? i.inicio.split('-').reverse().join('/') + ' a ' + i.fim.split('-').reverse().join('/')
        : '';
      horario.textContent = [periodo, i.hora_inicio ? i.hora_inicio + (i.hora_fim ? ' às ' + i.hora_fim : '') : (periodo ? '' : 'Dia inteiro')].filter(Boolean).join(' · ');
      const loja = portalLojaAgenda(i, dados.lojas);
      info.textContent = [['feriado','facultativo'].includes(i.categoria) ? '' : i.nome, loja].filter(Boolean).join(' · ');
      detalhe.append(titulo, horario, info);
      if (externo) {
        const origem = document.createElement('small');
        origem.className = 'home-agenda-origem';
        origem.textContent = 'Google Agenda';
        detalhe.append(origem);
      }
      linha.append(dataEvento, detalhe);
      lista.append(linha);
    }
  }
  function moverDia(passo) {
    if (!dadosDia || !podeAcessar()) return;
    const d = new Date((dia || dadosDia.inicio) + 'T00:00:00Z');
    if (dia) d.setUTCDate(d.getUTCDate() + passo);
    const v = d.toISOString().slice(0, 10);
    if (v < dadosDia.inicio || v > dadosDia.fim) return;
    dia = v;
    renderDia();
  }
  anterior?.addEventListener('click', () => moverDia(-1));
  proximo?.addEventListener('click', () => moverDia(1));
  tituloDia?.addEventListener('click', () => {
    if (!dadosDia || !podeAcessar()) return;
    dia = dia ? '' : dadosDia.inicio;
    renderDia();
  });
  botao.addEventListener('click', () => {
    if (podeAcessar()) abrir();
  });
  return { sync, limpar };
}

// Painel complementar de solicitações: usa a mesma RPC e validação do histórico.
function portalCriarPreviaSolicitacoes({ post, sessao, contexto, podeAcessar, abrir }) {
  const painel = document.getElementById('homeSolicitacoesBloco');
  const lista = document.getElementById('homeSolicitacoesLista');
  const msg = document.getElementById('homeSolicitacoesMsg');
  let chave = null,
    geracao = 0;
  const escopo = () => JSON.stringify([contexto()?.perfil, contexto()?.acoes, contexto()?.lojas]);
  function limpar() {
    geracao++;
    chave = null;
    painel.hidden = true;
    lista.replaceChildren();
    msg.textContent = '';
  }
  async function sync({ adiar = false } = {}) {
    if (!podeAcessar()) {
      limpar();
      return;
    }
    const t = sessao(),
      s = escopo(),
      k = JSON.stringify([t, s]);
    painel.hidden = false;
    if (chave === k) return;
    if (adiar) {
      if (chave !== null) limpar();
      painel.hidden = false;
      return;
    }
    chave = k;
    const g = ++geracao;
    const vigente = () => g === geracao && t === sessao() && s === escopo() && podeAcessar();
    lista.replaceChildren();
    msg.textContent = 'Consultando solicitações...';
    try {
      const estados = ['Em andamento', 'Aguardando Financeiro'];
      const respostas = await Promise.all(
        estados.map((p_status) =>
          post(
            '/rest/v1/rpc/bigmais_exp_historico_dev6',
            {
              p_loja: null,
              p_tipo: null,
              p_status,
              p_limite: 5,
              p_antes: null,
              p_busca: null,
              p_elegiveis: false,
            },
            true
          )
        )
      );
      if (!vigente()) return;
      const itens = respostas.flatMap(({ data }) => {
        portalValidarHistoricoSolicitacoes(data);
        return data.registros;
      });
      const registros = itens.filter((r) => estados.includes(r.status)).slice(0, 5);
      msg.textContent = registros.length
        ? 'Até 5 solicitações abertas'
        : 'Nenhuma solicitação em andamento.';
      for (const r of registros) {
        const linha = document.createElement('div'),
          detalhe = document.createElement('div'),
          titulo = document.createElement('strong'),
          status = document.createElement('span');
        linha.className = 'home-agenda-linha';
        detalhe.className = 'home-agenda-detalhe';
        titulo.textContent = r.protocolo || r.tipo || 'Solicitação';
        status.className = 'status home-agenda-status';
        status.dataset.s = r.status;
        status.dataset.situacao = r.status;
        status.textContent = r.status;
        detalhe.append(titulo);
        linha.append(detalhe, status);
        lista.append(linha);
      }
    } catch {
      if (vigente()) msg.textContent = 'Prévia indisponível. Consulte o histórico completo.';
    }
  }
  document.getElementById('homeSolicitacoesAbrir').addEventListener('click', () => {
    if (podeAcessar()) abrir();
  });
  return { sync, limpar };
}
