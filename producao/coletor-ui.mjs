import { unidadesNaObservacao } from './mapas-producao.mjs?v=v7.3.0-r9';
// Formato observado: 2 + identificação de 6 + campo variável de 5 + DV.
// O campo variável pode representar preço ou peso: nunca usá-lo para preencher quantidade.
export function interpretarEtiquetaBalanca(codigo) {
  if (typeof codigo !== 'string' || !/^2\d{12}$/.test(codigo)) return null;
  const dv =
    (10 - ([...codigo.slice(0, 12)].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0) % 10)) %
    10;
  if (dv !== Number(codigo[12])) return { valida: false };
  return {
    valida: true,
    identificacao: codigo.slice(1, 7),
    identificacao5: codigo.slice(1, 6),
    campoVariavel: codigo.slice(7, 12),
    codigo,
  };
}
// Alguns equipamentos imprimem 2 + PLU de 5 dígitos + campo variável de 6 + DV.
// O último dígito do EAN curto cadastrado não compõe o PLU.
export function eanCurtoCorrespondeEtiqueta(ean, etiqueta) {
  if (!etiqueta?.valida || typeof ean !== 'string' || !/^\d+$/.test(ean)) return false;
  const normalizar = (v) => v.replace(/^0+/, '');
  if (normalizar(ean) && normalizar(ean).length<=6 && normalizar(ean)===normalizar(etiqueta.identificacao)) return true;
  const significativo = normalizar(ean);
  const plu = normalizar(etiqueta.identificacao5);
  return (
    significativo.length >= 2 &&
    significativo.length <= 6 &&
    plu !== '' &&
    normalizar(ean.slice(0, -1)) === plu
  );
}
// EAN/GTIN pode chegar com zeros de preenchimento. Nunca normalizar SKU.
export function eanEquivalente(a,b) {
  return typeof a==='string' && typeof b==='string' &&
    /^[0-9]{1,14}$/.test(a) && /^[0-9]{1,14}$/.test(b) &&
    a.replace(/^0+/,'')!=='' && a.replace(/^0+/,'')===b.replace(/^0+/,'');
}
export function localizarBipe(grupos, codigo) {
  // SKU é literal. EANs equivalentes entram no mesmo conjunto para bloquear colisões.
  if (/^0+$/.test(codigo)) return {grupos:[],etiqueta:null,erro:'Código zerado inválido.'};
  const exatos = grupos.filter(g=>g.some(i=>i.sku===codigo || (i.ean===codigo && !/^0+$/.test(i.ean)) || eanEquivalente(i.ean,codigo)));
  if (exatos.length) return { grupos: exatos, etiqueta: null };
  const etiqueta = interpretarEtiquetaBalanca(codigo);
  if (!etiqueta?.valida)
    return {
      grupos: [],
      etiqueta,
      erro: etiqueta ? 'Etiqueta inválida: confira o código de barras.' : null,
    };
  const encontrados = grupos.filter(
    (g) =>
      g.length &&
      g.every(
        (i) =>
          ['KG', 'UN'].includes(i.unidade_designada) &&
          i.piloto_real === true && eanCurtoCorrespondeEtiqueta(i.ean, etiqueta)
      )
  );
  return {
    grupos: encontrados,
    etiqueta,
    erro: encontrados.length
      ? null
      : 'Etiqueta de balança reconhecida, mas sem produto vinculado nesta designação.',
  };
}

// Preferência de substituição do pedido, importada de Rotas. Nunca inferir autorização.
export function preferenciaTroca(i) {
  const codigo=String(i?.opcao_troca??'').trim().toUpperCase();
  if(codigo==='CANCELAR')return {codigo,rotulo:'Cancelar item',classe:'cancelar',orientacao:'Em caso de falta, registre a divergência sem sugerir substituto.'};
  if(codigo==='TROCAR')return {codigo,rotulo:'Troca autorizada',classe:'autorizar',orientacao:'Pode informar uma sugestão de substituto.'};
  if(codigo==='LIGAR')return {codigo,rotulo:'Entrar em contato',classe:'contato',orientacao:'Se necessário, informe uma sugestão para avaliação do cliente. Não equivale a autorização.'};
  return {codigo:'',rotulo:'Preferência não informada',classe:'desconhecida',orientacao:'Confira a orientação do pedido com o atendimento; não presuma autorização.'};
}
export function sugestaoPermitida(i) { return preferenciaTroca(i).codigo!=='CANCELAR'; }
export function sugestaoParaBaixa(i,tipo,editando,confirmada) {
  if(!['PARCIAL','FALTA'].includes(tipo))return '';
  if(!sugestaoPermitida(i))return editando?i.sugestao_sku||'':'';
  return confirmada?.sku||'';
}
// Coletor DEV. Cada baixa é confirmada pelo servidor para um único pedido.
// Referência monetária da linha do pedido, nunca do agrupamento por SKU.
// VALOR já é o total informado na origem; não aplicar o desconto novamente.
export function referenciaPrecoPedido(item) {
  const decimal = (v) => {
    if (typeof v !== 'number' && (typeof v !== 'string' || !/^\d+(?:\.\d+)?$/.test(v))) return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 && n <= 999999999999.99 ? n : null;
  };
  const moeda = (n) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n);
  const qtd = decimal(item?.qtd_origem);
  const total = decimal(item?.valor_origem);
  const informado = decimal(item?.preco_venda);
  const unidade = item?.unidade;
  if (!['UN', 'KG'].includes(unidade)) return 'Preço do pedido indisponível';
  const un = unidade === 'KG' ? 'kg' : 'un';
  const partes = [];
  if (total !== null && qtd !== null && qtd > 0) {
    const efetivo = total / qtd;
    const arredondado = Math.round(efetivo * 100) / 100;
    partes.push((Math.abs(efetivo - arredondado) > 1e-8 ? '≈ ' : '') + moeda(efetivo) + '/' + un);
  } else if (informado !== null) {
    partes.push('Preço informado: ' + moeda(informado) + '/' + un);
  } else {
    partes.push('Preço por ' + un + ' indisponível');
  }
  const quantidade =
    qtd !== null
      ? ' (' +
        new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(qtd) +
        ' ' +
        un +
        ')'
      : '';
  partes.push(
    'Total do item' + quantidade + ': ' + (total === null ? 'indisponível' : moeda(total))
  );
  return partes.join(' · ');
}

