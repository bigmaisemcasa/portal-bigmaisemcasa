import { gerarMapasProducao, textoUnidadesMapa } from './mapas-producao.mjs?v=v7.3.0-r9';
import { grupoSeparacao, chaveGrupoSeparacao, rotuloGrupoSeparacao, chaveFiltroGrupoSeparacao, catalogoFiltroGruposSeparacao, criarJanelaGrupos } from './grupos-separacao.mjs?v=v7.3.0-r7';

// Valida e identifica os grupos dos itens selecionados.
// CSV operacional: cada linha corresponde a uma designação efetivamente enviada,
 // nunca à quantidade comercial atual. Proteção contra fórmulas em planilhas.
export function csvHistoricoDesignacoesV740(linhas) {
  if (!Array.isArray(linhas)) throw Error('Histórico inválido.');
  const campos=[
    ['Designação','designacao_id'],['Complemento de','complemento_de'],
    ['Pedido','pedido_id'],['Loja','loja'],['Rota','rota'],
    ['SKU','sku'],['EAN','ean'],['Produto','descricao'],['Unidade','unidade_designada'],
    ['Quantidade designada','quantidade_designada'],['Quantidade física registrada','quantidade_separada'],
    ['Situação','situacao_separacao'],['Pedido retirado','pedido_retirado'],
    ['SKU sugestão','sugestao_sku'],['Encerramento','finalizado_em']
  ];
  const celula=v=>{
    let texto=String(v===true?'SIM':v===false?'NÃO':v??'').replace(/[\\r\\n\\t]/g,' ');
    if (/^[=+@-]/.test(texto)) texto="'"+texto;
    return '"'+texto.replaceAll('"','""')+'"';
  };
  const conteudo=[campos.map(([nome])=>celula(nome)).join(';')];
  for(const i of linhas.filter(i=>i&&Number(i.snapshot_versao)===1&&i.designacao_id)){
    conteudo.push(campos.map(([,chave])=>celula(i[chave])).join(';'));
  }
  return '\\uFEFF'+conteudo.join('\\r\\n')+'\\r\\n';
}
export function agruparDesignacaoPedidos(itens, obterGrupo = grupoSeparacao) {
  if (!itens.length || itens.length > 1000) return [];
  const loja = itens[0].loja_id;
  const lotes = new Map(), ids = new Set();
  for (const i of itens) {
    if (!loja || i.loja_id !== loja || !i.rota || !i.departamento || !i.item_id ||
        ids.has(i.item_id)) return [];
    ids.add(i.item_id);
    const grupo = obterGrupo(i);
    const k = JSON.stringify([i.loja_id, i.rota, i.departamento, grupo.chave, grupo.revisao]);
    if (!lotes.has(k)) lotes.set(k, {loja, rotulo:i.loja, rota:i.rota, departamento:i.departamento, grupo, itens:[]});
    lotes.get(k).itens.push(i.item_id);
  }
  return [...lotes.values()].map(lote=>({...lote,itens:lote.itens.sort()}));
}

// Uma única designação por operação; no modo PEDIDO a origem de cada item é fixada pelo servidor.
export function prepararDesignacaoProducao(itens, modo) {
  const lotes = agruparDesignacaoPedidos(itens);
  if (!lotes.length || !['pedido','departamento'].includes(modo)) return null;
  if (modo === 'departamento') return lotes.length === 1 ? { ...lotes[0], modo:'DEPARTAMENTO' } : null;
  return {
    loja:lotes[0].loja, rotulo:lotes[0].rotulo, rota:'ROTAS DIVERSAS', departamento:'POR PEDIDO',
    modo:'PEDIDO', itens:lotes.flatMap(l=>l.itens).sort(),
    pedidos:new Set(itens.map(i=>i.pedido_id)).size, rotas:new Set(itens.map(i=>i.rota)).size
  };
}

// Explica as incompatibilidades sem alterar a regra de designação por departamento.
export function diagnosticarDesignacao(itens) {
  if (!itens.length) return '';
  const campos = [
    ['loja_id', 'Loja', (i) => i.loja || i.loja_id],
    ['rota', 'Rota / Retirada', (i) => i.rota],
    ['departamento', 'Departamento', (i) => i.departamento],
    ['grupo', 'Grupo de separação', (i) => grupoSeparacao(i).nome],
  ];
  const problemas = [];
  for (const [campo, rotulo, exibir] of campos) {
    const valores = new Map();
    let ausentes = 0;
    for (const i of itens) {
      const valor = campo === 'grupo' ? chaveGrupoSeparacao(i) : i[campo];
      if (!valor) {
        ausentes++;
        continue;
      }
      valores.set(valor, exibir(i));
    }
    if (valores.size > 1) {
      const nomes = [...valores.values()].sort((a, b) =>
        String(a).localeCompare(String(b), 'pt-BR')
      );
      const resumo =
        nomes.slice(0, 4).join(', ') + (nomes.length > 4 ? ' e mais ' + (nomes.length - 4) : '');
      problemas.push(rotulo + ': ' + valores.size + ' opções na seleção (' + resumo + ').');
    }
    if (ausentes) problemas.push(rotulo + ': ' + ausentes + ' item(ns) sem informação.');
  }
  return problemas.length
    ? 'Não é possível salvar a designação. ' +
        problemas.join(' ') +
        ' Cada designação deve conter uma única loja, uma única rota/retirada, um departamento e um grupo de separação. Ajuste os filtros indicados e marque os pendentes visíveis novamente.'
    : '';
}

// Opções em cascata sobre o conjunto já filtrado por data, loja, status e situação.
export function opcoesContextuaisProducao(itens, rota = '', depto = '') {
  const valores = (rows, k) => [...new Set(rows.map(i=>i[k]).filter(Boolean))]
    .sort((a,b)=>a.localeCompare(b,'pt-BR',{numeric:true}));
  if (rota && !itens.some(i=>i.rota===rota)) rota='';
  if (depto && !itens.some(i=>i.departamento===depto)) depto='';
  // Se uma atualização tornou a combinação incompatível, preserve a rota.
  if (rota && depto && !itens.some(i=>i.rota===rota&&i.departamento===depto)) depto='';
  return {
    rota,depto,
    rotas:valores(depto?itens.filter(i=>i.departamento===depto):itens,'rota'),
    departamentos:valores(rota?itens.filter(i=>i.rota===rota):itens,'departamento')
  };
}

// Inclusão confirmada pela origem, sem atribuir uma baixa a um separador.
export function incluidoNaConferencia(i) {
  return i.item_incluido === true && !i.designacao_id && i.situacao_separacao === 'SEPARADO';
}

// A classificação do servidor é obrigatória; a interface só explica a conciliação.
export function ajusteConferidoNaOrigem(i) {
  return i.situacao_separacao === 'SEPARADO' && i.item_ajustado === true &&
    i.item_cortado !== true && !i.sugestao_sku && !i.sugestao_ean && !i.sugestao_descricao &&
    !!i.designacao_id && i.quantidade_separada != null &&
    Number(i.qtd_origem)>0 && Number(i.quantidade_separada)===Number(i.qtd_origem);
}

// A impressão utiliza o registro da execução, não a versão atual do pedido.
export function registroConferenciaProducao(i) {
  if (!i.finalizado_em || !i.registro_encerramento) return i;
  return {...i,...i.registro_encerramento};
}

// Filtros locais sobre os itens já autorizados pelo servidor.
export function normalizarBuscaProducao(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
}
export function catalogoProdutosProducao(itens) {
  const produtos = new Map();
  for (const i of itens) {
    const chave = String(i.sku ?? '');
    if (!chave) continue;
    if (!produtos.has(chave))
      produtos.set(chave, { chave, descricao: i.descricao || chave, termos: new Set([chave]) });
    const p = produtos.get(chave);
    for (const v of [i.descricao, i.ean, i.departamento]) if (v) p.termos.add(String(v));
  }
  const porDescricao=new Intl.Collator('pt-BR',{sensitivity:'base',numeric:true});
  const porCodigo=new Intl.Collator('pt-BR',{numeric:true});
  return [...produtos.values()].sort(
    (a,b)=>porDescricao.compare(a.descricao,b.descricao)||porCodigo.compare(a.chave,b.chave)
  );
}
export function correspondeSelecaoProducao(
  i,
  pedidos,
  produtos,
  ignorarPedidos = false,
  ignorarProdutos = false
) {
  return (
    (ignorarPedidos || !pedidos.size || pedidos.has(JSON.stringify([i.loja_id, i.pedido_id]))) &&
    (ignorarProdutos || !produtos.size || produtos.has(String(i.sku ?? '')))
  );
}
function elegivelMapaProducao(i) {
  return (
    ['PENDENTE', 'DESIGNADO', 'EM_SEPARACAO'].includes(i.situacao_separacao) &&
    !i.item_cortado &&
    Number(i.complemento_de ? i.quantidade_designada : i.qtd_origem) > 0
  );
}

// Intervalo civil de Brasília; UTC aqui serve apenas para somar dias ao calendário ISO.
// Paginação apenas da tabela: seleção múltipla, indicadores e mapas mantêm o conjunto completo.
// O painel só conhece operações autorizadas e números agregados; nunca texto SQL.
export function linhasMonitoramentoColetores(rows, agora=Date.now()) {
  if (!Array.isArray(rows)) return [];
  return rows.filter(x=>x && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x.equipamento) &&
    Number.isInteger(x.revisao) && x.revisao>=39 && x.revisao<=9999 &&
    (x.pendentes===null || Number.isInteger(x.pendentes)&&x.pendentes>=0&&x.pendentes<=2000) &&
    Number.isFinite(Date.parse(x.ultima_comunicacao)))
    .slice(0,100).map(x=>{
      const fmt = d=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'medium',timeZone:'America/Sao_Paulo'}).format(new Date(d));
      return [x.equipamento.slice(0,8),'rev. '+x.revisao,fmt(x.ultima_comunicacao),
        agora-Date.parse(x.ultima_comunicacao)>120000?'Sem notícia recente':'Comunicação recente',
        x.pendentes===null?'Não informado':String(x.pendentes),
        Number.isFinite(Date.parse(x.ultima_falha))?fmt(x.ultima_falha):'Não reportada'];
    });
}
export function linhasMonitoramentoServidor(m) {
  const rotulos = {
    bigmais_exp_producao_departamentos_v1:'Separação / gestão',
    bigmais_exp_producao_consulta_v2:'Consulta por área',
    bigmais_exp_producao_coletor_v1:'Coletor',
    bigmais_exp_producao_homologar_v2:'Gravação de importação',
    bigmais_exp_producao_painel_v2:'Painel de pedidos',
    bigmais_exp_producao_mutacao_v2:'Alterações de designações',
    bigmais_exp_producao_historico_v2:'Histórico de importações'
  };
  if (!Array.isArray(m?.operacoes)) return [];
  return m.operacoes.filter(x=>x && Object.hasOwn(rotulos,x.operacao) &&
    Number.isSafeInteger(x.chamadas) && x.chamadas>0 &&
    [x.media_ms,x.max_ms].every(n=>Number.isFinite(n)&&n>=0))
    .map(x=>[rotulos[x.operacao],String(x.chamadas),
      (x.media_ms/1000).toLocaleString('pt-BR',{minimumFractionDigits:3,maximumFractionDigits:3})+' s',
      (x.max_ms/1000).toLocaleString('pt-BR',{minimumFractionDigits:3,maximumFractionDigits:3})+' s']);
}
export function paginaItensProducao(rows, pagina, tamanho = 100) {
  const paginas = Math.max(1, Math.ceil(rows.length / tamanho));
  const atual = Math.min(paginas - 1, Math.max(0, Number.isInteger(pagina) ? pagina : 0));
  return { atual, paginas, itens: rows.slice(atual*tamanho, (atual+1)*tamanho) };
}

