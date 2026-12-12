'use strict';

const portalDiasJornada = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
function portalMinutosJornada(d) {
  const hora = (v) => typeof v === 'string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(v);
  const m = (v) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
  if (
    !hora(d.entrada) ||
    !hora(d.saida) ||
    d.entrada >= d.saida ||
    !!d.almoco !== !!d.retorno ||
    (d.almoco &&
      (!hora(d.almoco) ||
        !hora(d.retorno) ||
        !(d.entrada <= d.almoco && d.almoco < d.retorno && d.retorno <= d.saida)))
  )
    throw Error('Confira a sequência dos horários diurnos.');
  const n = m(d.saida) - m(d.entrada) - (d.almoco ? m(d.retorno) - m(d.almoco) : 0);
  if (n <= 0) throw Error('A carga líquida precisa ser positiva.');
  return n;
}
function portalValidarJornadaReal(d, p) {
  const data = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (
    !d ||
    d.pessoa !== p.id ||
    d.loja !== p.loja ||
    !data(d.hoje) ||
    !data(d.inicio_minimo) ||
    typeof d.pode_editar !== 'boolean' ||
    !/^[a-f0-9]{32}$/.test(d.revisao || '') ||
    !Array.isArray(d.versoes) ||
    d.versoes.length > 50
  )
    throw Error('Resposta de jornada inválida.');
  for (const v of d.versoes) {
    if (
      !data(v.inicio) ||
      (v.fim !== null && (!data(v.fim) || v.fim < v.inicio)) ||
      typeof v.ciclo_atual !== 'boolean' ||
      !Number.isFinite(Date.parse(v.criado_em)) ||
      !Array.isArray(v.dias) ||
      !v.dias.length ||
      v.dias.length > 7 ||
      new Set(v.dias.map((x) => x.dia)).size !== v.dias.length ||
      v.dias.some((x) => !Number.isInteger(x.dia) || x.dia < 1 || x.dia > 7) ||
      v.dias.reduce((s, x) => s + portalMinutosJornada(x), 0) !== v.minutos
    )
      throw Error('Histórico de jornada inválido.');
  }
  return d;
}
function portalDestinosCopiaJornada(origem, destino, marcados) {
  const dias =
    destino === 'uteis'
      ? [1, 2, 3, 4, 5]
      : destino === 'todos'
        ? [1, 2, 3, 4, 5, 6, 7]
        : destino === 'marcados'
          ? marcados
          : [Number(destino)];
  return [...new Set(dias)].filter((d) => Number.isInteger(d) && d >= 1 && d <= 7 && d !== origem);
}
function portalCriarJornadasReais({
  post,
  sessao,
  contexto,
  podeAcessar,
  ocupado,
  definirOcupado,
}) {
  const $ = (id) => document.getElementById(id),
    dlg = $('colJornadaDialog'),
    form = $('colJornadaForm');
  let pessoa = null,
    dados = null,
    geracao = 0,
    emCurso = false,
    assinatura = '',
    host = null,
    slot = null;
  const conteudo = $('colJornadaConteudo'),
    origemConteudo = conteudo.parentElement,
    referencia = conteudo.nextSibling;
  const aberto = () => (host ? host.open && slot && !slot.hidden : dlg.open);
  const escopo = () => JSON.stringify([contexto()?.perfil, contexto()?.acoes, contexto()?.lojas]);
  const podeConsultar = () => podeAcessar() && contexto()?.acoes?.includes('consultar_jornadas');
  const vigente = (t, g) =>
    sessao() === t && g === geracao && podeConsultar() && assinatura === escopo() && aberto();
  const duracao = (n) => Math.floor(n / 60) + 'h' + String(n % 60).padStart(2, '0');
  const data = (v) => (v ? v.split('-').reverse().join('/') : '—');
  const diaSeguinte = (v) => {
    const d = new Date(v + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  };
  function limpar() {
    geracao++;
    pessoa = null;
    dados = null;
    assinatura = '';
    if (dlg.open) dlg.close();
    if (host) {
      origemConteudo.insertBefore(conteudo, referencia);
      host = null;
      slot = null;
    }
    $('colJornadaNome').textContent = '';
    $('colJornadaMsg').textContent = '';
    $('colJornadaHistorico').replaceChildren();
    $('colJornadaDias').replaceChildren();
    $('colJornadaTotal').textContent = '';
    form.reset();
    form.hidden = true;
  }
  function sync() {
    if (!aberto()) return;
    if (!podeConsultar() || assinatura !== escopo()) {
      limpar();
      return;
    }
    for (const el of form.querySelectorAll('input,select,button'))
      el.disabled = ocupado() || emCurso || !dados?.pode_editar;
    $('colJornadaFechar').disabled = emCurso;
  }
  function ler() {
    return [...$('colJornadaDias').querySelectorAll('tr')]
      .filter((tr) => tr.querySelector('input[type=checkbox]').checked)
      .map((tr) => {
        const [entrada, almoco, retorno, saida] = [...tr.querySelectorAll('input[type=time]')].map(
          (i) => i.value
        );
        return { dia: Number(tr.dataset.dia), entrada, almoco, retorno, saida };
      });
  }
  function calcular() {
    let total = 0,
      invalido = false;
    for (const tr of $('colJornadaDias').querySelectorAll('tr')) {
      const [check, ...horas] = tr.querySelectorAll('input');
      const [entrada, almoco, retorno, saida] = horas.map((i) => i.value);
      for (const i of horas)
        i.disabled = !check.checked || ocupado() || emCurso || !dados?.pode_editar;
      let valor = '—';
      if (check.checked)
        try {
          const n = portalMinutosJornada({ entrada, almoco, retorno, saida });
          total += n;
          valor = duracao(n);
        } catch {
          invalido = true;
          valor = 'Confira';
        }
      tr.lastElementChild.textContent = valor;
      tr.dataset.trabalha = String(check.checked);
    }
    $('colJornadaQtd').textContent = String(ler().length);
    $('colJornadaCarga').textContent = invalido ? 'Confira' : duracao(total);
    $('colJornadaTotal').textContent = invalido
      ? 'Confira os dias marcados.'
      : 'Carga semanal líquida: ' + duracao(total);
  }
  function montar(d) {
    dados = portalValidarJornadaReal(d, pessoa);
    const historico = $('colJornadaHistorico');
    historico.replaceChildren();
    for (const v of dados.versoes) {
      const box = document.createElement('details'),
        titulo = document.createElement('summary');
      const situacao = !v.ciclo_atual
        ? 'Vínculo anterior'
        : pessoa.fim && pessoa.fim <= dados.hoje
          ? 'Vínculo encerrado'
          : v.inicio > dados.hoje
            ? 'Programada'
            : v.fim && v.fim < dados.hoje
              ? 'Anterior'
              : 'Vigente';
      titulo.textContent =
        situacao +
        ' · ' +
        data(v.inicio) +
        ' a ' +
        (v.fim ? data(v.fim) : 'sem fim definido') +
        ' · ' +
        duracao(v.minutos) +
        '/semana';
      box.append(titulo);
      for (const x of v.dias) {
        const p = document.createElement('p');
        p.textContent =
          portalDiasJornada[x.dia - 1] +
          ': ' +
          x.entrada +
          ' – ' +
          x.saida +
          (x.almoco ? ' · intervalo ' + x.almoco + ' – ' + x.retorno : '') +
          ' · ' +
          duracao(portalMinutosJornada(x));
        box.append(p);
      }
      const criado = document.createElement('p');
      criado.className = 'nota';
      criado.textContent =
        'Registrada em ' +
        new Date(v.criado_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      box.append(criado);
      historico.append(box);
    }
    if (!dados.versoes.length) historico.textContent = 'Nenhuma jornada cadastrada.';
    form.hidden = !dados.pode_editar;
    if (!dados.pode_editar) return;
    const ultima = dados.versoes
      .filter((v) => v.ciclo_atual)
      .sort((a, b) => b.inicio.localeCompare(a.inicio))[0];
    const min =
      ultima && ultima.inicio >= dados.inicio_minimo
        ? diaSeguinte(ultima.inicio)
        : dados.inicio_minimo;
    $('colJornadaInicio').min = min;
    $('colJornadaInicio').value = min;
    const tbody = $('colJornadaDias');
    tbody.replaceChildren();
    for (let i = 1; i <= 7; i++) {
      const tr = tbody.insertRow();
      tr.dataset.dia = i;
      const anterior = ultima?.dias.find((x) => x.dia === i);
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = !!anterior;
      check.setAttribute('aria-label', 'Trabalha ' + portalDiasJornada[i - 1]);
      tr.insertCell().append(check);
      tr.insertCell().textContent = portalDiasJornada[i - 1];
      for (const [k, rotulo] of [
        ['entrada', 'Entrada'],
        ['almoco', 'Almoço'],
        ['retorno', 'Retorno'],
        ['saida', 'Saída'],
      ]) {
        const el = document.createElement('input');
        el.type = 'time';
        el.value = anterior?.[k] || '';
        el.setAttribute('aria-label', portalDiasJornada[i - 1] + ' ' + rotulo);
        tr.insertCell().append(el);
      }
      tr.insertCell().textContent = '—';
    }
    $('colJornadaOrigem').replaceChildren(
      ...portalDiasJornada.map((nome, i) => new Option(nome, String(i + 1)))
    );
    calcular();
  }
  async function abrir(p, destino = null, janela = null) {
    if (!podeConsultar() || ocupado() || emCurso) return;
    const manter = aberto() && pessoa?.id === p.id && host === janela;
    if (!manter) {
      limpar();
      host = janela;
      slot = destino;
      if (host) slot.append(conteudo);
      else dlg.showModal();
    } else {
      geracao++;
      dados = null;
    }
    pessoa = p;
    assinatura = escopo();
    $('colJornadaNome').textContent = p.nome;
    const t = sessao(),
      g = geracao;
    emCurso = true;
    definirOcupado(true);
    $('colJornadaMsg').textContent = 'Consultando jornadas...';
    try {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_colaboradores_jornada_listar_v1',
        { p_pessoa: p.id },
        true
      );
      if (vigente(t, g)) {
        montar(data);
        $('colJornadaMsg').textContent = '';
      }
    } catch (err) {
      if (vigente(t, g)) $('colJornadaMsg').textContent = err.message || 'Consulta indisponível.';
    } finally {
      emCurso = false;
      definirOcupado(false);
      sync();
      if (aberto() && dados) calcular();
    }
  }
  $('colJornadaDias').addEventListener('input', calcular);
  $('colJornadaCopiar').onclick = () => {
    if (!aberto() || !podeConsultar() || ocupado() || emCurso || !dados?.pode_editar) return;
    const rows = [...$('colJornadaDias').querySelectorAll('tr')],
      origem = Number($('colJornadaOrigem').value);
    const src = rows.find((tr) => Number(tr.dataset.dia) === origem);
    if (!src || !src.querySelector('input[type=checkbox]').checked) {
      $('colJornadaMsg').textContent = 'Marque o dia de origem e preencha seus horários.';
      return;
    }
    const horas = [...src.querySelectorAll('input[type=time]')].map((i) => i.value);
    try {
      portalMinutosJornada({
        entrada: horas[0],
        almoco: horas[1],
        retorno: horas[2],
        saida: horas[3],
      });
    } catch (err) {
      $('colJornadaMsg').textContent = err.message;
      return;
    }
    const alvos = portalDestinosCopiaJornada(
      origem,
      $('colJornadaDestino').value,
      ler().map((d) => d.dia)
    );
    const destinos = rows.filter((tr) => alvos.includes(Number(tr.dataset.dia)));
    if (!destinos.length) {
      $('colJornadaMsg').textContent = 'Nenhum outro dia selecionado.';
      return;
    }
    if (
      destinos.some((tr) =>
        [...tr.querySelectorAll('input[type=time]')].some((i, k) => i.value && i.value !== horas[k])
      ) &&
      !confirm('Substituir os horários já preenchidos nos dias de destino?')
    )
      return;
    for (const tr of destinos) {
      tr.querySelector('input[type=checkbox]').checked = true;
      [...tr.querySelectorAll('input[type=time]')].forEach((i, k) => (i.value = horas[k]));
    }
    calcular();
    $('colJornadaMsg').textContent = 'Horários copiados. Confira e salve a nova jornada.';
  };
  $('colJornadaFechar').onclick = () => {
    if (!emCurso) limpar();
  };
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (!emCurso) limpar();
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!pessoa || !dados?.pode_editar || !podeConsultar() || ocupado() || emCurso) return;
    let dias;
    try {
      dias = ler();
      if (!dias.length) throw Error('Marque ao menos um dia.');
      dias.forEach(portalMinutosJornada);
    } catch (err) {
      $('colJornadaMsg').textContent = err.message;
      return;
    }
    const inicio = $('colJornadaInicio').value;
    if (!inicio || inicio < $('colJornadaInicio').min) {
      $('colJornadaMsg').textContent = 'Confira a data de vigência.';
      return;
    }
    if (
      !confirm(
        'Salvar nova jornada a partir de ' +
          data(inicio) +
          '? Os horários anteriores serão preservados.'
      )
    )
      return;
    const p = pessoa,
      t = sessao(),
      g = geracao;
    let atualizar = false;
    emCurso = true;
    definirOcupado(true);
    $('colJornadaMsg').textContent = 'Salvando jornada...';
    try {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_colaboradores_jornada_salvar_v1',
        { p_pessoa: p.id, p_revisao: dados.revisao, p_inicio: inicio, p_dias: dias },
        true
      );
      if (!vigente(t, g)) return;
      if (data?.pessoa !== p.id || data.inicio !== inicio) throw Error('Gravação não confirmada.');
      atualizar = true;
    } catch (err) {
      if (vigente(t, g)) {
        dados = null;
        form.hidden = true;
        $('colJornadaMsg').textContent =
          (err.message || 'Gravação não confirmada.') +
          ' Feche e reabra a jornada antes de tentar novamente.';
      }
    } finally {
      emCurso = false;
      definirOcupado(false);
      sync();
    }
    if (atualizar && vigente(t, g)) {
      await abrir(p, slot, host);
      if (aberto() && dados)
        $('colJornadaMsg').textContent = 'Jornada salva. Histórico preservado.';
    }
  };
  return { abrir, limpar, sync, podeConsultar };
}