// A observação explícita informa a quantidade comprada; o peso médio é apenas
// uma referência calculada da mesma linha do pedido, nunca do catálogo/SKU.
export function referenciaUnidadesPeso(i) {
  if (i?.unidade_designada !== 'KG') return null;
  const unidades = unidadesNaObservacao(i.observacao);
  if (unidades === null) return null;
  const valido = (v) =>
    (typeof v === 'number' || (typeof v === 'string' && /^\d+(?:\.\d{1,3})?$/.test(v))) &&
    Number.isFinite(Number(v)) &&
    Number(v) > 0 &&
    Number(v) <= 99999999999.999;
  const peso = valido(i.qtd_origem) ? Number(i.qtd_origem) : null;
  const inteira =
    peso !== null &&
    valido(i.quantidade_designada) &&
    Math.round(Number(i.quantidade_designada) * 1000) === Math.round(peso * 1000) &&
    !i.complemento_de &&
    !i.item_cortado &&
    i.situacao_separacao !== 'REVISAR';
  return { unidades, peso, mediaGramas: peso === null ? null : (peso * 1000) / unidades, inteira };
}
export function totalUnidadesPeso(grupo) {
  if (!grupo.length) return null;
  const refs = grupo.map(referenciaUnidadesPeso);
  if (!refs.every((r) => r?.inteira)) return null;
  return refs.reduce((n, r) => n + r.unidades, 0);
}
// Somar peças somente de linhas integrais e sem revisão; as demais
// podem ter quantidades alteradas e não devem gerar instruções imprecisas.
export function resumoUnidadesPesoParcial(grupo) {
  let unidades=0, pesoMil=0;
  if (!grupo.length) return null;
  for (const i of grupo) {
    if (i?.unidade_designada !== 'KG' || i.complemento_de || i.item_cortado || i.situacao_separacao==='REVISAR') return null;
    const ref=referenciaUnidadesPeso(i);
    if (ref) {
      if (!ref.inteira) return null;
      unidades+=ref.unidades;
    } else {
      const q=Number(i.quantidade_designada);
      if (!/^\d{1,11}(?:\.\d{1,3})?$/.test(String(i.quantidade_designada)) || !Number.isFinite(q) || q<=0) return null;
      pesoMil+=Math.round(q*1000);
    }
    if (!Number.isSafeInteger(unidades)||!Number.isSafeInteger(pesoMil)) return null;
  }
  return unidades>0 && pesoMil>0 ? {unidades,pesoSemUnidades:pesoMil/1000} : null;
}
export function textoReferenciaUnidadesPeso(i) {
  const r = referenciaUnidadesPeso(i);
  if (!r)
    return i?.unidade_designada === 'KG'
      ? 'Unidades não informadas no pedido. Use o peso designado.'
      : '';
  const nf = (v, casas = 0) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas });
  return (
    (r.inteira ? 'Separar: ' : 'Solicitado no pedido: ') +
    nf(r.unidades) +
    (r.unidades === 1 ? ' unidade' : ' unidades') +
    (r.peso === null
      ? ' · Peso previsto indisponível'
      : ' · Peso previsto do pedido: ' + nf(r.peso, 3) + ' kg') +
    (r.mediaGramas === null ? '' : ' · Peso médio estimado: ' + nf(r.mediaGramas, 1) + ' g/un') +
    (r.inteira ? '' : ' · Confira o peso designado; não presume unidades restantes.')
  );
}
export function gruposColetor(itens) {
  const m = new Map();
  for (const i of itens) {
    const k = JSON.stringify([i.sku, i.unidade_designada]);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(i);
  }
  const cmp = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'pt-BR', { numeric: true });
  return [...m.values()]
    .map((g) => g.sort((a, b) => cmp(a.pedido_id, b.pedido_id) || cmp(a.item_id, b.item_id)))
    .sort((a, b) => cmp(a[0].descricao, b[0].descricao) || cmp(a[0].sku, b[0].sku));
}
// Digitação de pesáveis: os algarismos representam gramas e a vírgula
// permanece a três casas do fim. Não converte valores inválidos em outro peso.
export function mascaraPesoDigitado(valor) {
  if (typeof valor !== 'string' || !/^[0-9,]*$/.test(valor) || (valor.match(/,/g) || []).length > 1)
    return null;
  const digitos = valor.replace(',', '').replace(/^0+(?=\d)/, '');
  if (!digitos) return '';
  if (digitos.length > 14) return null;
  const d = digitos.padStart(4, '0');
  return d.slice(0, -3) + ',' + d.slice(-3);
}
// Valores já expressos em KG (correção, integral ou colagem decimal)
// não podem sofrer novamente o deslocamento da vírgula.
export function formatarPesoExistente(valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  const s = String(valor).trim();
  if (!/^\d{1,11}(?:[.,]\d{1,3})?$/.test(s)) return null;
  const [inteiro, fracao = ''] = s.split(/[.,]/);
  return inteiro.replace(/^0+(?=\d)/, '') + ',' + fracao.padEnd(3, '0');
}
export function situacaoQuantidade(valor, max, un) {
  const v = String(valor).trim().replace(',', '.');
  if (
    !/^\d{1,11}(\.\d{1,3})?$/.test(v) ||
    (un !== 'KG' && Number(v) > Number(max)) ||
    (un === 'UN' && !Number.isInteger(Number(v)))
  )
    return null;
  return {
    valor: v,
    tipo:
      Number(v) === 0
        ? 'FALTA'
        : Number(v) < Number(max)
          ? 'PARCIAL'
          : Number(v) > Number(max)
            ? 'SUPERIOR'
            : 'INTEGRAL',
  };
}
export function estadoFisico(i) {
  if (i.situacao_separacao !== 'REVISAR') return i.situacao_separacao;
  if (i.estado_fisico_local) return i.estado_fisico_local;
  if (i.concluido_em && i.quantidade_separada != null)
    return Number(i.quantidade_separada) >= Number(i.quantidade_designada)
      ? 'SEPARADO'
      : 'DIVERGENCIA';
  return i.iniciado_em ? 'EM_SEPARACAO' : 'DESIGNADO';
}
export function assinaturaFisica(i) {
  const num = (v) => (v == null ? null : Number(v));
  return [
    i.designacao_id,
    i.item_id,
    i.sku,
    i.pedido_id,
    i.unidade_designada,
    num(i.quantidade_designada),
    estadoFisico(i),
    num(i.quantidade_separada),
    i.motivo_divergencia || '',
    i.sugestao_sku || '',
    Number(i.revisao_execucao || 0),
    !!i.finalizado_em,
  ];
}
export function situacaoDesignacao(g) {
  if (g[0]?.finalizacao_pendente) return 'sincronizacao';
  if (g[0]?.finalizado_em) return 'finalizadas';
  if (g.some((i) => i.situacao_separacao === 'REVISAR')) return 'andamento';
  if (g.length && g.every((i) => ['SEPARADO', 'DIVERGENCIA'].includes(i.situacao_separacao)))
    return 'concluidas';
  if (
    g.some(
      (i) =>
        i.iniciado_coletor_em ||
        i.iniciado_em ||
        ['EM_SEPARACAO', 'SEPARADO', 'DIVERGENCIA'].includes(i.situacao_separacao)
    )
  )
    return 'andamento';
  return 'pendentes';
}
export function designacaoVisivelColetor(g, agora = new Date()) {
  if (!g.length) return false;
  if (g.some(i => i.finalizacao_pendente || i.sincronizacao_pendente)) return true;
  if (situacaoDesignacao(g) !== 'finalizadas') return true;
  const dataLocal = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
  const fim = new Date(g[0].finalizado_em);
  return !Number.isNaN(fim.getTime()) && dataLocal.format(fim) === dataLocal.format(agora);
}
export function filtrarDesignacoesColetor(itens, agora = new Date()) {
  const m = new Map();
  for (const i of itens) {
    if (!m.has(i.designacao_id)) m.set(i.designacao_id, []);
    m.get(i.designacao_id).push(i);
  }
  return [...m.values()].filter(g => designacaoVisivelColetor(g, agora)).flat();
}
export function listarDesignacoes(itens, filtro = 'ativas', agora = new Date()) {
  const m = new Map();
  for (const i of filtrarDesignacoesColetor(itens, agora)) {
    if (!m.has(i.designacao_id)) m.set(i.designacao_id, []);
    m.get(i.designacao_id).push(i);
  }
  const grupos = [...m.values()],
    ativas = grupos.filter((g) => situacaoDesignacao(g) !== 'finalizadas'),
    historico = grupos.filter((g) => situacaoDesignacao(g) === 'finalizadas');
  const ordem = { andamento: 0, pendentes: 1, concluidas: 2, sincronizacao: 3, finalizadas: 4 };
  const vis = (filtro === 'finalizadas' ? historico : ativas).slice().sort((a, b) => {
    if (filtro === 'finalizadas')
      return (
        String(b[0].finalizado_em || '').localeCompare(String(a[0].finalizado_em || '')) ||
        String(b[0].designacao_id).localeCompare(String(a[0].designacao_id), 'pt-BR', {
          numeric: true,
        })
      );
    return (
      ordem[situacaoDesignacao(a)] - ordem[situacaoDesignacao(b)] ||
      String(a[0].designacao_id).localeCompare(String(b[0].designacao_id), 'pt-BR', {
        numeric: true,
      })
    );
  });
  return { ativas: ativas.length, finalizadas: historico.length, vis };
}
// Retorno ao leitor somente durante uma designação visível e livre de diálogos.
export function focarCampoBipe(
  campo,
  { ativo, ocupado, trabalhoVisivel, modalAberto, selecionar = true }
) {
  if (!ativo || ocupado || !trabalhoVisivel || modalAberto || campo.disabled || !campo.isConnected)
    return false;
  campo.focus({ preventScroll: true });
  if (selecionar) campo.select();
  return true;
}
// Feedback local, sem arquivos de áudio, rede ou interferência na baixa.
export function criarFeedbackLeitura(ambiente = globalThis) {
  let audio = null,
    ativo = true,
    fechado = false,
    geracao = 0;
  const vibrar = (padrao) => {
    try {
      return ambiente.navigator?.vibrate?.(padrao) === true;
    } catch {
      return false;
    }
  };
  function preparar() {
    if (fechado || !ativo) return null;
    try {
      const Audio = ambiente.AudioContext || ambiente.webkitAudioContext;
      if (!Audio) return null;
      if (!audio) audio = new Audio();
      if (audio.state === 'suspended') {
        return Promise.resolve(audio.resume())
          .then(() => audio.state === 'running')
          .catch(() => false);
      }
      return audio.state === 'running' ? Promise.resolve(true) : null;
    } catch {
      return null;
    }
  }
  function emitir(ok) {
    if (fechado || !ativo) return;
    const seq = ++geracao;
    const vibracaoAceita = vibrar(ok ? 180 : [220, 100, 220]);
    const pronto = preparar();
    if (!pronto) return vibracaoAceita;
    pronto
      .then((permitido) => {
        if (
          !permitido ||
          fechado ||
          !ativo ||
          seq !== geracao ||
          !audio ||
          audio.state !== 'running'
        )
          return;
        try {
          const agora = audio.currentTime + 0.005;
          const tons = ok
            ? [[1800, 0, 0.1]]
            : [
                [720, 0, 0.13],
                [440, 0.2, 0.16],
              ];
          for (const [hz, atraso, duracao] of tons) {
            const oscilador = audio.createOscillator();
            const ganho = audio.createGain();
            const inicio = agora + atraso,
              fim = inicio + duracao;
            oscilador.type = 'triangle';
            oscilador.frequency.setValueAtTime(hz, inicio);
            ganho.gain.setValueAtTime(0, inicio);
            ganho.gain.linearRampToValueAtTime(0.38, inicio + 0.006);
            ganho.gain.setValueAtTime(0.38, fim - 0.025);
            ganho.gain.linearRampToValueAtTime(0, fim);
            oscilador.connect(ganho);
            ganho.connect(audio.destination);
            oscilador.onended = () => {
              oscilador.disconnect();
              ganho.disconnect();
            };
            oscilador.start(inicio);
            oscilador.stop(fim + 0.005);
          }
        } catch {}
      })
      .catch(() => {});
    return vibracaoAceita;
  }
  return {
    preparar,
    emitir,
    habilitar(valor) {
      ativo = Boolean(valor);
      ++geracao;
      if (!ativo) vibrar(0);
    },
    fechar() {
      if (fechado) return;
      fechado = true;
      ++geracao;
      vibrar(0);
      try {
        Promise.resolve(audio?.close()).catch(() => {});
      } catch {}
      audio = null;
    },
  };
}
export function abrirColetor({ host, atual, request, receberAtualizacao, modoOffline = false, designacaoInicial = '', aoMudarDesignacao }) {
  const el = (tag, t, cls) => {
    const e = document.createElement(tag);
    if (t != null) e.textContent = t;
    if (cls) e.className = cls;
    return e;
  };
  const bot = (t, fn, cls = 'sec') => {
    const b = el('button', t, cls);
    b.type = 'button';
    b.addEventListener('click', (e) => {
      // Ações síncronas, inclusive cancelamento de confirmações.
      // As operações assíncronas restauram o foco ao destravar a interface.
      try {
        fn(e);
      } finally {
        foco();
      }
    });
    return b;
  };
  const label = (t, c) => {
    const l = el('label', t);
    l.append(c);
    return l;
  };
  const opt = (v, t) => {
    const o = el('option', t);
    o.value = v;
    return o;
  };
  const fmt = (n, u) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 }) + ' ' + u;
  const total = (g) =>
    fmt(
      g.reduce((s, i) => s + Math.round(Number(i.quantidade_designada) * 1000), 0) / 1000,
      g[0].unidade_designada
    );
  const aberto = (i) => ['DESIGNADO', 'EM_SEPARACAO'].includes(i.situacao_separacao),
    feito = (i) => ['SEPARADO', 'DIVERGENCIA'].includes(estadoFisico(i));
  const status = (i) =>
    i.situacao_separacao === 'SEPARADO'
      ? i.unidade_designada === 'KG' &&
        Number(i.quantidade_separada) > Number(i.quantidade_designada)
        ? 'Concluído · peso superior'
        : 'Concluído'
      : i.situacao_separacao === 'DIVERGENCIA'
        ? Number(i.quantidade_separada) === 0
          ? 'Falta / Corte'
          : 'Parcial'
        : i.situacao_separacao === 'REVISAR'
          ? 'Revisar origem'
          : 'Pendente';
  const root = el('div', null, 'coletor-dev'),
    inicio = el('section', null, 'painel coletor-escolha'),
    trabalho = el('section', null, 'coletor-trabalho'),
    info = el('p', null, 'coletor-msg'),
    lista = el('div', null, 'coletor-lista'),
    cartoes = el('div', null, 'coletor-designacoes'),
    perfil = el('p', null, 'nota'),
    busca = el('input'),
    progresso = el('span'),
    abas = el('div', null, 'coletor-abas'),
    rodape = el('div', null, 'coletor-rodape');
  let retomarDesignacao = designacaoInicial,
    itens = [],
    designacao = '',
    filtro = 'pendentes',
    filtroDesignacao = 'ativas',
    ocupado = false,
    encerrado = false,
    ctrl = null,
    modal = null,
    modalFechar = null,
    listaValida = false;
  const feedback = criarFeedbackLeitura();
  const vivo = () => !encerrado && atual(),
    daDesignacao = () => itens.filter((i) => i.designacao_id === designacao);
  info.setAttribute('role', 'status');
  info.setAttribute('aria-live', 'polite');
  const atualizar = bot('Atualizar', () => carregar(), 'sec coletor-atualizar-designacoes');
  async function abrirDesignacao(id) {
    if (!listaValida || ocupado) return;
    const g = itens.filter((i) => i.designacao_id === id);
    if (!designacaoVisivelColetor(g)) { renderEscolha(); return; }
    const sit = situacaoDesignacao(g);
    if (
      sit === 'pendentes' ||
      (modoOffline && !g[0]?.iniciado_coletor_em && !g[0]?.finalizado_em)
    ) {
      const ok = await gravar('coletor_abrir', { designacao_id: id }, 'Separação iniciada.');
      if (!ok || !vivo()) return;
    }
    designacao = id;
    const atualizadas = daDesignacao();
    if (!atualizadas.length) {
      designacao = '';
      renderEscolha();
      return;
    }
    filtro = ['finalizadas', 'concluidas', 'sincronizacao'].includes(
      situacaoDesignacao(atualizadas)
    )
      ? 'concluidos'
      : 'pendentes';
    aoMudarDesignacao?.(designacao);
    inicio.hidden = true;
    trabalho.hidden = false;
    render();
    root.scrollIntoView({ block: 'start' });
    foco();
  }
  const estados = el('div', null, 'coletor-filtros-designacoes'),
    filtrosDesignacao = [];
  const nomesEstado = {
    pendentes: 'A iniciar',
    andamento: 'Em andamento',
    concluidas: 'Concluída',
    finalizadas: 'Finalizada',
    sincronizacao: 'A sincronizar',
  };
  for (const [k, t] of [
    ['ativas', 'Ativas'],
    ['finalizadas', 'Finalizadas'],
  ]) {
    const b = bot(t, () => {
      filtroDesignacao = k;
      renderEscolha();
    });
    b.dataset.estado = k;
    estados.append(b);
    filtrosDesignacao.push(b);
  }
  const topoEscolha = el('div', null, 'coletor-escolha-topo');
  const tituloEscolha = el('div');
  tituloEscolha.append(el('h2', 'Minhas designações'), perfil);
  topoEscolha.append(tituloEscolha, atualizar);
  inicio.append(topoEscolha, estados, cartoes);
  busca.type = 'text';
  busca.inputMode = 'none';
  busca.autocomplete = 'off';
  busca.autocapitalize = 'off';
  busca.spellcheck = false;
  busca.placeholder = 'Bipe ou digite SKU / EAN';
  busca.maxLength = 64;
  let usarTeclado = false;
  const teclado = el('input');
  teclado.type = 'checkbox';
  function modoTeclado(ativo) {
    usarTeclado = Boolean(ativo);
    teclado.checked = usarTeclado;
    busca.inputMode = usarTeclado ? 'text' : 'none';
  }
  teclado.addEventListener('change', () => {
    modoTeclado(teclado.checked);
    foco();
  });
  const barra = el('div', null, 'painel coletor-bipe'),
    bipeLinha = el('div', null, 'coletor-bipe-linha'),
    bipeMeta = el('div', null, 'coletor-bipe-meta'),
    localizar = bot('Localizar', () => bipar(), 'primario');
  busca.setAttribute('aria-label', 'Identificar produto por SKU ou EAN');
  localizar.setAttribute('aria-label', 'Localizar produto');
  bipeLinha.append(busca, localizar);
  const tecladoLabel = label('Teclado virtual', teclado);
  tecladoLabel.classList.add('coletor-teclado');
  const retornoLeitura = el('input');
  retornoLeitura.type = 'checkbox';
  retornoLeitura.checked = true;
  retornoLeitura.addEventListener('change', () => {
    feedback.habilitar(retornoLeitura.checked);
    if (retornoLeitura.checked) feedback.preparar();
    foco();
  });
  const retornoLabel = label('Som/vibração', retornoLeitura);
  retornoLabel.classList.add('coletor-teclado');
  const testarRetorno = bot('Testar som/vibração', () => {
    feedback.habilitar(retornoLeitura.checked);
    if (!retornoLeitura.checked) {
      mensagem('Ative Som/vibração para testar.');
    } else {
      const aceito = feedback.emitir(true);
      mensagem(
        aceito
          ? 'Teste enviado: confira o som e a vibração.'
          : 'Vibração indisponível ou bloqueada pelo navegador. Confira as configurações do coletor.'
      );
    }
    foco();
  });
  testarRetorno.classList.add('coletor-teste-retorno');
  testarRetorno.textContent = 'Testar som/vibração';
  bipeMeta.append(tecladoLabel, retornoLabel, testarRetorno, progresso);
  barra.append(bipeLinha, bipeMeta);
  function voltarDesignacoes(aposFinalizar = false) {
    designacao = '';
    retomarDesignacao = '';
    aoMudarDesignacao?.('');
    trabalho.hidden = true;
    inicio.hidden = false;
    busca.value = '';
    if (aposFinalizar) filtroDesignacao = 'ativas';
    renderEscolha();
    if (aposFinalizar) root.scrollIntoView({ block: 'start' });
  }
  const voltar = bot('Trocar designação', () => {
    if (ocupado) return;
    voltarDesignacoes();
  });
  const recarregar = bot('Atualizar tarefas', () => carregar());
  const botoesAbas = [];
  for (const [k, t] of [
    ['pendentes', 'Pendentes'],
    ['todos', 'Todos'],
    ['concluidos', 'Concluídos'],
  ]) {
    const b = bot(t, () => {
      filtro = k;
      render();
      foco();
    });
    b.dataset.filtro = k;
    botoesAbas.push(b);
    abas.append(b);
  }
  const finalizar = bot(
    'Finalizar separação',
    () => {
      if (
        ocupado ||
        !listaValida ||
        daDesignacao().some((i) => !feito(i)) ||
        !daDesignacao().length
      )
        return;
      const rs = daDesignacao(),
        rev = rs.some((i) => i.situacao_separacao === 'REVISAR');
      if (
        window.confirm(
          rev
            ? 'Encerrar para conferência? A gestão ainda precisa resolver as alterações de origem.'
            : modoOffline
              ? 'Finalizar a separação? Os registros pendentes serão enviados quando houver conexão.'
              : 'Confirmar a finalização desta designação? Todos os registros já foram enviados.'
        )
      )
        gravar(
          rev ? 'coletor_finalizar_revisao' : 'coletor_finalizar',
          { designacao_id: designacao, ...(rev ? { antes: rs.map(assinaturaFisica) } : {}) },
          rev ? 'Encerrada para conferência.' : 'Separação finalizada.'
        );
    },
    'verde'
  );
  const falta = el('p');
  rodape.append(falta, finalizar);
  const nav = el('div', null, 'coletor-acoes');
  nav.append(voltar, recarregar);
  trabalho.append(nav, barra, abas, lista, rodape);
  trabalho.hidden = true;
  root.append(inicio, info, trabalho);
  host.replaceChildren(root);
  function foco(selecionar = true) {
    return focarCampoBipe(busca, {
      ativo: vivo() && document.visibilityState !== 'hidden',
      ocupado,
      trabalhoVisivel: !trabalho.hidden && !!designacao,
      modalAberto: !!modal,
      selecionar,
    });
  }
  function mensagem(t, erro = false) {
    info.textContent = t;
    info.classList.toggle('erro', erro);
  }
  function avisarLeitura(titulo, detalhe, codigo) {
    mensagem(detalhe, true);
    const d = el('dialog', null, 'coletor-modal coletor-aviso-leitura');
    modal = d;
    const tituloEl = el('h3', titulo);
    tituloEl.id = 'coletor-aviso-titulo';
    d.setAttribute('aria-labelledby', tituloEl.id);
    const cab = el('div', null, 'coletor-modal-cabecalho');
    cab.append(tituloEl);
    const corpo = el('div', null, 'coletor-modal-corpo');
    corpo.append(el('p', detalhe), el('p', 'Código lido: ' + codigo));
    function fechar() {
      if (modal !== d) return;
      modal = null;
      modalFechar = null;
      d.close();
      d.remove();
      foco();
    }
    const confirmar = bot('OK — continuar', fechar, 'primario');
    const rodapeAviso = el('div', null, 'coletor-modal-rodape');
    rodapeAviso.append(confirmar);
    d.append(cab, corpo, rodapeAviso);
    root.append(d);
    modalFechar = fechar;
    d.addEventListener('cancel', (e) => {
      e.preventDefault();
      fechar();
    });
    // Evita confirmar acidentalmente com o Enter enviado pelo leitor.
    d.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Tab') e.preventDefault();
    });
    d.showModal();
    confirmar.focus();
  }
  function travar(v) {
    ocupado = v;
    for (const c of root.querySelectorAll('button,input,select,textarea')) c.disabled = v;
    if (!v) {
      if (modal) modalFechar?.();
      renderEscolha();
      render();
    }
  }
  function renderEscolha() {
    const { ativas, finalizadas, vis } = listarDesignacoes(itens, filtroDesignacao);
    for (const b of filtrosDesignacao) {
      const k = b.dataset.estado;
      b.textContent =
        (k === 'ativas' ? 'Ativas' : 'Finalizadas') +
        ' (' +
        (k === 'ativas' ? ativas : finalizadas) +
        ')';
      b.classList.toggle('primario', k === filtroDesignacao);
      b.classList.toggle('sec', k !== filtroDesignacao);
      b.setAttribute('aria-pressed', String(k === filtroDesignacao));
    }
    perfil.textContent = itens[0]?.separador
      ? 'Separador: ' + itens[0].separador
      : 'Separador autenticado';
    const focada = cartoes.contains(document.activeElement)
      ? document.activeElement?.dataset?.designacao
      : null;
    const novos = [];
    for (const g of vis) {
      const i = g[0],
        sit = situacaoDesignacao(g),
        n = g.filter(feito).length;
      const b = bot('', () => abrirDesignacao(i.designacao_id), 'coletor-designacao-card ' + sit);
      b.dataset.designacao = i.designacao_id;
      b.disabled = ocupado || !listaValida;
      const topo = el('span', null, 'coletor-designacao-topo');
      topo.append(
        el('strong', i.modo_separacao === 'PEDIDO' ? 'POR PEDIDO' : i.departamento || 'Departamento'),
        el(
          'span',
          sit === 'finalizadas' && g.some((x) => x.situacao_separacao === 'REVISAR')
            ? 'Em conferência'
            : nomesEstado[sit],
          'coletor-designacao-situacao'
        )
      );
      const loja = (String(i.loja || '').match(/^Loja\s+\d+/i) || [])[0] || i.loja || '';
      const linha = el(
        'span',
        [i.modo_separacao === 'PEDIDO' ? new Set(g.map(x=>x.pedido_id)).size + ' pedido(s)' : i.rota || 'Sem rota', loja, i.complemento_de ? 'Complemento #' + i.complemento_de : '']
          .filter(Boolean)
          .join(' · '),
        'coletor-designacao-rota'
      );
      const progresso = el('progress');
      progresso.max = g.length;
      progresso.value = n;
      progresso.setAttribute('aria-label', n + ' de ' + g.length + ' itens separados');
      const rod = el('span', null, 'coletor-designacao-rodape');
      const acao = {
        andamento: 'Continuar',
        pendentes: 'Iniciar',
        concluidas: 'Finalizar',
        sincronizacao: 'Consultar',
        finalizadas: 'Consultar',
      }[sit];
      rod.append(
        el('span', n + '/' + g.length + ' itens · #' + i.designacao_id),
        el('strong', acao + ' ›')
      );
      b.append(topo, linha, progresso, rod);
      if (sit === 'finalizadas' && i.finalizado_em) {
        const data = new Date(i.finalizado_em);
        if (Number.isFinite(data.getTime()))
          b.append(
            el(
              'small',
              'Finalizada em ' + data.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
              'nota'
            )
          );
      }
      novos.push(b);
    }
    if (!novos.length)
      novos.push(
        el(
          'p',
          !listaValida
            ? 'Atualize para receber as designações.'
            : filtroDesignacao === 'finalizadas'
              ? 'Nenhuma designação finalizada.'
              : 'Nenhuma designação ativa.',
          'coletor-designacao-vazio'
        )
      );
    cartoes.replaceChildren(...novos);
    if (focada && !inicio.hidden)
      novos
        .find((b) => b.dataset?.designacao === focada && !b.disabled)
        ?.focus({ preventScroll: true });
  }
  function render() {
    if (trabalho.hidden) return;
    lista.replaceChildren();
    const rows = daDesignacao(),
      grupos = gruposColetor(rows),
      restam = rows.filter((i) => !feito(i)).length,
      finalizada = Boolean(rows[0]?.finalizado_em || rows[0]?.finalizacao_pendente);
    progresso.textContent =
      grupos.filter((g) => g.every(feito)).length +
      '/' +
      grupos.length +
      ' produtos · ' +
      (rows.length - restam) +
      '/' +
      rows.length +
      ' linhas';
    for (const b of botoesAbas) {
      b.classList.toggle('primario', b.dataset.filtro === filtro);
      b.classList.toggle('sec', b.dataset.filtro !== filtro);
      b.setAttribute('aria-pressed', String(b.dataset.filtro === filtro));
    }
    for (const g of grupos) {
      const pend = g.filter(aberto);
      if (
        (filtro === 'pendentes' &&
          g.every(feito) &&
          !g.some((x) => x.situacao_separacao === 'REVISAR')) ||
        (filtro === 'concluidos' && !g.some(feito))
      )
        continue;
      const i = g[0],
        card = el('article', null, 'painel coletor-produto');
      if (g.every(feito)) card.classList.add('coletor-concluido');
      else if (g.some(feito)) card.classList.add('coletor-parcial');
      const top = el('div', null, 'coletor-produto-topo');
      top.append(
        el('p', 'SKU ' + i.sku + ' · ' + i.departamento, 'nota'),
        el('strong', 'Total: ' + total(g), 'coletor-total')
      );
      card.append(top, el('p', 'EAN: ' + (i.ean || '—'), 'nota'), el('h3', i.descricao));
      const unidadesGrupo = totalUnidadesPeso(g);
      const parcialUnidades = resumoUnidadesPesoParcial(g);
      if (unidadesGrupo !== null)
        card.append(
          el(
            'p',
            'Total solicitado nos pedidos: ' + unidadesGrupo + ' un · ' + total(g) + ' previstos',
            'coletor-unidades coletor-pecas'
          )
        );
      else if (parcialUnidades)
        card.append(el('p', 'Total solicitado nos pedidos: ' + parcialUnidades.unidades + ' un + ' + fmt(parcialUnidades.pesoSemUnidades, 'kg') + ' sem unidades informadas · ' + total(g) + ' previstos', 'coletor-unidades coletor-pecas'));
      else if (g.some((x) => referenciaUnidadesPeso(x)))
        card.append(
          el('p', 'Confira as unidades de cada pedido abaixo.', 'coletor-unidades coletor-pecas')
        );
      for (const x of g) {
        const row = el('div', null, 'coletor-pedido');
        row.append(
          el('strong', 'Pedido ' + x.pedido_id),
          el(
            'span',
            status(x),
            'coletor-situacao ' +
              (feito(x)
                ? x.situacao_separacao === 'DIVERGENCIA'
                  ? 'divergencia'
                  : 'ok'
                : 'pendente')
          ),
          el(
            'p',
            'Ped.: ' +
              fmt(x.quantidade_designada, x.unidade_designada) +
              ' · Sep.: ' +
              fmt(x.quantidade_separada ?? 0, x.unidade_designada) +
              ' · ' +
              x.rota,
            'nota'
          )
        );
        const pref=preferenciaTroca(x);
        row.append(el('p',pref.rotulo,'coletor-preferencia '+pref.classe));
        if (x.unidade_designada === 'KG')
          row.append(el('p', textoReferenciaUnidadesPeso(x), 'coletor-unidades coletor-pecas'));
        row.append(el('p', referenciaPrecoPedido(x), 'coletor-unidades'));
        if (x.complemento_de)
          row.append(
            el(
              'p',
              'Complemento: ' +
                fmt(x.quantidade_designada, x.unidade_designada) +
                ' · já separado anteriormente: ' +
                fmt(x.saldo_anterior, x.unidade_designada),
              'coletor-unidades'
            )
          );
        if (x.observacao && !referenciaUnidadesPeso(x)) row.append(el('p', x.observacao, 'nota'));
        if (x.situacao_separacao === 'REVISAR') {
          const dif =
            x.status_origem === 'CANCELADO'
              ? 'Pedido cancelado na origem. Não separe.'
              : x.item_cortado
                ? 'Item cortado na origem. Não separe.'
                : Number(x.qtd_origem) !== Number(x.quantidade_designada)
                  ? 'Quantidade na origem: ' +
                    fmt(x.qtd_origem, x.unidade) +
                    ' · designada: ' +
                    fmt(x.quantidade_designada, x.unidade_designada) +
                    '. Aguarde conferência da gestão.'
                  : 'Dados da origem alterados. Aguarde conferência da gestão.';
          row.append(el('p', dif, 'coletor-unidades'));
        }
        if (x.sincronizacao_pendente)
          row.append(el('p', 'Salvo no coletor · aguardando envio', 'coletor-sync'));
        if (x.sugestao_sku) {
          const sugCard = el('div', null, 'coletor-substituto registrado');
          sugCard.append(
            el('small', 'Sugestão registrada'),
            el('strong', x.sugestao_descricao || 'Produto sugerido'),
            el('span', 'SKU ' + x.sugestao_sku + (x.sugestao_ean ? ' · EAN ' + x.sugestao_ean : ''))
          );
          row.append(sugCard);
        }
        if (
          x.situacao_separacao === 'REVISAR' &&
          !feito(x) &&
          !finalizada &&
          listaValida &&
          x.iniciado_coletor_em
        )
          row.append(
            bot('Registrar quantidade já separada', () => conferirFisico(x), 'coletor-editar')
          );
        if (
          feito(x) &&
          x.situacao_separacao !== 'REVISAR' &&
          !finalizada &&
          listaValida &&
          (!modoOffline || x.iniciado_coletor_em)
        )
          row.append(bot('Editar item', () => abrirModal([x], false, true), 'coletor-editar'));
        card.append(row);
      }
      if (pend.length && !finalizada && listaValida && (!modoOffline || i.iniciado_coletor_em)) {
        const a = el('div', null, 'coletor-acoes');
        a.append(
          bot('Separar / Baixar', () => abrirModal(g, false), 'verde'),
          bot('Falta / Corte', () => abrirModal(g, true), 'laranja')
        );
        card.append(a);
      }
      lista.append(card);
    }
    if (!lista.children.length) lista.append(el('p', 'Nenhum produto neste filtro.', 'nota'));
    falta.textContent = rows[0]?.finalizacao_pendente
      ? 'Finalização aguardando sincronização.'
      : finalizada
        ? rows.some((i) => i.situacao_separacao === 'REVISAR')
          ? 'Encerrada — aguarda conferência da gestão.'
          : 'Separação finalizada.'
        : restam
          ? 'Restam ' + restam + ' de ' + rows.length + ' linhas pendentes ou em revisão.'
          : rows.some((i) => i.situacao_separacao === 'REVISAR')
            ? 'Todas as quantidades físicas registradas. Encerre para conferência.'
            : 'Todas as linhas registradas. Confirme a finalização.';
    finalizar.disabled =
      ocupado ||
      !listaValida ||
      !rows.length ||
      restam > 0 ||
      finalizada ||
      (modoOffline && !rows[0]?.iniciado_coletor_em);
    finalizar.textContent = rows[0]?.finalizacao_pendente
      ? 'Aguardando envio'
      : finalizada
        ? rows.some((i) => i.situacao_separacao === 'REVISAR')
          ? 'Aguarda conferência'
          : 'Separação finalizada'
        : rows.some((i) => i.situacao_separacao === 'REVISAR')
          ? 'Encerrar para conferência'
          : 'Finalizar separação';
  }
  function conferirFisico(i) {
    if (
      ocupado ||
      !listaValida ||
      i.situacao_separacao !== 'REVISAR' ||
      feito(i) ||
      i.finalizado_em ||
      !i.iniciado_coletor_em
    )
      return;
    const q = window.prompt(
      'Não separe novos produtos. Informe somente a quantidade física já colocada nesta compra (' +
        i.unidade_designada +
        '). Se nada foi separado, informe zero.',
      ''
    );
    if (q === null) return;
    const v = situacaoQuantidade(q, i.quantidade_designada, i.unidade_designada);
    if (!v) {
      mensagem('Quantidade física inválida.', true);
      return;
    }
    if (
      !window.confirm(
        'Pedido ' +
          i.pedido_id +
          ' — ' +
          i.descricao +
          '\nConfirmar ' +
          fmt(v.valor, i.unidade_designada) +
          ' já separado? O item continuará em revisão na gestão.'
      )
    )
      return;
    gravar(
      'coletor_conciliar',
      {
        acao: 'baixar',
        antes: assinaturaFisica(i),
        chave: crypto.randomUUID(),
        registro: {
          designacao_id: i.designacao_id,
          item_id: i.item_id,
          quantidade: v.valor,
          motivo: 'Conferência física após alteração de origem',
          sugestao: '',
        },
      },
      'Quantidade física registrada para conferência.'
    );
  }
  function bipar() {
    if (ocupado || modal || !listaValida) {
      foco();
      return;
    }
    if (modoOffline && !daDesignacao()[0]?.iniciado_coletor_em) {
      mensagem('Abra esta designação com internet antes de separar.', true);
      foco();
      return;
    }
    const codigo = busca.value.trim();
    busca.value = '';
    if (!codigo) {
      foco();
      return;
    }
    feedback.preparar();
    const leitura = localizarBipe(gruposColetor(daDesignacao()), codigo),
      gs = leitura.grupos;
    if (gs.length !== 1) {
      feedback.emitir(false);
      avisarLeitura(
        gs.length
          ? 'Código ambíguo'
          : leitura.erro
            ? 'Leitura inválida'
            : 'Produto não pertence à separação',
        gs.length
          ? 'Escolha o produto na lista. Nenhuma baixa realizada.'
          : (leitura.erro || 'Este código não foi localizado nos pedidos desta designação.') +
              ' Nenhuma baixa realizada.',
        codigo
      );
      return;
    }
    if (!gs[0].some(aberto) || gs[0][0].finalizado_em || gs[0][0].finalizacao_pendente) {
      feedback.emitir(false);
      avisarLeitura(
        'Produto sem pendência',
        'Produto sem pedidos pendentes. Nenhuma nova baixa realizada.',
        codigo
      );
      return;
    }
    abrirModal(gs[0], false, false, leitura.etiqueta);
    feedback.emitir(!!modal);
    foco();
  }
  busca.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey && busca.value.trim())) {
      e.preventDefault();
      bipar();
    }
  });
  function abrirModal(g, zerar, editando = false, etiqueta = null) {
    if (ocupado || modal || !listaValida || g[0]?.finalizado_em || g[0]?.finalizacao_pendente)
      return;
    const pend = g.filter(editando ? feito : aberto);
    if (!pend.length) return;
    const d = el('dialog', null, 'coletor-modal');
    modal = d;
    const pedido = el('select'),
      q = el('input'),
      sit = el('p', null, 'coletor-resumo'),
      obs = el('input'),
      sug = el('input'),
      sugInfo = el('div', 'Nenhuma sugestão informada.', 'coletor-substituto'),
      pesoInfo = el('p', '', 'coletor-unidades coletor-pecas'),
      precoInfo = el('p', '', 'coletor-unidades'),
      area = el('div', null, 'coletor-sugestao'),
      preferenciaInfo = el('p', '', 'coletor-preferencia'),
      controlesSug = el('div', null, 'coletor-controles-sug'),
      sugestaoAnterior = el('p', '', 'nota'),
      erro = el('p', null, 'coletor-msg erro');
    erro.setAttribute('role', 'alert');
    pedido.append(
      opt('', 'Selecione o pedido'),
      ...pend.map((i) =>
        opt(
          i.item_id,
          'Pedido ' +
            i.pedido_id +
            ' — ' +
            (referenciaUnidadesPeso(i)?.inteira
              ? referenciaUnidadesPeso(i).unidades + ' un · '
              : '') +
            fmt(i.quantidade_designada, i.unidade_designada) + ' · ' + preferenciaTroca(i).rotulo
        )
      )
    );
    q.type = 'text';
    q.maxLength = 15;
    q.placeholder = g[0].unidade_designada === 'KG' ? '0,000' : 'Informe a quantidade separada';
    q.autocomplete = 'off';
    q.spellcheck = false;
    q.autocapitalize = 'off';
    obs.maxLength = 300;
    obs.placeholder = 'Ex.: ruptura no estoque';
    sug.maxLength = 64;
    sug.placeholder = 'Bipe SKU, EAN ou etiqueta de balança';
    sug.autocomplete = 'off';
    sug.spellcheck = false;
    sug.autocapitalize = 'off';
    let escolha = null,
      confirmada = null,
      buscando = false;
    let ultimoPeso = '';
    const pesavel = g[0].unidade_designada === 'KG';
    function definirQuantidade(valor) {
      q.value = pesavel ? (formatarPesoExistente(valor) ?? '') : String(valor ?? '');
      ultimoPeso = q.value;
    }
    function aplicarMascaraPeso(valor) {
      if (valor !== null) {
        q.value = ultimoPeso = valor;
      } else {
        q.value = ultimoPeso;
      }
      q.setSelectionRange(q.value.length, q.value.length);
      sync();
    }
    const tecladoModal = el('input');
    tecladoModal.type = 'checkbox';
    tecladoModal.checked = usarTeclado;
    const tecladoModalLabel = label('Teclado virtual', tecladoModal);
    tecladoModalLabel.classList.add('coletor-teclado');
    function aplicarTecladoModal() {
      q.inputMode = usarTeclado ? 'numeric' : 'none';
      sug.inputMode = usarTeclado ? 'text' : 'none';
      obs.inputMode = usarTeclado ? 'text' : 'none';
    }
    tecladoModal.addEventListener('change', () => {
      modoTeclado(tecladoModal.checked);
      aplicarTecladoModal();
    });
    function item() {
      return pend.find((i) => i.item_id === pedido.value);
    }
    function mostrarSug(p = null, texto = 'Nenhuma sugestão informada.') {
      sugInfo.replaceChildren();
      sugInfo.classList.toggle('registrado', !!p);
      if (p)
        sugInfo.append(
          el('small', 'Produto localizado'),
          el('strong', p.descricao || 'Produto sugerido'),
          el(
            'span',
            'SKU ' + p.sku + (p.ean ? ' · EAN ' + p.ean : '') + (p.unidade ? ' · ' + p.unidade : '')
          )
        );
      else sugInfo.append(el('span', texto));
      if (p?.unidade && item() && p.unidade !== item().unidade_designada)
        sugInfo.append(
          el(
            'p',
            'Unidade diferente: ' +
              item().unidade_designada +
              ' → ' +
              p.unidade +
              '. Apenas sugestão para conferência; não altera a quantidade do pedido.',
            'nota'
          )
        );
    }
    function limparSug() {
      confirmada = null;
      sug.value = '';
      mostrarSug();
      guardarCodigo.hidden = true;
    }
    function sync() {
      const i = item(),
        v = i ? situacaoQuantidade(q.value, i.quantidade_designada, i.unidade_designada) : null;
      area.hidden = !v || ['INTEGRAL', 'SUPERIOR'].includes(v.tipo);
      controlesSug.hidden = !i || !sugestaoPermitida(i);
      // Não descartar histórico em correção de divergência, nem oferecer uma nova sugestão.
      sugestaoAnterior.hidden = !i || sugestaoPermitida(i) || !editando || !i.sugestao_sku || area.hidden;
      sugestaoAnterior.textContent = sugestaoAnterior.hidden ? '' : 'Sugestão registrada anteriormente, preservada nesta correção: '+(i.sugestao_descricao||i.sugestao_sku)+'.';
      if (controlesSug.hidden) limparSug();
      if (area.hidden) {
        limparSug();
        obs.value = '';
      }
      sit.textContent = v
        ? {
            INTEGRAL: 'Concluído (Integral)',
            SUPERIOR: 'Concluído — peso superior ao solicitado',
            PARCIAL: 'Concluído (Parcial)',
            FALTA: 'Falta / Corte (Zero separado)',
          }[v.tipo]
        : i &&
            q.value.trim() &&
            Number(q.value.trim().replace(',', '.')) > Number(i.quantidade_designada)
          ? 'Quantidade acima da solicitada para produto vendido por unidade.'
          : 'Informe uma quantidade válida.';
      ok.disabled = buscando || !i || !v;
      integral.disabled = !i || buscando || (!!etiqueta && pesavel);
      marcarFalta.disabled = !i || buscando;
    }
    function trocar() {
      const i = item();
      const pref=preferenciaTroca(i);
      preferenciaInfo.hidden=!i;
      preferenciaInfo.className='coletor-preferencia '+pref.classe;
      preferenciaInfo.textContent=pref.rotulo+' · '+pref.orientacao;
      precoInfo.hidden = !i;
      precoInfo.textContent = i ? referenciaPrecoPedido(i) : '';
      pesoInfo.hidden = !i || i.unidade_designada !== 'KG';
      pesoInfo.textContent = pesoInfo.hidden
        ? ''
        : textoReferenciaUnidadesPeso(i) +
          (referenciaUnidadesPeso(i)?.inteira
            ? '. Conte as unidades, pese e registre o peso real em KG.'
            : '. Registre o peso real em KG.');
      definirQuantidade(i ? (editando ? i.quantidade_separada : zerar ? '0' : '') : '');
      aplicarTecladoModal();
      obs.value = editando ? i?.motivo_divergencia || '' : '';
      limparSug();
      if (editando && i?.sugestao_sku && sugestaoPermitida(i)) {
        confirmada = { sku: i.sugestao_sku, ean: i.sugestao_ean, descricao: i.sugestao_descricao };
        sug.value = confirmada.sku;
        mostrarSug(confirmada);
      }
      erro.textContent = '';
      sync();
      if (zerar && i && d.open) (sugestaoPermitida(i)?sug:obs).focus();
    }
    async function pesquisarSug() {
      const i = item(),
        codigo = sug.value.trim();
      if (!i || !codigo || buscando || ocupado || !sugestaoPermitida(i)) return;
      feedback.preparar();
      confirmada = null;
      guardarCodigo.hidden = true;
      const etiquetaSug = interpretarEtiquetaBalanca(codigo);
      mostrarSug(null, etiquetaSug?.valida ? 'Consultando etiqueta de balança…' : 'Consultando…');
      buscando = true;
      for (const c of d.querySelectorAll('input,select,button')) c.disabled = true;
      try {
        const r = await chamada('coletor_sugerir', {
          designacao_id: i.designacao_id,
          item_id: i.item_id,
          codigo,
        });
        if (modal !== d || !vivo()) return;
        if (r.modo !== 'SUGESTAO') throw Error('Consulta inválida.');
        if (!r.produto?.sku) {
          feedback.emitir(false);
          guardarCodigo.hidden = r.motivo !== 'OFFLINE_CATALOGO';
          mostrarSug(
            null,
            {
              DV_INVALIDO: 'Dígito verificador inválido. Confira a etiqueta.',
              SEM_VINCULO: 'Etiqueta sem vínculo no catálogo desta loja.',
              NAO_LOCALIZADO: 'Produto não localizado no catálogo desta loja.',
              AMBIGUO: 'Código vinculado a mais de um produto. Informe o SKU.',
              MESMO_PRODUTO: 'O substituto não pode ser o próprio produto em falta.',
              OFFLINE_CATALOGO:
                'Sem conexão: substituto ainda não consultado neste coletor. Pode salvar sem sugestão ou informar o código na observação para conferência.',
            }[r.motivo] || 'Sugestão não localizada.'
          );
          return;
        }
        confirmada = r.produto;
        sug.value = r.produto.sku;
        mostrarSug(r.produto);
        feedback.emitir(true);
        erro.textContent = '';
      } catch (e) {
        if (modal === d && vivo()) {
          feedback.emitir(false);
          confirmada = null;
          mostrarSug(
            null,
            e?.status === 401 || e?.status === 403
              ? 'Consulta não autorizada. Atualize as tarefas e confira a sessão.'
              : e?.status >= 400 && e?.status < 500
                ? 'Servidor recusou a consulta. Atualize as tarefas e tente novamente.'
                : 'Não foi possível consultar a sugestão. Confira a conexão e tente novamente.'
          );
        }
      } finally {
        if (modal === d) {
          buscando = false;
          for (const c of d.querySelectorAll('input,select,button')) c.disabled = false;
          sync();
        }
      }
    }
    const buscarSug = bot('Localizar sugestão', pesquisarSug),
      limpar = bot('Limpar', () => {
        limparSug();
        sync();
      });
    const guardarCodigo = bot('Guardar código na observação', () => {
      const codigo = sug.value.trim();
      if (!codigo || !item() || !sugestaoPermitida(item())) return;
      const nota = [obs.value.trim(), 'Sugestão a conferir (código): ' + codigo]
        .filter(Boolean)
        .join(' · ');
      if (nota.length > 300) {
        erro.textContent = 'Observação longa demais. Reduza o texto.';
        return;
      }
      obs.value = nota;
      limparSug();
      sync();
    });
    guardarCodigo.hidden = true;
    sug.addEventListener('input', () => {
      confirmada = null;
      guardarCodigo.hidden = true;
      mostrarSug(null, 'Localize o código antes de salvar.');
    });
    sug.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey && sug.value.trim())) {
        e.preventDefault();
        pesquisarSug();
      }
    });
    const aSug = el('div', null, 'coletor-acoes');
    aSug.append(buscarSug, limpar);
    controlesSug.append(
      el('strong', 'Sugestão de produto substituto'),
      label('Código do substituto (opcional)', sug),
      aSug,
      sugInfo,
      el(
        'p',
        'O cadastro não confirma estoque nem preço atual do substituto. Confira a disponibilidade e o preço na loja antes de sugerir.',
        'nota'
      ),
      guardarCodigo
    );
    area.append(controlesSug,sugestaoAnterior,label('Motivo da falta / diferença (opcional)', obs));
    const integral = bot('Quantidade integral', () => {
      const i = item();
      if (i) {
        definirQuantidade(i.quantidade_designada);
        sync();
        q.focus();
      }
    });
    integral.hidden = !!etiqueta && pesavel;
    const marcarFalta = bot(
      'Marcar falta',
      () => {
        if (item()) {
          definirQuantidade('0');
          sync();
          (sugestaoPermitida(item())?sug:obs).focus();
        }
      },
      'laranja'
    );
    const ok = bot(
      editando ? 'Salvar correção' : 'Salvar',
      () => {
        const i = item(),
          v = i ? situacaoQuantidade(q.value, i.quantidade_designada, i.unidade_designada) : null;
        if (!i || !v || buscando || ocupado) return;
        if (
          ['PARCIAL', 'FALTA'].includes(v.tipo) &&
          sugestaoPermitida(i) && sug.value.trim() &&
          (!confirmada || sug.value.trim() !== confirmada.sku)
        ) {
          erro.textContent = 'Localize a sugestão ou limpe o campo.';
          sug.focus();
          return;
        }
        const dados = {
          designacao_id: i.designacao_id,
          item_id: i.item_id,
          quantidade: v.valor,
          motivo: ['PARCIAL', 'FALTA'].includes(v.tipo) ? obs.value.trim() : '',
          sugestao: sugestaoParaBaixa(i,v.tipo,editando,confirmada),
        };
        if (editando) dados.revisao = String(i.revisao_execucao);
        fecharModal(false);
        gravar(
          editando ? 'coletor_corrigir' : 'coletor_baixar',
          dados,
          (editando ? 'Corrigido: pedido ' : 'Salvo: pedido ') + i.pedido_id + ' (' + i.sku + ').'
        );
      },
      'verde'
    );
    const cancelar = bot('Cancelar', () => fecharModal(true));
    const a = el('div', null, 'coletor-acoes coletor-modal-rodape');
    a.append(cancelar, marcarFalta, ok);
    const cab = el('div', null, 'coletor-modal-cabecalho');
    cab.append(
      el('h3', g[0].sku + ' — ' + g[0].descricao),
      el('p', 'Total: ' + total(g) + ' · EAN: ' + (g[0].ean || '—'), 'nota')
    );
    const corpo = el('div', null, 'coletor-modal-corpo');
    corpo.append(
      label('Pedido do cliente', pedido),
      preferenciaInfo,
      ...(etiqueta
        ? [el('p', pesavel
          ? 'Etiqueta de balança identificada. Informe o peso líquido real em KG; o valor variável da etiqueta não define a quantidade.'
          : 'Etiqueta de balança identificada para produto vendido por unidade. Conte as unidades separadas; não utilize o peso ou preço da etiqueta como quantidade.', 'coletor-unidades')]
        : []),
      pesoInfo,
      precoInfo,
      label(
        pesavel ? 'Peso separado (KG)' : 'Quantidade separada (' + g[0].unidade_designada + ')',
        q
      ),
      ...(pesavel
        ? [el('p', 'Vírgula automática: digite 314 para 0,314 kg.', 'coletor-unidades')]
        : []),
      tecladoModalLabel,
      integral,
      sit,
      area,
      erro
    );
    d.append(cab, corpo, a);
    root.append(d);
    function fecharModal(f = true) {
      if (modal !== d) return;
      modal = null;
      modalFechar = null;
      d.close();
      d.remove();
      if (f) foco();
    }
    modalFechar = () => fecharModal(false);
    d.addEventListener('cancel', (e) => {
      e.preventDefault();
      if (!buscando) fecharModal(true);
    });
    pedido.addEventListener('change', () => {
      trocar();
      if (item() && !zerar) q.focus();
    });
    q.addEventListener('input', (e) => {
      if (!pesavel) {
        sync();
        return;
      }
      const valor =
        e.inputType === 'deleteContentBackward' && ultimoPeso === '0,000'
          ? ''
          : mascaraPesoDigitado(q.value);
      aplicarMascaraPeso(valor);
    });
    q.addEventListener('paste', (e) => {
      if (!pesavel || !e.clipboardData) return;
      e.preventDefault();
      const texto = e.clipboardData.getData('text').trim();
      // Colagem com separador decimal expressa KG; somente dígitos expressam gramas.
      aplicarMascaraPeso(
        /[.,]/.test(texto) ? formatarPesoExistente(texto) : mascaraPesoDigitado(texto)
      );
    });
    q.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!area.hidden) (controlesSug.hidden?obs:sug).focus();
        else ok.focus();
      }
    });
    if (pend.length === 1) pedido.value = pend[0].item_id;
    trocar();
    d.showModal();
    (pend.length === 1 ? (zerar ? (sugestaoPermitida(item())?sug:obs) : q) : pedido).focus();
  }
  async function chamada(op, dados) {
    const c = new AbortController();
    ctrl = c;
    const t = setTimeout(() => c.abort(), 30000);
    try {
      return await request(op, dados, c.signal);
    } finally {
      clearTimeout(t);
      if (ctrl === c) ctrl = null;
    }
  }
  async function ler() {
    const r = await chamada('coletor_listar', {});
    if (!vivo()) return false;
    if (r.modo !== 'DEPARTAMENTOS' || !Array.isArray(r.itens)) throw Error('Lista inválida.');
    itens = filtrarDesignacoesColetor(r.itens);
    listaValida = true;
    if (designacao && !daDesignacao().length) {
      designacao = '';
      aoMudarDesignacao?.('');
      trabalho.hidden = true;
      inicio.hidden = false;
    }
    return true;
  }
  async function carregar() {
    if (ocupado || modal || !vivo()) {
      foco();
      return;
    }
    listaValida = false;
    travar(true);
    mensagem('Consultando tarefas…');
    try {
      if (await ler()) {
        mensagem('Tarefas atualizadas.');
        if (retomarDesignacao) {
          const id = retomarDesignacao;
          retomarDesignacao = '';
          const g = itens.filter((i) => i.designacao_id === id);
          // A retomada só navega; nunca inicia ou grava uma designação por conta própria.
          if (designacaoVisivelColetor(g) && (g[0].iniciado_coletor_em || g[0].finalizado_em)) {
            designacao = id;
            filtro = ['finalizadas', 'concluidas', 'sincronizacao'].includes(situacaoDesignacao(g)) ? 'concluidos' : 'pendentes';
            inicio.hidden = true;
            trabalho.hidden = false;
          } else aoMudarDesignacao?.('');
        }
      }
    } catch (e) {
      if (vivo()) mensagem('Consulta indisponível. Atualize antes de operar.', true);
    } finally {
      if (vivo()) {
        travar(false);
        foco();
      }
    }
  }
  async function gravar(op, dados, txt) {
    if (ocupado || !vivo() || !listaValida) {
      foco();
      return;
    }
    listaValida = false;
    let finalConfirmada = false;
    travar(true);
    mensagem('Registrando…');
    try {
      const r = await chamada(op, dados);
      if (!vivo()) return;
      const registro = op === 'coletor_conciliar' ? dados.registro : dados,
        encerrar = ['coletor_finalizar', 'coletor_finalizar_revisao'].includes(op);
      if (
        r.designacao_id !== registro.designacao_id ||
        (['coletor_baixar', 'coletor_corrigir', 'coletor_conciliar'].includes(op) &&
          (r.modo !== 'EXECUCAO' || r.item_id !== registro.item_id)) ||
        (op === 'coletor_abrir' && r.modo !== 'ABERTURA') ||
        (encerrar && (r.modo !== 'FINALIZACAO' || !r.finalizado_em))
      )
        throw Error('Registro não confirmado.');
      if (encerrar) {
        finalConfirmada = true;
        voltarDesignacoes(true);
      }
      if (await ler()) {
        mensagem(
          r.local
            ? encerrar
              ? 'Finalização salva no coletor. Aguardando sincronização.'
              : 'Registro salvo no coletor. Aguardando envio.'
            : txt
        );
        return true;
      }
      return false;
    } catch (e) {
      if (vivo())
        mensagem(
          finalConfirmada
            ? modoOffline
              ? 'Finalização registrada localmente. Atualize a lista.'
              : 'Separação finalizada. Não foi possível atualizar a lista; toque em Atualizar.'
            : modoOffline
              ? e.message || 'Registro não confirmado. Confira a lista antes de repetir.'
              : 'Registro ou atualização não confirmado. Atualize as tarefas antes de repetir.',
          true
        );
    } finally {
      if (vivo()) {
        travar(false);
        if (finalConfirmada) filtrosDesignacao[0].focus();
        else foco();
      }
    }
  }
  receberAtualizacao?.((rows) => {
    if (vivo() && !ocupado && !modal) {
      const focoInterno =
        root.contains(document.activeElement) || document.activeElement === document.body;
      itens = filtrarDesignacoesColetor(rows);
      listaValida = true;
      if (designacao && !daDesignacao().length) voltarDesignacoes();
      renderEscolha();
      render();
      // A sincronização não deve selecionar um código que está sendo digitado.
      if (focoInterno && document.activeElement === document.body) foco(false);
    }
  });
  const retomarLeitura = () => {
    if (document.visibilityState === 'visible' && !ocupado && !modal) {
      if (designacao && !designacaoVisivelColetor(daDesignacao())) voltarDesignacoes();
      renderEscolha();
    }
    if (document.activeElement === document.body || root.contains(document.activeElement)) {
      if (document.activeElement !== busca) foco(false);
    }
  };
  document.addEventListener('visibilitychange', retomarLeitura);
  carregar();
  return () => {
    encerrado = true;
    feedback.fechar();
    document.removeEventListener('visibilitychange', retomarLeitura);
    ctrl?.abort();
    modalFechar?.();
    itens = [];
    root.remove();
  };
}