// Cache limitado à consulta e ao conjunto de filtros atual. Resultados são somente leitura.
export function criarCacheProducao() {
  let origem=null, assinatura=null;
  const valores=new Map();
  return (dados, chave, variante, calcular)=>{
    if(origem!==dados||assinatura!==chave){
      origem=dados;assinatura=chave;valores.clear();
    }
    if(!valores.has(variante))valores.set(variante,calcular());
    return valores.get(variante);
  };
}
export function periodoPrevisaoProducao(hoje, escolha = 'hoje') {
  const deslocar = (dias) => {
    const d = new Date(hoje + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
  };
  const ontem = deslocar(-1), amanha = deslocar(1);
  if (escolha === 'ontem') return { inicio: ontem, fim: ontem };
  if (escolha === 'amanha') return { inicio: amanha, fim: amanha };
  if (escolha === 'todos') return { inicio: ontem, fim: amanha };
  return { inicio: hoje, fim: hoje };
}

// Interface de produção por departamento.
export function abrirDepartamentosProducao({
  validarServidor,
  atual,
  onClose,
  host,
  abaInicial = 'departamentos',
  navegacaoInicial = null,
  somenteLeitura = false,
  operacoesDelegadas = [],
  configurarGrupos = null,
}) {
  const podeOperar = (op) => !somenteLeitura || operacoesDelegadas.includes(op);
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
  const data = (s) =>
    typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('/') : '—';
  const formatoQuantidade=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3});
  const qtd = (q, un) => formatoQuantidade.format(Number(q)) + ' ' + un;
  const situacao = (s) =>
    ({
      PENDENTE: 'Pendente',
      DESIGNADO: 'Designado',
      EM_SEPARACAO: 'Em separação',
      SEPARADO: 'Separado',
      DIVERGENCIA: 'Divergência',
      REVISAR: 'Revisar origem',
      NAO_ELEGIVEL: 'Não elegível',
    })[s] || s;
  const dlg = el('div', undefined, 'producao-pagina-v615');
  dlg.id = 'departamentosProducaoV1';
  dlg.setAttribute('aria-labelledby', 'departamentosProducaoTitulo');
  const title = el('h2', 'Produção por departamento');
  title.id = 'departamentosProducaoTitulo';
  const aviso = el(
    'p',
    'Organize a separação por pedido ou departamento, designe itens aos colaboradores autorizados e acompanhe a execução pelo coletor.',
    'nota'
  );
  let abaAtual = abaInicial,
    dados = null,
    ocupado = false,
    encerrado = false,
    geracao = 0,
    controller = null,
    selecionados = new Set(),
    pedidosSelecionados = new Set(),
    produtosSelecionados = new Set(),
    gruposSelecionados = new Set(),
    mapaAtual = null,
    pendente = null,
    limparImpressaoAtiva = null;
  const cacheFiltros=criarCacheProducao(),cacheGrupos=criarCacheProducao();
  let timerBusca=0;
  const cancelarBusca=()=>{clearTimeout(timerBusca);timerBusca=0;};
  const nav = el('div', undefined, 'producao-acoes-v615');
  nav.append(bot('Atualizar dados', () => carregar()));
  let janelaGrupos = null;
  const gerenciarGrupos = configurarGrupos
    ? bot('Gerenciar grupos de separação', () => janelaGrupos?.abrir())
    : null;
  if (gerenciarGrupos) nav.append(gerenciarGrupos);
  const statusConfiguraveis = [
    ['PAGAMENTO AUTORIZADO','Pagamento autorizado'], ['EM SEPARACAO','Em separação'],
    ['AGUARDANDO LIBERACAO','Aguardando liberação'], ['EM FATURAMENTO','Em faturamento'],
    ['PRONTO PARA ENTREGA','Pronto para entrega'], ['DISPONIVEL PARA RETIRADA','Disponível para retirada'],
    ['ENTREGUE','Entregue'], ['CANCELADO','Cancelado'], ['PAGAMENTO PENDENTE','Pagamento pendente']
  ];
  const elegDialog = el('dialog');
  elegDialog.setAttribute('aria-label','Configurar elegibilidade');
  const elegForm = el('form');
  const elegMsg = el('p','','nota');
  elegMsg.setAttribute('role','status');
  const elegChecks = new Map();
  elegForm.append(el('h3','Configurar elegibilidade'),el('p','Defina quais status do pedido autorizam a separação em todas as lojas. Entregues e cancelados permanecem bloqueados.','nota'));
  for(const [k,rotulo] of statusConfiguraveis){
    const l=el('label'), c=el('input');
    c.type='checkbox';c.disabled=true;
    l.append(c,document.createTextNode(' '+rotulo));
    elegChecks.set(k,c);
    const linha=el('div');linha.append(l);elegForm.append(linha);
  }
  let elegRevisao=null,elegOcupado=false;
  const elegSalvar=el('button','Salvar configuração');elegSalvar.type='submit';elegSalvar.disabled=true;
  const elegFechar=bot('Fechar',()=>{if(!elegOcupado)elegDialog.close();});
  const elegAcoes=el('div',undefined,'producao-acoes-v615');elegAcoes.append(elegFechar,elegSalvar);
  elegForm.append(elegMsg,elegAcoes);elegDialog.append(elegForm);dlg.append(elegDialog);
  function elegTravar(v){
    elegOcupado=v;elegFechar.disabled=v;elegSalvar.disabled=v||!elegRevisao;
    for(const [k,c] of elegChecks)c.disabled=v||!elegRevisao||['ENTREGUE','CANCELADO','PAGAMENTO PENDENTE'].includes(k);
  }
  function elegMontar(r){
    if(r?.modo!=='ELEGIBILIDADE'||!Array.isArray(r.status)||!/^\d+$/.test(r.revisao||''))throw Error('Configuração não confirmada.');
    elegRevisao=r.revisao;
    for(const [k,c] of elegChecks)c.checked=r.status.includes(k)&&!['ENTREGUE','CANCELADO','PAGAMENTO PENDENTE'].includes(k);
  }
  const gerenciarElegibilidade = configurarGrupos ? bot('Configurar elegibilidade',async()=>{
    if(ocupado||encerrado||!atual()||elegDialog.open)return;
    elegRevisao=null;elegTravar(true);elegMsg.textContent='Consultando…';elegDialog.showModal();
    try{const r=await configurarGrupos('elegibilidade_listar',{});if(!encerrado&&atual()){elegMontar(r);elegMsg.textContent='';}}
    catch(e){elegMsg.textContent=e.message||'Configuração indisponível.';}
    finally{elegTravar(false);}
  }):null;
  if(gerenciarElegibilidade)nav.append(gerenciarElegibilidade);
  elegDialog.addEventListener('cancel',e=>{if(elegOcupado)e.preventDefault();});
  elegForm.addEventListener('submit',async e=>{
    e.preventDefault();
    if(!configurarGrupos||elegOcupado||!elegRevisao||encerrado||!atual())return;
    const status=[...elegChecks].filter(([k,c])=>c.checked&&!['ENTREGUE','CANCELADO','PAGAMENTO PENDENTE'].includes(k)).map(([k])=>k);
    if(!status.length){elegMsg.textContent='Selecione pelo menos um status.';return;}
    elegTravar(true);elegMsg.textContent='Salvando…';
    try{const r=await configurarGrupos('elegibilidade_salvar',{status,revisao:elegRevisao});if(!encerrado&&atual()){elegMontar(r);elegDialog.close();await carregar();}}
    catch(e){elegMsg.textContent=e.message||'Alteração não confirmada.';}
    finally{elegTravar(false);}
  });
  const filtros = el('div', undefined, 'producao-filtros-v615'),
    fs = {};

  function options(f, values, empty = 'Todos') {
    const old = f.value;
    const op = (v, t) => {
      const o = el('option', t);
      o.value = v;
      return o;
    };
    f.replaceChildren(op('', empty), ...values.map(([v, t]) => op(v, t)));
    if ([...f.options].some((o) => o.value === old)) f.value = old;
  }
  function campo(k, t, type, values = []) {
    const l = el('label', t);
    const f = el(type === 'select' ? 'select' : 'input');
    if (type === 'select') options(f, values);
    else {
      f.type = type;
      f.maxLength = 120;
    }
    l.append(f);
    filtros.append(l);
    fs[k] = f;
    f.addEventListener(type === 'search' ? 'input' : 'change', () => {
      cancelarBusca();
      selecionados.clear();
      pendente = null;
      limparMapa();
      const aplicar=()=>{
        timerBusca=0;
        if(encerrado||ocupado||!atual())return;
        renderPedidos();
        render();
      };
      if(type==='search'){
        // Evita ações sobre a tabela anterior enquanto a pesquisa está pendente.
        for(const c of lista.querySelectorAll('input[type=checkbox],button'))c.disabled=true;
        salvar.disabled=marc.disabled=desmarc.disabled=true;
        imprimirRelatorio.disabled=true;
        timerBusca=setTimeout(aplicar,250);
      }else aplicar();
    });
    return f;
  }
  campo('loja', 'Loja', 'select');
  campo('rota', 'Rota / Retirada', 'select');
  campo('depto', 'Departamento', 'select');
  const statusPedido = campo('statusPedido', 'Status do pedido', 'select', [
    ['ELEGIVEIS', 'Elegíveis para separação'],
    ['PAGAMENTO AUTORIZADO', 'Pagamento autorizado'],
    ['PAGAMENTO PENDENTE', 'Pagamento pendente'],
    ['EM SEPARACAO', 'Em separação'],
    ['AGUARDANDO LIBERACAO', 'Aguardando liberação'],
    ['EM FATURAMENTO', 'Em faturamento'],
    ['PRONTO PARA ENTREGA', 'Pronto para entrega'],
    ['DISPONIVEL PARA RETIRADA', 'Disponível para retirada'],
    ['ENTREGUE', 'Entregue'],
    ['CANCELADO', 'Cancelado'],
  ]);
  // Histórico e operação têm padrões independentes.
  const statusPorArea = { historico: '', operacional: 'ELEGIVEIS' };
  const areaStatus = (aba) => aba === 'designacoes' ? 'historico' : 'operacional';
  statusPedido.value = statusPorArea[areaStatus(abaAtual)];
  const sit = campo('situacao', 'Situação do item', 'select', [
    ['PENDENTE', 'Pendentes'],
    ['DESIGNADO', 'Designados'],
    ['EM_SEPARACAO', 'Em separação'],
    ['SEPARADO', 'Separados'],
    ['DIVERGENCIA', 'Com divergência'],
    ['REVISAR', 'Revisar origem'],
    ['NAO_ELEGIVEL', 'Não elegíveis'],
  ]);
  sit.value = 'PENDENTE';
  campo('separador', 'Separador', 'select');
  function dataPrevisaoHoje(agora = new Date()) {
    const formato=dataPrevisaoHoje.formato||(dataPrevisaoHoje.formato=new Intl.DateTimeFormat('pt-BR',{
      timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',
    }));
    const partes = Object.fromEntries(
      formato.formatToParts(agora)
        .map((p) => [p.type, p.value])
    );
    return partes.year + '-' + partes.month + '-' + partes.day;
  }
  let periodoSelecionado = 'hoje';
  const periodoBox = el('div', undefined, 'producao-periodo-rapido');
  const periodoTitulo = el('span', 'Previsão de entrega / retirada');
  periodoTitulo.id = 'producaoPeriodoTitulo';
  const periodoAcoes = el('div', undefined, 'producao-periodo-opcoes');
  periodoAcoes.setAttribute('role', 'group');
  periodoAcoes.setAttribute('aria-labelledby', periodoTitulo.id);
  const botoesPeriodo = [
    ['ontem', 'Ontem'],
    ['hoje', 'Hoje'],
    ['amanha', 'Amanhã'],
    ['todos', 'Todos os 3 dias'],
  ].map(([chave, rotulo]) => {
    const b = bot('', () => {
      if (ocupado || encerrado) return;
      periodoSelecionado = chave;
      atualizarPeriodo();
      selecionados.clear();
      pendente = null;
      limparMapa();
      renderPedidos();
      render();
    });
    periodoAcoes.append(b);
    return { chave, rotulo, b };
  });
  function atualizarPeriodo() {
    const hoje = dataPrevisaoHoje();
    for (const { chave, rotulo, b } of botoesPeriodo) {
      const { inicio, fim } = periodoPrevisaoProducao(hoje, chave);
      const ativo = chave === periodoSelecionado;
      b.textContent = rotulo + ' · ' + data(inicio).slice(0, 5) +
        (inicio !== fim ? '–' + data(fim).slice(0, 5) : '');
      b.setAttribute('aria-pressed', String(ativo));
      b.classList.toggle('sec', !ativo);
    }
  }
  atualizarPeriodo();
  periodoBox.append(periodoTitulo, periodoAcoes);
  filtros.append(periodoBox);
  campo('busca', 'Pedido, SKU ou produto', 'search');
  // Um componente compacto para as duas seleções múltiplas.
  function criarSeletorMultiplo({
    titulo,
    placeholder,
    selecionados,
    opcoes,
    catalogo,
    formatarOpcao,
    mensagemVazio = 'Nenhuma opção encontrada.',
    mensagemSemCatalogo = mensagemVazio,
  }) {
    const box = el('details', undefined, 'producao-multi-filtro');
    let limite=100,timer=0;
    const resumo = el('summary', titulo + ': todos');
    const corpo = el('div', undefined, 'producao-multi-corpo');
    const label = el('label', 'Buscar ' + titulo.toLocaleLowerCase('pt-BR'));
    const busca = el('input');
    busca.type = 'search';
    busca.placeholder = placeholder;
    busca.maxLength = 120;
    label.append(busca);
    const acoes = el('div', undefined, 'producao-multi-acoes');
    const marcar = bot('Marcar todos da busca', () => {
      for (const p of visiveisBusca()) selecionados.add(p.chave);
      alterarSelecaoMultipla();
    });
    const limpar = bot('Voltar a todos', () => {
      selecionados.clear();
      alterarSelecaoMultipla();
    });
    const status = el('p', '', 'nota');
    status.setAttribute('role', 'status');
    const lista = el('div', undefined, 'producao-multi-lista');
    lista.setAttribute('role', 'group');
    lista.setAttribute('aria-label', 'Selecionar ' + titulo.toLocaleLowerCase('pt-BR'));
    const mais=bot('Mostrar mais opções',()=>{limite+=100;render();});
    const fechar = bot('Concluir seleção', () => {
      box.open = false;
      resumo.focus();
    });
    acoes.append(marcar, limpar);
    corpo.append(label, acoes, status, lista, mais, fechar);
    box.append(resumo, corpo);
    function visiveisBusca() {
      const termo = normalizarBuscaProducao(busca.value);
      return opcoes().filter(
        (p) =>
          !termo || formatarOpcao(p).termos.some((v) => normalizarBuscaProducao(v).includes(termo))
      );
    }
    function estado(op) {
      const n = selecionados.size;
      resumo.textContent = titulo + ': ' + (n ? n + ' selecionado(s)' : 'todos');
      resumo.setAttribute('aria-disabled', String(ocupado || !dados));
      if(!box.open)return;
      op=op||visiveisBusca();
      const disponiveis = new Set(catalogo().map((p) => p.chave));
      const ausentes = [...selecionados].filter((k) => !disponiveis.has(k)).length;
      status.textContent = n
        ? n + ' selecionado(s).' + (ausentes ? ' ' + ausentes + ' fora dos filtros atuais.' : '')
        : 'Sem marcações: todos incluídos.';
      busca.disabled = ocupado || !dados;
      marcar.disabled = ocupado || !dados || !op.some((p) => !selecionados.has(p.chave));
      limpar.disabled = ocupado || !n;
      mais.disabled=ocupado||!dados;
      for (const cb of lista.querySelectorAll('input[type=checkbox]'))
        cb.disabled = ocupado || !dados;
    }
    function render() {
      clearTimeout(timer);timer=0;
      if(!box.open){lista.replaceChildren();estado();return;}
      const op = visiveisBusca();
      lista.replaceChildren();
      mais.hidden=op.length<=limite;
      mais.textContent='Mostrar mais opções ('+Math.min(limite,op.length)+' de '+op.length+')';
      if (!op.length)
        lista.append(el('p', dados ? (catalogo().length ? mensagemVazio : mensagemSemCatalogo) : 'Aguardando consulta.', 'nota'));
      const fragmento=document.createDocumentFragment();
      for (const p of op.slice(0,limite)) {
        const l = el('label', undefined, 'producao-multi-opcao'),
          cb = el('input');
        cb.type = 'checkbox';
        cb.checked = selecionados.has(p.chave);
        cb.disabled = ocupado;
        const f = formatarOpcao(p),
          txt = el('span');
        txt.append(el('strong', f.titulo));
        if (f.detalhe) txt.append(el('small', f.detalhe));
        cb.addEventListener('change', () => {
          if (ocupado || !dados || !atual()) return;
          if (cb.checked) selecionados.add(p.chave);
          else selecionados.delete(p.chave);
          alterarSelecaoMultipla(false, titulo === 'Pedidos');
        });
        l.append(cb, txt);
        fragmento.append(l);
      }
      lista.append(fragmento);
      estado(op);
    }
    busca.addEventListener('input', ()=>{
      clearTimeout(timer);limite=100;
      timer=setTimeout(()=>{if(!encerrado&&atual())render();},250);
    });
    resumo.addEventListener('click', (ev) => {
      if (ocupado || !dados) ev.preventDefault();
    });
    box.addEventListener('toggle', () => {
      if (box.open) {
        for (const outro of dlg.querySelectorAll('.producao-multi-filtro[open]'))
          if (outro !== box) outro.open = false;
        limite=100;render();
        busca.focus();
      }else{
        clearTimeout(timer);timer=0;
        lista.replaceChildren();
      }
    });
    box.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && box.open) {
        ev.preventDefault();
        ev.stopPropagation();
        box.open = false;
        resumo.focus();
      }
    });
    return { box, busca, render, estado, cancelar:()=>clearTimeout(timer) };
  }
  const seletorPedidos = criarSeletorMultiplo({
    titulo: 'Pedidos',
    placeholder: 'Número do pedido, loja ou rota',
    selecionados: pedidosSelecionados,
    opcoes: opcoesPedidos,
    catalogo: opcoesPedidos,
    formatarOpcao: (p) => ({
      titulo: String(p.pedido),
      detalhe: [p.loja, p.rota, p.status].filter(Boolean).join(' · '),
      termos: [p.pedido, p.loja, p.rota, p.status],
    }),
  });
  const seletorProdutos = criarSeletorMultiplo({
    titulo: 'Produtos',
    placeholder: 'Código, descrição ou EAN',
    selecionados: produtosSelecionados,
    opcoes: opcoesProdutos,
    catalogo: opcoesProdutos,
    formatarOpcao: (p) => ({
      titulo: p.descricao,
      detalhe: 'SKU ' + p.chave,
      termos: [...p.termos],
    }),
  });
  const seletorGrupos = criarSeletorMultiplo({
    titulo:'Grupos de separação',
    placeholder:'Nome do grupo ou departamento',
    selecionados:gruposSelecionados,
    opcoes:opcoesGrupos,
    catalogo:opcoesGrupos,
    mensagemSemCatalogo:'Nenhum grupo personalizado com itens na consulta atual.',
    formatarOpcao:p=>({titulo:p.nome,detalhe:[...p.lojas].join(' · '),termos:[p.nome,...p.lojas]}),
  });
  const fecharSeletoresFora = (ev) => {
    for (const s of [seletorPedidos, seletorProdutos, seletorGrupos])
      if (s.box.open && !s.box.contains(ev.target)) s.box.open = false;
  };
  document.addEventListener('pointerdown', fecharSeletoresFora);
  const limpar = bot('Limpar filtros', () => {
    for (const f of Object.values(fs)) f.value = '';
    statusPedido.value = ['designacoes','relatorio'].includes(abaAtual) ? '' : 'ELEGIVEIS';
    statusPorArea[areaStatus(abaAtual)] = statusPedido.value;
    periodoSelecionado = 'todos';
    atualizarPeriodo();
    sit.value = 'PENDENTE';
    pedidosSelecionados.clear();
    seletorPedidos.busca.value = '';
    produtosSelecionados.clear();
    seletorProdutos.busca.value = '';
    gruposSelecionados.clear();
    seletorGrupos.busca.value = '';
    selecionados.clear();
    pendente = null;
    limparMapa();
    renderPedidos();
    render();
  });
  const info = el('p');
  info.setAttribute('role', 'status');
  info.setAttribute('aria-live', 'polite');
  const indicadores = el('div', undefined, 'indicadores kpis-dev'),
    lista = el('section', undefined, 'painel secao-original-dev producao-bloco-v615');
  const design = el('section', undefined, 'painel secao-original-dev producao-bloco-v615');
  design.append(el('h3', 'Designação de separação'));
  const lsep = el('label', 'Colaborador responsável');
  const sep = el('select');
  sep.id = 'producaoColaboradorDesignacao';
  const contextoSep = el(
    'p',
    'Selecione os itens para identificar os colaboradores autorizados.',
    'nota'
  );
  contextoSep.id = 'producaoContextoDesignacao';
  sep.setAttribute('aria-describedby', contextoSep.id);
  lsep.append(sep);
  sep.addEventListener('change', () => {
    pendente = null;
    estadoBotoes();
  });
  const modoLabel = el('label', 'Modo de separação');
  const modoDesignacao = el('select');
  modoDesignacao.id = 'producaoModoDesignacao';
  for (const [valor, rotulo] of [['departamento','Por departamento'],['pedido','Por pedido']]) {
    const opcao = el('option', rotulo);
    opcao.value = valor;
    modoDesignacao.append(opcao);
  }
  modoLabel.append(modoDesignacao);
  const notaModo = el('p', '', 'nota');
  modoDesignacao.addEventListener('change', () => {
    pendente = null;
    estadoBotoes();
  });
  design.append(modoLabel, lsep, contextoSep);
  const selecao = el('p', 'Nenhum item selecionado.', 'nota');
  const marc = bot('Marcar pendentes visíveis', () => {
    for (const i of visiveis())
      if (i.situacao_separacao === 'PENDENTE') selecionados.add(i.item_id);
    pendente = null;
    render();
  });
  const desmarc = bot('Limpar seleção', () => {
    selecionados.clear();
    pendente = null;
    render();
  });
  const salvar = bot('Salvar designação', () => designar(), '');
  design.append(
    selecao,
    marc,
    desmarc,
    salvar,
    notaModo
  );
  const hist = el('section', undefined, 'painel secao-original-dev producao-bloco-v615');
  const histRows = el('div', undefined, 'producao-designacoes-resumo');
  const exportarHistorico=bot('Exportar histórico (CSV)',()=>exportarHistoricoDesignacoes());
  exportarHistorico.disabled=true;
  hist.append(
    el(
      'p',
      'Acompanhe o progresso por designação. A execução e as correções são exclusivas do coletor.',
      'nota'
    ),
    el('h3', 'Designações e histórico'),
    exportarHistorico,
    histRows
  );
  const mapa = el(
    'section',
    undefined,
    'painel secao-original-dev producao-bloco-v615 producao-mapa-v615'
  );
  mapa.append(el('h3', 'Mapas de produção'));
  const tipo = el('select');
  options(
    tipo,
    [
      ['consolidado', 'Completo'],
      ['analitico', 'Detalhado'],
      ['mapaPorProduto', 'Produção'],
    ],
    'Selecione o modelo'
  );
  tipo.value = 'mapaPorProduto';
  const varianteMapa = el('select');
  options(varianteMapa, [
    ['sugestao', 'Açougue / Perecíveis — Tem? e Sugestão'],
    ['unidades', 'Hortfrutti — Unidades e Separador'],
  ]);
  varianteMapa.value = 'sugestao';
  const varianteLabel = el('label', 'Formato do mapa Completo');
  varianteLabel.append(varianteMapa);
  varianteLabel.hidden = true;
  const descricaoModelo = el('p', '', 'nota');
  const descricoesModelos = {
    consolidado: 'Volume total por produto dentro de cada departamento.',
    analitico: 'Item por item, organizado por pedido e produto.',
    mapaPorProduto:
      'Departamento → produto → pedido, com total por produto e quantidades de cada compra.',
  };
  function atualizarModelo() {
    varianteLabel.hidden = tipo.value !== 'consolidado';
    descricaoModelo.textContent = descricoesModelos[tipo.value] || 'Selecione o modelo de mapa.';
  }
  tipo.addEventListener('change', () => {
    atualizarModelo();
    limparMapa();
  });
  varianteMapa.addEventListener('change', limparMapa);
  atualizarModelo();
  const gerar = bot('Gerar mapa dos itens filtrados', () => gerarMapa(), '');
  const imprimir = bot('Imprimir mapa', () => imprimirMapa());
  imprimir.disabled = true;
  const rel = el('div');
  const tipoLabel = el('label', 'Modelo do mapa');
  tipoLabel.append(tipo);
  mapa.append(tipoLabel, descricaoModelo, varianteLabel, gerar, imprimir, rel);
  const relatorio = el('section', undefined, 'painel secao-original-dev producao-bloco-v615');
  const relatorioConteudo = el('div');
  const imprimirRelatorio = bot('Imprimir relatório', () =>
    imprimirConferenciaNaPagina(relatorioConteudo)
  );
  relatorio.append(
    el('h3', 'Relatório de conferência'),
    el(
      'p',
      'Somente itens com execução concluída, inclusive divergências. Sugestão e observação são exibidas em colunas próprias, quando informadas.',
      'nota'
    ),
    imprimirRelatorio,
    relatorioConteudo
  );
  const alteracoes = el('details', undefined, 'painel secao-original-dev producao-bloco-v615');
  const alteracoesTitulo = el('summary', 'Alterações de pedidos');
  const alteracoesCorpo = el('div');
  alteracoes.append(
    alteracoesTitulo,
    el(
      'p',
      'Itens incluídos, cortados, ajustados ou em revisão. A quantidade separada é preservada.',
      'nota'
    ),
    alteracoesCorpo
  );
  const habilitacoes = el('details', undefined, 'painel secao-original-dev producao-bloco-v615');
  const habilitacoesTitulo = el('summary', 'Habilitação de separadores');
  const habilitacoesCorpo = el('div');
  const habilitacoesBusca = el('input');
  habilitacoesBusca.type = 'search';
  habilitacoesBusca.maxLength = 120;
  habilitacoesBusca.placeholder = 'Buscar colaborador ou loja';
  habilitacoesBusca.setAttribute('aria-label', 'Buscar colaborador ou loja');
  habilitacoesBusca.addEventListener('input',()=>{paginaHabilitacoes=0;renderHabilitacoes();});
  habilitacoes.addEventListener('toggle',()=>{if(habilitacoes.open&&!habilitacoes.hidden&&!encerrado)renderHabilitacoes();});
  alteracoes.addEventListener('toggle',()=>{if(alteracoes.open&&!alteracoes.hidden&&!encerrado)renderAlteracoes();});
  habilitacoes.append(
    habilitacoesTitulo,
    el(
      'p',
      'Habilite somente quem pode acessar o coletor. A permissão não concede acesso ao portal. Para quem ainda não tem conta, habilite acesso individual no cadastro do funcionário; não é necessário conceder acesso operacional.',
      'nota'
    ),
    habilitacoesBusca,
    habilitacoesCorpo
  );
  let paginaItens = 0, assinaturaItens = '';
  let paginaDesignacoes=0,paginaAlteracoes=0,paginaHabilitacoes=0;
  let ultimaConsulta = null, falhasConsulta = 0;
  let ultimaRenderizacao=0,maxRenderizacao=0,totalRenderizacoes=0;
  const metricasInterface=el('p',undefined,'nota');
  const diagnostico = el('details', undefined, 'painel secao-original-dev producao-bloco-v615');
  diagnostico.hidden = true;
  const diagnosticoTitulo = el('summary', 'Diagnóstico operacional');
  const diagnosticoCorpo = el('div');
  diagnostico.append(diagnosticoTitulo, metricasInterface, diagnosticoCorpo);
  diagnostico.addEventListener('toggle',()=>{if(diagnostico.open&&!encerrado)renderDiagnostico();});
  function renderDiagnostico() {
    const d = dados?.diagnostico;
    diagnostico.hidden = somenteLeitura || abaAtual !== 'departamentos' || !d ||
      !Array.isArray(d.anteriores) || !['janela_pedidos','janela_itens','sem_rota','sem_previsao','itens_sem_departamento','itens_sem_catalogo','itens_un_fracionaria'].every(k=>Number.isSafeInteger(d[k])&&d[k]>=0);
    diagnosticoCorpo.replaceChildren();
    if (diagnostico.hidden) return;
    const anteriores = d.anteriores.filter(x=>Number.isSafeInteger(x.pedidos)&&x.pedidos>0);
    const total = anteriores.reduce((n,x)=>n+x.pedidos,0);
    diagnosticoTitulo.textContent = 'Diagnóstico operacional · ' + total + ' pedido(s) anteriores para conferir';
    if(!diagnostico.open)return;
    const lot = d.ultima_importacao;
    const horario = lot?.concluido_em && Number.isFinite(Date.parse(lot.concluido_em))
      ? new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(lot.concluido_em))
      : 'Não informado';
    if (ultimaConsulta) diagnosticoCorpo.append(
      el('h4','Monitoramento desta sessão'),
      table(['Indicador','Valor'],[
        ['Última consulta confirmada',new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'medium',timeZone:'America/Sao_Paulo'}).format(new Date(ultimaConsulta.em))],
        ['Tempo total de resposta (rede + servidor)',(ultimaConsulta.ms/1000).toFixed(2)+' s'],
        ['Falhas de consulta nesta abertura',String(falhasConsulta)],
        ['Versão da interface','otimizacao3']
      ]),el('p','Medição local da consulta de produção; não representa latência isolada do banco nem de outros equipamentos.','nota'));
    const m = d.monitoramento_servidor;
    const linhasServidor = linhasMonitoramentoServidor(m);
    diagnosticoCorpo.append(el('h4','Monitoramento acumulado do servidor'));
    if (linhasServidor.length) {
      const desde = Number.isFinite(Date.parse(m.desde))
        ? new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(m.desde))
        : 'período não informado';
      diagnosticoCorpo.append(el('p','Estatísticas acumuladas desde '+desde+'.','nota'),
        table(['Operação','Chamadas','Tempo médio SQL','Maior tempo SQL'],linhasServidor),
        el('p','Inclui operações anteriores. Não mede falhas de rede, tempos do navegador nem registros offline não enviados. Os tempos máximos não representam o desempenho atual.','nota'));
    } else diagnosticoCorpo.append(el('p','Estatísticas do servidor indisponíveis nesta consulta.','nota'));
    const equipamentos=linhasMonitoramentoColetores(d.coletores);
    diagnosticoCorpo.append(el('h4','Coletores com comunicação nas últimas 24 horas'));
    if (equipamentos.length) diagnosticoCorpo.append(table(['Instalação','Versão','Última comunicação','Comunicação','Pendentes informados','Última falha reportada'],equipamentos));
    else diagnosticoCorpo.append(el('p','Nenhum coletor compatível reportou informações nesta consulta.','nota'));
    diagnosticoCorpo.append(el('p','Até 100 instalações com sessão existente. Valores da última comunicação; não representam a fila atual de um equipamento desconectado. Atualize dados para conferir. O código identifica uma instalação do navegador, não a pessoa.','nota'));
    diagnosticoCorpo.append(el('p','Última importação com pedidos disponíveis: lote '+(lot?.lote||'—')+' · '+horario,'nota'),
      el('p','Janela de três dias: '+d.janela_pedidos+' pedidos / '+d.janela_itens+' linhas. Indicadores independentes dos filtros da tela.','nota'),
      el('h4','Pedidos anteriores à janela com status não finalizado no CRM'),
      el('p','Conferir no CRM: o status importado pode estar desatualizado. Estes pedidos não entram automaticamente na separação.','nota'));
    if (anteriores.length) diagnosticoCorpo.append(table(['Loja','Status importado','Pedidos','Mais antigo'],
      anteriores.map(x=>[dados.itens.find(i=>i.loja_id===x.loja_id)?.loja || x.loja_id,x.status,String(x.pedidos),data(x.mais_antigo)])));
    else diagnosticoCorpo.append(el('p','Nenhum pedido anterior com status pendente.'));
    diagnosticoCorpo.append(el('h4','Integridade dos pedidos elegíveis na janela'),
      table(['Verificação','Quantidade'],[
        ['Entregas sem rota',String(d.sem_rota)],
        ['Linhas sem departamento',String(d.itens_sem_departamento)],
        ['Linhas sem catálogo',String(d.itens_sem_catalogo)],
        ['Linhas UN com quantidade final fracionária',String(d.itens_un_fracionaria)],
        ['Pedidos pendentes sem previsão (todos os períodos)',String(d.sem_previsao)]
      ]), el('p','Indicadores de conferência. Nenhuma alteração automática de pedido, estoque ou preço.','nota'));
  }
  const filtroCard = el('div', undefined, 'painel secao-original-dev producao-filtros-card-v615');
  filtros.append(seletorPedidos.box, seletorProdutos.box, seletorGrupos.box);
  filtroCard.append(filtros, limpar);
  dlg.append(
    title,
    aviso,
    nav,
    info,
    filtroCard,
    diagnostico,
    indicadores,
    alteracoes,
    design,
    lista,
    habilitacoes,
    hist,
    mapa,
    relatorio
  );
  host.replaceChildren(dlg);
  if (configurarGrupos) janelaGrupos = criarJanelaGrupos({host:dlg,consultar:configurarGrupos,obterItens:()=>dados?.itens||[],aoSalvar:()=>{gruposSelecionados.clear();carregar();},atual:()=>!encerrado&&atual()});
  function mostrarAba(aba) {
    if (ocupado || encerrado) return false;
    const mudou = abaAtual !== aba;
    const recarregarGestao=!somenteLeitura&&mudou&&((abaAtual==='designacoes')!==(aba==='designacoes'));
    if (mudou) {
      statusPorArea[areaStatus(abaAtual)] = statusPedido.value;
      statusPedido.value = statusPorArea[areaStatus(aba)];
    }
    abaAtual = aba;
    if (mudou) {
      limparMapa();
      selecionados.clear();
      pendente = null;
      seletorPedidos.box.open = false;
      seletorProdutos.box.open = false;
    }
    seletorProdutos.box.hidden = aba !== 'mapas';
    fs.busca.closest('label').hidden = aba === 'mapas';
    const separacao = aba === 'departamentos',
      mapas = aba === 'mapas',
      rel = aba === 'relatorio';
    title.textContent = separacao
      ? 'Separação de pedidos e departamentos'
      : mapas
        ? 'Mapas de produção'
        : rel
          ? 'Relatório de produção por separador'
          : 'Designações de separação';
    filtroCard.hidden = false;
    indicadores.hidden = !separacao && !mapas;
    if (gerenciarGrupos) gerenciarGrupos.hidden = !separacao && aba !== 'designacoes';
    if (gerenciarElegibilidade) gerenciarElegibilidade.hidden = !separacao && aba !== 'designacoes';
    design.hidden = !podeOperar('designar') || !separacao;
    lista.hidden = !separacao;
    alteracoes.hidden = !separacao && aba !== 'designacoes';
    hist.hidden = aba !== 'designacoes';
    habilitacoes.hidden = somenteLeitura || aba !== 'designacoes';
    mapa.hidden = !mapas;
    relatorio.hidden = !rel;
    fs.situacao.closest('label').hidden = rel || aba === 'designacoes';
    if (dados && recarregarGestao) {
      // Não reutilizar os dados comerciais para a gestão, nem vice-versa.
      dados=null;
      histRows.replaceChildren();
      lista.replaceChildren();
      carregar();
    } else if (dados) {
      renderPedidos();
      render();
    }
    return true;
  }
  function encerrar() {
    if (encerrado) return;
    encerrado = true;
    cancelarBusca();
    for(const s of [seletorPedidos,seletorProdutos,seletorGrupos])s.cancelar();
    limparImpressaoAtiva?.();
    geracao++;
    controller?.abort();
    dados = null;
    pendente = null;
    selecionados.clear();
    pedidosSelecionados.clear();
    produtosSelecionados.clear();
    document.removeEventListener('pointerdown', fecharSeletoresFora);
    seletorPedidos.box.remove();
    seletorProdutos.box.remove();
    seletorGrupos.box.remove();
    janelaGrupos?.fechar();
    if(elegDialog.open)elegDialog.close();
    rel.replaceChildren();
    lista.replaceChildren();
    histRows.replaceChildren();
    relatorioConteudo.replaceChildren();
    dlg.remove();
    onClose?.();
  }
  const vivo = (g) => !encerrado && atual() && g === geracao;
  function mensagem(t, erro = false) {
    info.textContent = t;
    info.classList.toggle('erro', erro);
  }
  function limparMapa() {
    mapaAtual = null;
    rel.replaceChildren();
    imprimir.disabled = true;
  }
  function chavePedido(i) {
    return JSON.stringify([i.loja_id, i.pedido_id]);
  }
  function catalogoPedidos(itens) {
    const mapa = new Map();
    for (const i of itens) {
      const chave = chavePedido(i);
      if (!mapa.has(chave))
        mapa.set(chave, {
          chave,
          pedido: i.pedido_id,
          loja: i.loja,
          rota: i.rota,
          status: i.status_origem,
        });
    }
    return [...mapa.values()].sort(
      (a, b) =>
        String(a.pedido).localeCompare(String(b.pedido), 'pt-BR', { numeric: true }) ||
        String(a.loja).localeCompare(String(b.loja), 'pt-BR')
    );
  }
  function contextoFiltros(){
    const f={
      ...Object.fromEntries(Object.entries(fs).map(([k,v])=>[k,v.value.trim()])),
      ...periodoPrevisaoProducao(dataPrevisaoHoje(),periodoSelecionado),
    };
    return {f,chave:JSON.stringify([abaAtual,f,[...pedidosSelecionados],[...produtosSelecionados],[...gruposSelecionados]])};
  }
  function opcoesPedidos() {
    return cacheFiltros(dados,contextoFiltros().chave,'pedidos',()=>catalogoPedidos(
      visiveis(abaAtual === 'relatorio' || abaAtual === 'designacoes', true, true)
    ));
  }
  function opcoesProdutos() {
    return cacheFiltros(dados,contextoFiltros().chave,'produtos',()=>catalogoProdutosProducao(visiveis(false, false, true).filter(elegivelMapaProducao)));
  }
  function opcoesGrupos(){
    return cacheGrupos(dados,'consulta','grupos',()=>catalogoFiltroGruposSeparacao(dados?.itens||[]));
  }
  function atualizarResumoPedidos() {
    seletorPedidos.estado();
    seletorGrupos.estado();
    if (abaAtual === 'mapas') seletorProdutos.estado();
  }
  function atualizarOpcoesRotaDepartamento() {
    if (!dados) {
      options(fs.rota, []);
      options(fs.depto, []);
      return;
    }
    const historico = abaAtual==='designacoes', relatorio = abaAtual==='relatorio';
    let rows = visiveis(historico||relatorio,false,false,true);
    if (historico) {
      rows=rows.filter(i=>i.designacao_id);
      // Preservar a consulta de designações canceladas que não têm itens ativos.
      const {f}=contextoFiltros();
      if (!f.statusPedido && !f.busca && !pedidosSelecionados.size && !gruposSelecionados.size) {
        rows=rows.concat(dados.designacoes.filter(d=>d.situacao==='CANCELADA' &&
          (!f.loja||d.loja_id===f.loja) && (!f.separador||d.separador_id===f.separador) &&
          (d.previsoes||[]).some(dia=>(!f.inicio||dia>=f.inicio)&&(!f.fim||dia<=f.fim)))
          .map(d=>({rota:d.rota,departamento:d.departamento})));
      }
    } else if (relatorio) rows=linhasConferencia(rows.filter(i=>i.designacao_id));
    else if (abaAtual==='mapas') rows=rows.filter(elegivelMapaProducao);
    const op=opcoesContextuaisProducao(rows,fs.rota.value,fs.depto.value);
    options(fs.rota,op.rotas.map(x=>[x,x]));
    options(fs.depto,op.departamentos.map(x=>[x,x]));
    fs.rota.value=op.rota;
    fs.depto.value=op.depto;
  }
  function renderPedidos() {
    cancelarBusca();
    atualizarOpcoesRotaDepartamento();
    paginaDesignacoes=0;paginaAlteracoes=0;paginaHabilitacoes=0;
    seletorPedidos.render();
    seletorGrupos.render();
    if (abaAtual === 'mapas') seletorProdutos.render();
  }
  function alterarSelecaoMultipla(reconstruir = true, pedidosMudaram = false) {
    selecionados.clear();
    pendente = null;
    limparMapa();
    // A lista de produtos depende dos pedidos; preservar a busca de ambos.
    renderPedidos();
    render();
  }
  function visiveis(ignorarSituacao = false, ignorarPedidos = false, ignorarProdutos = false, ignorarRotaDepto = false) {
    if (!dados) return [];
    const {f,chave}=contextoFiltros();
    const busca = abaAtual === 'mapas' ? '' : f.busca.toLocaleLowerCase('pt-BR');
    return cacheFiltros(dados,chave,'itens:'+Number(ignorarSituacao)+Number(ignorarPedidos)+Number(ignorarProdutos)+Number(ignorarRotaDepto),()=>dados.itens.filter(
      (i) =>
        (ignorarSituacao || !i.origem_superada) &&
        correspondeSelecaoProducao(
          i,
          pedidosSelecionados,
          produtosSelecionados,
          ignorarPedidos,
          ignorarProdutos || abaAtual !== 'mapas'
        ) &&
        (!f.loja || i.loja_id === f.loja) &&
        (ignorarRotaDepto || !f.rota || i.rota === f.rota) &&
        (ignorarRotaDepto || !f.depto || i.departamento === f.depto) &&
        (!gruposSelecionados.size || gruposSelecionados.has(chaveFiltroGrupoSeparacao(i))) &&
        (!f.statusPedido ||
          (f.statusPedido === 'ELEGIVEIS'
            ? (dados?.status_elegiveis || []).includes(i.status_origem)
            : i.status_origem === f.statusPedido)) &&
        (ignorarSituacao || !f.situacao || i.situacao_separacao === f.situacao) &&
        (!f.separador || i.separador_id === f.separador) &&
        (!f.inicio || i.data_prevista >= f.inicio) &&
        (!f.fim || i.data_prevista <= f.fim) &&
        (!busca ||
          [i.pedido_id, i.sku, i.descricao].some((x) =>
            String(x ?? '')
              .toLocaleLowerCase('pt-BR')
              .includes(busca)
          ))
    ));
  }
  function table(headers, rows) {
    const w = el('div', undefined, 'table-scroll');
    w.style.overflowX = 'auto';
    const t = el('table'),
      h = el('thead'),
      hr = el('tr'),
      b = el('tbody');
    for (const s of headers) {
      const th = el('th', s);
      th.scope = 'col';
      hr.append(th);
    }
    h.append(hr);
    for (const row of rows) {
      const tr = el('tr');
      for (const x of row) {
        const td = el('td');
        if (x && typeof x === 'object') td.append(x);
        else td.textContent = x ?? '—';
        tr.append(td);
      }
      b.append(tr);
    }
    t.append(h, b);
    w.append(t);
    return w;
  }
  const dt = (s) => (s ? new Date(s).toLocaleString('pt-BR') : '—');
  const designados = () => visiveis(true).filter((i) => i.designacao_id);
  const qtdDesignada = (i) =>
    i.quantidade_designada == null ? '—' : qtd(i.quantidade_designada, i.unidade_designada);
  const qtdSeparada = (i) =>
    i.quantidade_separada == null
      ? 'Não registrado'
      : qtd(i.quantidade_separada, i.unidade_designada);
  const fDiaConferencia = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const fHoraConferencia = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  function linhasConferencia(itens = designados()) {
    return itens.filter(
      (i) =>
        ['SEPARADO', 'DIVERGENCIA', 'REVISAR'].includes(i.situacao_separacao) &&
        i.quantidade_separada != null &&
        i.quantidade_designada != null &&
        i.concluido_em &&
        Number.isFinite(Date.parse(i.concluido_em))
    );
  }
  function gruposConferencia(linhas, porPedido = false) {
    const grupos = new Map();
    for (const linha of linhas) {
      const i=registroConferenciaProducao(linha);
      const instante = new Date(i.concluido_em),
        dia = fDiaConferencia.format(instante),
        chave = JSON.stringify([i.separador_id || '', i.loja_id, porPedido ? i.designacao_id : i.rota || '', dia]);
      if (!grupos.has(chave))
        grupos.set(chave, {
          nome: i.separador || 'Perfil indisponível',
          loja: i.loja || '',
          rota: porPedido ? 'Várias rotas / retirada' : i.rota || '—',
          rotas: new Set(),
          dia,
          inicio: instante,
          fim: instante,
          itens: [],
        });
      const g = grupos.get(chave);
      g.itens.push(i);
      g.rotas.add(i.rota || '—');
      if (instante < g.inicio) g.inicio = instante;
      if (instante > g.fim) g.fim = instante;
    }
    const cmp = (a, b) =>
      String(a ?? '').localeCompare(String(b ?? ''), 'pt-BR', { numeric: true });
    return [...grupos.values()]
      .sort(
        (a, b) =>
          cmp(a.nome, b.nome) || cmp(a.loja, b.loja) || cmp(a.rota, b.rota) || a.inicio - b.inicio
      )
      .map((g) => ({
        ...g,
        rota: porPedido ? [...g.rotas].sort(cmp).join(', ') : g.rota,
        itens: g.itens.sort(
          (a, b) =>
            (porPedido ? cmp(a.rota, b.rota) : 0) ||
            cmp(a.pedido_id, b.pedido_id) ||
            cmp(a.departamento, b.departamento) ||
            cmp(a.sku, b.sku)
        ),
      }));
  }
  function observacaoConferencia(i) {
    const original = String(i.observacao ?? '').trim(),
      manual = String(i.motivo_divergencia ?? '').trim();
    let motivo = manual;
    if (!motivo && ajusteConferidoNaOrigem(i)) motivo = 'Quantidade ajustada na origem · conferida';
    if (
      !motivo &&
      i.unidade_designada === 'KG' &&
      i.quantidade_separada != null &&
      i.quantidade_designada != null &&
      Number(i.quantidade_separada) > Number(i.quantidade_designada)
    )
      motivo = 'Peso superior ao solicitado';
    if (
      !motivo &&
      i.situacao_separacao === 'DIVERGENCIA' &&
      i.quantidade_separada != null &&
      i.quantidade_designada != null
    ) {
      const separada = Number(i.quantidade_separada),
        solicitada = Number(i.quantidade_designada);
      if (Number.isFinite(separada) && Number.isFinite(solicitada) && solicitada > 0) {
        if (separada === 0) motivo = 'Item cortado';
        else if (separada > 0 && separada < solicitada)
          motivo = 'Quantidade menor que a solicitada';
      }
    }
    return [
      original,
      motivo ? (manual ? 'Separação: ' : '') + motivo : '',
      i.situacao_separacao === 'REVISAR' ? 'Origem alterada — revisar conferência' : '',
      i.complemento_de ? 'Complemento da designação #' + i.complemento_de : '',
      i.origem_superada ? 'Registro histórico de separação anterior' : '',
      Number(i.conciliacoes_fisicas) > 0
        ? 'Registro físico conciliado durante alteração da origem'
        : '',
      ...(i.historico_retiradas || []).map(
        (h) =>
          'Conferência ' +
          dt(h.em) +
          ': retirada ' +
          qtd(h.retirada, i.unidade_designada) +
          ' · saldo ' +
          qtd(h.saldo_depois, i.unidade_designada) +
          ' · ' +
          h.motivo
      ),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  function inicioPedidoConferencia(itens, n) {
    return n === 0 || itens[n].pedido_id !== itens[n - 1].pedido_id;
  }
  function montarConferencia(destino, linhas, porPedido = false) {
    const grupos = gruposConferencia(linhas, porPedido);
    if (porPedido) destino.dataset.conferenciaContinua = 'true';
    for (const g of grupos) {
      const bloco = el('section', undefined, 'producao-conferencia-grupo');
      const wrap = table(
        [
          'Pedido',
          'SKU',
          'Produto',
          'Departamento',
          'Qtd. solicitada',
          'Qtd. separada',
          'Rota',
          'Sugestão',
          'Observação',
        ],
        g.itens.map((i) => [
          i.pedido_id,
          i.sku,
          i.descricao || '—',
          i.departamento || '—',
          qtdDesignada(i),
          qtdSeparada(i),
          i.rota || '—',
          i.sugestao_sku ? i.sugestao_sku + ' — ' + (i.sugestao_descricao || '') : '',
          observacaoConferencia(i),
        ])
      );
      wrap.classList.add('producao-conferencia-tabela');
      wrap.style.removeProperty('overflow-x');
      const t = wrap.querySelector('table');
      t.classList.add('producao-conferencia-grid');
      const colgroup = el('colgroup');
      for (const largura of [11, 6, 24, 10, 8, 8, 7, 13, 13]) {
        const col = el('col');
        col.style.width = largura + '%';
        colgroup.append(col);
      }
      t.prepend(colgroup);
      const cab = el('tr'),
        th = el('th');
      th.colSpan = 9;
      th.className = 'producao-conferencia-cabecalho';
      const h = el('div', undefined, 'producao-conferencia-meta');
      const hora = fHoraConferencia.format(g.inicio),
        fim = fHoraConferencia.format(g.fim);
      h.append(
        el('h3', 'Conferência de separação'),
        el('p', 'Separador: ' + g.nome),
        el('p', 'Rota: ' + g.rota + ' · ' + g.loja),
        el('p', 'Data: ' + g.dia + ' · Horário: ' + hora + (hora === fim ? '' : ' a ' + fim))
      );
      th.append(h);
      cab.append(th);
      t.tHead.prepend(cab);
      for (const [n, i] of g.itens.entries()) {
        const linha = t.tBodies[0].rows[n];
        if (inicioPedidoConferencia(g.itens, n))
          linha.classList.add('producao-conferencia-inicio-pedido');
        if (
          i.situacao_separacao === 'DIVERGENCIA' ||
          (!ajusteConferidoNaOrigem(i) && i.unidade_designada === 'KG' &&
            Number(i.quantidade_separada) > Number(i.quantidade_designada))
        ) {
          linha.cells[5].classList.add('producao-conferencia-divergencia');
          linha.cells[8].classList.add('producao-conferencia-divergencia');
        }
      }
      bloco.append(wrap);
      destino.append(bloco);
    }
  }
  function renderRelatorio() {
    relatorioConteudo.replaceChildren();
    imprimirRelatorio.disabled = true;
    if (!dados) return;
    const linhas = linhasConferencia();
    if (!linhas.length) {
      relatorioConteudo.append(
        el('p', 'Nenhum item com separação concluída nos filtros selecionados.', 'nota')
      );
      return;
    }
    montarConferencia(relatorioConteudo, linhas);
    imprimirRelatorio.disabled = ocupado;
  }
  function itensConferenciaDesignacao(id) {
    return linhasConferencia((dados?.itens || []).filter((i) => i.designacao_id === id));
  }
  function imprimirDesignacao(id) {
    if (ocupado || encerrado || !atual() || !dados) return;
    const linhas = itensConferenciaDesignacao(id);
    if (!linhas.length) {
      mensagem('Nenhum item concluído nesta designação.', true);
      return;
    }
    const conteudo = el('div');
    const porPedido = dados.designacoes.find(d => d.id === id)?.modo_separacao === 'PEDIDO';
    montarConferencia(conteudo, linhas, porPedido);
    imprimirConferenciaNaPagina(conteudo);
  }
  function imprimirConferenciaNaPagina(conteudo, ehMapa = false) {
    if (
      !conteudo ||
      ocupado ||
      encerrado ||
      !atual() ||
      !conteudo.querySelector(ehMapa ? '.producao-mapa-grid' : '.producao-conferencia-grid')
    )
      return;
    limparImpressaoAtiva?.();
    if (document.body.classList.contains('print53Ativo')) {
      mensagem('Conclua a impressão em andamento antes de imprimir a conferência.', true);
      return;
    }
    const area = el('div');
    area.id = 'producaoConferenciaImpressao';
    area.setAttribute('aria-hidden', 'true');
    if (conteudo.dataset.conferenciaContinua === 'true') area.classList.add('producao-conferencia-continua');
    if (ehMapa) {
      area.classList.add('producao-mapa-impressao');
      area.dataset.orientacao = conteudo.dataset.orientacao === 'paisagem' ? 'paisagem' : 'retrato';
    }
    for (const filho of conteudo.children) area.append(filho.cloneNode(true));
    for (const e of area.querySelectorAll('.table-scroll')) {
      e.style.removeProperty('overflow-x');
      e.style.removeProperty('overflow-y');
      e.style.removeProperty('overflow');
    }
    const limpar = () => {
      window.removeEventListener('afterprint', limpar);
      area.remove();
      document.body.classList.remove('producaoConferenciaImprimindo');
      if (limparImpressaoAtiva === limpar) limparImpressaoAtiva = null;
    };
    limparImpressaoAtiva = limpar;
    document.body.append(area);
    document.body.classList.add('producaoConferenciaImprimindo');
    window.addEventListener('afterprint', limpar, { once: true });
    try {
      window.print();
    } catch (e) {
      limpar();
      mensagem('Não foi possível abrir a impressão.', true);
    }
  }

  function navegarLista(destino,pg,total,tamanho,ir){
    if(total<=tamanho)return;
    const nav=el('div',undefined,'campos2');
    const ant=bot('Anterior',()=>{if(!ocupado&&pg.atual>0)ir(pg.atual-1);});
    const prox=bot('Próxima',()=>{if(!ocupado&&pg.atual+1<pg.paginas)ir(pg.atual+1);});
    ant.dataset.indisponivel=String(pg.atual===0);prox.dataset.indisponivel=String(pg.atual+1>=pg.paginas);
    ant.disabled=ocupado||pg.atual===0;prox.disabled=ocupado||pg.atual+1>=pg.paginas;
    nav.append(ant,prox);
    destino.append(el('p','Exibindo '+(pg.atual*tamanho+1)+'–'+(pg.atual*tamanho+pg.itens.length)+' de '+total+' · Página '+(pg.atual+1)+' de '+pg.paginas,'nota'),nav);
  }
  function exportarHistoricoDesignacoes(){
    if(ocupado||encerrado||!atual()||!dados)return;
    const ids=new Set(designados().map(i=>String(i.designacao_id)));
    const linhas=dados.itens.filter(i=>i.snapshot_versao===1&&ids.has(String(i.designacao_id)));
    if(!linhas.length){mensagem('Nenhum envio independente disponível nos filtros atuais.',true);return;}
    const csv=csvHistoricoDesignacoesV740(linhas);
    const arquivo=new Blob([csv],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(arquivo),a=document.createElement('a');
    a.href=url;a.download='bigmais-designacoes-7.4.0-'+dataPrevisaoHoje()+'.csv';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    mensagem(linhas.length+' linha(s) de envios independentes exportadas. Registros comerciais não substituíram os envios.');
  }
  function renderDesignacoes() {
    const porId = new Map();
    for (const i of dados.itens) {
      if (!i.designacao_id) continue;
      if (!porId.has(i.designacao_id)) porId.set(i.designacao_id, []);
      porId.get(i.designacao_id).push(i);
    }
    const visiveisIds = new Set(designados().map((i) => i.designacao_id));
    // Filtros identificam a designação, mas os contadores sempre representam a designação inteira.
    const {f} = contextoFiltros();
    const ds = dados.designacoes.filter((d) => {
      if(d.canal_inicio==='ACOUGUE')return false;
      if (visiveisIds.has(d.id)) return true;
      if (d.situacao !== 'CANCELADA') return false;
      if (f.loja && d.loja_id !== f.loja || f.separador && d.separador_id !== f.separador) return false;
      if (f.rota && d.rota !== f.rota || f.depto && d.departamento !== f.depto) return false;
      if (f.statusPedido || f.busca || pedidosSelecionados.size || gruposSelecionados.size) return false;
      return (d.previsoes || []).some(dia => (!f.inicio || dia >= f.inicio) && (!f.fim || dia <= f.fim));
    });
    histRows.replaceChildren();
    exportarHistorico.disabled=ocupado||!dados||!designados().some(i=>i.snapshot_versao===1);
    if (!ds.length) {
      histRows.append(el('p', 'Nenhuma designação nos filtros selecionados.', 'nota'));
      return;
    }
    const pg=paginaItensProducao(ds,paginaDesignacoes,10);paginaDesignacoes=pg.atual;
    for (const d of pg.itens) {
      const itens = porId.get(d.id) || [],
        ok = itens.filter((i) => i.situacao_separacao === 'SEPARADO').length,
        div = itens.filter((i) => i.situacao_separacao === 'DIVERGENCIA').length,
        rev = itens.filter((i) => i.situacao_separacao === 'REVISAR').length,
        concluidos = ok + div;
      const final = itens.find((i) => i.finalizado_em),
        aberta = itens.some((i) => i.iniciado_coletor_em || i.iniciado_em),
        total = Number(d.itens),
        retiradosPendentes = itens.filter(i=>i.snapshot_versao===1&&i.pedido_retirado===true&&!i.concluido_em).length,
        pend = Math.max(0, total - concluidos - rev - retiradosPendentes);
      const st =
        d.situacao === 'CANCELADA'
          ? (d.motivo_encerramento_admin ? 'Encerrada administrativamente' : 'Cancelada')
          : final || d.finalizado_em
            ? 'Finalizada'
            : aberta || rev || concluidos
              ? 'Em andamento'
              : 'Aguardando separação';
      const card = el('article', undefined, 'painel producao-designacao-card');
      const topo = el('div', undefined, 'producao-designacao-topo');
      topo.append(
        el('strong', '#' + d.id + ' · ' + d.departamento + (d.modo_separacao !== 'PEDIDO' && itens[0] ? ' — ' + grupoSeparacao(itens[0]).nome : '')),
        el('span', st, 'producao-designacao-status')
      );
      if (itens.some((i) => i.complemento_de))
        card.append(
          el(
            'p',
            'Complemento da designação #' + itens.find((i) => i.complemento_de).complemento_de,
            'nota'
          )
        );
      card.append(
        topo,
        el(
          'p',
          (itens[0]?.loja || d.loja_nome || d.loja_id) + ' · ' + (d.modo_separacao === 'PEDIDO' ? (d.pedidos_total ?? new Set(itens.map(i=>i.pedido_id)).size) + ' pedido(s)' : d.rota) + ' · Separador: ' + (d.separador || '—')
        )
      );
      if(d.snapshot_versao===1){
        const cancelados=new Set(itens.filter(i=>i.pedido_cancelado===true&&i.pedido_retirado!==true).map(i=>i.pedido_id));
        const atualizados=new Set(itens.filter(i=>i.pedido_retirado!==true&&i.alertas_origem?.length).map(i=>i.pedido_id));
        card.append(el('p','Envio independente · composição original preservada','nota'));
        if(atualizados.size)card.append(el('p',atualizados.size+' pedido(s) com alterações comerciais · designação mantida','nota'));
        if(cancelados.size&&!d.finalizado_em&&d.situacao!=='CANCELADA')card.append(el('p',cancelados.size+' pedido(s) cancelado(s) no sistema comercial · retirada disponível à gestão autorizada','nota'));
      }
      if (d.situacao !== 'CANCELADA') {
        const barra = el('progress');
        barra.max = Math.max(1, total);
        barra.value = concluidos;
        barra.setAttribute('aria-label', 'Progresso da designação');
        card.append(
          barra,
          el(
            'p',
            concluidos +
              '/' +
              total +
              ' linhas concluídas · ' +
              ok +
              ' integrais · ' +
              div +
              ' divergências · ' +
              pend +
              ' pendentes' +
              (rev ? ' · ' + rev + ' em revisão' : '') + (retiradosPendentes ? ' · ' + retiradosPendentes + ' retirados' : ''),
            'nota'
          )
        );
        if (final) card.append(el('p', 'Finalizada em ' + dt(final.finalizado_em), 'nota'));
        const a = el('div', undefined, 'producao-acoes-v615'),
          b = bot('Imprimir conferência', () => imprimirDesignacao(d.id));
        b.dataset.indisponivel = String(!linhasConferencia(itens).length);
        b.disabled = ocupado || b.dataset.indisponivel === 'true';
        a.append(b);
        // Complementos 7.4.0 usam prévia fresca e uma única operação atômica.
        // Nunca acionar o complemento comercial legado para snapshots.
        if(d.snapshot_versao===1 && podeOperar('complementar_designacao')){
          if((d.finalizado_em||final) && d.situacao!=='CANCELADA'){
            for(const i of itens.filter(x=>!x.complemento_de && x.concluido_em && x.item_id)){
              a.append(bot('Consultar saldo · SKU '+(i.sku||'—'),()=>complementarIndependente(i)));
            }
          }
          if(d.finalizado_em||final){
            for(const i of itens.filter(x=>x.complemento_de && x.reserva_complemento_v740)){
              a.append(bot('Conferir complemento · SKU '+(i.sku||'—'),()=>conferirComplementoIndependente(i)));
            }
          }
        }
        const registros = itens.filter(i=>i.concluido_em).length;
        const completa = total>0 && itens.length===total;
        const semExecucaoPendente = itens.every(i=>!i.complemento_de && (i.concluido_em || (!i.iniciado_em && i.quantidade_separada==null)));
        if(d.snapshot_versao===1 && podeOperar('cancelar_designacao') && d.situacao==='RASCUNHO' && !final && !d.finalizado_em &&
           completa && itens.length>0 && itens.every(i=>i.complemento_de && i.reserva_complemento_v740 &&
             !i.iniciado_em && !i.iniciado_coletor_em && !i.concluido_em && i.quantidade_separada==null)){
          a.append(bot('Cancelar complemento sem execução',()=>cancelar(d.id,'cancelar_aberta')));
        }
        if(podeOperar('cancelar_designacao') && d.situacao==='RASCUNHO' && !final && !d.finalizado_em && completa && semExecucaoPendente){
          const foraSeparacao=d.snapshot_versao!==1 && itens.every(i=>['EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE'].includes(i.status_origem));
          if(d.snapshot_versao===1 && itens.every(i=>i.pedido_retirado===true))
            a.append(bot('Encerrar pedidos retirados',()=>cancelar(d.id,'encerrar_retirados')));
          else if(!aberta && !registros && !concluidos && !foraSeparacao)
            a.append(bot('Cancelar designação',()=>cancelar(d.id)));
          else if(foraSeparacao && (aberta||rev||registros))
            a.append(bot('Encerrar designação',()=>cancelar(d.id,'encerrar_fora_separacao')));
          else if(registros)
            a.append(bot('Encerrar designação',()=>cancelar(d.id,'encerrar_parcial')));
          else if(aberta)
            a.append(bot('Cancelar designação',()=>cancelar(d.id,'cancelar_aberta')));
          else if(!concluidos)
            a.append(bot('Cancelar designação',()=>cancelar(d.id)));
        }
        if(d.snapshot_versao===1 && podeOperar('cancelar_designacao') && completa && !d.finalizado_em && !final){
          const pedidos=new Map();
          for(const i of itens)if(i.pedido_cancelado===true&&i.pedido_retirado!==true&&i.pedido_pk)pedidos.set(i.pedido_pk,i);
          for(const i of pedidos.values())a.append(bot('Retirar pedido #'+i.pedido_id,()=>retirarPedidoDesignacao(d.id,i)));
        }
        card.append(a);
      }
      // Após cancelamento sem execução, a reserva consumida permanece vinculada.
      // Somente a conferência explícita permite reutilizar o saldo.
      if(d.snapshot_versao===1 && d.situacao==='CANCELADA' && podeOperar('complementar_designacao')){
        for(const i of itens.filter(x=>x.complemento_de && x.reserva_complemento_v740)){
          card.append(bot('Conferir cancelamento do complemento · SKU '+(i.sku||'—'),()=>conferirComplementoIndependente(i)));
        }
      }
      if (d.motivo_encerramento_admin) {
        card.append(el('p', 'Encerramento administrativo em ' + dt(d.finalizado_em) + ' · ' + d.motivo_encerramento_admin, 'nota'));
        if (linhasConferencia(itens).length) card.append(bot('Imprimir conferência', () => imprimirDesignacao(d.id)));
      }
      if (Number(d.retiradas) > 0)
        card.append(
          el('p', d.retiradas + (d.snapshot_versao===1?' item(ns) de pedidos retirados · histórico preservado.':' item(ns) com conferência de retirada registrada.'), 'nota')
        );
      histRows.append(card);
    }
    navegarLista(histRows,pg,ds.length,10,p=>{paginaDesignacoes=p;renderDesignacoes();});
  }
  function alvoDesignacao() {
    return visiveis().filter(
      (i) => selecionados.has(i.item_id) && i.situacao_separacao === 'PENDENTE'
    );
  }
  function contextoDesignacao(alvo) {
    return prepararDesignacaoProducao(alvo, modoDesignacao.value);
  }
  function lojaParaColaboradores(alvo) {
    if (alvo.length) {
      const lojas = new Set(alvo.map((i) => i.loja_id));
      return lojas.size === 1 ? [...lojas][0] : '';
    }
    if (fs.loja.value) return fs.loja.value;
    const lojas = new Set(
      visiveis()
        .filter((i) => i.situacao_separacao === 'PENDENTE')
        .map((i) => i.loja_id)
    );
    return lojas.size === 1 ? [...lojas][0] : '';
  }
  function atualizarColaboradores(alvo) {
    const loja = lojaParaColaboradores(alvo),
      ctx = contextoDesignacao(alvo);
    const pessoas =
      loja && dados
        ? dados.colaboradores.filter((c) => Array.isArray(c.lojas) && c.lojas.includes(loja))
        : [];
    const texto = !loja
      ? 'Selecione uma loja ou itens da mesma loja'
      : pessoas.length
        ? 'Selecione um colaborador'
        : 'Nenhum colaborador autorizado';
    const opcoes = pessoas.map((c) => [c.id, c.nome]);
    const assinatura = JSON.stringify([texto, opcoes]);
    if (sep.dataset.opcoes !== assinatura) {
      options(sep, opcoes, texto);
      sep.dataset.opcoes = assinatura;
    }
    sep.disabled = ocupado || !pessoas.length;
    const rotulo = dados?.itens.find((i) => i.loja_id === loja)?.loja || loja;
    contextoSep.textContent =
      alvo.length && !ctx
        ? (modoDesignacao.value === 'pedido'
          ? 'Selecione até 1.000 itens pendentes da mesma loja, com rota e departamento válidos.'
          : diagnosticarDesignacao(alvo) || 'Seleção incompatível. Confira a loja, rota/retirada e departamento.')
        : !loja
          ? 'Selecione uma loja ou marque itens da mesma loja para carregar os colaboradores.'
          : !pessoas.length
            ? 'Nenhum separador habilitado para ' +
              rotulo +
              '. A gestão pode habilitar colaboradores na aba Designações.'
            : ctx
              ? ctx.rotulo +
                (modoDesignacao.value === 'pedido'
                  ? ' · ' + ctx.pedidos + ' pedido(s) · ' + ctx.rotas + ' rota(s) · uma designação'
                  : ' · ' + ctx.rota + ' · ' + ctx.departamento + ' — ' + ctx.grupo.nome) +
                ' · ' + pessoas.length + ' colaborador(es) disponível(is).'
              : rotulo + ' · ' + pessoas.length + ' colaborador(es) disponível(is).';
    contextoSep.setAttribute('role', 'status');
    contextoSep.setAttribute('aria-live', 'polite');
    contextoSep.classList.toggle('erro', !!alvo.length && !ctx);
    return { ctx, pessoas };
  }
  function estadoBotoes() {
    imprimir.disabled = ocupado || !mapaAtual;
    imprimirRelatorio.disabled = ocupado || abaAtual!=='relatorio' || !dados || !linhasConferencia().length;
    if(abaAtual!=='departamentos')return;
    notaModo.textContent = modoDesignacao.value === 'pedido'
      ? 'Selecione os pedidos no filtro Pedidos e marque os pendentes visíveis. Pode reunir rotas, departamentos e grupos diferentes da mesma loja. O portal gera uma única designação para o separador. Confira se outros filtros não ocultam itens do pedido.'
      : 'Cada designação reúne itens de uma única loja, rota/retirada, departamento e grupo de separação. Pode incluir vários pedidos.';
    const alvo = alvoDesignacao(),
      { ctx, pessoas } = atualizarColaboradores(alvo);
    selecao.textContent =
      alvo.length +
      ' item(ns) selecionado(s) em ' +
      new Set(alvo.map((i) => i.loja_id + ':' + i.pedido_id)).size +
      ' pedido(s).';
    salvar.disabled =
      !podeOperar('designar') ||
      ocupado ||
      !ctx ||
      !pessoas.some((c) => c.id === sep.value) ||
      !alvo.length ||
      alvo.length > 1000;
    marc.disabled = ocupado || !visiveis().some((i) => i.situacao_separacao === 'PENDENTE');
    desmarc.disabled = ocupado || !selecionados.size;
  }
  function travar(v) {
    ocupado = v;
    for (const f of [...Object.values(fs), sep, modoDesignacao, tipo, varianteMapa, habilitacoesBusca])
      f.disabled = v;
    for (const b of dlg.querySelectorAll('button,input[type=checkbox]'))
      b.disabled = v || b.dataset.indisponivel === 'true';
    estadoBotoes();
    atualizarResumoPedidos();
  }
  let chaveRetirada = null;
  async function conferirRetirada(i) {
    if (
      !podeOperar('conferir_retirada') ||
      ocupado ||
      !dados ||
      !atual() ||
      i.situacao_separacao !== 'REVISAR' ||
      !i.acao_retirada
    )
      return;
    const un = i.unidade_designada,
      prev = Number(i.quantidade_retirar),
      saldo = Number(i.saldo_separado_acumulado),
      alvo = Number(i.alvo_retirada);
    let q = String(prev);
    if (un === 'KG' && alvo > 0 && prev > 0) {
      const v = window.prompt(
        'Informe o peso líquido REAL retirado em KG. Sugestão: ' +
          qtd(prev, un) +
          '. Saldo físico registrado: ' +
          qtd(saldo, un),
        String(prev).replace('.', ',')
      );
      if (v === null) return;
      q = v.trim().replace(',', '.');
    }
    if (!/^\d{1,11}(\.\d{1,3})?$/.test(q) || Number(q) > saldo) {
      mensagem('Confira a quantidade retirada.', true);
      return;
    }
    const substituicao = i.item_cortado === true && Number(i.qtd_origem) === 0 && !!i.sugestao_sku;
    const motivo = window.prompt(
      'Informe a justificativa da conferência (até 300 caracteres).',
      i.status_origem === 'CANCELADO'
        ? 'Cancelamento do pedido'
        : i.item_cortado
          ? (substituicao ? 'Corte confirmado e substituição conferida fisicamente' : 'Corte na origem')
          : 'Redução da quantidade'
    );
    if (motivo === null) return;
    if (!motivo.trim() || motivo.trim().length > 300) {
      mensagem('Justificativa obrigatória, até 300 caracteres.', true);
      return;
    }
    const acao =
      i.acao_retirada === 'LIBERAR'
        ? 'Confirme que este item não foi separado nem enviado ao coletor. Liberar somente esta linha?'
        : 'Confirme que conferiu o produto físico na compra e ' +
          (Number(q) > 0
            ? 'retirou ' + qtd(Number(q), un)
            : 'não é necessário retirar quantidade') +
          '. Saldo após conferência: ' +
          qtd(saldo - Number(q), un) +
          '.';
    const detalheSub = substituicao
      ? '\nSubstituição sugerida: ' + (i.sugestao_descricao || i.sugestao_sku) +
        ' (SKU ' + i.sugestao_sku + '). Confirme somente se verificou o substituto na compra e no pedido atualizado. Esta ação não registra uma nova separação.'
      : '';
    if (!window.confirm('Pedido ' + i.pedido_id + ' — ' + i.descricao + '\n' + acao + detalheSub)) return;
    const d = {
        designacao_id: i.designacao_id,
        item_id: i.item_id,
        revisao: dados.revisao,
        conferencia: i.revisao_conferencia,
        quantidade: q,
        motivo: motivo.trim(),
      },
      k = JSON.stringify(d);
    if (chaveRetirada?.k !== k) chaveRetirada = { k, id: crypto.randomUUID() };
    const g = ++geracao;
    travar(true);
    let ok = false;
    try {
      const r = await request('conferir_retirada', { ...d, chave: chaveRetirada.id }, g);
      if (!r) return;
      if (r.modo !== 'RETIRADA' || r.id !== i.designacao_id)
        throw Error('Conferência não confirmada');
      ok = true;
      chaveRetirada = null;
    } catch (e) {
      if (vivo(g))
        mensagem(
          'Conferência não confirmada. Atualize a lista antes de repetir; não retire novamente.',
          true
        );
    } finally {
      if (vivo(g)) {
        travar(false);
        if (ok && (await carregar())) mensagem('Conferência registrada. Histórico preservado.');
      }
    }
  }
  function acaoAlteracao(i) {
    if(i.snapshot_versao===1){
      if(i.pedido_retirado===true)return 'Pedido retirado · histórico preservado';
      if(i.pedido_cancelado===true)return 'Pedido cancelado · retirada pela gestão';
      return i.alertas_origem?.length?'Pedido atualizado · designação mantida':'—';
    }
    if(i.finalizado_em) return 'Sem ação na designação finalizada';
    if (podeOperar('conferir_retirada') && i.situacao_separacao === 'REVISAR' && i.acao_retirada) {
      const b = bot(
        i.acao_retirada === 'LIBERAR'
          ? 'Liberar item'
          : Number(i.quantidade_retirar) > 0
            ? 'Conferir retirada: ' + qtd(i.quantidade_retirar, i.unidade_designada)
            : i.item_cortado && i.sugestao_sku
              ? 'Conferir corte e substituição'
              : 'Confirmar conferência',
        () => conferirRetirada(i)
      );
      b.disabled = ocupado;
      return b;
    }
    if (
      podeOperar('complementar_designacao') &&
      i.situacao_separacao === 'REVISAR' &&
      Number(i.quantidade_complementar) > 0
    ) {
      const b = bot('Designar saldo: ' + qtd(i.quantidade_complementar, i.unidade), () =>
        complementar(i)
      );
      b.disabled = ocupado;
      return b;
    }
    if (i.situacao_separacao === 'REVISAR')
      return i.finalizado_em
        ? 'Conferência necessária'
        : i.quantidade_separada != null
          ? 'Registro físico recebido · aguarda encerramento'
          : 'Aguarda registro físico do coletor';
    return i.historico_retiradas?.length
      ? 'Retirada conferida'
      : i.complemento_de
        ? 'Complemento #' + i.designacao_id
        : '—';
  }
  let chaveComplemento = null;
  async function complementar(i) {
    if (
      !podeOperar('complementar_designacao') ||
      ocupado ||
      !dados ||
      !atual() ||
      i.situacao_separacao !== 'REVISAR' ||
      !(Number(i.quantidade_complementar) > 0)
    )
      return;
    if (
      !window.confirm(
        'Pedido ' +
          i.pedido_id +
          ' — ' +
          i.descricao +
          '\nJá separado: ' +
          qtd(i.saldo_separado_acumulado, i.unidade) +
          '\nComplemento: ' +
          qtd(i.quantidade_complementar, i.unidade) +
          '\nDesignar somente esse saldo para ' +
          i.separador +
          '? Confirme antes se os produtos já separados ainda estão na compra.'
      )
    )
      return;
    const d = {
        designacao_id: i.designacao_id,
        item_id: i.item_id,
        revisao: dados.revisao,
        conferencia: i.revisao_conferencia,
      },
      k = JSON.stringify(d);
    if (chaveComplemento?.k !== k) chaveComplemento = { k, id: crypto.randomUUID() };
    const g = ++geracao;
    travar(true);
    let id = null;
    try {
      const r = await request('complementar_designacao', { ...d, chave: chaveComplemento.id }, g);
      if (!r) return;
      if (r.modo !== 'COMPLEMENTO' || typeof r.id !== 'string')
        throw Error('Complemento não confirmado');
      id = r.id;
      chaveComplemento = null;
    } catch (e) {
      if (vivo(g))
        mensagem(
          'Complemento não confirmado. Atualize a consulta; não duplique a designação.',
          true
        );
    } finally {
      if (vivo(g)) {
        travar(false);
        if (id && (await carregar()))
          mensagem('Complemento #' + id + ' designado. Histórico preservado.');
      }
    }
  }
  const chavesComplementoIndependente=new Map();
  async function complementarIndependente(i){
    if(!podeOperar('complementar_designacao')||ocupado||!atual()||i.snapshot_versao!==1||i.complemento_de)return;
    const g=++geracao;
    const alvo={designacao_id:String(i.designacao_id),item_id:String(i.item_id)};
    travar(true);
    try{
      const previa=await request('previa_complemento_v740_v2',alvo,g);
      if(!previa)return;
      if(previa.modo!=='PREVIA_COMPLEMENTO'||previa.disponivel!==true){
        mensagem('Saldo não liberado: '+(previa.motivo||'conferência específica necessária')+'. Nenhum envio criado.',true);
        return;
      }
      const quantidade=Number(previa.quantidade_complementar);
      if(!Number.isFinite(quantidade)||quantidade<=0||!/^[a-f0-9]{32}$/.test(previa.conferencia||''))throw Error('Prévia inválida');
      if(!window.confirm('Pedido #'+(previa.pedido_id||i.pedido_id)+' · SKU '+(i.sku||'—')+
        '\\nSeparado e conferido: '+qtd(previa.quantidade_registrada,previa.unidade)+
        '\\nSaldo para novo envio: '+qtd(quantidade,previa.unidade)+
        '\\nConfirma a quantidade física, o encerramento dos complementos anteriores e a sincronização dos equipamentos? A designação original será preservada.'))return;
      const idChave=JSON.stringify([alvo.designacao_id,alvo.item_id,previa.conferencia]);
      if(!chavesComplementoIndependente.has(idChave))chavesComplementoIndependente.set(idChave,crypto.randomUUID());
      const resp=await request('criar_complemento_v740_v2',{
        ...alvo,conferencia:previa.conferencia,chave:chavesComplementoIndependente.get(idChave),confirmacao:true
      },g);
      if(!resp||resp.modo!=='COMPLEMENTO'||!/^[1-9][0-9]*$/.test(String(resp.id||'')))throw Error('Envio não confirmado');
      chavesComplementoIndependente.delete(idChave);
      mensagem('Complemento #'+resp.id+' criado. A designação anterior foi preservada.');
    }catch(e){
      if(vivo(g))mensagem((e.message||'Não foi possível criar o complemento')+'. Consulte o histórico antes de repetir.',true);
    }finally{
      if(vivo(g)){travar(false);await carregar();}
    }
  }
  async function conferirComplementoIndependente(i){
    if(!podeOperar('complementar_designacao')||ocupado||!atual()||!i.reserva_complemento_v740)return;
    if(!window.confirm('Conferir encerramento do complemento #'+i.designacao_id+'? Confirme a execução física e a sincronização dos equipamentos. Complementos parciais ou divergentes não podem liberar saldo.'))return;
    const motivo=window.prompt('Justificativa da conferência física (até 300 caracteres):','Conferência física e sincronização confirmadas')?.trim();
    if(!motivo||motivo.length>300)return;
    const g=++geracao;travar(true);
    try{
      const r=await request('conferir_complemento_v740_v2',{chave:i.reserva_complemento_v740,motivo,confirmacao:true},g);
      if(!r||r.modo!=='CONFERENCIA_COMPLEMENTO'||r.situacao!=='CONFERIDO')throw Error('Conferência não confirmada');
      mensagem('Complemento #'+i.designacao_id+' conferido. Histórico preservado.');
    }catch(e){if(vivo(g))mensagem((e.message||'Conferência não confirmada')+'. Atualize antes de repetir.',true);}
    finally{if(vivo(g)){travar(false);await carregar();}}
  }
  function renderAlteracoes() {
    const rows = visiveis(true)
      .filter((i) => !i.origem_superada)
      .filter(
        (i) =>
          i.situacao_separacao === 'REVISAR' ||
          i.historico_retiradas?.length ||
          i.complemento_de ||
          i.item_incluido === true ||
          i.item_ajustado === true ||
          i.item_cortado === true ||
          (i.qtd_original != null && Number(i.qtd_original) !== Number(i.qtd_origem))
      );
    const tipo = (i) =>
      incluidoNaConferencia(i) ? 'Incluído na conferência · separado' :
      i.finalizado_em ? 'Alteração na origem · designação preservada' :
      ajusteConferidoNaOrigem(i) ? 'Ajuste confirmado na origem · separado' :
      i.situacao_separacao !== 'REVISAR' && i.historico_retiradas?.length
        ? 'Conferência registrada'
        : i.situacao_separacao !== 'REVISAR' && i.complemento_de
          ? 'Complemento da designação #' + i.complemento_de
          : i.situacao_separacao === 'REVISAR'
            ? i.status_origem === 'CANCELADO'
              ? 'Pedido cancelado · revisar'
              : i.item_cortado
                ? 'Corte na origem · revisar'
                : Number(i.qtd_origem) !== Number(i.quantidade_designada)
                  ? 'Quantidade alterada · revisar'
                  : 'Origem alterada · revisar'
            : i.item_cortado
              ? 'Cortado na origem'
              : i.item_incluido
                ? 'Incluído na origem'
                : 'Ajustado na origem';
    alteracoesTitulo.textContent = 'Alterações de pedidos (' + rows.length + ')';
    if(!alteracoes.open){alteracoesCorpo.replaceChildren();return;}
    const pg=paginaItensProducao(rows,paginaAlteracoes,10);paginaAlteracoes=pg.atual;
    alteracoesCorpo.replaceChildren(
      rows.length
        ? table(
            [
              'Pedido',
              'SKU',
              'Produto',
              'Status do pedido',
              'Alteração',
              'Qtd. original',
              'Qtd. atual',
              'Qtd. designada',
              'Saldo físico registrado',
              'Retirada registrada',
              'Ação',
            ],
            pg.itens.map((i) => [
              i.pedido_id,
              i.sku,
              i.descricao,
              i.status_origem,
              tipo(i),
              i.qtd_original == null ? '—' : qtd(i.qtd_original, i.unidade),
              qtd(i.qtd_origem, i.unidade),
              qtdDesignada(i),
              incluidoNaConferencia(i) ? qtd(i.qtd_origem,i.unidade)+' · origem' :
              i.quantidade_separada == null && !i.saldo_anterior
                ? '—'
                : qtd(
                    i.saldo_separado_acumulado ?? i.quantidade_separada,
                    i.unidade_designada || i.unidade
                  ),
              i.historico_retiradas?.length ? qtd(i.retirado_acumulado, i.unidade_designada) : '—',
              acaoAlteracao(i),
            ])
          )
        : el('p', 'Nenhuma alteração nos filtros atuais.', 'nota')
    );
    navegarLista(alteracoesCorpo,pg,rows.length,10,p=>{paginaAlteracoes=p;renderAlteracoes();});
  }
  function renderHabilitacoes() {
    habilitacoesCorpo.replaceChildren();
    if (!Array.isArray(dados?.habilitacoes)) {
      habilitacoesTitulo.textContent = 'Habilitação de separadores';
      habilitacoesCorpo.append(el('p', 'Consulte os dados para carregar as habilitações.', 'nota'));
      return;
    }
    const total = dados.habilitacoes,
      termo = habilitacoesBusca.value.trim().toLocaleLowerCase('pt-BR');
    habilitacoesTitulo.textContent =
      'Habilitação de separadores (' + total.filter((a) => a.ativo === true).length + ' ativos)';
    if(!habilitacoes.open)return;
    const rows = total.filter((a) =>
      [a.nome, ...(Array.isArray(a.lojas) ? a.lojas : [])].some((x) =>
        String(x ?? '')
          .toLocaleLowerCase('pt-BR')
          .includes(termo)
      )
    );
    if (!rows.length) {
      habilitacoesCorpo.append(
        el('p', 'Nenhum colaborador com conta ativa e loja definida encontrado.', 'nota')
      );
      return;
    }
    const pg=paginaItensProducao(rows,paginaHabilitacoes,10);paginaHabilitacoes=pg.atual;
    habilitacoesCorpo.append(
      table(
        ['Colaborador', 'Lojas autorizadas', 'Situação no coletor', 'Ação'],
        pg.itens.map((a) => {
          const situacao = a.ativo
            ? 'Habilitado'
            : a.habilitado
              ? 'Habilitado, mas cadastro indisponível'
              : 'Não habilitado';
          const b = bot(a.habilitado ? 'Desabilitar' : 'Habilitar', () => alterarHabilitacao(a));
          b.dataset.indisponivel = String(!a.habilitado && !a.elegivel);
          b.disabled = ocupado || b.dataset.indisponivel === 'true';
          return [a.nome, (a.lojas || []).join(' · ') || '—', situacao, b];
        })
      )
    );
    navegarLista(habilitacoesCorpo,pg,rows.length,10,p=>{paginaHabilitacoes=p;renderHabilitacoes();});
  }
  async function alterarHabilitacao(a) {
    if (ocupado || !atual() || !dados || !a?.id || (!a.habilitado && !a.elegivel)) return;
    const habilitado = !a.habilitado;
    if (
      !window.confirm(
        (habilitado ? 'Habilitar ' : 'Desabilitar ') +
          a.nome +
          ' para o coletor? ' +
          (habilitado
            ? 'Isso não altera as permissões do portal.'
            : 'O acesso online será interrompido. Registros já salvos no coletor não serão apagados.')
      )
    )
      return;
    const g = ++geracao;
    travar(true);
    let ok = false;
    try {
      const r = await request('habilitar_separador', { auth_id: a.id, habilitado }, g);
      if (!r) return;
      if (r.modo !== 'HABILITACAO' || r.auth_id !== a.id || r.habilitado !== habilitado)
        throw Error('Habilitação não confirmada.');
      ok = true;
    } catch (e) {
      if (vivo(g)) mensagem('Alteração não confirmada. Atualize os dados antes de repetir.', true);
    } finally {
      if (vivo(g)) {
        travar(false);
        if (ok && (await carregar()))
          mensagem(habilitado ? 'Separador habilitado.' : 'Acesso ao coletor desabilitado.');
      }
    }
  }
  function render() {
    if (!dados || encerrado) return;
    const iniciou=performance.now();
    if(!habilitacoes.hidden)renderHabilitacoes();
    if(!alteracoes.hidden)renderAlteracoes();
    renderDiagnostico();
    if(!indicadores.hidden){
    const rows = visiveis();
    const assinatura = rows.map(i=>i.item_id+':'+(i.designacao_id||'')).join('|');
    if (assinatura !== assinaturaItens) { assinaturaItens=assinatura; paginaItens=0; }
    const pg = paginaItensProducao(rows,paginaItens);
    paginaItens=pg.atual;
    indicadores.replaceChildren();
    for (const [t, n] of [
      ['Pedidos', new Set(rows.map((i) => i.loja_id + ':' + i.pedido_id)).size],
      ['Linhas de produtos', rows.length],
      ['Pendentes', rows.filter((i) => i.situacao_separacao === 'PENDENTE').length],
      ['Designados', rows.filter((i) => i.situacao_separacao === 'DESIGNADO').length],
    ]) {
      const b = el('div', undefined, 'painel');
      b.append(el('span', t), el('strong', String(n)));
      indicadores.append(b);
    }

    if(abaAtual==='departamentos'){
    const linhas = pg.itens.map((i) => {
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = selecionados.has(i.item_id);
      cb.dataset.indisponivel = String(i.situacao_separacao !== 'PENDENTE');
      cb.disabled = ocupado || cb.dataset.indisponivel === 'true';
      cb.setAttribute('aria-label', 'Selecionar SKU ' + i.sku + ' do pedido ' + i.pedido_id);
      cb.addEventListener('change', () => {
        if (cb.checked) selecionados.add(i.item_id);
        else selecionados.delete(i.item_id);
        pendente = null;
        estadoBotoes();
      });
      return [
        ...(podeOperar('designar') ? [cb] : []),
        i.pedido_id,
        i.status_origem,
        i.loja,
        i.rota || '—',
        i.departamento || 'Sem classificação',
        grupoSeparacao(i).nome,
        i.sku,
        i.descricao,
        i.complemento_de ? qtdDesignada(i) + ' (complemento)' : qtd(i.qtd_origem, i.unidade),
        incluidoNaConferencia(i) ? 'Separado · conferência' : situacao(i.situacao_separacao),
        i.separador || '—',
      ];
    });
    lista.replaceChildren(
      el('h3', 'Itens dos pedidos'),
      linhas.length
        ? table(
            [
              ...(podeOperar('designar') ? [''] : []),
              'Pedido',
              'Status do pedido',
              'Loja',
              'Rota',
              'Departamento',
              'Grupo de separação',
              'SKU',
              'Descrição',
              'Quantidade',
              'Situação',
              'Separador',
            ],
            linhas
          )
        : el('p', 'Nenhum item encontrado.')
    );
    if (abaAtual==='departamentos' && rows.length>0) {
      const ant=bot('Anterior',()=>{if (!ocupado&&paginaItens>0){paginaItens--;render();}});
      const prox=bot('Próxima',()=>{if (!ocupado&&paginaItens+1<pg.paginas){paginaItens++;render();}});
      ant.dataset.indisponivel=String(pg.atual===0);
      prox.dataset.indisponivel=String(pg.atual+1>=pg.paginas);
      ant.disabled=ocupado||pg.atual===0;
      prox.disabled=ocupado||pg.atual+1>=pg.paginas;
      const navPagina=el('div',undefined,'campos2');
      navPagina.append(ant,prox);
      lista.append(el('p','Exibindo '+(pg.atual*100+1)+'–'+(pg.atual*100+pg.itens.length)+' de '+rows.length+' linhas · Página '+(pg.atual+1)+' de '+pg.paginas,'nota'),navPagina);
    }
    }
    }
    if(!hist.hidden)renderDesignacoes();
    estadoBotoes();
    if (abaAtual === 'relatorio') renderRelatorio();
    ultimaRenderizacao=Math.round(performance.now()-iniciou);
    maxRenderizacao=Math.max(maxRenderizacao,ultimaRenderizacao);
    totalRenderizacoes++;
    metricasInterface.textContent='Montagem da interface (JS/DOM): '+ultimaRenderizacao+' ms · maior '+maxRenderizacao+' ms · '+totalRenderizacoes+' atualizações · '+dados.itens.length+' linhas carregadas. Não inclui pintura da tela.';
  }
  async function request(op, d, g) {
    const permissao=op.endsWith('_complemento_v740_v2')?'complementar_designacao':op;
    if (op !== 'departamentos' && !podeOperar(permissao))
      throw Error('Operação não autorizada para esta área.');
    const c = new AbortController();
    controller = c;
    const timer = setTimeout(() => c.abort(), op === 'departamentos' ? 90000 : 30000);
    try {
      const r = await validarServidor({ op, dados: d }, c.signal);
      if (!vivo(g)) return null;
      if (r?.ok !== true || r.homologacao !== true) throw Error('Resposta não confirmada.');
      return r;
    } finally {
      clearTimeout(timer);
      if (controller === c) controller = null;
    }
  }
  async function carregar() {
    if (ocupado || encerrado || !atual()) return;
    const g = ++geracao;
    travar(true);
    mensagem('Consultando itens…');
    atualizarPeriodo();
    limparMapa();
    try {
      const iniciou = performance.now();
      const r = await request('departamentos', !somenteLeitura&&abaAtual==='designacoes'?{gestao_independente:true}:{}, g);
      if (!r) return;
      const duracao = Math.max(0,Math.round(performance.now()-iniciou));
      if (
        r.modo !== 'DEPARTAMENTOS' ||
        !Array.isArray(r.itens) ||
        !Array.isArray(r.colaboradores) ||
        !Array.isArray(r.designacoes) ||
        typeof r.revisao !== 'string'
      )
        throw Error('Lista inválida.');
      if (r.itens.some(i=>!i.grupo_separacao)) throw Error('Classificação de grupos indisponível. Atualize o portal.');
      for (const i of r.itens) grupoSeparacao(i);
      if (!Array.isArray(r.status_elegiveis) || !r.status_elegiveis.length || r.status_elegiveis.some(s=>!statusConfiguraveis.slice(0,6).some(([k])=>k===s))) throw Error('Configuração de elegibilidade indisponível.');
      dados = r;
      ultimaConsulta = {em:Date.now(),ms:duracao};
      paginaItens=0;
      assinaturaItens='';
      selecionados.clear();
      pendente = null;
      const unique = (k, label) =>
        [
          ...new Map(
            r.itens.filter((i) => i[k]).map((i) => [i[k], label ? i[label] : i[k]])
          ).entries(),
        ].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR', { numeric: true }));
      options(fs.loja, unique('loja_id', 'loja'));
      options(fs.rota, unique('rota'));
      options(fs.depto, unique('departamento'));
      options(
        fs.separador,
        somenteLeitura
          ? [
              ...new Map(
                r.itens
                  .filter((i) => i.separador_id && i.separador)
                  .map((i) => [i.separador_id, i.separador])
              ).entries(),
            ]
          : r.colaboradores.map((x) => [x.id, x.nome])
      );
      if (navegacaoInicial) {
        for (const k of ['loja','rota','depto','statusPedido','situacao'])
          if ([...fs[k].options].some(o=>o.value===navegacaoInicial[k])) fs[k].value=navegacaoInicial[k];
        if (['ontem','hoje','amanha','todos'].includes(navegacaoInicial.periodo)) {
          periodoSelecionado=navegacaoInicial.periodo;
          atualizarPeriodo();
        }
        navegacaoInicial=null;
      }
      renderPedidos();
      mensagem('Consulta concluída.');
      return true;
    } catch (e) {
      if (vivo(g)) {
        falhasConsulta++;
        dados = null;
        diagnostico.hidden = true;
        diagnosticoCorpo.replaceChildren();
        selecionados.clear();
        renderHabilitacoes();
        alteracoesCorpo.replaceChildren();
        alteracoesTitulo.textContent = 'Alterações de pedidos';
        lista.replaceChildren();
        indicadores.replaceChildren();
        histRows.replaceChildren();
        relatorioConteudo.replaceChildren();
        renderPedidos();
        mensagem('Não foi possível consultar os itens. Confira a conexão e clique em Atualizar dados. Nenhuma alteração foi solicitada por esta consulta.', true);
      }
    } finally {
      if (vivo(g)) {
        travar(false);
        render();
      }
    }
  }
  async function designar() {
    if (!podeOperar('designar') || ocupado || !dados || !atual() || salvar.disabled) return;
    const alvo = alvoDesignacao(), ctx = contextoDesignacao(alvo);
    if (!ctx || !alvo.length || alvo.length > 1000 ||
        !dados.colaboradores.some(c => c.id === sep.value && Array.isArray(c.lojas) && c.lojas.includes(ctx.loja))) return;
    const p = {
      revisao:dados.revisao, separador:sep.value, loja:ctx.loja,
      rota:ctx.rota, departamento:ctx.departamento, modo_separacao:ctx.modo,
      ...(ctx.grupo ? {grupo:ctx.grupo.chave,revisao_grupo:ctx.grupo.revisao} : {}),
      itens:ctx.itens
    };
    const chave = JSON.stringify(p);
    if (!pendente || pendente.chave !== chave) pendente = { chave, id:crypto.randomUUID() };
    if (!window.confirm('Salvar ' + alvo.length + ' item(ns) em uma única designação?')) return;
    const g = ++geracao;
    travar(true);
    mensagem('Salvando designação…');
    let sucesso = false;
    try {
      const r = await request('designar', { ...p, chave:pendente.id }, g);
      if (!r) return;
      if (r.modo !== 'DESIGNACAO' || r.itens !== p.itens.length) throw Error('Resultado inválido.');
      sucesso = true;
    } catch (e) {
      // A operação é atômica no servidor. A consulta confirma o resultado antes de nova tentativa.
    } finally {
      if (vivo(g)) {
        travar(false);
        selecionados.clear();
        pendente = null;
        const carregou = await carregar();
        if (!encerrado && atual()) {
          mensagem(sucesso
            ? 'Designação salva com sucesso: ' + p.itens.length + ' item(ns).' + (carregou ? '' : ' Atualize a lista.')
            : 'Designação não confirmada. ' + (carregou ? 'Confira os itens que continuam pendentes antes de repetir.' : 'Atualize a lista antes de repetir.'), !sucesso || !carregou);
        }
      }
    }
  }
  async function retirarPedidoDesignacao(id,i){
    if(!podeOperar('cancelar_designacao')||ocupado||!atual()||i.pedido_retirado===true||i.pedido_cancelado!==true)return;
    if(!window.confirm('Retirar somente o pedido #'+i.pedido_id+' da designação #'+id+'? Confirme com o separador a interrupção do preparo, a conferência física e a sincronização de todos os equipamentos. Os demais pedidos e baixas serão preservados.'))return;
    const motivo=window.prompt('Justificativa da retirada (até 300 caracteres):','Pedido cancelado')?.trim();
    if(!motivo||motivo.length>300)return;
    const g=++geracao;travar(true);let sucesso=false;
    try{
      const r=await request('cancelar_designacao',{id:String(id),interrupcao:'retirar_pedido',pedido_pk:String(i.pedido_pk),motivo,confirmacao:true},g);
      if(r?.modo!=='CANCELAMENTO'||String(r.id)!==String(id)||r.situacao!=='PEDIDO_RETIRADO'||String(r.pedido_id)!==String(i.pedido_id))throw Error('Retirada não confirmada.');
      sucesso=true;
    }catch(e){if(vivo(g))mensagem(e.message||'Retirada não confirmada.',true);}
    finally{if(vivo(g)){travar(false);if(sucesso&&(await carregar()))mensagem('Pedido retirado. Demais pedidos e baixas preservados.');}}
  }
  async function cancelar(id, administrativo = false) {
    if (!podeOperar('cancelar_designacao') || ocupado || !atual()) return;
    let motivo;
    const interrupcao=typeof administrativo==='string'?administrativo:null;
    if (administrativo) {
      const fora=interrupcao==='encerrar_fora_separacao';
      const limite=fora?240:300;
      const texto=fora ? 'Encerrar esta designação? Confirme no sistema real que todos os pedidos já saíram da separação, que a atividade foi interrompida e que não há separação física sem conferência. Pendências antigas de equipamentos (mais de 30 minutos sem comunicação) não serão apagadas, mas poderão permanecer sem conciliação automática. Os registros existentes serão preservados. Deseja prosseguir?' : interrupcao ? (interrupcao==='cancelar_aberta'?'Cancelar a designação aberta?':interrupcao==='encerrar_retirados'?'Encerrar a designação com todos os pedidos retirados?':'Encerrar a designação parcialmente executada?')+' Confirme com o separador que interrompeu a execução, que não há registros locais pendentes em nenhum equipamento e que não há separação física sem baixa. Os registros concluídos serão preservados e somente itens não executados serão liberados.' : 'Encerrar esta designação? Confirme que os pedidos já saíram da separação e que não existem baixas pendentes de sincronização no coletor. Os registros existentes serão preservados.';
      if (!window.confirm(texto)) return;
      motivo = window.prompt('Justificativa do encerramento administrativo (até '+limite+' caracteres):', '');
      if (motivo === null) return;
      motivo = motivo.trim();
      if (!motivo || motivo.length > limite) { mensagem('Informe uma justificativa válida de até '+limite+' caracteres.', true); return; }
    } else if (!window.confirm('Cancelar esta designação e liberar seus itens?')) return;
    const g = ++geracao;
    travar(true);
    let sucesso = false;
    try {
      const r = await request('cancelar_designacao', interrupcao ? {id,motivo,confirmacao:true,interrupcao} : administrativo ? { id, motivo } : { id }, g);
      if (!r) return;
      if(r.modo==='CANCELAMENTO'&&String(r.id)===String(id)&&r.situacao==='BLOQUEADA')throw Error(({SINCRONIZACAO:'Há registros do coletor aguardando sincronização. Sincronize antes de interromper a designação.',SINCRONIZACAO_RECENTE:'Existe uma pendência de sincronização comunicada nos últimos 30 minutos. Sincronize antes de encerrar.',CONFIRMACAO:'Confirme a conferência dos pedidos e informe uma justificativa válida.',PEDIDOS_OU_EXECUCAO:'Há pedidos ainda elegíveis, complementos ou itens em execução sem baixa. Confira antes de encerrar.',SUGESTOES:'Resolva as sugestões pendentes antes de interromper a designação.'}[r.motivo_bloqueio]||'Encerramento bloqueado pelo servidor.'));
      if (r.modo !== 'CANCELAMENTO' || r.id !== id || r.situacao !== 'CANCELADA')
        throw Error('Cancelamento inválido.');
      sucesso = true;
    } catch (e) {
      if (vivo(g)) mensagem((e.message||'Cancelamento não confirmado.')+' Atualize a lista.', true);
    } finally {
      if (vivo(g)) {
        travar(false);
        if (sucesso) {
          const carregou = await carregar();
          if (carregou && !encerrado && atual()) mensagem(administrativo && interrupcao!=='cancelar_aberta' ? 'Designação encerrada. Histórico preservado.' : 'Designação cancelada. Itens liberados.');
        }
      }
    }
  }
  function tabelaMapa(headers, rows, widths, cabecalho, inicios = []) {
    const wrap = table(headers, rows);
    wrap.classList.add('producao-mapa-tabela');
    wrap.style.removeProperty('overflow-x');
    const t = wrap.querySelector('table');
    t.classList.add('producao-mapa-grid');
    const cols = el('colgroup');
    for (const w of widths) {
      const c = el('col');
      c.style.width = w + '%';
      cols.append(c);
    }
    t.prepend(cols);
    const tr = el('tr'),
      th = el('th');
    th.colSpan = headers.length;
    th.className = 'producao-mapa-cabecalho';
    for (const [tag, txt] of cabecalho) th.append(el(tag, txt));
    tr.append(th);
    t.tHead.prepend(tr);
    for (const n of inicios) t.tBodies[0].rows[n]?.classList.add('producao-mapa-inicio-grupo');
    return wrap;
  }
  function gerarMapa() {
    limparMapa();
    if (!dados || !tipo.value) return;
    try {

      const rows = visiveis().filter(elegivelMapaProducao);
      if (!rows.length) throw Error('Nenhum item elegível nos filtros atuais.');
      const m = gerarMapasProducao(
          rows.map((i) => {
            const row = i.complemento_de ? { ...i, qtd_origem: i.quantidade_designada } : { ...i };
            if (!gruposSelecionados.size) delete row.grupo_separacao;
            return row;
          })
        ),
        modelo = tipo.value,
        variante = varianteMapa.value;
      const content = el('div', undefined, 'producao-mapa-documento');
      content.dataset.orientacao = 'paisagem';
      const labels = new Map(rows.map((i) => [i.loja_id, i.loja])),
        grupos = new Map();
      const collator = new Intl.Collator('pt-BR',{numeric:true,sensitivity:'base'});
      const cmp = (a,b)=>collator.compare(String(a??''),String(b??''));
      const nomes = { consolidado: 'COMPLETO', analitico: 'DETALHADO', mapaPorProduto: 'PRODUÇÃO' };
      for (const i of m[modelo]) {
        // Detalhado: prioridade ao pedido, mesmo quando vários departamentos são filtrados.
        const k = JSON.stringify(
          modelo === 'analitico' ? [i.loja_id] : [i.loja_id, i.departamento, chaveGrupoSeparacao(i)]
        );
        if (!grupos.has(k)) grupos.set(k, []);
        grupos.get(k).push(i);
      }
      const { inicio, fim } = periodoPrevisaoProducao(dataPrevisaoHoje(), periodoSelecionado);
      const periodo = inicio === fim ? data(inicio) : data(inicio) + ' até ' + data(fim),
        gerado = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      for (const entries of grupos.values()) {
        const g = entries[0],
          bloco = el('section', undefined, 'producao-mapa-grupo');
        const departamento =
          modelo === 'analitico' ? fs.depto.value || 'Departamentos selecionados' : gruposSelecionados.size ? rotuloGrupoSeparacao(g) : g.departamento;
        const base = [
          ['h3', 'MAPA ' + nomes[modelo] + ' — ' + departamento],
          ['p', (labels.get(g.loja_id) || g.loja_id) + ' · Previsão: ' + periodo],
          [
            'p',
            'Rota: ' +
              (fs.rota.value || 'Todas as selecionadas') +
              ' · Gerado: ' +
              gerado,
          ],
        ];
        if (modelo === 'analitico') {
          const ordenados = [...entries].sort(
            (a, b) =>
              cmp(a.pedido_id, b.pedido_id) ||
              cmp(a.descricao, b.descricao) ||
              cmp(a.sku, b.sku) ||
              cmp(a.departamento, b.departamento) ||
              cmp(a.rota, b.rota)
          );
          const inicios = [];
          for (let n = 0; n < ordenados.length; n++)
            if (n === 0 || ordenados[n].pedido_id !== ordenados[n - 1].pedido_id) inicios.push(n);
          const linhas = ordenados.map((i) => [
            '',
            i.pedido_id,
            i.rota,
            i.sku,
            i.ean,
            i.descricao,
            gruposSelecionados.size ? rotuloGrupoSeparacao(i) : i.departamento,
            qtd(i.quantidade, i.unidade),
            i.observacao,
          ]);
          bloco.append(
            tabelaMapa(
              [
                'Feito?',
                'Pedido',
                'Rota',
                'SKU',
                'EAN',
                'Produto',
                'Departamento',
                'Quantidade',
                'Observação',
              ],
              linhas,
              [5, 12, 8, 6, 10, 23, 13, 10, 13],
              base,
              inicios
            )
          );
        } else {
          const t = m.totais.filter(
              (x) => x.loja_id === g.loja_id && x.departamento === g.departamento && chaveGrupoSeparacao(x)===chaveGrupoSeparacao(g)
            ),
            total = 'Total: ' + t.map((x) => qtd(x.quantidade, x.unidade)).join(' · ');
          if (modelo === 'consolidado') {
            if (variante === 'unidades') {
              const ordenados = [...entries].sort(
                (a, b) => (b.unidades ?? (b.unidades_confirmadas || -1)) - (a.unidades ?? (a.unidades_confirmadas || -1)) || cmp(a.descricao, b.descricao)
              );
              bloco.append(
                tabelaMapa(
                  ['Tem?', 'Descrição', 'EAN', 'SKU', 'Quantidade', 'Unidades', 'Separador'],
                  ordenados.map((i) => [
                    '',
                    i.descricao,
                    i.ean,
                    i.sku,
                    qtd(i.quantidade, i.unidade),
                    textoUnidadesMapa(i),
                    i.separadores.join(', '),
                  ]),
                  [6, 34, 14, 9, 13, 10, 14],
                  [...base, ['p', total], ['p', 'UN + kg: unidades informadas e peso sem contagem. —: unidades não informadas.']]
                )
              );
            } else
              bloco.append(
                tabelaMapa(
                  ['Tem?', 'Sugestão', 'Descrição', 'EAN', 'SKU', 'Quantidade'],
                  entries.map((i) => [
                    '',
                    '',
                    i.descricao,
                    i.ean,
                    i.sku,
                    qtd(i.quantidade, i.unidade),
                  ]),
                  [6, 19, 35, 15, 10, 15],
                  [...base, ['p', total]]
                )
              );
          } else {
            const linhas = [],
              inicios = [];
            for (const i of [...entries].sort(
              (a, b) =>
                cmp(a.descricao, b.descricao) || cmp(a.sku, b.sku) || cmp(a.unidade, b.unidade)
            )) {
              const pedidos = [...i.pedidos].sort(
                (a, b) => cmp(a.pedido_id, b.pedido_id) || cmp(a.rota, b.rota)
              );
              inicios.push(linhas.length);
              for (const [n, p] of pedidos.entries())
                linhas.push([
                  '',
                  i.sku,
                  i.ean,
                  i.descricao,
                  n === 0 ? qtd(i.quantidade, i.unidade) : '',
                  p.pedido_id,
                  p.rota,
                  qtd(p.quantidade, i.unidade),
                  p.unidades ?? '—',
                  p.observacao,
                ]);
            }
            bloco.append(
              tabelaMapa(
                [
                  'Feito?',
                  'SKU',
                  'EAN',
                  'Produto',
                  'Total produto',
                  'Pedido',
                  'Rota',
                  'Qtd. pedido',
                  'Unidades',
                  'Observação',
                ],
                linhas,
                [5, 6, 9, 21, 10, 12, 8, 10, 7, 12],
                [...base, ['p', total]],
                inicios
              )
            );
          }
        }
        content.append(bloco);
      }
      rel.append(content);
      mapaAtual = content;
      imprimir.disabled = false;
      mensagem('Mapa gerado com ' + m.analitico.length + ' linha(s).');
    } catch (e) {
      mensagem(e instanceof Error ? e.message : 'Mapa não gerado.', true);
    }
  }
  function imprimirMapa() {
    if (mapaAtual) imprimirConferenciaNaPagina(mapaAtual, true);
  }
  mostrarAba(abaInicial);
  encerrar.mostrarAba = mostrarAba;
  encerrar.estadoNavegacao = () => dados ? {aba:abaAtual,periodo:periodoSelecionado,
    ...Object.fromEntries(['loja','rota','depto','statusPedido','situacao'].map(k=>[k,fs[k].value]))} : null;
  encerrar.podeNavegar = () => !ocupado;
  carregar();
  return encerrar;
}
