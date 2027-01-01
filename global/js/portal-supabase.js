'use strict';

// Adaptadores temporários: preservam as chamadas existentes durante a modularização.
const politicaAdministrativaPortal = portalCriarPoliticaAdministrativa({
  get token() {
    return token;
  },
  get permissions() {
    return permissions;
  },
  get minMode() {
    return minMode;
  },
  get minDisponivel48() {
    return minDisponivel48;
  },
  get adminKeys54() {
    return adminKeys54;
  },
  get acPriv() {
    return acPriv;
  },
  get acData() {
    return acData;
  },
});

// Sessão por aba: somente token temporário e identificação mínima; nunca senha ou dados de operação.
const BASE = 'https://vhjmucuhtgljqskxuhim.supabase.co';
const $ = (id) => document.getElementById(id);
const gestaoProdutos = portalCriarModuloSobDemanda({
  grupo: 'produtos',
  raiz: () => $('gestaoProdutosDialog'),
  podeAbrir: () => !!token && temAcao('consultar_produtos') && !$('painelProdutos').hidden,
  criar: () => portalCriarGestaoProdutos({
    post: (...args) => post(...args),
    contexto: () => permissions,
    podeAcessar: () => !!token && temAcao('consultar_produtos'),
    ocupado: () => busy,
  }),
});
// Dashboard de desenvolvimento: autorização novamente validada no servidor.
function podeAbrirDashboard() {
  return !!token && !minMode && permissions?.dashboard_catalogo === 'v1' && temAcao('consultar_dashboard');
}
// Reutiliza o importador e o contrato de autorização da Produção, sem uma nova rota de gravação.
function podeImportarDashboard(){
  return podeAbrirDashboard() && producaoAbasPermitidas().includes('importacao');
}
async function montarImportacaoDashboard({host,atual,aoConcluir}){
  const sessao=sessaoDev83,delegado=!acRoot54();
  const vivo=()=>atual()&&podeImportarDashboard()&&sessaoDev83===sessao&&!( $('painelDashboard').hidden );
  const autorizar=async()=>{
    if(!vivo())throw Error('Importação não autorizada.');
    const c=delegado?await portalValidarProducao(BASE,EDGE_PUBLIC_KEY,()=>token,vivo,{op:'contexto_v2',area:'importacao'}):(await post('/rest/v1/rpc/bigmais_exp_producao_contexto_v1',{},true)).data;
    if(!vivo()||c?.modo!=='PREVIA'||c.gravacao_liberada!==false||(delegado&&c.area!=='importacao'))throw Error('Acesso indisponível.');
    if(delegado&&!portalProducaoOperacoesDelegadas({...permissions,acoes:c.acoes},'importacao').includes('confirmar'))throw Error('Importação não autorizada.');
    return c;
  };
  const c=await autorizar();
  const validarServidor=(body,signal)=>{
    if(!vivo()||!['previa','confirmar','historico'].includes(body.op))throw Error('Operação não autorizada.');
    if(delegado&&!portalProducaoOperacoesDelegadas(permissions,'importacao').includes(body.op))throw Error('Operação não autorizada.');
    if (body.op === 'confirmar') invalidarMemoriaProducaoV1();
    return portalValidarProducao(BASE,EDGE_PUBLIC_KEY,()=>token,vivo,delegado?{...body,op:body.op+'_v2'}:body,signal);
  };
  const m=await import('../../producao/previa-ui.mjs?v=v740-importacao-20261230-memoria-20261231');
  if(!vivo())throw Error('Sessão indisponível.');
  return m.abrirPreviaProducao({autorizar,validarServidor,atual:vivo,host,delegado,pilotoReal:c.piloto_real===true,aoConcluir});
}
const gestaoDashboard = portalCriarModuloSobDemanda({
  grupo: 'dashboard',
  raiz: () => $('dashboardConteudo'),
  podeAbrir: () => podeAbrirDashboard() && !$('painelDashboard').hidden,
  criar: () => portalCriarDashboard({
    consultarRupturas: async filtros => (await post('/rest/v1/rpc/bigmais_exp_dashboard_rupturas_v3', filtros, true)).data,
    consultarPrevisao: async filtros => (await post('/rest/v1/rpc/bigmais_exp_dashboard_previsao_diaria_v1', filtros, true)).data,
    podeImportar:podeImportarDashboard,
    montarImportacao:montarImportacaoDashboard,
    consultarAcompanhamento: async (p_acao,p_dados) => (await post('/rest/v1/rpc/bigmais_exp_dashboard_acompanhamento_v1', {p_acao,p_dados}, true)).data,
    consultarComposicoes: async filtros => (await post('/rest/v1/rpc/bigmais_exp_dashboard_composicoes_v1', filtros, true)).data,
    podeAcessar: podeAbrirDashboard,
    ocupado: () => busy,
    contexto: () => permissions,
    consultarVisaoEntrega: async filtros => (await post('/rest/v1/rpc/bigmais_exp_dashboard_visao_entrega_v1', filtros, true)).data,
    consultar: async filtros => {
      const { data } = await post('/rest/v1/rpc/bigmais_exp_dashboard_resumo_v1', filtros, true);
      return data;
    },
  }),
});
let moduloNovidadesAtual = 'home';
const novidadesPortal = portalCriarNovidades({
  escopo: () => moduloNovidadesAtual,
  ambiente: BASE,
  identidade: () => token ? portalLerUidEventos(token) : null,
  obterStorage: () => localStorage,
});
const gestaoCargos = portalCriarGestaoCargos({
  post: (...args) => post(...args),
  sessao: () => token,
  podeEditar: () => !!token && acRoot54() && !busy && !$('painelAcessos').hidden,
  atualizarFuncionarios: () => func48Open(true),
});
const gestaoFuncionariosLocais = portalCriarFuncionariosLocais({
  post: (...args) => post(...args),
  sessao: () => token,
  lojas: () => permissions?.lojas || [],
  podeAcessar: () => funcLocalPermitido() && !$('painelAcessos').hidden,
  ocupado: () => busy,
  definirOcupado: setBusy,
});
function funcLocalPermitido() {
  return portalPodeAdministrarFuncionarioLocal(token, permissions) && (!minMode || minDisponivel48);
}
const gestaoEquipeColaboradores = portalCriarEquipeColaboradores({
  post: (...args) => post(...args),
  sessao: () => token,
  contexto: () => permissions,
  podeAcessar: () => !!token && temAcao('consultar_colaboradores'),
  ocupado: () => busy,
  definirOcupado: setBusy,
  editarEvento: (i, acao, origem) => gestaoAgendaReal.abrirEditorExterno(i, acao, origem),
  detalharEvento: (i, origem) => gestaoAgendaReal.abrirDetalhesExterno(i, origem),
  podeEditarCadastro: () => acRoot54() && acCan54('editar_usuarios'),
  editarCadastro: abrirCadastroColaboradorV1,
  atualizarAgenda: () => {
    if (!$('painelAgendaReal').hidden) gestaoAgendaReal.consultar();
    else if (!$('painelColaboradoresReal').hidden) gestaoEquipeColaboradores.atualizarAgenda();
    else if (!$('painelHome54').hidden) {
      previaAgendaHome.limpar();
      renderHome54();
    }
  },
});
const gestaoAgendaReal = portalCriarAgendaReal({
  post: (...args) => post(...args),
  sessao: () => token,
  contexto: () => permissions,
  podeAcessar: () => !!token && temAcao('consultar_agenda'),
  ocupado: () => busy,
  definirOcupado: setBusy,
});
const previaAgendaEventos = portalCriarPreviaAgenda({
  post: (...args) => post(...args),
  sessao: () => token,
  contexto: () => permissions,
  podeAcessar: () => !!token && !$('painelHome54').hidden && temAcao('consultar_agenda'),
  abrir: () => {
    if (busy || !token || !temAcao('consultar_agenda')) return;
    setModule('agenda');
    gestaoAgendaReal.abrir();
  },
});
const previaSolicitacoesHome = portalCriarPreviaSolicitacoes({
  post: (...args) => post(...args),
  sessao: () => token,
  contexto: () => permissions,
  podeAcessar: () => !!token && !$('painelHome54').hidden && temAcao('consultar'),
  abrir: () => {
    if (!busy && token && temAcao('consultar')) $('tabSolicitacoes').click();
  },
});
// A mesma largura usada pela folha de estilo das abas móveis.
const previaHomeCompacta = window.matchMedia('(max-width: 800px)');
const previaAgendaHome = {
  limpar() {
    previaAgendaEventos.limpar();
    previaSolicitacoesHome.limpar();
    $('homeAgendaPrevia').hidden = true;
  },
  sync() {
    const agenda = !!token && temAcao('consultar_agenda'),
      sol = !!token && temAcao('consultar');
    const painel = $('homeAgendaPrevia');
    const aba =
      agenda && sol && painel.dataset.aba === 'solicitacoes'
        ? 'solicitacoes'
        : agenda
          ? 'agenda'
          : 'solicitacoes';
    selecionarAbaHome(aba, false);
    const demanda = portalDemandasPreviaHome(agenda, sol, previaHomeCompacta.matches, aba);
    // As duas prévias ainda verificam autorização e invalidam o escopo anterior.
    // No celular, só iniciam a consulta quando a respectiva aba está visível.
    previaAgendaEventos.sync({ adiar: !demanda.agenda });
    previaSolicitacoesHome.sync({ adiar: !demanda.solicitacoes });
    $('homeAgendaPrevia').hidden = !(agenda || sol);
    $('homeAgendaBloco').hidden = !agenda;
    $('homeAbaAgenda').hidden = !agenda;
    $('homeAbaSolicitacoes').hidden = !sol;
    $('homeAgendaNovo').hidden =
      !agenda || !temAcao('gerenciar_eventos') || !temAcao('consultar_colaboradores');
    $('homeAgendaNovo').disabled = busy;
  },
};
function selecionarAbaHome(aba, carregar = true) {
  $('homeAgendaPrevia').dataset.aba = aba;
  $('homeAbaAgenda').setAttribute('aria-pressed', String(aba === 'agenda'));
  $('homeAbaSolicitacoes').setAttribute('aria-pressed', String(aba === 'solicitacoes'));
  if (carregar && token && !$('painelHome54').hidden) previaAgendaHome.sync();
}
$('homeAbaAgenda').addEventListener('click', () => selecionarAbaHome('agenda'));
$('homeAbaSolicitacoes').addEventListener('click', () => selecionarAbaHome('solicitacoes'));
const sincronizarPreviaAoRedimensionar = () => {
  if (token && !$('painelHome54').hidden) previaAgendaHome.sync();
};
if (previaHomeCompacta.addEventListener)
  previaHomeCompacta.addEventListener('change', sincronizarPreviaAoRedimensionar);
else if (previaHomeCompacta.addListener)
  previaHomeCompacta.addListener(sincronizarPreviaAoRedimensionar);
function abrirNovoEventoRapido() {
  if (
    busy ||
    !token ||
    !temAcao('consultar_agenda') ||
    !temAcao('gerenciar_eventos') ||
    !temAcao('consultar_colaboradores')
  )
    return;
  gestaoEquipeColaboradores.abrirNovoEvento();
}
$('homeAgendaNovo').addEventListener('click', abrirNovoEventoRapido);
$('agendaRealNovo').addEventListener('click', abrirNovoEventoRapido);
const histPeopleDev2 = new Map();
let rhPreviewDev2 = null;
let funcaoEnt59 = '';
const atualizacao6 = {
  emCurso: false,
  ultimaTentativa: new Map(),
  ultimas: new Map(),
  sessao: null,
};
const labels = { DEV: 'Devolução', TRC: 'Troca', EST: 'Estorno' };
let scopeCtx = null;
let doc53Ctx = null;
let func48Rows = [],
  func48Ctx = null,
  conta48Modelos = [],
  funcPageDev3 = 0;
let key = '',
  token = '',
  busy = false,
  email = '',
  filters = null,
  cursors = [null],
  next = null,
  expiryTimer,
  permissions = null,
  selected = null,
  fiscalSelected = null;
function msg(text = '', error = false) {
  const m = $('mensagem');
  if ($('acesso').hidden) $('mensagemOrigem57').after(m);
  else $('login').before(m);
  m.textContent = text;
  m.classList.toggle('erro', error);
}
function setBusy(v) {
  busy = v;
  if ($('atualizarDados6')) $('atualizarDados6').disabled = v || atualizacao6.emCurso;
  syncEstMenuDev5();
  syncDoc53();
  syncCad();
  syncAc();
  syncMinControls();
  syncEntControls();
  syncNewControls();
  syncEditControls();
  syncEstControls();
  for (const id of [
    'chave',
    'email',
    'senha',
    'senhaVisivel609',
    'entrar',
    'sair',
    'loja',
    'tipo',
    'status',
    'busca-sol',
    'solAtualizar59',
    'solConsultar59',
    'limpar-filtros',
    'modo-acesso',
    'pedir-reset-dev',
    'entMes59',
  ])
    $(id).disabled = v;
  $('filtros').querySelector('button').disabled = v;
  syncBuscaManual59();
  for (const b of document.querySelectorAll(
    '.encaminhar,.editarFiscal,.converter,.editarCompleta,.criarEstorno,.pdfAcao,.comDev4'
  ))
    b.disabled = v;
  $('confirmarEncaminhamento').disabled = v;
  for (const id of ['nfPedido', 'seqCliente', 'salvarFiscal', 'cancelarFiscal']) $(id).disabled = v;
}
// Adaptador: conserva a interface usada pelos módulos existentes.
async function post(path, body, auth = false) {
  return portalEnviarRest({ base: BASE, chave: key, token, path, body, auth });
}
function clearSession() {
  novidadesPortal.limpar();
  limparMeuPerfil();
  fecharAcessoColetor();
  $('meuPerfilAbrir').hidden = true;
  $('portalManualAjuda').hidden = true;
  previaAgendaHome.limpar();
  gestaoCargos.limpar();
  gestaoEquipeColaboradores.limpar();
  gestaoAgendaReal.limpar();
  gestaoProdutos.fechar();
  $('painelProdutos').hidden = true;
  $('tabProdutos').hidden = true;
  $('tabDashboard').hidden = true;
  $('painelDashboard').hidden = true;
  gestaoDashboard.fechar();
  $('painelAgendaReal').hidden = true;
  $('painelColaboradoresReal').hidden = true;
  fecharColetorDev();
  fecharPreviaProducaoV1();
  memoriaProducaoV1?.limpar();
  navegacaoProducaoV1.clear();
  escopoNavegacaoProducaoV1 = null;
  ocultarSenha609();
  $('sessaoAvisoFaixa606').hidden = true;
  encerrarEventos7();
  fecharHorasPortal();
  removerSessaoDev83();
  if ($('escolherEstDev6').open) $('escolherEstDev6').close();
  fechaJanelasDev6();
  clearComDev4();
  $('painelHome54').hidden = true;
  $('homeCards54').replaceChildren();
  $('homeUsuario54').textContent = '';
  clearDoc53();
  fecharSolicitar819();
  fecharRecuperacao819();
  fecharCodigo51();
  minDisponivel48 = false;
  $('tabMinhas48').hidden = true;
  func48Clear();
  acClear();
  cadClear();
  adminStoreList = null;
  clearMinSession();
  resetEntregas();
  clearTimeout(expiryTimer);
  clearNewSession();
  clearEditSession();
  clearEstSession();
  clearPdfSession();
  resetFiscal();
  if ($('fiscal').open) $('fiscal').close();
  permissions = null;
  acGroups = acGroupsBase;
  acKeys = acGroupsBase.flatMap((g) => g[1].map((x) => x[0]));
  selected = null;
  if ($('confirmacao').open) $('confirmacao').close();
  key = '';
  token = '';
  email = '';
  filters = null;
  cursors = [null];
  next = null;
  $('linhas').replaceChildren();
  $('chave').value = '';
  $('senha').value = '';
  $('identidade').textContent = '';
  $('total').textContent = '—';
  $('busca-sol').value = '';
  for (const id of [
    'solAndamento59',
    'solConcluidas59',
    'solCanceladas59',
    'solTotalFiltro59',
    'pagina',
  ])
    $(id).textContent = '—';
  $('tempoLogin').textContent = '—';
  $('tempoConsulta').textContent = '—';
  $('portal').hidden = true;
  $('sair').hidden = true;
  $('acesso').hidden = false;
  syncAc();
  syncCad();
}
async function logout() {
  removerSessaoDev83();
  let failed = false;
  try {
    if (token) await post('/auth/v1/logout?scope=local', {}, true);
  } catch {
    failed = true;
  } finally {
    clearSession();
  }
  return failed;
}
function contextoValido(d) {
  const grupos = portalGruposDashboard(portalGruposColaboradores(portalGruposProducao(acGroupsBase, d), d), d);
  const chaves = grupos.flatMap((g) => g[1].map((x) => x[0]));
  const validado = portalValidarContextoAcesso(d, chaves);
  if (
    permissions &&
    (permissions.producao_catalogo !== validado.producao_catalogo ||
      permissions.colaboradores_catalogo !== validado.colaboradores_catalogo ||
      permissions.dashboard_catalogo !== validado.dashboard_catalogo ||
      permissions.pendencias_catalogo !== validado.pendencias_catalogo)
  )
    throw Error('Catálogo de permissões atualizado. Entre novamente.');
  acGroups = grupos;
  acKeys = chaves;
  return validado;
}
function temAcao(acao) {
  return politicaAdministrativaPortal.temAcao(acao);
}
function podeLoja(acao, loja) {
  return politicaAdministrativaPortal.podeLoja(acao, loja);
}
function storeOptions(d, reset = true) {
  const s = $('loja'),
    old = s.value;
  s.replaceChildren(
    new Option(d.perfil === 'admin' ? 'Todas as lojas' : 'Minhas lojas autorizadas', '')
  );
  for (const l of d.lojas) s.add(new Option(l.rotulo, l.rotulo));
  s.value = !reset && d.lojas.some((l) => l.rotulo === old) ? old : '';
  if (reset) {
    $('tipo').value = '';
    $('status').value = '';
  }
  $('novaSolicitacao').hidden = !allowedCreationStores().length;
}
function currentFilters() {
  return portalLerFiltrosSolicitacoes($);
}
function canForward(r) {
  return portalPodeEncaminharFinanceiro(r, podeLoja);
}
function askForward(r) {
  if (busy || !token || !canForward(r)) return;
  selected = r;
  $('confirmRegistro').textContent = `${r.protocolo} · ${r.loja} · Pedido ${r.pedido ?? '—'}`;
  $('confirmacao').showModal();
}
function render(data, ms) {
  const frag = document.createDocumentFragment();
  for (const r of data.registros) {
    const tr = document.createElement('tr');
    for (const field of [
      'protocolo',
      'loja',
      'tipo',
      'data_solicitacao',
      'cliente',
      'pedido',
      'itens',
      'status',
    ]) {
      const td = document.createElement('td');
      const val = portalValorCelulaSolicitacao(r, field);
      if (field === 'status' || field === 'tipo') {
        const span = document.createElement('span');
        span.className = field === 'status' ? 'status' : 'tipo-sol-dev';
        span.dataset.s = val;
        span.dataset.situacao = val;
        span.textContent = val;
        td.append(span);
      } else {
        td.textContent = val;
        if (field === 'protocolo') {
          td.classList.add('protocolo-dev4');
          if (r.protocolo_devolucao) {
            const ref = document.createElement('small');
            ref.textContent = 'Ref: ' + r.protocolo_devolucao;
            td.append(ref);
          }
          if (r.entregue_em_loja === true) {
            const badge = document.createElement('small');
            badge.className = 'entrega-loja-dev4';
            badge.textContent = 'ENTREGA EM LOJA';
            td.append(badge);
          }
          if (r.tipo === 'DEV' && r.dev_vinculada) {
            const b = document.createElement('small');
            b.className = 'vinculo-dev5';
            b.textContent = 'DEV vinculada a EST';
            b.title = (r.estornos_vinculados || []).join(', ');
            td.append(b);
          }
        }
      }
      if (field === 'status' && r.motorista_em_rota === true) {
        const rota = document.createElement('small');
        rota.className = 'rota-solicitacao';
        rota.textContent = 'Motorista a caminho';
        td.append(rota);
      }
      tr.append(td);
    }
    const td = document.createElement('td');
    if (canForward(r)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'encaminhar';
      b.textContent = 'Encaminhar ao financeiro';
      b.disabled = busy;
      b.addEventListener('click', () => askForward(r));
      td.append(b);
    }
    if (canConvert(r)) {
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'editarCompleta sec';
      edit.textContent = 'Editar solicitação';
      edit.disabled = busy;
      edit.addEventListener('click', () => askEdit(r));
      td.append(edit);
    }
    if (canEditEstDev815(r)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'editarCompleta sec';
      b.textContent = 'Editar solicitação';
      b.disabled = busy;
      b.onclick = () => askEditEstDev815(r);
      td.append(b);
    }
    if (canRequestEst(r)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'criarEstorno';
      b.textContent = 'Solicitar estorno';
      b.disabled = busy;
      b.addEventListener('click', () => askEst(r));
      td.append(b);
    }
    if (canFinishPdf(r) || canDownloadPdf(r)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pdfAcao';
      b.textContent = canFinishPdf(r) ? 'Concluir com PDF' : 'Comprovante e mensagem';
      b.disabled = busy;
      b.addEventListener('click', () => openPdf(r));
      td.append(b);
    }
    if (['DEV', 'TRC'].includes(r.tipo) && r.status === 'Em andamento' &&
        !r.entregue_em_loja && typeof r.motorista_em_rota === 'boolean' &&
        podeLoja('consultar', r.loja) && podeLoja('editar_dev_trc', r.loja)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sec acao53';
      b.textContent = r.motorista_em_rota ? 'Desfazer saída do motorista' : 'Motorista a caminho';
      b.disabled = busy;
      b.onclick = () => registrarMotoristaRota(r);
      td.append(b);
    }
    appendActions53(td, r);
    appendComDev4(td, r);
    if (!td.hasChildNodes()) td.textContent = '—';
    tr.append(td);
    frag.append(tr);
  }
  $('linhas').replaceChildren(frag);
  portalRenderizarIndicadoresSolicitacoes($, data, ms, cursors);
}
async function page(newFilters, newCursors) {
  const activeToken = token;
  const f = portalNormalizarFiltrosSolicitacoes(newFilters);
  const { data, ms } = await post(
    '/rest/v1/rpc/bigmais_exp_historico_dev6',
    portalParametrosConsultaSolicitacoes(f, newCursors),
    true
  );
  if (!token || token !== activeToken) throw Error('Sessão encerrada. Entre novamente.');
  portalValidarHistoricoSolicitacoes(data);
  const protocolosRota = data.registros.filter(r => ['DEV','TRC'].includes(r.tipo) && r.status === 'Em andamento').map(r => r.protocolo);
  if (protocolosRota.length) {
    const { data: rotas } = await post('/rest/v1/rpc/bigmais_exp_motorista_rota_lista_v1', {p_protocolos: protocolosRota}, true);
    if (token !== activeToken) throw Error('Sessão encerrada. Entre novamente.');
    if (!rotas || typeof rotas !== 'object' || Array.isArray(rotas)) throw Error('Consulta de rota inválida.');
    for (const r of data.registros) {
      if (Object.hasOwn(rotas, r.protocolo) && typeof rotas[r.protocolo] === 'boolean')
        r.motorista_em_rota = rotas[r.protocolo];
    }
  }
  filters = f;
  cursors = newCursors;
  next = data.proximo_cursor;
  portalAplicarFiltrosSolicitacoes($, filters);
  render(data, ms);
  registrarAtualizacao6('sol');
}
async function registrarMotoristaRota(r) {
  if (busy || !token || !podeLoja('consultar',r.loja) || !podeLoja('editar_dev_trc',r.loja) ||
      !['DEV','TRC'].includes(r.tipo) || r.status !== 'Em andamento' || r.entregue_em_loja ||
      typeof r.motorista_em_rota !== 'boolean') return;
  const ativo = !r.motorista_em_rota;
  if (!confirm((ativo ? 'Registrar que o motorista está a caminho?' : 'Desfazer o registro de saída do motorista?') + '\n' + r.protocolo)) return;
  const sessao = token;
  let abrirPrevia = false;
  setBusy(true);
  try {
    const {data} = await post('/rest/v1/rpc/bigmais_exp_motorista_rota_v1', {p_protocolo:r.protocolo,p_ativo:ativo}, true);
    if (token !== sessao) return;
    if (data?.sucesso !== true || data.protocolo !== r.protocolo || data.em_rota !== ativo) throw Error('Registro de rota não confirmado.');
    abrirPrevia = ativo;
    await page(filters,cursors);
    if (token === sessao) msg(ativo ? 'Motorista a caminho registrado.' : 'Saída do motorista desfeita.');
  } catch (err) {
    if (token === sessao) msg(err.message || 'Não foi possível atualizar a rota. Consulte novamente.',true);
  } finally {
    setBusy(false);
  }
  if (abrirPrevia && token === sessao) await openComDev4(r, 'rota');
}
async function runQuery(f, c) {
  if (busy || !token) return;
  setBusy(true);
  msg('Consultando...');
  try {
    await page(f, c);
    msg();
  } catch (e) {
    if (e.status === 401) {
      clearSession();
      msg('Sessão encerrada ou inválida. Entre novamente.', true);
    } else {
      if (filters) {
        portalAplicarFiltrosSolicitacoes($, filters);
      }
      msg(e.message, true);
    }
  } finally {
    setBusy(false);
  }
}
const EDGE_PUBLIC_KEY = 'sb_publishable_VrgM4wlYYBrB48E6fAnHjw_8Qlgmc6d';
async function edgeDev(op, payload) {
  return portalEnviarEdge({ base: BASE, chave: EDGE_PUBLIC_KEY, op, payload });
}
// Sessão por aba: renovação rotativa, limite local de jornada e inatividade.
const SESSAO_DEV83 = 'bigmais:producao:vhjmucuhtgljqskxuhim:session:v1';

let sessaoDev83 = null,
  sessaoRenovando606 = false,
  sessaoRetry606 = 0;
function fecharAviso606() {
  const d = $('sessaoAviso606');
  if (d.open) d.close();
}
function removerSessaoDev83() {
  clearTimeout(expiryTimer);
  expiryTimer = null;
  sessaoDev83 = null;
  sessaoRetry606 = 0;
  fecharAviso606();
  try {
    sessionStorage.removeItem(SESSAO_DEV83);
  } catch {}
}
function salvarSessaoDev83() {
  if (!sessaoDev83) return;
  try {
    sessionStorage.setItem(SESSAO_DEV83, JSON.stringify(sessaoDev83));
  } catch {}
}

function lerSessaoDev83() {
  try {
    const raw = sessionStorage.getItem(SESSAO_DEV83);
    if (!raw) return null;
    const v = portalRestaurarDadosSessao(raw, Date.now(), portalNormalizarAbaProducao);
    if (!v) removerSessaoDev83();
    return v;
  } catch {
    removerSessaoDev83();
    return null;
  }
}
function guardarModuloDev83(m) {
  if (!sessaoDev83 || !token) return;
  const modulo = portalModuloSessao(m);
  if (sessaoDev83.modulo !== modulo) delete sessaoDev83.navegacao;
  sessaoDev83.modulo = modulo;
  if (m !== 'producao') delete sessaoDev83.producaoAba;
  if (m !== 'coletor') delete sessaoDev83.coletorDesignacao;
  salvarSessaoDev83();
}
function guardarNavegacaoDev83() {
  if (!sessaoDev83 || !token) return;
  const m = sessaoDev83.modulo;
  let nav;
  if (m === 'sol' && !$('painelSolicitacoes').hidden)
    nav = {loja:$('loja').value,tipo:$('tipo').value,status:$('status').value};
  else if (m === 'ent' && !$('painelEntregas').hidden)
    nav = {inicio:$('entInicio').value,fim:$('entFim').value,loja:$('entLoja').value};
  else if (m === 'colaboradores' && !$('painelColaboradoresReal').hidden)
    nav = gestaoEquipeColaboradores.estadoNavegacao();
  else if (m === 'agenda' && !$('painelAgendaReal').hidden)
    nav = gestaoAgendaReal.estadoNavegacao();
  else if (m === 'producao' && !$('painelProducao').hidden)
    nav = previaProducaoFecharV1?.estadoNavegacao?.();
  else if (m === 'horas' && !$('painelHorasIntegrado').hidden)
    nav = window.bigmaisHorasIntegrado?.estadoNavegacao?.();
  const limpo = portalNormalizarNavegacao(m, nav);
  if (limpo) { sessaoDev83.navegacao = limpo; salvarSessaoDev83(); }
}
window.addEventListener('pagehide', guardarNavegacaoDev83);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') guardarNavegacaoDev83();
});
function guardarAbaProducaoDev83(m) {
  if (!sessaoDev83 || !token || sessaoDev83.modulo !== 'producao') return;
  sessaoDev83.producaoAba = portalNormalizarAbaProducao(m);
  salvarSessaoDev83();
}
function avisoSessao606(modo, prazo = 0) {
  const d = $('sessaoAviso606'),
    b = $('sessaoContinuar606'),
    texto = $('sessaoTexto606'),
    relogio = $('sessaoRelogio606');
  const restante = Math.max(0, Math.ceil((prazo - Date.now()) / 1000));
  $('sessaoTitulo606').textContent =
    modo === 'rede'
      ? 'Conexão da sessão indisponível'
      : modo === 'renovando'
        ? 'Reconectando sua sessão'
        : 'Sua sessão está prestes a expirar';
  texto.textContent =
    modo === 'inativo'
      ? 'Por segurança, a sessão será encerrada por inatividade. Continue conectado para retomar o trabalho.'
      : modo === 'jornada'
        ? 'O limite de 12 horas será atingido em breve. Salve o que estiver fazendo e entre novamente.'
        : modo === 'legado'
          ? 'Esta sessão ainda usa a autenticação anterior. Entre novamente para habilitar a renovação automática.'
          : modo === 'renovando'
            ? 'Restabelecendo a autenticação sem recarregar o portal.'
            : 'Não foi possível renovar a autenticação. Tente novamente; seu formulário permanece aberto.';
  relogio.hidden = !['inativo', 'jornada', 'legado'].includes(modo);
  relogio.textContent =
    String(Math.floor(restante / 60)).padStart(2, '0') +
    ':' +
    String(restante % 60).padStart(2, '0');
  b.hidden = modo === 'jornada' || modo === 'legado' || modo === 'renovando';
  b.disabled = sessaoRenovando606;
  b.textContent = modo === 'rede' ? 'Tentar novamente' : 'Continuar conectado';
  $('sessaoSair606').disabled = sessaoRenovando606;
  if (!d.open) {
    try {
      d.showModal();
    } catch {}
  }
}
function agendarSessao606(ms) {
  clearTimeout(expiryTimer);
  expiryTimer = setTimeout(verificarSessao606, Math.max(0, ms));
}
function terminarSessao606(mensagem) {
  const antigo = token,
    api = key;
  clearSession();
  setBusy(false);
  msg(mensagem, true);
  if (antigo && api) portalEncerrarSessaoRemota(BASE, api, antigo);
}
function atividadeSessao606() {
  const s = sessaoDev83,
    now = Date.now();
  if (
    !s ||
    !token ||
    $('sessaoAviso606').open ||
    document.visibilityState === 'hidden' ||
    portalPrazoSessao(s) <= now
  )
    return;
  // Uma escrita local por segundo no máximo; não transmite atividade ao servidor.
  if (now - s.atividade >= 1000) {
    s.atividade = now;
    salvarSessaoDev83();
    armarExpiracaoDev83();
  }
}
function armarExpiracaoDev83() {
  clearTimeout(expiryTimer);
  if (!sessaoDev83) return;
  agendarSessao606(
    portalIntervaloAvisoSessao(sessaoDev83, Date.now(), document.visibilityState, sessaoRetry606)
  );
}
async function solicitarRenovacao606(s) {
  const d = await portalSolicitarRenovacao(BASE, EDGE_PUBLIC_KEY, s);
  return portalValidarRespostaRenovacao(s, d);
}
async function conferirAcesso606(s, novo) {
  if (s.tipo !== 'interno') return;
  const r = await portalConsultarAcessoRenovado(BASE, EDGE_PUBLIC_KEY, novo.token);
  const ctx = contextoValido(await r.json());
  if (portalAssinaturaPermissoes(ctx) !== portalAssinaturaPermissoes(permissions)) {
    const e = Error('Suas permissões foram alteradas. Entre novamente para atualizar seu acesso.');
    e.definitivo = true;
    throw e;
  }
}
async function renovarSessao606() {
  const s = sessaoDev83;
  if (
    !s?.refresh ||
    !token ||
    busy ||
    atualizacao6.emCurso ||
    sessaoRenovando606 ||
    portalPrazoSessao(s) <= Date.now()
  )
    return false;
  const anterior = token,
    expirado = s.expira <= Date.now(),
    foco = document.activeElement;
  let nova = null;
  sessaoRenovando606 = true;
  setBusy(true);
  if (expirado || $('sessaoAviso606').open) avisoSessao606('renovando');
  try {
    nova = await solicitarRenovacao606(s);
    if (sessaoDev83 !== s || token !== anterior) return false;
    // Persiste a rotação imediatamente. O token em uso só muda depois de conferir o acesso.
    s.refresh = nova.refresh;
    salvarSessaoDev83();
    await conferirAcesso606(s, nova);
    if (sessaoDev83 !== s || token !== anterior) return false;
    if (portalPrazoSessao(s) <= Date.now()) {
      terminarSessao606('Sessão encerrada por segurança. Entre novamente.');
      return false;
    }
    const pendentes = [...eventos7.pendentes];
    Object.assign(s, nova);
    token = nova.token;
    salvarSessaoDev83();
    atualizacao6.sessao = token;
    conectarEventos7();
    for (const m of pendentes) eventos7.pendentes.add(m);
    sessaoRetry606 = 0;
    fecharAviso606();
    return true;
  } catch (e) {
    if (sessaoDev83 === s && token === anterior) {
      if (e.definitivo) {
        terminarSessao606(e.message);
        return false;
      }
      sessaoRetry606 = Date.now() + 30000;
      if (s.expira <= Date.now() || $('sessaoAviso606').open) avisoSessao606('rede');
    }
    return false;
  } finally {
    sessaoRenovando606 = false;
    if (sessaoDev83 === s) {
      setBusy(false);
      $('sessaoContinuar606').disabled = false;
      $('sessaoSair606').disabled = false;
      if (!$('sessaoAviso606').open && foco?.isConnected) foco.focus({ preventScroll: true });
      verificarSessao606();
    }
  }
}
function verificarSessao606() {
  clearTimeout(expiryTimer);
  const s = sessaoDev83;
  if (!s || !token) return;
  portalMonitorarSessao(
    s,
    token,
    Date.now(),
    {
      busy,
      atualizando: atualizacao6.emCurso,
      renovando: sessaoRenovando606,
      visibilidade: document.visibilityState,
      retry: sessaoRetry606,
    },
    {
      agendar: agendarSessao606,
      terminar: terminarSessao606,
      aviso: avisoSessao606,
      renovar: renovarSessao606,
      faixa: (texto) => {
        $('sessaoAvisoFaixa606').hidden = false;
        $('sessaoAvisoFaixa606').textContent = texto;
      },
    }
  );
}
$('sessaoContinuar606').addEventListener('click', () => {
  const s = sessaoDev83;
  if (!s || sessaoRenovando606 || busy) return;
  if (portalPrazoSessao(s) <= Date.now()) {
    verificarSessao606();
    return;
  }
  s.atividade = Date.now();
  sessaoRetry606 = 0;
  salvarSessaoDev83();
  fecharAviso606();
  verificarSessao606();
});
$('sessaoSair606').addEventListener('click', async () => {
  if (busy || sessaoRenovando606) return;
  setBusy(true);
  await logout();
  setBusy(false);
  msg('Sessão encerrada.');
});
$('sessaoAviso606').addEventListener('cancel', (e) => e.preventDefault());
// Reconfere os prazos no primeiro gesto após suspensão do navegador.
for (const nome of ['click', 'submit', 'keydown'])
  document.addEventListener(
    nome,
    (e) => {
      const s = sessaoDev83;
      if (!s || !token) return;
      const now = Date.now(),
        fora = portalPrazoSessao(s) <= now,
        semToken = s.expira <= now;
      if (!fora && (!semToken || $('sessaoAviso606').contains(e.target))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      verificarSessao606();
    },
    true
  );
for (const nome of ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart'])
  document.addEventListener(
    nome,
    (e) => {
      if (e.isTrusted) atividadeSessao606();
    },
    { capture: true, passive: true }
  );
document.addEventListener('visibilitychange', () => {
  if (sessaoDev83) verificarSessao606();
});
window.addEventListener('pageshow', () => {
  if (sessaoDev83) verificarSessao606();
});
window.addEventListener('online', () => {
  if (sessaoDev83) {
    sessaoRetry606 = 0;
    verificarSessao606();
  }
});
function loginUsuarioExp(login, senha) {
  return edgeDev('entrarUsuarioExperimental', { login, senha, renovacao: true });
}
async function abrirSessaoDev83(tipo, ms) {
  if (tipo === 'entregador') {
    const expected = token;
    const own = await post('/rest/v1/rpc/bigmais_exp_minhas_disponiveis48', {}, true);
    if (token !== expected || typeof own.data !== 'boolean')
      throw Error('Contexto de entregas inválido.');
    if (!own.data) {
      $('acesso').hidden = true;
      $('portal').hidden = true;
      $('painelMinhas').hidden = true;
      $('sair').hidden = false;
      $('meuPerfilAbrir').hidden = false;
      $('portalManualAjuda').hidden = false;
      msg('Ainda não existem lançamentos de entregas para sua chapa.');
      return;
    }
    minMode = true;
    const f = minPeriodo51();
    await minPage(f, [null]);
    if (token !== expected) throw Error('Sessão encerrada.');
    $('chave').value = '';
    $('acesso').hidden = true;
    $('portal').hidden = true;
    $('painelMinhas').hidden = false;
    $('sair').hidden = false;
    $('meuPerfilAbrir').hidden = false;
    $('portalManualAjuda').hidden = false;
    msg();
    return;
  }
  const active = token;
  const context = await post('/rest/v1/rpc/bigmais_exp_contexto_acesso', {}, true);
  if (token !== active) throw Error('Sessão encerrada.');
  permissions = contextoValido(context.data);
  storeOptions(permissions);
  const own = await post('/rest/v1/rpc/bigmais_exp_minhas_disponiveis48', {}, true);
  if (token !== active || typeof own.data !== 'boolean')
    throw Error('Contexto de entregas inválido.');
  minDisponivel48 = own.data;
  $('tabMinhas48').hidden = !minDisponivel48;
  $('tempoLogin').textContent = `${ms} ms`;
  $('identidade').textContent = email;
  if (temAcao('consultar')) {
    const diag = await post(
      '/rest/v1/rpc/bigmais_exp_historico_dev6',
      {
        p_loja: null,
        p_tipo: null,
        p_status: null,
        p_limite: 1,
        p_antes: null,
        p_busca: null,
        p_elegiveis: false,
      },
      true
    );
    if (
      token !== active ||
      !Number.isInteger(diag.data?.indicadores?.total) ||
      diag.data.indicadores.total < 0
    )
      throw Error('Contagem de solicitações inválida.');
    $('total').textContent = diag.data.indicadores.total.toLocaleString('pt-BR');
  }
  setModule('home');
  if (!permissions.acoes.length && minDisponivel48) {
    setModule('min');
    minMode = true;
    const f = minPeriodo51();
    await minPage(f, [null]);
    $('painelMinhas').hidden = false;
  }
  $('chave').value = '';
  $('acesso').hidden = true;
  $('portal').hidden = false;
  $('sair').hidden = false;
  $('meuPerfilAbrir').hidden = false;
  $('portalManualAjuda').hidden = false;
  msg();
}
// Consulta de dados próprios sob demanda, sem armazenar informações pessoais no navegador.
let meuPerfilGeracao = 0;
function limparMeuPerfil() {
  meuPerfilGeracao++;
  const d = $('meuPerfilDialog');
  if (d.open) d.close();
  $('meuPerfilConteudo').replaceChildren();
  $('meuPerfilMsg').textContent = '';
}
function renderMeuPerfil(d) {
  if (!d || typeof d.nome !== 'string' || !Array.isArray(d.lojas) ||
      !d.lojas.every(x => typeof x === 'string') ||
      !['individual', 'operacional', 'admin'].includes(d.tipo_acesso)) throw Error('Dados cadastrais indisponíveis.');
  const root = $('meuPerfilConteudo');
  const secoes = [
    ['Dados pessoais e funcionais', [['Nome completo', d.nome], ['Nome de exibição', d.nome_exibicao], ['Chapa', d.chapa], ['Cargo', d.cargo], ['CPF', d.cpf], ['Telefone', d.telefone], ['Situação', d.situacao]]],
    ['Acesso e permissões', [['Usuário de acesso', d.login], ['Tipo de acesso', {individual:'Individual',operacional:'Operacional',admin:'Administrador'}[d.tipo_acesso]], ['Perfil de permissões', d.perfil], ['Separação de pedidos', d.separador ? 'Habilitada' : 'Não habilitada'], ['Atuação em entregas', [d.motorista && 'Motorista', d.ajudante && 'Ajudante'].filter(Boolean).join(' / ') || 'Não habilitada']]],
    ['Lojas autorizadas', [['Lojas', d.lojas.join(' • ') || 'Não informadas']]],
  ];
  for (const [titulo, itens] of secoes) {
    const sec = document.createElement('section'), h = document.createElement('h3'), dl = document.createElement('dl');
    sec.className = 'meu-perfil-secao';
    h.textContent = titulo;
    for (const [rotulo, valor] of itens) {
      const box = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = rotulo;
      dd.textContent = typeof valor === 'string' && valor.trim() ? valor : 'Não informado';
      box.append(dt, dd); dl.append(box);
    }
    sec.append(h, dl); root.append(sec);
  }
}
async function abrirMeuPerfil() {
  if (!token || $('sair').hidden) return;
  limparMeuPerfil();
  const d = $('meuPerfilDialog'), n = meuPerfilGeracao, ativo = token;
  $('meuPerfilMsg').textContent = 'Consultando cadastro…';
  d.showModal();
  try {
    const { data } = await post('/rest/v1/rpc/bigmais_exp_meu_perfil_v1', {}, true);
    if (n !== meuPerfilGeracao || !d.open || token !== ativo) return;
    renderMeuPerfil(data);
    $('meuPerfilMsg').textContent = '';
  } catch {
    if (n === meuPerfilGeracao && d.open && token === ativo)
      $('meuPerfilMsg').textContent = 'Não foi possível consultar seu cadastro. Feche e tente novamente.';
  }
}
$('meuPerfilAbrir').addEventListener('click', abrirMeuPerfil);
$('meuPerfilFechar').addEventListener('click', limparMeuPerfil);
$('meuPerfilDialog').addEventListener('cancel', e => { e.preventDefault(); limparMeuPerfil(); });

function ocultarSenha609() {
  $('senha').type = 'password';
  $('senhaVisivel609').textContent = 'Mostrar senha';
  $('senhaVisivel609').setAttribute('aria-pressed', 'false');
  $('caps609').hidden = true;
}
$('senhaVisivel609').addEventListener('click', () => {
  const mostrar = $('senha').type === 'password';
  $('senha').type = mostrar ? 'text' : 'password';
  $('senhaVisivel609').textContent = mostrar ? 'Ocultar senha' : 'Mostrar senha';
  $('senhaVisivel609').setAttribute('aria-pressed', String(mostrar));
});
for (const evento of ['keydown', 'keyup'])
  $('senha').addEventListener(evento, (e) => {
    $('caps609').hidden = !e.getModifierState?.('CapsLock');
  });
$('senha').addEventListener('blur', () => {
  $('caps609').hidden = true;
});
$('login').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  email = $('email').value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(email)) {
    msg('Informe um usuário válido.', true);
    return;
  }
  let password = $('senha').value;
  $('senha').value = '';
  ocultarSenha609();
  removerSessaoDev83();
  setBusy(true);
  msg('Autenticando...');
  try {
    const started = performance.now();
    const auth = await loginUsuarioExp(email, password);
    password = '';
    if (!auth?.ok)
      throw Error(
        (auth?.mensagem || 'Usuário ou senha inválidos.') +
          ' Se seu acesso foi migrado ou você esqueceu a senha, utilize a opção de recuperação.'
      );
    if (
      auth.login !== email ||
      !['interno', 'entregador'].includes(auth.tipo) ||
      typeof auth.access_token !== 'string' ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(auth.publishable || '') ||
      !Number.isFinite(auth.expires_in) ||
      auth.expires_in <= 0
    )
      throw Error('Resposta de autenticação inválida.');
    key = auth.publishable;
    token = auth.access_token;
    const agora = Date.now(),
      dados = portalCalcularDadosToken(auth, agora);
    await abrirSessaoDev83(auth.tipo, Math.round(performance.now() - started));
    sessaoDev83 = {
      ...dados,
      login: email,
      tipo: auth.tipo,
      inicio: agora,
      atividade: Date.now(),
      modulo: auth.tipo === 'entregador' || minMode ? 'min' : 'home',
    };
    armarExpiracaoDev83();
    salvarSessaoDev83();
  } catch (e) {
    await logout();
    msg(e.message, true);
  } finally {
    password = '';
    setBusy(false);
  }
  if (token && sessaoDev83) {
    if (!(await abrirConferenciaPorLink())) novidadesPortal.abrir();
  }
});
async function abrirConferenciaPorLink(){
  if(new URLSearchParams(location.search).get('conferencia')!=='1'||!token)return false;
  if(!podeConferirPendencias()){
    alert('Acesso à conferência de pendências não autorizado para este perfil.');
    return true;
  }
  if(previaProducaoModoV1!=='conferencia-pendencias'||$('painelProducao').hidden)
    await abrirPreviaProducaoV1('conferencia-pendencias');
  return true;
}
async function restaurarSessaoDev83() {
  const v = lerSessaoDev83();
  if (!v || busy || token) return;
  setBusy(true);
  msg('Restaurando sessão...');
  let ok = false;
  try {
    const inicio = performance.now();
    key = EDGE_PUBLIC_KEY;
    token = v.token;
    email = v.login;
    if (v.refresh && v.expira <= Date.now()) {
      Object.assign(v, await solicitarRenovacao606(v));
      token = v.token;
      try {
        sessionStorage.setItem(SESSAO_DEV83, JSON.stringify(v));
      } catch {}
    }
    await abrirSessaoDev83(v.tipo, Math.round(performance.now() - inicio));
    if (token !== v.token) throw Error('Sessão encerrada.');
    sessaoDev83 = { ...v, modulo: v.tipo === 'entregador' || minMode ? 'min' : 'home' };
    armarExpiracaoDev83();
    salvarSessaoDev83();
    ok = true;
  } catch (e) {
    clearSession();
    msg(
      e.status === 401 || e.status === 403 || e.code === '42501'
        ? 'Sessão indisponível. Entre novamente.'
        : e.message || 'Não foi possível restaurar a sessão.',
      true
    );
  } finally {
    setBusy(false);
  }
  if (!ok || v.tipo !== 'interno' || !token || minMode) return;
  if (await abrirConferenciaPorLink()) return;
  if (v.modulo === 'sol' && temAcao('consultar')) {
    for (const id of ['loja','tipo','status'])
      if ([...$(id).options].some(o=>o.value===v.navegacao?.[id])) $(id).value=v.navegacao[id];
    $('tabSolicitacoes').click();
  } else if (v.modulo === 'ent' && temAcao('consultar_entregas')) {
    for (const [id,k] of [['entInicio','inicio'],['entFim','fim']])
      if (/^\d{4}-\d{2}-\d{2}$/.test(v.navegacao?.[k] || '')) $(id).value=v.navegacao[k];
    // A lista de lojas é reconstruída pela consulta autorizada; não inventar opções.
    if (v.navegacao?.loja && [...$('entLoja').options].some(o=>o.value===v.navegacao.loja))
      $('entLoja').value=v.navegacao.loja;
    $('tabEntregas').click();
  }
  else if (v.modulo === 'ac' && (acAdmin() || cadAdmin() || funcLocalPermitido()))
    $('tabAcessos').click();
  else if (v.modulo === 'min' && minDisponivel48) $('tabMinhas48').click();
  else if (v.modulo === 'producao' && producaoAbasPermitidas().length)
    await abrirPreviaProducaoV1(portalNormalizarAbaProducao(v.producaoAba), v.navegacao);
  else if (v.modulo === 'horas') abrirHorasPortalDev83(v.navegacao);
  else if (v.modulo === 'colaboradores' && temAcao('consultar_colaboradores')) {
    setModule('colaboradores');
    await gestaoEquipeColaboradores.carregar('ativos', v.navegacao);
  } else if (v.modulo === 'agenda' && temAcao('consultar_agenda')) {
    setModule('agenda');
    gestaoAgendaReal.abrir('todos', v.navegacao);
  } else if (v.modulo === 'produtos' && temAcao('consultar_produtos')) setModule('produtos');
  else if (v.modulo === 'coletor') await abrirColetorDev();
}
$('filtros').addEventListener('submit', (e) => {
  e.preventDefault();
  runQuery(currentFilters(), [null]);
});
$('proxima').addEventListener('click', () => {
  if (next) runQuery(filters, [...cursors, next]);
});
$('anterior').addEventListener('click', () => {
  if (cursors.length > 1) runQuery(filters, cursors.slice(0, -1));
});
$('sair').addEventListener('click', async () => {
  if (busy) return;
  if (
    pendingCreate &&
    !window.confirm(
      'Existe uma criação sem confirmação. Ao sair, a chave de reenvio será perdida. Confira o pedido antes de criar novamente. Sair?'
    )
  )
    return;
  setBusy(true);
  const failed = await logout();
  setBusy(false);
  msg(
    failed
      ? 'Sessão local removida; não foi possível confirmar o encerramento no servidor.'
      : 'Sessão encerrada.'
  );
});

$('cancelarEncaminhamento').addEventListener('click', () => {
  $('confirmacao').close();
});
$('confirmacao').addEventListener('close', () => {
  selected = null;
});
$('confirmarEncaminhamento').addEventListener('click', async () => {
  if (busy || !token || !selected || !canForward(selected)) return;
  const r = selected,
    activeToken = token;
  $('confirmacao').close();
  selected = null;
  setBusy(true);
  msg('Encaminhando estorno...');
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_encaminhar_financeiro',
      { p_protocolo: r.protocolo },
      true
    );
    if (!token || token !== activeToken) return;
    if (
      data?.sucesso !== true ||
      data.protocolo !== r.protocolo ||
      data.status !== 'Aguardando Financeiro'
    )
      throw new Error('Resposta inesperada.');
  } catch (e) {
    if (!token || token !== activeToken) return;
    if (e.status === 401) {
      clearSession();
      msg('Sessão inválida. Entre novamente e consulte o status antes de repetir.', true);
    } else {
      try {
        await page(filters, [null]);
      } catch {
        if (token === activeToken) {
          $('linhas').replaceChildren();
          $('vazio').hidden = false;
          $('vazio').textContent = 'Atualize a consulta para conferir os registros.';
          next = null;
          cursors = [null];
        }
      }
      if (token === activeToken)
        msg(
          'Não foi possível confirmar o encaminhamento. Consulte o status antes de repetir. ' +
            (e.status === 403 ? 'Operação não autorizada ou estorno indisponível.' : ''),
          true
        );
    }
    setBusy(false);
    return;
  } finally {
    if (token !== activeToken) setBusy(false);
  }
  try {
    await page(filters, [null]);
    if (token === activeToken)
      msg('Estorno ' + r.protocolo + ' encaminhado com sucesso. Status: Aguardando Financeiro.');
  } catch {
    if (token === activeToken) {
      $('linhas').replaceChildren();
      $('vazio').hidden = false;
      $('vazio').textContent = 'Atualize a consulta para conferir os registros.';
      next = null;
      cursors = [null];
      msg(
        'Encaminhamento confirmado pelo servidor, mas a listagem não foi atualizada. Consulte novamente.',
        true
      );
    }
  } finally {
    setBusy(false);
  }
});

// Ações efetivas e lojas são fornecidas pelo contexto 040; o servidor revalida cada RPC.
function canEditFiscal(r) {
  return portalPodeEditarFiscal(r, podeLoja);
}
function fiscalData(d, p) {
  return portalValidarDadosFiscais(d, p);
}
function fiscalMsg(t = '') {
  const el = $('fiscalMsg');
  el.textContent = t;
  el.hidden = !t;
}
function resetFiscal() {
  fiscalSelected = null;
  $('nfPedido').value = '';
  $('seqCliente').value = '';
  $('fiscalRegistro').textContent = '';
  fiscalMsg();
}
async function askFiscal(r) {
  if (busy || !token || !canEditFiscal(r)) return;
  const activeToken = token;
  setBusy(true);
  msg('Carregando dados fiscais...');
  resetFiscal();
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_ler_fiscal_devolucao',
      { p_protocolo: r.protocolo },
      true
    );
    if (!token || token !== activeToken) return;
    if (!fiscalData(data, r.protocolo))
      throw new Error('Resposta fiscal inválida. Confira o SQL 12.');
    fiscalSelected = { r, revisao: data.revisao };
    $('nfPedido').value = data.nfPedido;
    $('seqCliente').value = data.sequenciaCliente;
    $('fiscalRegistro').textContent = `${r.protocolo} · ${r.loja} · Pedido ${r.pedido ?? '—'}`;
    $('fiscal').showModal();
    msg();
  } catch (e) {
    if (token === activeToken) {
      if (e.status === 401) {
        clearSession();
        msg('Sessão inválida. Entre novamente.', true);
      } else msg(e.message, true);
    }
  } finally {
    setBusy(false);
  }
}
$('cancelarFiscal').addEventListener('click', () => {
  if (!busy) {
    resetFiscal();
    $('fiscal').close();
  }
});
$('fiscal').addEventListener('cancel', (e) => {
  if (busy) e.preventDefault();
  else resetFiscal();
});
$('fiscalForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || !token || !fiscalSelected || !canEditFiscal(fiscalSelected.r)) return;
  const nf = $('nfPedido').value.replace(/^0+$/, ''),
    seq = $('seqCliente').value;
  if (!portalValidarNumeroFiscal(nf) || !portalValidarNumeroFiscal(seq)) {
    fiscalMsg('Use somente números, até 12 dígitos por campo.');
    return;
  }
  const { r, revisao } = fiscalSelected,
    activeToken = token;
  setBusy(true);
  fiscalMsg('Salvando...');
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_editar_fiscal_devolucao',
      { p_protocolo: r.protocolo, p_revisao: revisao, p_nf: nf, p_seq: seq },
      true
    );
    if (token !== activeToken) return;
    if (
      data?.sucesso !== true ||
      !fiscalData(data, r.protocolo) ||
      data.nfPedido !== nf ||
      data.sequenciaCliente !== seq
    )
      throw new Error('Resposta inesperada.');
    resetFiscal();
    $('fiscal').close();
    msg('Dados fiscais de ' + r.protocolo + ' salvos com sucesso.');
  } catch (e) {
    if (token !== activeToken) return;
    if (e.status === 401) {
      clearSession();
      msg('Sessão inválida. Entre novamente e confira os dados antes de repetir.', true);
    } else {
      resetFiscal();
      $('fiscal').close();
      msg(
        e.code === '40001'
          ? 'Outro usuário alterou a devolução. Abra a edição novamente para conferir os dados atuais.'
          : 'Não foi possível confirmar a gravação. Abra a edição novamente para conferir os dados antes de repetir.',
        true
      );
    }
  } finally {
    setBusy(false);
  }
});

// SQL 14 v3: criação e alteração de modalidade. O servidor é a autoridade.
let pendingCreate = null,
  conversion = null;
const addressKeys = ['rua', 'cep', 'numero', 'bairro', 'cidade', 'estado', 'complemento'];
function allowedCreationStores() {
  return portalLojasCriacaoSolicitacoes(temAcao, permissions);
}
function canConvert(r) {
  return portalPodeEditarDevolucaoTroca(r, podeLoja);
}
function syncNewControls() {
  $('novaSolicitacao').disabled = busy;
  $('novaCampos').disabled = busy || !!pendingCreate;
  $('salvarNova').disabled = busy;
  $('cancelarNova').disabled = busy;
  for (const id of ['convNF', 'convSEQ', 'salvarConv', 'cancelarConv']) $(id).disabled = busy;
}
function clearNewSession() {
  pendingCreate = null;
  conversion = null;
  for (const id of ['nova', 'conversao']) if ($(id).open) $(id).close();
  $('novaForm').reset();
  $('convForm').reset();
  $('novaMsg').textContent = '';
  $('convMsg').textContent = '';
  $('novaSolicitacao').hidden = true;
}
function updateNewFields(prefix = '') {
  const el = (id) => $(prefix + id);
  const fiscal = el('novaTipo').value === 'DEV';
  el('novoFiscal').hidden = !fiscal;
  for (const id of ['novoNF', 'novoSEQ']) {
    el(id).disabled = !fiscal;
    if (!fiscal) el(id).value = '';
  }
  const items = !el('compraInteira').checked;
  el('novoItens').hidden = !items;
  el('itensTexto').required = false;
  el('itensTexto').disabled = !items;
  const endereco = !el('entregueLoja').checked;
  el('novoEndereco').hidden = !endereco;
  for (const k of addressKeys) {
    el('end_' + k).disabled = !endereco;
    el('end_' + k).required = endereco && k !== 'complemento';
  }
}
for (const id of ['novaTipo', 'compraInteira', 'entregueLoja'])
  $(id).addEventListener('change', () => updateNewFields());
function readNew(prefix = '') {
  return portalLerSolicitacao(
    prefix,
    $,
    addressKeys,
    () => (prefix === 'ed_' ? catResetEdit : catResetNew).validate(),
    validarCepDev8,
    podeLoja,
    validarClienteDev8
  );
}
function openNew() {
  if (busy || !token || !allowedCreationStores().length) return;
  if (!pendingCreate) {
    $('novaForm').reset();
    $('novaLoja').replaceChildren();
    for (const l of allowedCreationStores()) $('novaLoja').add(new Option(l, l));
    if (allowedCreationStores().includes($('loja').value)) $('novaLoja').value = $('loja').value;
    $('novaMsg').textContent = '';
    $('salvarNova').textContent = 'Criar solicitação';
    updateNewFields();
  } else {
    $('novaMsg').textContent =
      'Criação anterior sem confirmação. Reenvie exatamente os mesmos dados com a mesma chave.';
    $('salvarNova').textContent = 'Reenviar com segurança';
  }
  syncNewControls();
  const dlg = $('nova');
  dlg.showModal();
  // Evita que o foco nativo/restaurado desloque a abertura até os produtos.
  $('novaTitulo').focus({ preventScroll: true });
  dlg.scrollTop = 0;
  for (const corpo of dlg.querySelectorAll('[data-modal-body-dev24]')) corpo.scrollTop = 0;
}
$('novaSolicitacao').addEventListener('click', openNew);
$('cancelarNova').addEventListener('click', () => {
  if (!busy) $('nova').close();
});
$('nova').addEventListener('cancel', (e) => {
  if (busy) e.preventDefault();
});
async function refreshAfterWrite(loja, tipo, success, activeToken, alerta = false) {
  const draft = currentFilters(),
    applied = filters
      ? { ...filters }
      : {
          p_loja: null,
          p_tipo: null,
          p_status: null,
          p_busca: null,
          p_limite: 10,
        };
  try {
    const ctx = await post('/rest/v1/rpc/bigmais_exp_contexto_acesso', {}, true);
    if (token !== activeToken) return;
    permissions = contextoValido(ctx.data);
    storeOptions(permissions, false);
  } catch (e) {
    if (token === activeToken) {
      await logout();
      msg(
        success +
          ' Não foi possível renovar as permissões. Entre novamente antes de repetir qualquer operação.',
        true
      );
    }
    return;
  }
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_historico_dev6',
      {
        p_loja: null,
        p_tipo: null,
        p_status: null,
        p_limite: 1,
        p_antes: null,
        p_busca: null,
        p_elegiveis: false,
      },
      true
    );
    if (token !== activeToken) return;
    if (Number.isInteger(data?.indicadores?.total))
      $('total').textContent = data.indicadores.total.toLocaleString('pt-BR');
  } catch {}
  if (token !== activeToken) return;
  try {
    await page(applied, cursors.slice());
    if (token === activeToken) {
      for (const [id, k] of [
        ['loja', 'p_loja'],
        ['tipo', 'p_tipo'],
        ['status', 'p_status'],
        ['busca-sol', 'p_busca'],
      ])
        $(id).value = draft[k] || '';
      syncBuscaManual59();
      msg(success, alerta);
    }
  } catch {
    if (token === activeToken) {
      $('linhas').replaceChildren();
      $('vazio').hidden = false;
      $('vazio').textContent = 'Atualize a consulta.';
      next = null;
      cursors = [null];
      msg(success + ' Atualize a listagem manualmente.', true);
    }
  }
}
$('novaForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || !token || !allowedCreationStores().length) return;
  try {
    if (!pendingCreate) pendingCreate = { p_chave: crypto.randomUUID(), p_dados: readNew() };
  } catch (e) {
    $('novaMsg').textContent = e.message;
    return;
  }
  const payload = pendingCreate,
    activeToken = token;
  setBusy(true);
  $('novaMsg').textContent = 'Gravando solicitação...';
  let result;
  try {
    result = (await post('/rest/v1/rpc/bigmais_exp_criar_dev_trc', payload, true)).data;
    if (token !== activeToken) {
      setBusy(false);
      return;
    }
    if (
      result?.sucesso !== true ||
      typeof result.protocolo !== 'string' ||
      !/^(DEV|TRC)-\d{6}-\d{4,9}$/.test(result.protocolo)
    )
      throw Error('Resposta inesperada.');
  } catch (e) {
    if (token !== activeToken) {
      setBusy(false);
      return;
    }
    if (e.code === '22023' || e.code === '42501') {
      pendingCreate = null;
      $('salvarNova').textContent = 'Criar solicitação';
      $('novaMsg').textContent =
        e.code === '22023'
          ? 'O servidor rejeitou os dados. Confira SKU, quantidade, endereço e campos fiscais.'
          : 'Operação não autorizada.';
    } else {
      $('salvarNova').textContent = 'Reenviar com segurança';
      $('novaMsg').textContent =
        'Gravação não confirmada. Reenvie os mesmos dados; a chave impede duplicação. Se sair ou recarregar, confira o pedido antes de criar novamente.';
    }
    setBusy(false);
    return;
  }
  if (token !== activeToken) {
    setBusy(false);
    return;
  }
  pendingCreate = null;
  $('nova').close();
  $('novaForm').reset();
  await refreshAfterWrite(
    payload.p_dados.loja,
    result.protocolo.split('-')[0],
    'Solicitação ' + result.protocolo + ' confirmada pelo servidor.',
    activeToken
  );
  setBusy(false);
});
async function askConversion(r) {
  if (busy || !token || !canConvert(r)) return;
  const activeToken = token;
  setBusy(true);
  conversion = null;
  msg('Carregando modalidade...');
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_ler_conversao',
      { p_protocolo: r.protocolo },
      true
    );
    if (token !== activeToken) return;
    if (!fiscalData(data, r.protocolo) || data.tipo !== r.tipo)
      throw Error('Resposta inesperada. Confira o SQL 14 v3.');
    const target = r.tipo === 'DEV' ? 'TRC' : 'DEV';
    conversion = { r, revisao: data.revisao, target };
    $('convRegistro').textContent = r.protocolo + ' · ' + r.loja + ' · Pedido ' + (r.pedido ?? '—');
    $('convDestino').textContent =
      labels[r.tipo] +
      ' → ' +
      labels[target] +
      (target === 'TRC'
        ? ' — NF e SEQ sairão dos dados ativos.'
        : ' — preencha NF e SEQ se disponíveis.');
    $('convFiscal').hidden = target === 'TRC';
    $('convNF').value = '';
    $('convSEQ').value = '';
    $('convMsg').textContent = '';
    $('conversao').showModal();
    msg();
  } catch (e) {
    if (token === activeToken) msg(e.message, true);
  } finally {
    setBusy(false);
  }
}
$('cancelarConv').addEventListener('click', () => {
  if (!busy) {
    conversion = null;
    $('conversao').close();
  }
});
$('conversao').addEventListener('cancel', (e) => {
  if (busy) e.preventDefault();
  else conversion = null;
});
$('convForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || !token || !conversion || !canConvert(conversion.r)) return;
  const { r, revisao, target } = conversion,
    activeToken = token,
    nf = target === 'DEV' ? $('convNF').value.replace(/^0+$/, '') : '',
    seq = target === 'DEV' ? $('convSEQ').value : '';
  if (!portalValidarNumeroFiscal(nf) || !portalValidarNumeroFiscal(seq)) {
    $('convMsg').textContent = 'Informe apenas até 12 dígitos.';
    return;
  }
  setBusy(true);
  $('convMsg').textContent = 'Convertendo...';
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_converter_dev_trc',
      { p_protocolo: r.protocolo, p_revisao: revisao, p_tipo: target, p_nf: nf, p_seq: seq },
      true
    );
    if (token !== activeToken) return;
    if (
      data?.sucesso !== true ||
      data.tipo !== target ||
      data.protocoloAnterior !== r.protocolo ||
      typeof data.protocolo !== 'string' ||
      !data.protocolo.startsWith(target + '-')
    )
      throw Error('Resposta inesperada.');
    conversion = null;
    $('conversao').close();
    await refreshAfterWrite(
      r.loja,
      target,
      'Conversão confirmada: ' + r.protocolo + ' → ' + data.protocolo,
      activeToken
    );
  } catch (e) {
    if (token !== activeToken) return;
    conversion = null;
    $('conversao').close();
    try {
      await page(filters, [null]);
    } catch {}
    if (token === activeToken)
      msg(
        e.code === '40001'
          ? 'Registro alterado por outro usuário. Abra novamente.'
          : e.code === '23514'
            ? 'Conversão bloqueada: existe estorno vinculado.'
            : 'Não foi possível confirmar a conversão. Confira a modalidade e o pedido na listagem antes de repetir.',
        true
      );
  } finally {
    setBusy(false);
  }
});

// SQL 16: edição completa, com revisão otimista e identidade fixa.
let editSelected = null;
const ed = (id) => $('ed_' + id);
function syncEditControls() {
  ed('novaCampos').disabled = busy;
  ed('salvarNova').disabled = busy || !editSelected;
  ed('cancelarNova').disabled = busy;
  ed('novaTipo').disabled = busy;
  ed('novaLoja').disabled = true;
}
function clearEditSession() {
  editSelected = null;
  if (ed('nova').open) ed('nova').close();
  ed('novaForm').reset();
  ed('novaLoja').replaceChildren();
  ed('novaMsg').textContent = '';
  $('edRegistro').textContent = '';
}
for (const id of ['novaTipo', 'compraInteira', 'entregueLoja'])
  ed(id).addEventListener('change', () => updateNewFields('ed_'));
function fillEdit(r, data) {
  const d = portalValidarRespostaEdicao(r, data);
  ed('novaForm').reset();
  const motivo = ed('novoMotivo');
  for (const opt of motivo.querySelectorAll('[data-legado-dev813]')) opt.remove();
  if (d.motivo && !Array.from(motivo.options).some((o) => o.value === d.motivo)) {
    const opt = new Option(d.motivo, d.motivo);
    opt.dataset.legadoDev813 = '1';
    motivo.add(opt);
  }
  ed('novaTipo').value = r.tipo;
  ed('novaLoja').replaceChildren(new Option(r.loja, r.loja));
  for (const [id, val] of Object.entries({
    novoPedido: d.numeroPedido,
    novoCliente: d.cliente.nome,
    novoCpf: d.cliente.cpf,
    novoTelefone: d.cliente.telefone,
    novoMotivo: d.motivo,
    novaObs: d.observacao,
    novoNF: d.nfPedido ?? '',
    novoSEQ: d.sequenciaCliente ?? '',
    itensTexto: d.produtos.map((x) => x.sku + ';' + x.quantidade).join('\n'),
  }))
    ed(id).value = val;
  catResetEdit.seed(d.produtos);
  ed('compraInteira').checked = d.compraInteira;
  ed('entregueLoja').checked = d.entregueEmLoja;
  for (const k of addressKeys)
    ed('end_' + k).value = typeof d.endereco[k] === 'string' ? d.endereco[k] : '';
  updateNewFields('ed_');
  syncEditControls();
  $('edRegistro').textContent = r.protocolo + ' · ' + r.loja;
  ed('novaMsg').textContent = '';
  editSelected = { r, revisao: data.revisao };
}
function editPayload() {
  return portalDadosEdicaoSolicitacao(readNew('ed_'), editSelected);
}
async function askEdit(r) {
  if (busy || !token || !canConvert(r)) return;
  const activeToken = token;
  setBusy(true);
  msg('Carregando solicitação...');
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_ler_edicao_dev_trc',
      { p_protocolo: r.protocolo },
      true
    );
    if (token !== activeToken) return;
    fillEdit(r, data);
    ed('nova').showModal();
    msg();
  } catch (e) {
    if (token === activeToken) {
      clearEditSession();
      if (e.status === 401) {
        clearSession();
        msg('Sessão inválida. Entre novamente.', true);
      } else
        msg(
          e.code === '42501'
            ? 'Edição indisponível: confira o status, a loja e se existe estorno vinculado.'
            : e.message,
          true
        );
    }
  } finally {
    setBusy(false);
  }
}
ed('cancelarNova').addEventListener('click', () => {
  if (!busy) clearEditSession();
});
ed('nova').addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) clearEditSession();
});
// A validação nativa pode impedir o evento submit; neste caso, explicar o motivo na janela.
ed('novaForm').addEventListener('invalid', () => {
  ed('novaMsg').textContent =
    'Há um campo obrigatório vazio ou inválido. Confira o campo destacado antes de salvar.';
}, true);
ed('novaForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || !token || !editSelected || !canConvert(editSelected.r)) return;
  let payload;
  try {
    payload = editPayload();
  } catch (erro) {
    ed('novaMsg').textContent = erro.message;
    return;
  }
  const activeToken = token,
    r = editSelected.r;
  if (
    payload.p_tipo !== r.tipo &&
    !confirm(
      'Alterar modalidade de ' +
        labels[r.tipo] +
        ' para ' +
        labels[payload.p_tipo] +
        '? Um novo protocolo será gerado, mantendo o histórico da alteração.'
    )
  ) return;

  setBusy(true);
  ed('novaMsg').textContent = 'Salvando alterações...';
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_editar_solicitacao_dev813',
      payload,
      true
    );
    if (token !== activeToken) return;
    if (
      data?.sucesso !== true ||
      (payload.p_tipo === r.tipo
        ? data.protocolo !== r.protocolo
        : data.protocoloAnterior !== r.protocolo ||
          typeof data.protocolo !== 'string' ||
          !data.protocolo.startsWith(payload.p_tipo + '-')) ||
      typeof data.alterado !== 'boolean' ||
      !/^[a-f0-9]{32}$/.test(data.revisao ?? '')
    ) throw Error('Resposta inesperada.');

    // Verifica no próprio banco a modalidade e o endereço retornados pela gravação.
    // Falha de releitura NÃO autoriza repetir automaticamente uma edição já processada.
    let confirmado = false;
    try {
      const { data: leitura } = await post(
        '/rest/v1/rpc/bigmais_exp_ler_edicao_dev_trc',
        { p_protocolo: data.protocolo },
        true
      );
      if (token !== activeToken) return;
      confirmado = portalConfirmarPersistenciaEdicao(payload, data, leitura);
    } catch {}
    if (token !== activeToken) return;

    clearEditSession();
    await refreshAfterWrite(
      r.loja,
      payload.p_tipo,
      confirmado
        ? data.alterado
          ? 'Alterações salvas e conferidas: ' + data.protocolo + '.'
          : 'Nenhuma alteração necessária. Registro conferido.'
        : 'O servidor respondeu à gravação, mas não foi possível confirmar a modalidade e o endereço. Confira a solicitação antes de repetir.',
      activeToken,
      !confirmado
    );
  } catch (erro) {
    if (token !== activeToken) return;
    if (erro.status === 401) {
      clearEditSession();
      clearSession();
      msg('Sessão inválida. Entre novamente e confira o registro antes de repetir.', true);
    } else {
      // Mantém o conteúdo digitado. Conflitos e resultados indeterminados exigem reabertura,
      // para não reenviar a mesma alteração com uma revisão possivelmente desatualizada.
      ed('novaMsg').textContent = portalMensagemErroEdicao(erro);
      if (erro.code !== '22023') editSelected = null;
    }
  } finally {
    setBusy(false);
  }
});

// SQL 18: criação de EST exclusivamente a partir de DEV concluída.
let estSelected = null;
function canRequestEst(r) {
  return portalPodeSolicitarEstorno(r, podeLoja);
}
function canEditEstDev815(r) {
  return portalPodeEditarEstorno(r, podeLoja);
}
function syncEstControls() {
  $('estCampos').disabled = busy;
  $('estSalvar').disabled = busy;
  $('estCancelar').disabled = busy;
}
function clearEstSession() {
  estSelected = null;
  $('estTitulo').textContent = 'Novo estorno';
  $('estNotaDev815').textContent =
    'Os dados do pedido e do cliente serão herdados da devolução. Nenhum pagamento será efetuado.';
  $('estSalvar').textContent = 'Salvar estorno';
  if ($('estorno').open) $('estorno').close();
  $('estForm').reset();
  $('estMotivo')
    .querySelectorAll('[data-herdado-dev7]')
    .forEach((x) => x.remove());
  for (const id of ['estNF', 'estSEQ']) {
    $(id).readOnly = false;
    $(id).value = '';
  }
  for (const id of ['estRegistro', 'estNFNota', 'estSEQNota', 'estMsg']) $(id).textContent = '';
}
function estPaymentFields() {
  const unpaid = $('estNaoPago').checked;
  $('estFinanceiro').hidden = unpaid;
  $('estZeroNota').hidden = !unpaid;
  for (const id of ['estPagamento', 'estValorPedido', 'estValorDevolvido']) {
    $(id).disabled = unpaid;
    $(id).required = !unpaid;
  }
}
$('estNaoPago').addEventListener('change', estPaymentFields);
function fillEst(r, d) {
  if (
    !d ||
    d.protocoloDevolucao !== r.protocolo ||
    d.loja !== r.loja ||
    d.pedido !== r.pedido ||
    !/^[a-f0-9]{32}$/.test(d.revisao ?? '') ||
    typeof d.nfPedido !== 'string' ||
    typeof d.sequenciaCliente !== 'string' ||
    !portalValidarNumeroFiscal(d.nfPedido) ||
    !portalValidarNumeroFiscal(d.sequenciaCliente) ||
    d.nfPendente !== (d.nfPedido === '') ||
    d.seqPendente !== (d.sequenciaCliente === '')
  )
    throw Error('Resposta fiscal inesperada. Confira o SQL 18 e os dados da devolução.');
  clearEstSession();
  estSelected = { r, d };
  $('estRegistro').textContent = r.protocolo + ' · ' + r.loja + ' · Pedido ' + (r.pedido ?? '—');
  for (const [id, value, pend] of [
    ['estNF', d.nfPedido, d.nfPendente],
    ['estSEQ', d.sequenciaCliente, d.seqPendente],
  ]) {
    $(id).value = value;
    $(id).readOnly = !pend;
    $(id + 'Nota').textContent = pend
      ? 'Pendente — preenchimento obrigatório.'
      : 'Importado da devolução — protegido.';
    $(id + 'Nota').classList.toggle('pendencia', pend);
  }
  $('estNaoPago').checked = false;
  $('estPagamento').value = '';
  $('estValorPedido').value = '';
  $('estValorDevolvido').value = '';
  $('estNFDev').value = '';
  $('estMotivo').value = 'Estorno de devolução';
  $('estObs').value = '';
  estPaymentFields();
}
// Valores em centavos inteiros, sem erros de ponto flutuante; usa o formato aceito pelo SQL 18.
function estPayload() {
  return portalDadosEstorno(estSelected, $);
}
async function askEditEstDev815(r) {
  if (busy || !token || !canEditEstDev815(r)) return;
  const active = token;
  setBusy(true);
  msg('Carregando estorno...');
  try {
    const { data: d } = await post(
      '/rest/v1/rpc/bigmais_exp_ler_edicao_estorno_dev815',
      { p_protocolo: r.protocolo },
      true
    );
    if (token !== active) return;
    if (
      !d ||
      d.protocolo !== r.protocolo ||
      d.tipo !== 'EST' ||
      d.status !== r.status ||
      d.loja !== r.loja ||
      !portalValidarCodigoHexadecimal(d.revisao) ||
      typeof d.pedidoNaoPago !== 'boolean'
    )
      throw Error('Registro alterado ou indisponível. Atualize a consulta.');
    clearEstSession();
    estOrigemDev6 = false;
    const fiscal = {
      ...d,
      nfPedido: d.nfHerdada || '',
      sequenciaCliente: d.seqHerdada || '',
      nfPendente: !d.nfHerdada,
      seqPendente: !d.seqHerdada,
    };
    estSelected = { r, d: fiscal, editar: true };
    $('estTitulo').textContent = 'Editar solicitação de estorno';
    $('estSalvar').textContent = 'Salvar alterações';
    $('estRegistro').textContent =
      r.protocolo +
      ' · ' +
      r.loja +
      ' · Pedido ' +
      r.pedido +
      ' · ' +
      r.status +
      (d.protocoloDevolucao ? ' · Ref: ' + d.protocoloDevolucao : '');
    $('estNotaDev815').textContent =
      r.status === 'Aguardando Financeiro'
        ? 'O estorno já foi encaminhado. Se alterar os dados, informe o Financeiro e utilize a prévia de e-mail atualizada. O status será mantido.'
        : 'Edite os dados do estorno. O protocolo, a devolução vinculada e o status serão mantidos.';
    for (const [id, v, herdado] of [
      ['estNF', String(d.nfPedido || '').replace(/^0+$/, ''), d.nfHerdada],
      ['estSEQ', d.sequenciaCliente, d.seqHerdada],
    ]) {
      $(id).value = herdado || v || '';
      $(id).readOnly = !!herdado;
      $(id + 'Nota').textContent = herdado ? 'Importado da devolução — protegido.' : '';
      $(id + 'Nota').classList.remove('pendencia');
    }
    $('estNFDev').value = String(d.nfDevolucao || '').replace(/^0+$/, '');
    $('estNaoPago').checked = d.pedidoNaoPago;
    $('estPagamento').value = d.formaPagamento || '';
    $('estValorPedido').value = d.pedidoNaoPago
      ? ''
      : String(d.valorPedido || '').replace(/^R\$\s*/, '');
    $('estValorDevolvido').value = d.pedidoNaoPago
      ? ''
      : String(d.valorDevolvido || d.valorEstorno || '').replace(/^R\$\s*/, '');
    herdarEstDev7(d);
    estPaymentFields();
    previaEstDev6();
    $('estorno').showModal();
    msg();
  } catch (e) {
    if (token === active) {
      clearEstSession();
      if (e.status === 401) {
        clearSession();
        msg('Sessão inválida. Entre novamente.', true);
      } else
        msg(
          e.code === '42501' ? 'Edição indisponível: confira as permissões e o status.' : e.message,
          true
        );
    }
  } finally {
    setBusy(false);
  }
}
async function askEst(r, origem = false) {
  if (busy || !token || !canRequestEst(r)) return;
  const activeToken = token;
  setBusy(true);
  msg('Verificando elegibilidade da devolução...');
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_ler_criacao_estorno',
      { p_protocolo: r.protocolo },
      true
    );
    if (token !== activeToken) return;
    const { data: dev } = await post(
      '/rest/v1/rpc/bigmais_exp_documento52',
      { p_protocolo: r.protocolo },
      true
    );
    if (token !== activeToken) return;
    if (!dev || dev.protocolo !== r.protocolo || dev.revisao !== data.revisao)
      throw Error('Devolução alterada. Atualize a consulta.');
    fillEst(r, data);
    herdarEstDev7(dev);
    estOrigemDev6 = origem;
    $('estorno').showModal();
    previaEstDev6();
    msg();
  } catch (e) {
    if (token !== activeToken) return;
    clearEstSession();
    if (e.status === 401) {
      clearSession();
      msg('Sessão inválida. Entre novamente.', true);
    } else
      msg(
        e.code === '42501'
          ? 'Devolução indisponível: pode existir estorno ativo ou faltar permissão.'
          : e.message,
        true
      );
  } finally {
    setBusy(false);
  }
}
function voltarEstornoDev6() {
  if (busy) return;
  clearEstSession();
  estOrigemDev6 = false;
  // O seletor permanece aberto por baixo; não recriar nem limpar sua busca.
}
$('estCancelar').addEventListener('click', voltarEstornoDev6);
$('estorno').addEventListener('cancel', (e) => {
  e.preventDefault();
  voltarEstornoDev6();
});
$('estForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (
    busy ||
    !token ||
    !estSelected ||
    !(estSelected.editar ? canEditEstDev815(estSelected.r) : canRequestEst(estSelected.r))
  )
    return;
  let payload;
  try {
    payload = estPayload();
  } catch (e) {
    $('estMsg').textContent = e.message;
    return;
  }
  const r = estSelected.r,
    activeToken = token,
    editar = estSelected.editar === true,
    veioDoSeletor = estOrigemDev6 && $('escolherEstDev6').open;
  if (editar) {
    if (
      r.status === 'Aguardando Financeiro' &&
      !confirm(
        'Salvar alterações no estorno já encaminhado ao Financeiro? Informe o Financeiro sobre os dados atualizados antes do pagamento.'
      )
    )
      return;
    setBusy(true);
    $('estMsg').textContent = 'Salvando alterações...';
    try {
      const { data } = await post('/rest/v1/rpc/bigmais_exp_editar_estorno_dev815', payload, true);
      if (token !== activeToken) return;
      if (
        data?.sucesso !== true ||
        data.protocolo !== r.protocolo ||
        data.status !== r.status ||
        !portalValidarCodigoHexadecimal(data.revisao)
      )
        throw Error('Resultado não confirmado.');
      clearEstSession();
      await refreshAfterWrite(
        r.loja,
        'EST',
        data.alterado
          ? 'Estorno atualizado.' +
              (r.status === 'Aguardando Financeiro'
                ? ' Informe o Financeiro e utilize a prévia atualizada.'
                : '')
          : 'Nenhuma alteração necessária.',
        activeToken
      );
    } catch (err) {
      if (token === activeToken) {
        if (err.code === '22023') $('estMsg').textContent = 'Confira NF, SEQ, motivo e valores.';
        else {
          clearEstSession();
          if (err.status === 401) {
            clearSession();
            msg('Sessão inválida. Entre novamente.', true);
          } else {
            try {
              await page(filters, [null]);
            } catch {}
            if (token === activeToken)
              msg(
                err.code === '40001'
                  ? 'Registro alterado. Reabra a edição.'
                  : err.code === '42501'
                    ? 'Edição não autorizada ou estorno já finalizado.'
                    : 'Não foi possível confirmar a alteração. Confira o histórico.',
                true
              );
          }
        }
      }
    } finally {
      setBusy(false);
    }
    return;
  }
  let atualizarSeletor = false;
  setBusy(true);
  $('estMsg').textContent = 'Criando estorno...';
  try {
    const { data } = await post('/rest/v1/rpc/bigmais_exp_criar_estorno', payload, true);
    if (token !== activeToken) return;
    if (
      data?.sucesso !== true ||
      data.status !== 'Em andamento' ||
      data.protocoloDevolucao !== r.protocolo ||
      typeof data.protocolo !== 'string' ||
      !/^EST-\d{6}-\d{4,9}$/.test(data.protocolo)
    )
      throw Error('Resposta inesperada.');
    clearEstSession();
    atualizarSeletor = veioDoSeletor;
    estOrigemDev6 = false;
    await refreshAfterWrite(
      r.loja,
      'EST',
      'Estorno ' +
        data.protocolo +
        ' criado a partir de ' +
        r.protocolo +
        '. Nenhum pagamento efetuado.',
      activeToken
    );
  } catch (e) {
    if (token !== activeToken) return;
    if (e.code === '22023') {
      $('estMsg').textContent =
        'Dados rejeitados pelo servidor. Confira NF, SEQ, forma de pagamento e valores.';
    } else {
      clearEstSession();
      atualizarSeletor = veioDoSeletor;
      estOrigemDev6 = false;
      if (e.status === 401) {
        clearSession();
        msg('Sessão inválida. Entre novamente e confira o estorno antes de repetir.', true);
      } else {
        try {
          await page(filters, [null]);
        } catch {}
        if (token === activeToken)
          msg(
            e.code === '23505'
              ? 'Já existe estorno ativo para esta devolução. Consulte os estornos.'
              : e.code === '40001'
                ? 'Devolução alterada. Abra novamente para conferir os dados.'
                : e.code === '42501'
                  ? 'Operação não autorizada ou devolução indisponível.'
                  : 'Não foi possível confirmar a criação. Confira os estornos antes de tentar novamente.',
            true
          );
      }
    }
  } finally {
    setBusy(false);
  }
  if (
    atualizarSeletor &&
    token === activeToken &&
    temAcao('criar_estorno') &&
    $('escolherEstDev6').open
  )
    await consultaEstDev6();
});

// Integracao com servidor Google: nunca envia chave elevada ao navegador.
let pdfSelected = null,
  pdfRevision = null,
  pdfUrl = null;
function canFinishPdf(r) {
  return portalPodeConcluirEstorno(r, podeLoja);
}
function canDownloadPdf(r) {
  return portalPodeBaixarComprovante(r, podeLoja);
}
function clearPdfSession() {
  limparWhatsDev8('pdf');
  pdfArquivoDev8 = null;
  pdfSelected = null;
  pdfRevision = null;
  if (pdfUrl) {
    URL.revokeObjectURL(pdfUrl);
    pdfUrl = null;
  }
  $('pdfLink').removeAttribute('href');
  $('pdfLink').removeAttribute('download');
  $('pdfTexto').value = '';
  $('pdfAcompanhamentoCliente').replaceChildren();
  $('pdfForm').reset();
  $('pdfResultado').hidden = true;
  if ($('pdfDialog').open) $('pdfDialog').close();
}
function pdfMsg(t, e = false) {
  $('pdfMsg').textContent = t;
  $('pdfMsg').classList.toggle('erro', e);
}
function pdfRpc(method, payload) {
  return edgeDev(
    method === 'finish' ? 'concluirPortalExperimental' : 'baixarPortalExperimental',
    payload
  );
}
async function openPdf(r) {
  if (busy || !token || (!canFinishPdf(r) && !canDownloadPdf(r))) return;
  clearPdfSession();
  pdfSelected = r;
  const active = token;
  $('pdfTitulo').textContent = canFinishPdf(r)
    ? 'Concluir estorno com PDF'
    : 'Comprovante e mensagem';
  $('pdfRegistro').textContent = `${r.protocolo} · ${r.loja} · Pedido ${r.pedido ?? '—'}`;
  $('pdfForm').hidden = !canFinishPdf(r);
  pdfMsg('Verificando permissões...');
  $('pdfDialog').showModal();
  setBusy(true);
  $('pdfFechar').disabled = true;
  $('pdfSalvar').disabled = true;
  try {
    if (canFinishPdf(r)) {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_preparar_comprovante',
        { p_protocolo: r.protocolo },
        true
      );
      if (token !== active || pdfSelected !== r) return;
      portalValidarPreparacaoComprovante(r, data);
      pdfRevision = data.revisao;
      pdfMsg(
        r.estorno_historico
          ? 'Confira os dados originais do estorno e o comprovante antes de concluir. Nenhum pagamento será efetuado.'
          : 'Selecione o comprovante PDF. Nenhum pagamento será efetuado.'
      );
    } else {
      const data = await pdfRpc('download', { token: active, protocolo: r.protocolo });
      if (token !== active || pdfSelected !== r) return;
      const raw = portalDecodificarComprovante(r, data, atob);
      pdfUrl = URL.createObjectURL(
        new Blob([Uint8Array.from(raw, (c) => c.charCodeAt(0))], { type: 'application/pdf' })
      );
      $('pdfLink').href = pdfUrl;
      $('pdfLink').download = data.nome;
      pdfArquivoDev8 = new File([Uint8Array.from(raw, (c) => c.charCodeAt(0))], data.nome, {
        type: 'application/pdf',
      });
      $('pdfTexto').value = data.mensagem;
      $('pdfResultado').hidden = false;
      pdfMsg('Comprovante privado validado.');
      try {
        const { data: o } = await post(
          '/rest/v1/rpc/bigmais_exp_documento52',
          { p_protocolo: r.protocolo },
          true
        );
        if (token !== active || pdfSelected !== r) return;
        portalValidarMensagemComprovante(r, o);
        const m = devComMontar(o, 'whatsapp');
        if (!m) throw Error('Mensagem indisponível.');
        $('pdfTexto').value = m.texto + '\n\nSegue o comprovante em PDF.';
        await portalAcaoConsultaCliente($('pdfAcompanhamentoCliente'), r, active, $('pdfDialog'));
        if (token !== active || pdfSelected !== r || !$('pdfDialog').open) return;
        prepararWhatsDev8('pdf', o, active);
      } catch (e) {
        if (token === active && pdfSelected === r)
          pdfMsg('PDF disponível. Não foi possível preparar a mensagem: ' + e.message, true);
      }
    }
  } catch (e) {
    if (token === active) pdfMsg(e.message, true);
  } finally {
    setBusy(false);
    $('pdfFechar').disabled = false;
    syncPdfDev8();
  }
}
$('pdfForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || !token || !pdfSelected || !pdfRevision || !canFinishPdf(pdfSelected)) return;
  const r = pdfSelected,
    active = token,
    rev = pdfRevision,
    file = $('pdfArquivo').files[0];
  let concluido = false;
  if (!portalArquivoComprovanteValido(file, () => $('pdfAceiteDev8').checked)) {
    pdfMsg(
      'Selecione um PDF de até 10 MiB e confirme que a operação não poderá ser desfeita.',
      true
    );
    return;
  }
  setBusy(true);
  $('pdfFechar').disabled = true;
  $('pdfSalvar').disabled = true;
  pdfMsg('Validando e armazenando o comprovante...');
  try {
    const encoded = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(new Error('Falha na leitura do arquivo.'));
      reader.readAsDataURL(file);
    });
    if (token !== active || pdfSelected !== r) return;
    const data = await pdfRpc('finish', {
      token: active,
      protocolo: r.protocolo,
      revisao: rev,
      confirmacao: 'PROD',
      pdf: encoded,
    });
    if (token !== active || pdfSelected !== r) return;
    portalValidarConclusaoComprovante(r, data);
    concluido = true;
    clearPdfSession();
    try {
      await page(filters || currentFilters(), [null]);
      msg('Estorno concluído e PDF registrado: ' + r.protocolo);
    } catch (_) {
      msg('Conclusão confirmada. Atualize a consulta para ver o novo status.');
    }
  } catch (e) {
    if (token === active) pdfMsg(e.message + ' Confira o status antes de repetir.', true);
  } finally {
    setBusy(false);
    $('pdfFechar').disabled = false;
    syncPdfDev8();
  }
  if (concluido && token === active && !busy)
    await openPdf({ ...r, status: 'Concluída', comprovante_disponivel: true });
});
$('pdfFechar').addEventListener('click', () => {
  if (!busy) clearPdfSession();
});
$('pdfDialog').addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) clearPdfSession();
});
$('pdfCopiar').addEventListener('click', async () => {
  if (!pdfUrl) return;
  try {
    await navigator.clipboard.writeText($('pdfTexto').value);
    pdfMsg('Prévia de mensagem copiada.');
  } catch (_) {
    $('pdfTexto').focus();
    $('pdfTexto').select();
    pdfMsg('Pressione Ctrl+C para copiar.');
  }
});
window.addEventListener('pagehide', () => {
  if (pdfUrl) URL.revokeObjectURL(pdfUrl);
});

// 027: consulta de entregas. O servidor 026 decide todas as permissoes.
let entFilters = null,
  entCursors = [null],
  entNext = null,
  entLojas = [],
  entAcesso = null;
const entInt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const entMoney = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const entFields = [
  'entInicio',
  'entFim',
  'entLoja',
  'entId',
  'entBuscaHistoricoDev2',
  'entConsultar',
  'entLimpar',
];
function entMsg(t = '', error = false) {
  $('entMensagem').textContent = t;
  $('entMensagem').classList.toggle('erro', error);
}
function syncEntControls() {
  syncDoc53();
  gestaoEquipeColaboradores.sync();
  gestaoAgendaReal.sync();
  if (!$('painelHome54').hidden) renderHome54();
  $('semModulos48').hidden = !token || !!permissions?.acoes?.length || minDisponivel48;
  $('tabSolicitacoes').hidden = !temAcao('consultar');
  $('tabEntregas').hidden = !temAcao('consultar_entregas');
  $('tabProdutos').hidden = !temAcao('consultar_produtos');
  $('tabDashboard').hidden = !podeAbrirDashboard();
  if (!podeAbrirDashboard() && !$('painelDashboard').hidden) {
    $('painelDashboard').hidden = true;
    gestaoDashboard.fechar();
  }
  for (const id of ['tabSolicitacoes', 'tabEntregas', 'tabProdutos', 'tabDashboard', 'tabMinhas48']) $(id).disabled = busy;
  for (const id of entFields) $(id).disabled = busy || entAcesso === false;
  $('entPessoasAlternar').disabled = busy || entAcesso === false;
  if (busy || entAcesso === false || !token || !temAcao('consultar_entregas')) fecharHistDev2();
  $('entAnterior').disabled = busy || entAcesso === false || entCursors.length < 2 || !entFilters;
  $('entProxima').disabled = busy || entAcesso === false || !entNext || !entFilters;
  for (const b of $('entLinhas').querySelectorAll('button')) b.disabled = busy;
  syncEntEditor();
  syncEnt31();
}
function setModule(deliveries) {
  moduloNovidadesAtual = deliveries === 'home' ? 'home' : deliveries === false ? 'solicitacoes' : deliveries === true ? 'entregas' : deliveries === 'ac' || deliveries === 'cad' ? 'acessos' : String(deliveries || 'home');
  novidadesPortal.atualizarEscopo();
  const podeAbrirProdutos = deliveries === 'produtos' && !!token && temAcao('consultar_produtos');
  const dashboardVisivel = deliveries === 'dashboard' && podeAbrirDashboard();
  $('painelDashboard').hidden = !dashboardVisivel;
  if (dashboardVisivel) gestaoDashboard.abrir();
  else gestaoDashboard.fechar();
  $('painelProdutos').hidden = !podeAbrirProdutos;
  if (podeAbrirProdutos) gestaoProdutos.abrir();
  else gestaoProdutos.fechar();
  if (deliveries !== 'producao') fecharAcessoColetor();
  $('painelAgendaReal').hidden = deliveries !== 'agenda' || !temAcao('consultar_agenda');
  $('agendaRealNovo').hidden = !temAcao('gerenciar_eventos') || !temAcao('consultar_colaboradores');
  if ($('painelAgendaReal').hidden) gestaoAgendaReal.limpar();
  $('painelColaboradoresReal').hidden =
    deliveries !== 'colaboradores' || !temAcao('consultar_colaboradores');
  if ($('painelColaboradoresReal').hidden) gestaoEquipeColaboradores.limpar();
  else gestaoEquipeColaboradores.sync();
  if (deliveries !== 'coletor') fecharColetorDev();
  $('painelColetorDev').hidden = deliveries !== 'coletor';
  $('painelHorasIntegrado').hidden = deliveries !== 'horas';
  if (deliveries !== 'producao' && !$('painelProducao').hidden) fecharPreviaProducaoV1();
  $('painelProducao').hidden = deliveries !== 'producao' || !producaoAbasPermitidas().length;
  guardarModuloDev83(deliveries);
  if (deliveries !== true) limpaRelDev2();
  if (deliveries !== 'min') clearMinSession();
  $('painelHome54').hidden = deliveries !== 'home';
  if (deliveries !== 'home') previaAgendaHome.limpar();
  $('tabHome54').classList.toggle('sec', deliveries !== 'home');
  $('tabHome54').setAttribute('aria-pressed', String(deliveries === 'home'));
  if (deliveries === 'home') renderHome54();
  const ac = deliveries === 'ac' || deliveries === 'cad',
    cad = ac && cadAdmin();
  if (!cad) cadClear();
  if (!ac) acClear();
  $('painelAcessos').hidden = !ac;
  cadSyncPanels();
  $('painelEntregas').hidden = deliveries !== true;
  if (deliveries !== true) fecharHistDev2();
  $('painelSolicitacoes').hidden = deliveries !== false || !temAcao('consultar');
  for (const [id, active] of [
    ['tabSolicitacoes', deliveries === false],
    ['tabEntregas', deliveries === true],
    ['tabProdutos', podeAbrirProdutos],
    ['tabDashboard', dashboardVisivel],
    ['tabCadastros', cad],
    ['tabAcessos', ac],
    ['tabMinhas48', deliveries === 'min'],
  ]) {
    $(id).classList.toggle('sec', !active);
    $(id).setAttribute('aria-pressed', String(active));
  }
}
function entDefaultDates() {
  // Periodo conhecido da massa ficticia; livremente editavel.
  const hoje = hoje59();
  $('entInicio').value = hoje.slice(0, 8) + '01';
  $('entFim').value = hoje;
}
function entClearRows() {
  entFilters = null;
  entCursors = [null];
  entNext = null;
  $('entLinhas').replaceChildren();
  $('entTabela').hidden = true;
  $('entResumoFiltro').textContent = 'Consulte o histórico para exibir os totais.';
  $('entQuantidadeRotulo').textContent = 'Quantidade de entregas';
  $('entQuantidadeRotulo').title =
    'Soma das entregas dos motoristas, sem duplicar a participação dos ajudantes';
  for (const id of ['entTotal', 'entQuantidade', 'entComissao', 'entTempo', 'entPagina'])
    $(id).textContent = '—';
}
function resetEntregas() {
  clearEnt31();
  clearEntEditor();
  entClearRows();
  entLojas = [];
  entAcesso = null;
  $('entLoja').replaceChildren(new Option('Minhas lojas', ''));
  $('entId').value = '';
  $('entBuscaHistoricoDev2').value = '';
  histPeopleDev2.clear();
  fecharHistDev2();
  $('entPessoasDev2').replaceChildren();
  $('entPessoasAviso').textContent = '';
  for (const id of ['pdf-loja', 'rh-loja', 'pdf-entregador']) $(id).replaceChildren();
  for (const id of ['pdf-inicio', 'pdf-fim', 'rh-mes']) $(id).value = '';
  limpaRelDev2();
  entDefaultDates();
  entMsg();
  setModule(false);
  syncEntControls();
}
function entReadFilters() {
  return portalLerFiltrosEntregas($);
}
function entValidate(d) {
  return portalValidarConsultaEntregas(d);
}
function entResumo(d, f) {
  return portalResumoEntregas(d, f, histPeopleDev2);
}
function entFiltroInclui(f, p, loja) {
  return portalFiltroIncluiEntrega(f, p, loja);
}
function entRender(d, ms) {
  const resumo = entResumo(d, entFilters);
  $('entResumoFiltro').textContent = resumo.escopo;
  $('entQuantidadeRotulo').textContent = resumo.rotulo;
  $('entQuantidadeRotulo').title = resumo.descricao;
  $('entTotal').textContent = entInt.format(Number(d.totalLancamentos));
  $('entQuantidade').textContent = entInt.format(resumo.quantidade);
  $('entComissao').textContent = entMoney.format(Number(d.totalComissao));
  $('entTempo').textContent = ms + ' ms';
  const frag = document.createDocumentFragment();
  for (const r of d.registros) {
    const tr = document.createElement('tr');
    for (const [field, val] of [
      ['data', r.data.split('-').reverse().join('/')],
      ['loja', r.loja],
      ['entregador_nome', r.entregador_nome],
      ['entregador_chapa', r.entregador_chapa],
      ['funcao', r.funcao],
      ['tarifa_unitaria', entMoney.format(Number(r.tarifa_unitaria))],
      ['quantidade', entInt.format(Number(r.quantidade))],
      ['valor_comissao', entMoney.format(Number(r.valor_comissao))],
    ]) {
      const td = document.createElement('td');
      if (field === 'entregador_nome') {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'entFiltroNome';
        b.textContent = val || r.entregador_id;
        b.title = 'Filtrar por ' + r.entregador_id;
        b.addEventListener('click', () => {
          if (busy || !entFilters) return;
          $('entId').value = r.entregador_id;
          $('entBuscaHistoricoDev2').value = histLabelDev2(r);
          entSubmit();
        });
        td.append(b);
      } else {
        td.textContent = val ?? '—';
        if (['tarifa_unitaria', 'quantidade', 'valor_comissao'].includes(field))
          td.className = 'entNumerico';
      }
      tr.append(td);
    }
    const actions = document.createElement('td');
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'sec';
    edit.textContent = 'Editar lançamento';
    edit.addEventListener('click', () => openEntEditor(r));
    if (podeLoja('editar_entregas', r.loja)) actions.append(edit);
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'sec';
    del.textContent = 'Excluir lançamento';
    del.addEventListener('click', () => openEntDelete(r));
    if (podeLoja('excluir_entregas', r.loja)) actions.append(del);
    if (!actions.hasChildNodes()) actions.textContent = '—';
    tr.append(actions);
    frag.append(tr);
  }
  $('entLinhas').replaceChildren(frag);
  $('entTabela').hidden = d.registros.length === 0;
  $('entPagina').textContent = `Página ${entCursors.length} · ${d.registros.length} registros`;
  entMsg(
    d.registros.length ? '' : 'Nenhum lançamento encontrado no período e filtros selecionados.'
  );
}
async function entQuery(f, cs, editorDefaults = null, refresh = false) {
  if (busy || !token || entAcesso === false) return;
  const active = token,
    cur = cs.at(-1);
  setBusy(true);
  if (!refresh) entClearRows();
  if (!refresh) entMsg('Consultando entregas...');
  try {
    const { data, ms } = await post(
      '/rest/v1/rpc/bigmais_exp_consultar_entregas',
      {
        ...f,
        p_cursor_data: cur?.data ?? null,
        p_cursor_id: cur?.id ?? null,
      },
      true
    );
    if (token !== active) return;
    entValidate(data);
    entAcesso = true;
    entLojas = data.lojas.slice();
    entFilters = f;
    entCursors = cs;
    entNext = data.proximoCursor;
    $('entLoja').replaceChildren(
      new Option(entLojas.length > 1 ? 'Todas as lojas autorizadas' : 'Minhas lojas', '')
    );
    for (const l of entLojas) $('entLoja').add(new Option(l, l));
    $('entInicio').value = f.p_inicio;
    $('entFim').value = f.p_fim;
    $('entId').value = f.p_entregador_id || '';
    $('entLoja').value = f.p_loja || '';
    addHistDev2(data.registros);
    entRender(data, ms);
    syncRelDev2();
    registrarAtualizacao6('ent');
    if (refresh) return true;
  } catch (e) {
    if (token !== active) return;
    if (!refresh || e.status === 401 || e.status === 403 || e.code === '42501') entClearRows();
    if (e.status === 401) {
      clearSession();
      msg('Sessão encerrada ou inválida. Entre novamente.', true);
    } else if (e.code === '42501' || e.status === 403) {
      entAcesso = false;
      entLojas = [];
      $('entLoja').replaceChildren(new Option('Sem acesso', ''));
      entMsg(
        'Seu perfil não possui autorização para consultar entregas. Nenhum dado foi exibido.',
        true
      );
    } else entMsg(e.message || 'Falha na consulta de entregas.', true);
    if (refresh) return false;
  } finally {
    setBusy(false);
  }
  if (
    token === active &&
    !$('painelEntregas').hidden &&
    entAcesso === true &&
    entFilters &&
    !entEditor &&
    temAcao('criar_entregas')
  )
    await openEntEditor(null, editorDefaults);
}
function entSubmit() {
  if (busy || !token || entAcesso === false) return;
  try {
    resolveHistDev2();
    fecharHistDev2();
    entQuery(entReadFilters(), [null]);
  } catch (e) {
    entMsg(e.message, true);
    syncEntControls();
  }
}
$('tabSolicitacoes').addEventListener('click', async () => {
  if (!busy && token && temAcao('consultar')) {
    setModule(false);
    msg();
    if (!filters) {
      setBusy(true);
      try {
        await page(currentFilters(), [null]);
      } catch (e) {
        msg(e.message, true);
      } finally {
        setBusy(false);
      }
    }
  }
});
$('tabEntregas').addEventListener('click', () => {
  if (busy || !token) return;
  const fromCad = !$('painelCadastros').hidden || !$('painelAcessos').hidden;
  setModule(true);
  msg();
  if (!$('entInicio').value) entDefaultDates();
  if (fromCad || (entAcesso === null && !entFilters)) entSubmit();
  else if (entAcesso === true && entFilters && !entEditor && temAcao('criar_entregas'))
    openEntEditor();
});
$('entForm').addEventListener('submit', (e) => {
  e.preventDefault();
  entSubmit();
});
$('entLimpar').addEventListener('click', () => {
  if (busy || entAcesso === false) return;
  entDefaultDates();
  $('entLoja').value = '';
  $('entId').value = '';
  $('entBuscaHistoricoDev2').value = '';
  entSubmit();
});
$('entAnterior').addEventListener('click', () => {
  if (entFilters && entCursors.length > 1) entQuery(entFilters, entCursors.slice(0, -1));
});
$('entProxima').addEventListener('click', () => {
  if (entFilters && entNext) entQuery(entFilters, [...entCursors, entNext]);
});
entDefaultDates();

// 029: gravacoes de entregas. Todas as permissoes e valores definitivos sao do SQL 28.
let entEditor = null,
  entCatalog = [],
  entCatalogReady = false;
function entEdMsg(t = '', error = false) {
  $('entEdMsg').textContent = t;
  $('entEdMsg').classList.toggle('erro', error);
}
function syncEntEditor() {
  const b = $('entNovoFuncionarioDev3');
  b.hidden =
    !podeCadastrarEntDev7() ||
    !temAcao('criar_entregas') ||
    $('painelEntregas').hidden ||
    $('portal').hidden;
  b.disabled = busy || !!entEditor?.uncertain || !!entEditor?.closed || !!entEditor?.original;
  $('entNova').hidden =
    entAcesso !== true || !entLojas.length || !temAcao('criar_entregas') || !!entEditor;
  $('entNova').disabled = busy || !entFilters;
  $('entEditorCampos').disabled = busy || !!entEditor?.uncertain || !!entEditor?.closed;
  $('entEdLoja').disabled = busy || !!entEditor?.original || !!entEditor?.uncertain;
  $('entEdSalvar').disabled =
    busy || !entEditor || !entCatalogReady || !!entEditor?.uncertain || !!entEditor?.closed;
  $('entEdCancelar').disabled = busy;
  $('rh57').hidden = !temAcao('emitir_relatorios') || !temAcao('consultar_entregas');
  $('rh57').disabled = busy || !entFilters || entAcesso !== true;
}
function clearEntEditor() {
  entEditor = null;
  entCatalog = [];
  entCatalogReady = false;
  resetEntBusca59();
  if ($('entEditor').open) $('entEditor').close();
  $('entEditorOrigem57').after($('entEditor'));
  $('entEditor').classList.remove('inline57');
  $('entEditorForm').reset();
  $('entEdLoja').replaceChildren();
  $('entEdPessoa').replaceChildren(new Option('Selecione', ''));
  for (const id of ['entEditorRegistro', 'entEdMsg']) $(id).textContent = '';
  for (const id of ['entEdTarifa', 'entEdComissao']) $(id).textContent = '—';
  $('entEdCancelar').textContent = 'Cancelar';
  $('entEdAutorDev2').value = '';
  $('entEdAutorDev2').placeholder = '';
}
function entTarifaPreview() {
  return portalTarifaLancamentoEntrega($, entCatalog, entEditor);
}
function entPreview() {
  portalPreviaComissaoEntrega($, entTarifaPreview, entMoney);
}
async function entLoadCatalog(context, preferred = '') {
  entCatalog = [];
  entCatalogReady = false;
  $('entEdPessoa').replaceChildren(new Option('Selecione', ''));
  entPreview();
  const loja = $('entEdLoja').value,
    active = token;
  if (!entLojas.includes(loja)) throw Error('Selecione uma loja autorizada.');
  const { data } = await post(
    '/rest/v1/rpc/bigmais_exp_entregadores_atuacao48',
    { p_loja: loja },
    true
  );
  if (token !== active || entEditor !== context) return false;
  if (
    !Array.isArray(data) ||
    data.some(
      (x) =>
        !x ||
        !portalValidarIdEntregador(x.id) ||
        typeof x.nome !== 'string' ||
        !portalValidarNumeroEntrega(x.tarifa) ||
        Number(x.tarifa) <= 0 ||
        Number(x.tarifa) > 10000
    ) ||
    new Set(data.map(portalChaveEntregador)).size !== data.length ||
    data.some((x) => !['Motorista', 'Ajudante'].includes(x.funcao))
  )
    throw Error('Catálogo inválido. Confira o SQL 48.');
  entCatalog = data;
  addHistDev2(
    data.map((x) => ({ entregador_id: x.id, entregador_nome: x.nome, entregador_chapa: x.chapa }))
  );
  for (const x of data)
    $('entEdPessoa').add(
      new Option(`${x.nome} · ${x.chapa ?? '—'} · ${x.funcao ?? '—'}`, portalChaveEntregador(x))
    );
  if (preferred) {
    const choices = data.filter(
      (x) => x.id === preferred && (!context.original || x.funcao === context.original.funcao)
    );
    if (choices.length === 1) $('entEdPessoa').value = portalChaveEntregador(choices[0]);
  }
  entCatalogReady = data.length > 0;
  filtraEnt59();
  entPreview();
  if (!data.length) entEdMsg('Nenhum entregador ativo autorizado para esta loja.', true);
  else if (preferred && !$('entEdPessoa').value)
    entEdMsg('Entregador original indisponível. Selecione outro autorizado.', true);
  else entEdMsg();
  return true;
}
async function openEntEditor(row = null, defaults = null) {
  if (
    busy ||
    !token ||
    entAcesso !== true ||
    !entFilters ||
    !entLojas.length ||
    !(row ? podeLoja('editar_entregas', row.loja) : temAcao('criar_entregas'))
  )
    return;
  if (
    entEditor?.uncertain &&
    !window.confirm(
      'Gravação anterior sem confirmação. Confira o registro antes de abrir outro. Continuar?'
    )
  )
    return;
  const active = token;
  clearEntEditor();
  const ctx = { original: null, key: crypto.randomUUID(), uncertain: false, closed: false };
  entEditor = ctx;
  $('entEditorTitulo').textContent = row ? 'Editar lançamento' : 'Lançamento de Entregas';
  $('entEdSalvar').textContent = row ? 'Salvar alterações' : '+ Lançar Entregas';
  resetEntBusca59();
  $('entEdSalvar').textContent = row ? 'Salvar alterações' : '+ Lançar Entregas';
  $('entEdCancelar').textContent = row ? 'Cancelar' : 'Limpar seleção';
  $('entEdAutorDev2').value = row ? '' : permissions?.nome?.trim() || 'Não disponível';
  $('entEdAutorDev2').placeholder = row ? 'Carregando responsável...' : '';
  $('entEditorRegistro').textContent = row ? row.id + ' · ' + row.loja : '';
  for (const l of entLojas) $('entEdLoja').add(new Option(l, l));
  $('entEdLoja').value =
    row?.loja ||
    (entLojas.includes(defaults?.loja) ? defaults.loja : null) ||
    entFilters.p_loja ||
    entLojas[0];
  $('entEdData').value = defaults?.data || hoje59();
  $('entEdQtd').value = '';
  $('entEdObs').value = '';
  const editor = $('entEditor');
  if (row) {
    $('entEditorOrigem57').after(editor);
    editor.classList.remove('inline57');
    editor.showModal();
  } else {
    $('entInline57').append(editor);
    editor.classList.add('inline57');
    editor.show();
  }
  setBusy(true);
  entEdMsg('Carregando dados...');
  try {
    if (row) {
      const { data: r } = await post(
        '/rest/v1/rpc/bigmais_exp_ler_entrega_edicao',
        { p_id: row.id },
        true
      );
      if (token !== active || entEditor !== ctx) return;
      if (
        !r ||
        r.id !== row.id ||
        r.loja !== row.loja ||
        !portalValidarIdEntregador(r.entregador_id) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(r.data) ||
        !/^[a-f0-9]{32}$/.test(r.revisao ?? '') ||
        typeof r.competenciaFechada !== 'boolean' ||
        !portalValidarNumeroEntrega(r.quantidade, true) ||
        !portalValidarNumeroEntrega(r.tarifa_unitaria)
      )
        throw Error('Resposta de edição inválida.');
      ctx.original = r;
      ctx.closed = r.competenciaFechada;
      $('entEdLoja').value = r.loja;
      $('entEdData').value = r.data;
      $('entEdQtd').value = String(r.quantidade);
      $('entEdObs').value = r.observacao ?? '';
      $('entEdAutorDev2').value = r.lancado_por || 'Não disponível';
      $('entEdAutorDev2').placeholder = '';
      if (ctx.closed) {
        entEdMsg('Competência fechada. Alterações bloqueadas.', true);
        return;
      }
    }
    await entLoadCatalog(ctx, ctx.original?.entregador_id || '');
  } catch (e) {
    if (token !== active || entEditor !== ctx) return;
    if (e.status === 401) {
      clearSession();
      msg('Sessão inválida. Entre novamente.', true);
    } else {
      ctx.closed = true;
      entEdMsg(e.code === '42501' ? 'Operação não autorizada.' : e.message, true);
    }
  } finally {
    setBusy(false);
  }
}
$('entNova').addEventListener('click', () => openEntEditor());
$('entEdPessoa').addEventListener('change', () => {
  entPreview();
  if ($('entEdPessoa').value && !$('entEdQtd').disabled) {
    $('entEdQtd').focus();
    $('entEdQtd').select();
  }
});
$('entEdQtd').addEventListener('input', entPreview);
$('entEdLoja').addEventListener('change', async () => {
  const ctx = entEditor,
    active = token;
  if (busy || !ctx || ctx.original || ctx.uncertain) return;
  setBusy(true);
  entEdMsg('Consultando entregadores...');
  try {
    await entLoadCatalog(ctx);
  } catch (e) {
    if (token === active && entEditor === ctx) {
      if (e.status === 401) {
        clearSession();
        msg('Sessão inválida. Entre novamente.', true);
      } else entEdMsg(e.message, true);
    }
  } finally {
    setBusy(false);
  }
});
function entEdPayload(ctx) {
  return portalDadosLancamentoEntrega(ctx, $, entCatalog, entLojas);
}
function entCancelEditor() {
  if (busy) return;
  const ctx = entEditor;
  if (
    ctx?.uncertain &&
    !window.confirm(
      'Gravação sem confirmação. Consulte o registro ' +
        (ctx.original?.id || 'exp-lanc-rpc-' + ctx.key) +
        ' antes de criar outro lançamento. Fechar?'
    )
  )
    return;
  if (ctx && !ctx.original && !ctx.uncertain && !ctx.closed) {
    $('entEdPessoa').value = '';
    $('entEdBusca59').value = '';
    $('entEdQtd').value = '';
    $('entEdObs').value = '';
    filtraEnt59();
    entPreview();
    return;
  }
  clearEntEditor();
  syncEntEditor();
}
$('entEdCancelar').addEventListener('click', entCancelEditor);
$('entEditor').addEventListener('cancel', (e) => {
  e.preventDefault();
  entCancelEditor();
});
$('entEditorForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const ctx = entEditor,
    active = token;
  if (busy || !active || !ctx || ctx.uncertain || ctx.closed || !entCatalogReady) return;
  let payload;
  try {
    payload = entEdPayload(ctx);
  } catch (e) {
    entEdMsg(e.message, true);
    return;
  }
  const expected = ctx.original?.id || 'exp-lanc-rpc-' + ctx.key,
    loja = ctx.original?.loja || payload.p_loja;
  const filtroAnterior = entFilters ? { ...entFilters } : entReadFilters(),
    paginaAnterior = entCursors.slice();
  setBusy(true);
  entEdMsg('Salvando lançamento...');
  let success = false,
    result;
  try {
    const { data } = await post(
      '/rest/v1/rpc/' +
        (ctx.original ? 'bigmais_exp_editar_entrega48' : 'bigmais_exp_criar_entrega48'),
      payload,
      true
    );
    if (token !== active || entEditor !== ctx) return;
    if (
      data?.sucesso !== true ||
      data.id !== expected ||
      !portalValidarNumeroEntrega(data.tarifa) ||
      !portalValidarNumeroEntrega(data.comissao) ||
      !/^[a-f0-9]{32}$/.test(data.revisao ?? '')
    )
      throw Error('Resposta inesperada.');
    success = true;
    result = data;
    clearEntEditor();
  } catch (e) {
    if (token !== active || entEditor !== ctx) return;
    if (e.status === 401) {
      clearSession();
      msg('Sessão inválida. Confira o registro antes de repetir: ' + expected, true);
    } else if (e.code === '22023')
      entEdMsg('Dados rejeitados pelo servidor. Confira os campos e o entregador.', true);
    else if (['40001', '23514', '42501'].includes(e.code)) {
      ctx.closed = true;
      entEdMsg(
        e.code === '40001'
          ? 'Outro usuário alterou o lançamento. Feche e abra novamente.'
          : e.code === '23514'
            ? 'Competência fechada ou regra de integridade. Alteração bloqueada.'
            : 'Operação não autorizada.',
        true
      );
    } else {
      ctx.uncertain = true;
      $('entEdCancelar').textContent = 'Fechar';
      entEdMsg(
        'Gravação não confirmada. Não repita antes de consultar o registro ' + expected + '.',
        true
      );
    }
  } finally {
    setBusy(false);
  }
  if (success && token === active) {
    const f = filtroAnterior;
    await entQuery(f, paginaAnterior, ctx.original ? null : { loja, data: payload.p_data });
    if (token === active && !ctx.original && entEditor) {
      $('entEdPessoa').value = '';
      $('entEdQtd').value = '';
      $('entEdObs').value = '';
      $('entEdData').value = payload.p_data;
      resetEntBusca59();
      filtraEnt59();
      entPreview();
      $('entEdBusca59').focus();
    }
    if (token === active)
      entMsg(
        'Lançamento confirmado: ' +
          expected +
          ' · Comissão ' +
          entMoney.format(Number(result.comissao)) +
          (entFilters
            ? entFiltroInclui(f, payload, loja)
              ? ''
              : ' · Registro fora do filtro atual do histórico. Altere o filtro para visualizá-lo.'
            : ' · Atualize a consulta para conferir.')
      );
  }
});

// 031: exclusao arquivada e fechamento mensal. Autorizacao definitiva sempre no SQL 30.
let entDeleteCtx = null,
  entCompCtx = null;
const entMonthValid = (m) =>
  typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && m >= '2000-01' && m <= '2100-12';
function ent31Admin() {
  return portalPodeFecharCompetencia(permissions, temAcao);
}
function ent31Msg(id, t = '', error = false) {
  $(id).textContent = t;
  $(id).classList.toggle('erro', error);
}
function ent31Error(e) {
  return portalMensagemErroCompetencia(e);
}
function syncEnt31() {
  $('entCompetencia').hidden = entAcesso !== true;
  $('entCompetencia').disabled = busy;
  $('entExCancelar').disabled = busy;
  $('entExConfirmar').disabled = busy || !entDeleteCtx?.ready || !!entDeleteCtx?.uncertain;
  $('entCompMes').disabled = busy;
  $('entCompConsultar').disabled = busy;
  $('entCompCancelar').disabled = busy;
  $('entCompAceite').disabled = busy;
  $('entCompLoja').disabled = busy;
  $('entCompMotivo').disabled = busy;
  const ctx = entCompCtx;
  const valido = !!ctx && !ctx.uncertain && ctx.mes === $('entCompMes').value + '-01' && ctx.loja === ($('entCompLoja').value || null);
  const can = valido && ctx.ready && temAcao('fechar_competencias');
  const reopen = valido && ctx.reopen && temAcao('fechar_competencias') && permissions?.perfil === 'admin';
  $('entCompFechar').hidden = !temAcao('fechar_competencias');
  $('entCompFechar').disabled = busy || !can || !$('entCompAceite').checked;
  $('entCompAceiteWrap').hidden = !can;
  $('entCompMotivoWrap').hidden = !reopen;
  $('entCompReabrir').hidden = !reopen;
  $('entCompReabrir').disabled = busy || !reopen || $('entCompMotivo').value.trim().length < 10;
}
function clearEntDelete() {
  entDeleteCtx = null;
  if ($('entExcluirDialog').open) $('entExcluirDialog').close();
  $('entExRegistro').textContent = '';
  ent31Msg('entExMsg');
}
function clearEntComp() {
  entCompCtx = null;
  if ($('entCompDialog').open) $('entCompDialog').close();
  $('entCompMes').value = '';
  resetEntCompResult();
}
function resetEntCompResult() {
  entCompCtx = null;
  $('entCompEstado').hidden = true;
  $('entCompEstado').textContent = '';
  $('entCompResumo').hidden = true;
  $('entCompAceite').checked = false;
  $('entCompMotivo').value = '';
  $('entCompProblemasWrap').hidden = true;
  $('entCompHistoricoWrap').hidden = true;
  $('entCompProblemas').replaceChildren();
  $('entCompHistorico').replaceChildren();
  for (const k of ['entCompTotal', 'entCompQtd', 'entCompValor']) $(k).textContent = '—';
  ent31Msg('entCompMsg');
}
function clearEnt31() {
  clearEntDelete();
  clearEntComp();
}
function ent31SessionError(e) {
  if (e.status === 401) {
    clearSession();
    msg('Sessão inválida. Entre novamente e confira o registro antes de repetir.', true);
    return true;
  }
  return false;
}
async function openEntDelete(row) {
  if (
    busy ||
    !token ||
    entAcesso !== true ||
    !entFilters ||
    !podeLoja('excluir_entregas', row.loja)
  )
    return;
  clearEntDelete();
  const active = token,
    ctx = { id: row.id, ready: false, uncertain: false };
  entDeleteCtx = ctx;
  $('entExRegistro').textContent = row.id + ' · ' + row.loja;
  $('entExcluirDialog').showModal();
  setBusy(true);
  ent31Msg('entExMsg', 'Consultando lançamento...');
  try {
    const { data: d } = await post(
      '/rest/v1/rpc/bigmais_exp_ler_exclusao_entrega',
      { p_id: row.id },
      true
    );
    if (token !== active || ctx !== entDeleteCtx) return;
    portalValidarExclusaoEntrega(row, d);
    $('entExRegistro').textContent =
      d.id +
      ' · ' +
      d.data.split('-').reverse().join('/') +
      ' · ' +
      d.loja +
      ' · ' +
      d.entregador_nome +
      ' · ' +
      entInt.format(Number(d.quantidade)) +
      ' entregas · ' +
      entMoney.format(Number(d.comissao));
    ctx.revisao = d.revisao;
    ctx.ready = !d.competenciaFechada;
    ent31Msg(
      'entExMsg',
      ctx.ready
        ? 'Confira os dados antes de confirmar.'
        : 'Competência fechada. Exclusão bloqueada.',
      !ctx.ready
    );
  } catch (e) {
    if (token === active && ctx === entDeleteCtx && !ent31SessionError(e))
      ent31Msg('entExMsg', ent31Error(e), true);
  } finally {
    setBusy(false);
  }
}
function cancelEntDelete() {
  if (busy) return;
  clearEntDelete();
  syncEnt31();
}
$('entExCancelar').addEventListener('click', cancelEntDelete);
$('entExcluirDialog').addEventListener('cancel', (e) => {
  e.preventDefault();
  cancelEntDelete();
});
$('entExConfirmar').addEventListener('click', async () => {
  const ctx = entDeleteCtx,
    active = token,
    f = entFilters,
    cs = entCursors.slice();
  if (busy || !active || !ctx?.ready || ctx.uncertain || !f) return;
  ctx.ready = false;
  setBusy(true);
  ent31Msg('entExMsg', 'Arquivando e excluindo...');
  let success = false;
  try {
    const { data: d } = await post(
      '/rest/v1/rpc/bigmais_exp_excluir_entrega',
      { p_id: ctx.id, p_revisao: ctx.revisao },
      true
    );
    if (token !== active || ctx !== entDeleteCtx) return;
    portalValidarResultadoExclusaoEntrega(ctx, d);
    success = true;
    clearEntDelete();
  } catch (e) {
    if (token !== active || ctx !== entDeleteCtx) return;
    if (!ent31SessionError(e)) {
      ctx.uncertain = true;
      ent31Msg(
        'entExMsg',
        ['42501', '40001', '23514', '22023'].includes(e.code)
          ? ent31Error(e)
          : 'Exclusão não confirmada. Consulte o lançamento ' +
              ctx.id +
              ' antes de tentar novamente.',
        true
      );
    }
  } finally {
    setBusy(false);
  }
  if (success && token === active) {
    await entQuery(f, cs);
    if (token === active && entFilters && cs.length > 1 && $('entLinhas').children.length === 0)
      await entQuery(f, cs.slice(0, -1));
    if (token === active)
      entMsg(
        'Exclusão confirmada e arquivada: ' +
          ctx.id +
          (entFilters ? '' : ' · Atualize a consulta para conferir.')
      );
  }
});
function exibirFechamentoMensal(d, ctx) {
  portalValidarFechamentoMensal(d, ctx.mes, ctx.loja);
  $('entCompEstado').hidden = false;
  $('entCompEstado').textContent = ctx.mes.slice(0,7).split('-').reverse().join('/')+' · '+(d.global?'Fechada globalmente':d.fechada?'Fechada':d.parcial?'Fechamentos por loja':'Aberta');
  $('entCompResumo').hidden = false;
  $('entCompTotal').textContent = entInt.format(Number(d.totalLancamentos));
  $('entCompQtd').textContent = entInt.format(Number(d.totalMotoristas));
  $('entCompValor').textContent = entMoney.format(Number(d.totalComissao));
  function linha(container, titulo, detalhe, acao) {
    const item = document.createElement('div');
    item.className = 'painel secao-original-dev';
    const strong = document.createElement('strong');
    strong.textContent = titulo;
    const info = document.createElement('p');
    info.textContent = detalhe;
    item.append(strong, info);
    if (acao) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sec'; b.textContent = 'Abrir lançamento';
      b.onclick = acao; item.append(b);
    }
    container.append(item);
  }
  $('entCompProblemas').replaceChildren();
  $('entCompProblemasWrap').hidden = !Number(d.totalInconsistencias);
  $('entCompProblemasResumo').textContent = d.totalInconsistencias+' lançamento(s) com inconsistência. '+(d.inconsistencias.length<Number(d.totalInconsistencias)?'Exibindo os primeiros '+d.inconsistencias.length+'.':'');
  for (const x of d.inconsistencias) {
    linha($('entCompProblemas'),(x.nome||'Entregador sem nome')+' · '+x.data.split('-').reverse().join('/')+' · '+x.loja,
      x.motivos.join(' · '),
      !d.fechada && entFilters && podeLoja('editar_entregas',x.loja) ? () => {
        if (busy || !token || entCompCtx !== ctx || !podeLoja('editar_entregas',x.loja)) return;
        clearEntComp(); syncEnt31(); openEntEditor({id:x.id,loja:x.loja});
      } : null);
  }
  $('entCompHistorico').replaceChildren();
  $('entCompHistoricoWrap').hidden = !d.historico.length;
  for (const x of d.historico) linha($('entCompHistorico'),(x.acao==='fechar'?'Fechamento':'Reabertura')+' · '+(x.loja||'Todas as lojas'),
    new Date(x.ocorrido_em).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})+' · '+x.ator+(x.justificativa?' · '+x.justificativa:''));
  ctx.ready = d.podeFechar;
  ctx.reopen = d.podeReabrir;
  ctx.revisao = d.revisao;
  ctx.revisaoFechamento = d.revisaoFechamento;
  const texto = d.fechada ? (d.integra===false?'Fechamento com divergência; solicite conferência administrativa.':d.global&&ctx.loja?'Fechamento global. Para reabrir, selecione Todas as lojas.':'Competência fechada. Alterações bloqueadas.') :
    d.parcial ? 'Há fechamentos por loja neste mês. Selecione a loja para concluir ou reabrir individualmente.' :
    Number(d.totalInconsistencias)>0 ? 'Corrija os lançamentos indicados antes de fechar.' :
    Number(d.totalLancamentos)===0 ? 'Nenhum lançamento nesta competência.' :
    d.podeFechar ? 'Confira os totais antes de confirmar o fechamento.' : 'Consulta disponível; fechamento não autorizado.';
  ent31Msg('entCompMsg',texto,Number(d.totalInconsistencias)>0 || d.integra===false);
}
$('entCompetencia').addEventListener('click', () => {
  if (busy || !token || entAcesso !== true) return;
  clearEntComp();
  $('entCompMes').value = ($('entInicio').value || hoje59()).slice(0,7);
  const lojas = entLojas.filter(l=>podeLoja('consultar_entregas',l));
  const global = permissions?.perfil === 'admin' || permissions?.escopo_global === true;
  $('entCompLoja').replaceChildren(...(global?[new Option('Todas as lojas — global','')]:[]),...lojas.map(l=>new Option(l,l)));
  const preferida = $('entLoja').value;
  if (lojas.includes(preferida)) $('entCompLoja').value = preferida;
  if (!$('entCompLoja').options.length) return;
  $('entCompDialog').showModal();
  syncEnt31();
});
for (const id of ['entCompMes','entCompLoja']) $(id).addEventListener('input', () => {resetEntCompResult();syncEnt31();});
$('entCompAceite').addEventListener('change', syncEnt31);
$('entCompMotivo').addEventListener('input', syncEnt31);
function cancelEntComp() {
  if (busy) return;
  clearEntComp();
  syncEnt31();
}
$('entCompCancelar').addEventListener('click', cancelEntComp);
$('entCompDialog').addEventListener('cancel', (e) => {e.preventDefault();cancelEntComp();});
$('entCompForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || !token || entAcesso !== true || !$('entCompLoja').options.length) return;
  const m = $('entCompMes').value;
  if (!entMonthValid(m)) {ent31Msg('entCompMsg','Informe um mês válido.',true);return;}
  resetEntCompResult();
  const active = token, ctx = {mes:m+'-01',loja:$('entCompLoja').value||null,ready:false,reopen:false,uncertain:false};
  entCompCtx = ctx;setBusy(true);ent31Msg('entCompMsg','Consultando fechamento...');
  try {
    const {data:d} = await post('/rest/v1/rpc/bigmais_exp_competencia_resumo_v2',{p_mes:ctx.mes,p_loja:ctx.loja},true);
    if (token===active && ctx===entCompCtx) exibirFechamentoMensal(d,ctx);
  } catch(e) {
    if (token===active && ctx===entCompCtx && !ent31SessionError(e)) ent31Msg('entCompMsg',ent31Error(e),true);
  } finally {setBusy(false);}
});
async function alterarFechamentoMensal(acao) {
  const ctx=entCompCtx,active=token,reabrir=acao==='reabrir',motivo=$('entCompMotivo').value.trim();
  if (busy || !active || !ctx || ctx.uncertain || !temAcao('fechar_competencias') ||
      ctx.mes!==$('entCompMes').value+'-01' || ctx.loja!==($('entCompLoja').value||null) ||
      (reabrir?(!ctx.reopen||permissions?.perfil!=='admin'||motivo.length<10||motivo.length>500):(!ctx.ready||!$('entCompAceite').checked))) return;
  if (reabrir && !window.confirm('Reabrir '+ctx.mes.slice(0,7)+' · '+(ctx.loja||'Todas as lojas')+'? Alterações voltarão a ser permitidas.')) return;
  ctx.ready=false;ctx.reopen=false;setBusy(true);
  ent31Msg('entCompMsg',reabrir?'Reabrindo competência...':'Fechando competência...');
  try {
    const {data:d}=await post('/rest/v1/rpc/bigmais_exp_competencia_acao_v2',{p_mes:ctx.mes,p_loja:ctx.loja,p_acao:acao,p_revisao:reabrir?ctx.revisaoFechamento:ctx.revisao,p_justificativa:reabrir?motivo:null},true);
    if (token!==active||ctx!==entCompCtx) return;
    if(d?.sucesso!==true||d.fechada===reabrir)throw Error('Operação não confirmada.');
    $('entCompMotivo').value='';exibirFechamentoMensal(d,ctx);
    ent31Msg('entCompMsg',reabrir?'Reabertura registrada no histórico.':'Fechamento confirmado. Nenhum pagamento efetuado.');
  }catch(e){
    if(token===active&&ctx===entCompCtx&&!ent31SessionError(e)){ctx.uncertain=true;ent31Msg('entCompMsg',ent31Error(e)+' Consulte novamente antes de repetir.',true);}
  }finally{$('entCompAceite').checked=false;setBusy(false);}
}
$('entCompFechar').addEventListener('click',()=>alterarFechamentoMensal('fechar'));
$('entCompReabrir').addEventListener('click',()=>alterarFechamentoMensal('reabrir'));

// 033: consulta individual. Sem identificador de entregador no corpo da RPC.
let minMode = false,
  minDisponivel48 = false,
  minFilters = null,
  minCursors = [null],
  minNext = null;
function minMsg(t = '', error = false) {
  $('minMsg').textContent = t;
  $('minMsg').classList.toggle('erro', error);
}
function syncMinControls() {
  for (const id of ['minInicio', 'minFim', 'minConsultar']) $(id).disabled = busy || !minMode;
  $('minAnterior').disabled = busy || !minMode || !minFilters || minCursors.length < 2;
  $('minProxima').disabled = busy || !minMode || !minFilters || !minNext;
}
function minClearRows() {
  minFilters = null;
  minCursors = [null];
  minNext = null;
  $('minCards').replaceChildren();
  for (const id of ['minTotal', 'minQtd', 'minValor', 'minPagina']) $(id).textContent = '—';
  $('minTempo').textContent = '';
}
function clearMinSession() {
  minMode = false;
  minClearRows();
  $('painelMinhas').hidden = true;
  $('minIdentidade').textContent = '';
  $('minInicio').value = '';
  $('minFim').value = '';
  minMsg();
  syncMinControls();
}
function minReadFilters() {
  return portalLerFiltrosEntregaIndividual($);
}
function minValidate(d, f) {
  return portalValidarConsultaIndividual(d, f);
}
function minRender(d, ms) {
  const e = d.entregador;
  $('minIdentidade').textContent = e.nome + ' · ' + e.funcao + ' · Chapa ' + e.chapa;
  $('minTotal').textContent = entInt.format(Number(d.totalLancamentos));
  $('minQtd').textContent = entInt.format(Number(d.totalEntregas));
  $('minValor').textContent = entMoney.format(Number(d.totalComissao));
  const frag = document.createDocumentFragment();
  for (const r of d.registros) {
    const card = document.createElement('article');
    card.className = 'minCard';
    const top = document.createElement('div');
    top.className = 'minCardTop';
    const date = document.createElement('strong');
    date.textContent = r.data.split('-').reverse().join('/');
    const state = document.createElement('span');
    state.className = 'minFechada';
    state.textContent = r.competencia_fechada ? 'Competência fechada' : 'Competência aberta';
    top.append(date, state);
    const loja = document.createElement('div');
    loja.textContent = r.loja + ' · ' + r.funcao;
    const vals = document.createElement('div');
    vals.className = 'minCardValores';
    const qtd = document.createElement('span');
    qtd.textContent =
      entInt.format(Number(r.quantidade)) +
      ' entregas × ' +
      entMoney.format(Number(r.tarifa_unitaria));
    const val = document.createElement('strong');
    val.textContent = entMoney.format(Number(r.valor_comissao));
    vals.append(qtd, val);
    card.append(top, loja, vals);
    frag.append(card);
  }
  $('minCards').replaceChildren(frag);
  $('minPagina').textContent =
    'Página ' + minCursors.length + ' · ' + d.registros.length + ' registros';
  $('minTempo').textContent = 'Consulta HTTP: ' + ms + ' ms';
  minMsg(d.registros.length ? '' : 'Nenhum lançamento neste período.');
}
async function minPage(f, cs) {
  const active = token,
    cur = cs.at(-1);
  const { data, ms } = await post(
    '/rest/v1/rpc/bigmais_exp_minhas_entregas',
    {
      ...f,
      p_cursor_data: cur?.data ?? null,
      p_cursor_id: cur?.id ?? null,
    },
    true
  );
  if (!token || token !== active || !minMode) throw Error('Sessão encerrada.');
  minValidate(data, f);
  minFilters = f;
  minCursors = cs;
  minNext = data.proximoCursor;
  $('minInicio').value = f.p_inicio;
  $('minFim').value = f.p_fim;
  minRender(data, ms);
  registrarAtualizacao6('min');
}
async function minQuery(f, cs) {
  if (busy || !token || !minMode) return;
  const active = token;
  setBusy(true);
  minClearRows();
  minMsg('Consultando suas entregas...');
  try {
    await minPage(f, cs);
  } catch (e) {
    if (token === active) {
      minClearRows();
      if (e.status === 401 || e.status === 403 || e.code === '42501') {
        await logout();
        msg('Acesso individual indisponível. Entre novamente ou consulte o administrador.', true);
      } else minMsg(e.message, true);
    }
  } finally {
    setBusy(false);
  }
}
$('minForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (busy || !minMode) return;
  try {
    minQuery(minReadFilters(), [null]);
  } catch (e) {
    minClearRows();
    minMsg(e.message, true);
    syncMinControls();
  }
});
$('minAnterior').addEventListener('click', () => {
  if (minFilters && minCursors.length > 1) minQuery(minFilters, minCursors.slice(0, -1));
});
$('minProxima').addEventListener('click', () => {
  if (minFilters && minNext) minQuery(minFilters, [...minCursors, minNext]);
});
clearMinSession();

// Catálogo: fluxo de busca, quantidade, adição e tabela de itens (igual ao portal anterior).
function catInit(prefix, opts = {}) {
  const el = (n) => $(prefix + 'cat' + n),
    dlg = $(opts.dialog || prefix + 'nova'),
    txt = $(opts.textarea || prefix + 'itensTexto');
  let generation = 0,
    selected = null,
    filters = null,
    stack = [null],
    nextCat = null,
    items = [];
  function notice(t = '', error = false) {
    el('Msg').textContent = t;
    el('Msg').classList.toggle('erro', error);
  }
  function resetSelection() {
    selected = null;
    el('Escolhido').textContent = '';
    el('Qtd').value = '';
    el('Detalhe').hidden = true;
  }
  function clearRows() {
    filters = null;
    stack = [null];
    nextCat = null;
    el('Lista').replaceChildren();
    el('Pag').hidden = true;
    el('Info').textContent = '';
    resetSelection();
  }
  function syncItems() {
    txt.value = items.map((p) => p.sku + ';' + p.quantidade).join('\n');
    el('Contagem').textContent = items.length + ' de 20 produtos.';
    if (opts.changed) opts.changed();
  }
  function renderItems() {
    const body = el('ItensLinhas');
    body.replaceChildren();
    for (const p of items) {
      const tr = body.insertRow();
      for (const value of [p.sku, p.descricao || '—', p.unidade || '—'])
        tr.insertCell().textContent = value;
      const input = document.createElement('input');
      input.type = 'text';
      input.inputMode = p.unidade === 'Un' ? 'numeric' : 'decimal';
      input.maxLength = 10;
      input.value = p.quantidade;
      input.setAttribute('aria-label', 'Quantidade de ' + (p.descricao || p.sku));
      input.className = 'catQtdTabelaDev810';
      const update = () => {
        p.quantidade = input.value.trim();
        input.setAttribute(
          'aria-invalid',
          String(!portalValidarQuantidadeItem(p.quantidade, p.unidade))
        );
        syncItems();
      };
      input.addEventListener('input', () => {
        if (p.unidade === 'Un' || p.unidade === 'Kg')
          input.value = portalQuantidadeDigitada(input.value, p.unidade);
        update();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          input.blur();
        }
      });
      tr.insertCell().append(input);
      update();
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'sec catRemoverDev810';
      del.textContent = 'Remover';
      del.addEventListener('click', () => {
        if (busy || !available()) return;
        items = items.filter((x) => x !== p);
        renderItems();
        notice('Produto removido.');
      });
      tr.insertCell().append(del);
    }
    syncItems();
  }
  function reset() {
    generation++;
    clearRows();
    items = [];
    renderItems();
    el('Modo').value = 'SKU';
    el('Busca').value = '';
    el('BuscaLabel').textContent = 'Código * (para buscar)';
    notice();
  }
  function available() {
    return (
      !!token &&
      dlg.open &&
      (opts.available
        ? opts.available()
        : !$(prefix + 'compraInteira').checked && (prefix === 'ed_' || !pendingCreate))
    );
  }
  function validProduct(p) {
    return (
      p &&
      typeof p.sku === 'string' &&
      p.sku.length >= 1 &&
      p.sku.length <= 80 &&
      !/[;\r\n]/.test(p.sku) &&
      typeof p.descricao === 'string' &&
      ['Kg', 'Un'].includes(p.unidade)
    );
  }
  async function choose(kind, code, expectedSku = null) {
    if (busy || !available()) return;
    const active = token,
      g = ++generation;
    resetSelection();
    setBusy(true);
    notice('Buscando produto...');
    let focus = false;
    try {
      const { data: d } = await post(
        '/rest/v1/rpc/bigmais_exp_buscar_produto',
        { p_tipo: kind, p_codigo: code },
        true
      );
      if (active !== token || g !== generation || !available()) return;
      if (
        d?.sucesso !== true ||
        typeof d.encontrado !== 'boolean' ||
        typeof d.ambiguo !== 'boolean'
      )
        throw Error('Resposta inválida do catálogo.');
      if (d.ambiguo) {
        notice('Código ambíguo. Pesquise pelo SKU único.', true);
        return;
      }
      if (!d.encontrado) {
        notice('Produto não encontrado.', true);
        return;
      }
      if (!validProduct(d.produto) || (expectedSku !== null && d.produto.sku !== expectedSku))
        throw Error('Produto divergente. Pesquise novamente.');
      if (items.some((p) => p.sku === d.produto.sku)) {
        notice('Produto já adicionado. Edite a quantidade na tabela.', true);
        return;
      }
      selected = d.produto;
      el('Escolhido').textContent =
        selected.sku + ' — ' + selected.descricao + ' (' + selected.unidade + ')';
      el('Qtd').placeholder = selected.unidade === 'Kg' ? '1,250' : '2';
      el('Qtd').inputMode = selected.unidade === 'Kg' ? 'decimal' : 'numeric';
      el('Qtd').value = '';
      el('Detalhe').hidden = false;
      notice('');
      focus = true;
    } catch (e) {
      if (active === token && g === generation) notice(e.message, true);
    } finally {
      setBusy(false);
      if (focus && active === token && g === generation && available()) el('Qtd').focus();
    }
  }
  async function search(f, cs) {
    if (busy || !available()) return;
    const active = token,
      g = ++generation,
      cur = cs.at(-1);
    clearRows();
    setBusy(true);
    notice('Consultando catálogo...');
    try {
      const { data: d } = await post(
        '/rest/v1/rpc/bigmais_exp_consultar_catalogo',
        { ...f, p_cursor_sku: cur?.sku ?? null, p_cursor_id: cur?.id ?? null },
        true
      );
      if (active !== token || g !== generation || !available()) return;
      if (
        !d ||
        !Number.isSafeInteger(d.total) ||
        d.total < 0 ||
        !Array.isArray(d.registros) ||
        d.registros.length > 10 ||
        d.registros.some((p) => !validProduct(p) || typeof p.id !== 'string') ||
        !(
          d.proximoCursor === null ||
          (typeof d.proximoCursor?.sku === 'string' && typeof d.proximoCursor?.id === 'string')
        )
      )
        throw Error('Resposta inválida do catálogo.');
      filters = f;
      stack = cs;
      nextCat = d.proximoCursor;
      const frag = document.createDocumentFragment();
      for (const p of d.registros) {
        const line = document.createElement('div');
        line.className = 'catLinha';
        const detail = document.createElement('div');
        detail.textContent = p.sku + ' — ' + p.descricao + ' (' + p.unidade + ')';
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'sec';
        b.textContent = 'Selecionar';
        b.onclick = () => choose('SKU', p.sku, p.sku);
        line.append(detail, b);
        frag.append(line);
      }
      el('Lista').replaceChildren(frag);
      el('Pag').hidden = d.registros.length === 0;
      el('Anterior').disabled = cs.length < 2;
      el('Proxima').disabled = !nextCat;
      el('Info').textContent = 'Página ' + cs.length + ' · ' + d.total + ' produtos';
      notice(d.registros.length ? 'Selecione o produto.' : 'Nenhum produto encontrado.');
    } catch (e) {
      if (active === token && g === generation) notice(e.message, true);
    } finally {
      setBusy(false);
    }
  }
  function start() {
    if (busy || !available()) return;
    const mode = el('Modo').value,
      term = el('Busca').value.trim();
    clearRows();
    if (!term) {
      notice('Informe o código ou descrição.', true);
      return;
    }
    if (['SKU', 'EAN'].includes(mode)) {
      choose(mode, term);
      return;
    }
    search({ p_modo: mode, p_busca: term, p_departamento: null, p_limite: 10 }, [null]);
  }
  el('Pesquisar').onclick = start;
  el('Anterior').onclick = () => {
    if (filters && stack.length > 1) search(filters, stack.slice(0, -1));
  };
  el('Proxima').onclick = () => {
    if (filters && nextCat) search(filters, [...stack, nextCat]);
  };
  for (const n of ['Modo', 'Busca'])
    el(n).addEventListener('input', () => {
      if (el('Modo').value === 'EAN' && n === 'Busca')
        el('Busca').value = el('Busca').value.replace(/\D/g, '');
      generation++;
      clearRows();
      notice();
      el('BuscaLabel').textContent =
        el('Modo').value === 'DESCRICAO' ? 'Descrição * (para buscar)' : 'Código * (para buscar)';
    });
  for (const n of ['Busca', 'Qtd'])
    el(n).addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (n === 'Qtd') el('Adicionar').click();
        else start();
      }
    });
  el('Qtd').addEventListener('input', () => {
    if (selected) el('Qtd').value = portalQuantidadeDigitada(el('Qtd').value, selected.unidade);
  });
  el('Adicionar').onclick = () => {
    if (busy || !available() || !selected) return;
    const q = el('Qtd').value.trim();
    if (!portalValidarQuantidadeItem(q, selected.unidade)) {
      notice('Quantidade inválida para a unidade ' + selected.unidade + '.', true);
      return;
    }
    if (items.length >= 20 || items.some((x) => x.sku === selected.sku)) {
      notice('Limite de 20 produtos ou SKU já incluído.', true);
      return;
    }
    items.push({ ...selected, quantidade: q });
    clearRows();
    el('Busca').value = '';
    renderItems();
    notice('Produto adicionado.');
    el('Busca').focus();
  };
  if (!opts.available)
    $(prefix + 'compraInteira').addEventListener('change', () => {
      generation++;
      clearRows();
      notice();
    });
  dlg.addEventListener('close', () => {
    if (!dlg.open && (opts.available || prefix === 'ed_' || !pendingCreate)) reset();
  });
  $(opts.form || prefix + 'novaForm').addEventListener('reset', reset);
  reset.seed = (rows) => {
    items = rows.map((x) => ({
      sku: x.sku,
      descricao: x.descricao,
      unidade: x.unidade,
      quantidade: x.quantidade,
    }));
    renderItems();
  };
  reset.validate = () => {
    if (items.some((x) => !portalValidarQuantidadeItem(x.quantidade, x.unidade)))
      throw Error('Confira a quantidade dos produtos na tabela.');
    if (selected) throw Error('Adicione o produto pesquisado ou limpe o código antes de salvar.');
  };
  // Adição de itens previamente validados no catálogo, sem alterar itens já lançados.
  reset.adicionarImportados = async (skus, vigente) => {
    if (busy || !available()) return null;
    const active = token, g = generation, novos = [], avisos = [];
    const vivo = () => active === token && g === generation && available() && vigente();
    setBusy(true);
    try {
      for (const sku of [...new Set(skus)]) {
        if (!vivo()) return null;
        if (items.some(p => p.sku === sku)) { avisos.push(sku + ': já incluído'); continue; }
        if (items.length + novos.length >= 20) { avisos.push('Limite de 20 produtos atingido.'); break; }
        const {data: d} = await post('/rest/v1/rpc/bigmais_exp_buscar_produto',
          {p_tipo:'SKU',p_codigo:sku}, true);
        if (!vivo()) return null;
        if (d?.sucesso !== true || d.encontrado !== true || d.ambiguo !== false ||
            !validProduct(d.produto) || d.produto.sku !== sku) {
          avisos.push(sku + ': confira no catálogo'); continue;
        }
        novos.push({...d.produto, quantidade:''});
      }
      if (!vivo()) return null;
      if (novos.length) {
        items.push(...novos);
        clearRows();
        el('Busca').value = '';
        renderItems();
      }
      return {total:novos.length, avisos};
    } finally { setBusy(false); }
  };
  reset.payload = () => {
    reset.validate();
    return items.map((x) => ({ sku: x.sku, quantidade: x.quantidade }));
  };
  return reset;
}
const catResetNew = catInit(''),
  catResetEdit = catInit('ed_');
/* Pós-venda: busca de referência; o contrato de gravação permanece inalterado. */
function iniciarConsultaPedidoPosvendaV1() {
  const dlg = $('nova'), pedido = $('novoPedido'), loja = $('novaLoja');
  const criar = (tag, texto = '', classe = '') => {
    const el = document.createElement(tag);
    el.textContent = texto;
    if (classe) el.className = classe;
    return el;
  };
  const botao = (texto, acao) => {
    const el = criar('button', texto, 'sec');
    el.type = 'button';
    el.addEventListener('click', acao);
    return el;
  };

  // Primeiro localizar o pedido; os campos do cliente permanecem editáveis.
  const identificacao = pedido.closest('.campos2');
  const cliente = criar('div', '', 'campos2');
  for (const id of ['novoCliente', 'novoCpf', 'novoTelefone']) {
    cliente.append($(id).parentElement);
  }
  const pedidoCampo = pedido.parentElement;
  const linhaBusca = criar('div', '', 'cep-linha-dev8');
  const buscarBotao = botao('Buscar pedido', () => buscar(true));
  linhaBusca.append(pedido, buscarBotao);
  pedidoCampo.append(linhaBusca);
  const estado = criar('p', '', 'nota');
  estado.setAttribute('role', 'status');
  estado.setAttribute('aria-live', 'polite');
  const resultados = criar('div');
  const historico = criar('details');
  historico.hidden = true;
  const clienteTitulo = criar('h3', 'Dados do cliente');
  const clienteNota = criar('p', '', 'nota');
  const opcoesDocumento = criar('div', '', 'catPainel');
  opcoesDocumento.hidden = true;
  opcoesDocumento.setAttribute('aria-label','Conferência de CPF/CNPJ');
  const importar = criar('details', '', 'catPainel');
  const podeAtualizarBase = () => !!token && (permissions?.perfil === 'admin' || temAcao('importar_pedidos_producao'));
  importar.hidden = true;
  const tituloImportar = criar('summary', 'Atualizar base de pedidos');
  const arquivo = nome => {
    const label = criar('label', nome);
    const input = criar('input'); input.type = 'file'; input.accept = '.csv,text/csv';
    label.append(input); return {label,input};
  };
  const completo = arquivo('Arquivo Completo (CSV)');
  const rotas = arquivo('Arquivo Rotas (CSV)');
  const msgImportar = criar('p', '', 'nota');
  msgImportar.setAttribute('role','status');
  const confirmarImportacao = botao('Atualizar base de pedidos', () => importarPedido());
  importar.append(tituloImportar, criar('p','Utilize relatórios atuais da mesma extração. Todos os pedidos das lojas autorizadas serão incluídos ou atualizados na base compartilhada com a Produção. Os demais serão ignorados.','nota'), completo.label, rotas.label, confirmarImportacao, msgImportar);
  identificacao.after(estado, resultados, importar, historico, clienteTitulo, clienteNota, cliente, opcoesDocumento);

  // A seleção fica junto ao catálogo e à tabela de produtos da solicitação.
  const produtos = criar('details', '', 'catPainel');
  produtos.hidden = true;
  const resumo = criar('summary', 'Selecionar produtos do pedido');
  const detalhes = criar('div');
  produtos.append(resumo, detalhes);
  $('catModo').closest('.catBuscaDev810').before(produtos);

  let geracao = 0, aplicado = null, consultado = null;
  const preenchidos = new Map();
  const atual = () => dlg.open && !!token && !pendingCreate && allowedCreationStores().some(l => podeLoja('consultar', l));
  const identidade = () => pedido.value.trim();

  function limpar(limparCampos = false) {
    geracao++;
    aplicado = null;
    consultado = null;
    loja.disabled = false;
    pedido.setCustomValidity('');
    completo.input.value = '';
    rotas.input.value = '';
    msgImportar.textContent = '';
    importar.open = false;
    importar.hidden = !podeAtualizarBase();
    if (limparCampos) {
      for (const [id, valor] of preenchidos) {
        if ($(id).value === valor) $(id).value = '';
      }
    }
    preenchidos.clear();
    opcoesDocumento.replaceChildren();
    opcoesDocumento.hidden = true;
    resultados.replaceChildren();
    historico.replaceChildren();
    historico.hidden = true;
    detalhes.replaceChildren();
    produtos.hidden = true;
    produtos.open = false;
    estado.textContent = 'Informe o número do pedido. A busca considera todas as lojas autorizadas. Se não for localizado, selecione a loja manualmente.';
    clienteNota.textContent = 'Preencha os dados que não estiverem disponíveis na importação.';
  }

  function preencher(id, valor) {
    if (typeof valor !== 'string' || !valor.trim() || $(id).value.trim()) return;
    $(id).value = valor.trim();
    preenchidos.set(id, $(id).value);
  }

  function usar(p, g) {
    if (!atual() || busy || g !== geracao || !/^\d{1,20}$/.test(p.pedido_id) || !allowedCreationStores().includes(p.loja) || !podeLoja('consultar', p.loja)) return;
    loja.value = p.loja;
    loja.disabled = true;
    pedido.setCustomValidity('');
    pedido.value = p.pedido_id;
    consultado = identidade();
    aplicado = p;
    const cadastro = p.cliente_posvenda || {};
    preencher('novoCliente', typeof p.nome_cliente === 'string' ? p.nome_cliente.slice(0, 160) : '');
    preencher('novoCpf', cadastro.cpf);
    opcoesDocumento.replaceChildren();
    opcoesDocumento.hidden = true;
    if (!cadastro.cpf) {
      const alternativas = [['CPF',cadastro.cpf_sugerido,11],['CNPJ',cadastro.cnpj_sugerido,14]].filter(([,v,n])=>typeof v==='string'&&/^\d+$/.test(v)&&v.length===n);
      if (alternativas.length) {
        opcoesDocumento.hidden=false;
        opcoesDocumento.append(criar('p','Documento incompleto na exportação. Confira o cadastro original antes de utilizar uma das possibilidades. A validação matemática não comprova a identidade.','nota'));
        for (const [tipo,valor] of alternativas) {
          const formatado=tipo==='CPF'?valor.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4'):valor.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5');
          opcoesDocumento.append(botao('Utilizar '+tipo+' '+formatado,()=>{
            if (!atual()||busy||aplicado!==p||g!==geracao) return;
            $('novoCpf').value=valor;
            preenchidos.set('novoCpf',valor);
            opcoesDocumento.hidden=true;
            clienteNota.textContent='Documento escolhido após conferência. Revise os demais dados antes de salvar.';
          }));
        }
        opcoesDocumento.append(botao('Informar manualmente',()=>{if(atual()&&!busy){opcoesDocumento.hidden=true;$('novoCpf').focus();}}));
      }
    }
    preencher('novoTelefone', cadastro.telefone);
    for (const k of addressKeys) preencher('end_' + k, cadastro[k]);
    if ($('novaTipo').value === 'DEV' && /^\d{1,12}$/.test(p.nota_fiscal || '') && !/^0+$/.test(p.nota_fiscal)) {
      preencher('novoNF', p.nota_fiscal);
    }
    resultados.replaceChildren();
    detalhes.replaceChildren();
    const data = p.importado_em
      ? new Date(p.importado_em).toLocaleString('pt-BR', {timeZone: 'America/Sao_Paulo'})
      : 'não informada';
    estado.textContent = 'Pedido localizado · ' + p.loja + ' (loja automática) · ' + (p.origem_referencia === 'POS_VENDA' ? 'Referência de pós-venda · ' : '') + (p.status_origem || 'Situação não informada') +
      ' · Importado em ' + data + '. Confira a referência antes de salvar.';
    const faltam = [['novoCliente','nome'],['novoCpf','CPF/CNPJ'],['novoTelefone','telefone']].filter(([id]) => !$(id).value.trim()).map(([,rotulo]) => rotulo);
    clienteNota.textContent = p.cliente_posvenda
      ? (faltam.length ? 'Confira os dados importados e complete: ' + faltam.join(', ') + '.' : 'Dados recuperados da importação. Confira antes de salvar.')
      : 'Cadastro ainda não disponível nesta importação. Preencha manualmente ou reimporte os arquivos originais.';
    historico.replaceChildren();
    historico.hidden = !p.ocorrencias?.length;
    historico.open = false;
    if (!historico.hidden) {
      historico.append(criar('summary', 'Solicitações anteriores (' + p.ocorrencias.length + ')'));
      const hist = criar('ul');
      for (const o of p.ocorrencias) {
        hist.append(criar('li', [o.protocolo, o.tipo, o.status, o.data_solicitacao].filter(Boolean).join(' · ')));
      }
      historico.append(hist);
    }
    if (!Array.isArray(p.itens) || !p.itens.length) return;
    produtos.hidden = false;
    produtos.open = false;
    resumo.textContent = 'Selecionar produtos do pedido (' + p.itens_total + ')';
    const busca = criar('input');
    busca.type = 'search';
    busca.placeholder = 'Descrição, SKU ou EAN';
    busca.setAttribute('aria-label', 'Pesquisar produtos do pedido');
    busca.addEventListener('keydown', e => {
      if (e.key === 'Enter') e.preventDefault();
    });
    const lista = criar('div'), pag = criar('div', '', 'paginacao'), info = criar('span');
    const escolhidos = new Set();
    let pagina = 0;
    const anterior = botao('Anterior', () => { pagina--; render(); });
    const seguinte = botao('Próxima', () => { pagina++; render(); });
    pag.append(anterior, info, seguinte);
    const selecao = criar('p', '', 'nota');
    selecao.setAttribute('aria-live', 'polite');
    const adicionar = botao('Adicionar selecionados (0)', async () => {
      if (!atual() || busy || aplicado !== p || g !== geracao || !escolhidos.size) return;
      if ($('compraInteira').checked) return;
      try {
        const r = await catResetNew.adicionarImportados([...escolhidos], () => atual() && aplicado === p && g === geracao);
        if (!r || g !== geracao) return;
        escolhidos.clear();
        render();
        if (r.total) {
          produtos.open = false;
          $('catMsg').textContent = r.total + ' produto(s) adicionado(s). Informe a quantidade a devolver ou trocar. ' + r.avisos.join(' · ');
          const primeiro = [...$('catItensLinhas').querySelectorAll('input')].find(x => !x.value.trim());
          if (primeiro) primeiro.focus();
        } else {
          selecao.textContent = r.avisos.join(' · ') || 'Nenhum produto adicionado.';
        }
      } catch {
        if (g === geracao) selecao.textContent = 'Não foi possível consultar o catálogo. Tente novamente ou use a busca manual.';
      }
    });
    const render = () => {
      const termo = busca.value.toLocaleLowerCase('pt-BR').trim();
      const filtrados = p.itens.filter(i => [i.sku, i.ean, i.descricao].some(x => String(x || '').toLocaleLowerCase('pt-BR').includes(termo)));
      pagina = Math.max(0, Math.min(pagina, Math.ceil(filtrados.length / 10) - 1));
      lista.replaceChildren();
      for (const i of filtrados.slice(pagina * 10, pagina * 10 + 10)) {
        const linha = criar('label', '', 'check'), check = criar('input');
        check.type = 'checkbox';
        check.checked = escolhidos.has(i.sku);
        check.disabled = !i.sku_catalogado || !i.sku;
        check.addEventListener('change', () => {
          if (check.checked) escolhidos.add(i.sku);
          else escolhidos.delete(i.sku);
          adicionar.textContent = 'Adicionar selecionados (' + escolhidos.size + ')';
          adicionar.disabled = !escolhidos.size;
          selecao.textContent = '';
        });
        const texto = criar('span');
        texto.append(criar('strong', i.descricao || i.sku || 'Produto'));
        texto.append(criar('small', ['SKU ' + (i.sku || '—'), 'Pedido: ' + (i.qtd_origem ?? '—') + ' ' + (i.unidade || ''), i.item_cortado ? 'Cortado — confira' : '', !i.sku_catalogado ? 'Não localizado no catálogo' : ''].filter(Boolean).join(' · '), 'nota'));
        linha.append(check, texto);
        lista.append(linha);
      }
      if (!filtrados.length) lista.append(criar('p', 'Nenhum produto localizado.', 'nota'));
      anterior.disabled = pagina === 0;
      seguinte.disabled = (pagina + 1) * 10 >= filtrados.length;
      pag.hidden = filtrados.length <= 10;
      info.textContent = (pagina + 1) + ' / ' + Math.max(1, Math.ceil(filtrados.length / 10));
      adicionar.textContent = 'Adicionar selecionados (' + escolhidos.size + ')';
      adicionar.disabled = !escolhidos.size;
    };
    busca.addEventListener('input', () => { pagina = 0; render(); });
    detalhes.append(criar('p', 'Marque os itens e adicione à solicitação. A quantidade será informada na tabela abaixo.', 'nota'),
      busca, lista, pag, selecao, adicionar);
    if (Number(p.itens_total) > p.itens.length) {
      detalhes.append(criar('p', 'A lista está limitada a 500 itens. Use o catálogo para os demais.', 'nota'));
    }
    render();
  }

  async function importarPedido() {
    if (!atual() || busy || !podeAtualizarBase()) return;
    const n = pedido.value.trim(), active = token, g = geracao;
    const a = completo.input.files?.[0], b = rotas.input.files?.[0];
    if (!a || !b || a.size+b.size > 10*1024*1024 || a.size===0 || b.size===0) {
      msgImportar.textContent='Selecione os dois CSVs (até 10 MiB no total).'; return;
    }
    if (!window.confirm('Atualizar todos os pedidos das lojas autorizadas na base compartilhada? Utilize somente os relatórios mais atuais.')) return;
    const vigente=()=>atual()&&podeAtualizarBase()&&token===active&&g===geracao;
    const base64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
    let resultado=null;
    setBusy(true);
    msgImportar.textContent='Validando os arquivos e atualizando a base de pedidos...';
    try {
      const [ab,bb]=await Promise.all([a.arrayBuffer(),b.arrayBuffer()]);
      if(!vigente())return;
      invalidarMemoriaProducaoV1();
      const r=await portalValidarProducao(BASE,EDGE_PUBLIC_KEY,()=>token,vigente,{op:'base_atualizar',completo:base64(new Uint8Array(ab)),rotas:base64(new Uint8Array(bb))},AbortSignal.timeout(90000));
      if(!vigente()||r?.modo!=='BASE_ATUALIZADA'||!r.resultado||![r.resultado.pedidos,r.resultado.novos,r.resultado.alterados,r.resultado.inalterados,r.resultado.ignorados].every(v=>Number.isSafeInteger(v)&&v>=0))throw Error('Atualização não confirmada.');
      resultado=r.resultado;
    } catch(e) {
      if(vigente())msgImportar.textContent=e.message||'Não foi possível atualizar. Confira os arquivos.';
    } finally {setBusy(false);}
    if(resultado&&vigente()){
      const mensagem=resultado.pedidos+' pedidos: '+resultado.novos+' novos, '+resultado.alterados+' atualizados, '+resultado.inalterados+' inalterados; '+resultado.ignorados+' ignorados por loja.';
      // Não apagar dados já conferidos/editados no formulário; o pedido pode ser consultado novamente.
      completo.input.value='';rotas.input.value='';
      if(/^\d{1,20}$/.test(n))await buscar(true);
      importar.open=true;
      msgImportar.textContent='Base atualizada. '+mensagem+' Confira os dados da solicitação.';
    }
  }
  async function buscar(forcar = false) {
    if (!atual() || busy || !/^\d{1,20}$/.test(pedido.value.trim())) return;
    const n = pedido.value.trim(), active = token, chave = identidade();
    if (!forcar && consultado === chave) return;
    const g = ++geracao;
    aplicado = null;
    loja.disabled = false;
    pedido.setCustomValidity('');
    opcoesDocumento.replaceChildren();
    opcoesDocumento.hidden = true;
    resultados.replaceChildren();
    detalhes.replaceChildren();
    produtos.hidden = true;
    produtos.open = false;
    historico.hidden = true;
    const vigente = () => atual() && active === token && g === geracao && identidade() === chave;
    estado.textContent = 'Buscando pedido...';
    setBusy(true);
    buscarBotao.disabled = true;
    let encontrado = null;
    try {
      const {data: d} = await post('/rest/v1/rpc/bigmais_exp_posvenda_buscar_pedido_v1', {p_loja: null, p_pedido: n}, true);
      if (!vigente()) return;
      if (!Array.isArray(d?.pedidos)) throw Error('Resposta inválida');
      consultado = chave;
      if (!d.pedidos.length) {
        estado.textContent = 'Pedido não localizado nas lojas autorizadas. Selecione a loja correta para preencher manualmente; o servidor conferirá o pedido ao salvar.';
        return;
      }
      if (d.pedidos.length === 1) {
        encontrado = d.pedidos[0];
      } else {
        estado.textContent = 'Mais de um pedido localizado. Selecione o correto.';
        pedido.setCustomValidity('Selecione um dos pedidos localizados.');
        for (const p of d.pedidos) {
          const linha = criar('div', '', 'catLinha');
          linha.append(criar('div', [p.loja, p.pedido_id, p.pedido_erp ? 'ERP ' + p.pedido_erp : '', p.nome_cliente, p.data_pedido].filter(Boolean).join(' · ')), botao('Utilizar pedido', () => usar(p, g)));
          resultados.append(linha);
        }
      }
    } catch {
      if (vigente()) estado.textContent = 'Consulta indisponível. Preencha manualmente ou tente novamente.';
    } finally {
      setBusy(false);
      buscarBotao.disabled = false;
    }
    if (encontrado && vigente()) usar(encontrado, g);
  }
  pedido.addEventListener('input', () => limpar(true));
  pedido.addEventListener('change', () => buscar());
  pedido.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); buscar(); }
  });
  loja.addEventListener('change', () => { if (aplicado) loja.value = aplicado.loja; });
  $('novaForm').addEventListener('reset', () => limpar());
  dlg.addEventListener('close', () => limpar());
  limpar();
}
iniciarConsultaPedidoPosvendaV1();

const catResetConfDev814 = catInit('conf_', {
  dialog: 'doc53',
  textarea: 'doc53Itens',
  form: 'doc53Form',
  available: () => doc53Ctx?.action === 'Concluída' && doc53Ctx?.ready === true,
  changed: () => {
    if (doc53Ctx?.action === 'Concluída') {
      $('doc53Aceite').checked = false;
      syncDoc53();
    }
  },
});

// 037: cadastros administrativos. As RPCs 036 autorizam e validam todas as operações.
let cadTipo = 'lojas',
  cadCtx = null,
  adminStoreList = null;
const cadTipos = ['lojas', 'entregadores'],
  cadListas = { lojas: { rows: [], page: 0 }, entregadores: { rows: [], page: 0 } };
const cadId = (t, s) => (t === 'lojas' ? 'cad' + s : 'cadEnt' + s);
const cadPanel = (t) => $(t === 'lojas' ? 'painelCadastros' : 'painelCadEntregadores');
function cadVisivel(t) {
  return politicaAdministrativaPortal.cadastroVisivel(t);
}
function cadSyncPanels() {
  for (const t of cadTipos) cadPanel(t).hidden = $('painelAcessos').hidden || !cadVisivel(t);
}
const cadFields = {
  lojas: [
    ['numero', 'Número da loja', 'text', 6, true],
    ['nome', 'Nome da loja', 'text', 120, true],
    ['endereco', 'Endereço', 'text', 300, false],
    ['cnpj', 'CNPJ', 'text', 14, false],
  ],
  entregadores: [
    ['nome', 'Nome completo', 'text', 160, true],
    ['chapa', 'Chapa', 'text', 40, true],
    ['funcao', 'Atuação de entrega (legado)', 'select', ['Motorista', 'Ajudante'], true],
    ['tarifa', 'Tarifa por entrega (R$)', 'text', 8, true],
    ['cpf', 'CPF', 'text', 11, false],
    ['telefone', 'Telefone com DDD', 'text', 11, false],
    ['status', 'Situação', 'select', ['Ativo', 'Inativo'], true],
  ],
};
function cadGlobal() {
  return politicaAdministrativaPortal.temEscopoGlobal();
}
function cadCanRead(t) {
  return politicaAdministrativaPortal.podeConsultarCadastro(t);
}
function cadCanCreate(t) {
  return politicaAdministrativaPortal.podeCriarCadastro(t);
}
function cadCanEdit(t) {
  return politicaAdministrativaPortal.podeEditarCadastro(t);
}
function cadFieldCanEdit(t, k) {
  return politicaAdministrativaPortal.podeEditarCampoCadastro(t, k);
}
function cadAdmin() {
  return politicaAdministrativaPortal.podeAdministrarCadastros();
}
function cadMsg(t = '', error = false, id = 'cadMsg') {
  $(id).textContent = t;
  $(id).classList.toggle('erro', error);
}
function cadClearEditor() {
  cadCtx = null;
  if ($('cadDialog').open) $('cadDialog').close();
  $('cadCampos').replaceChildren();
  cadMsg('', false, 'cadEditMsg');
}
function cadClear() {
  cadClearEditor();
  resetCadEntFiltros();
  $('cadEntContagem').textContent = '';
  for (const t of cadTipos) {
    cadListas[t].rows = [];
    cadListas[t].page = 0;
    $(cadId(t, 'Linhas')).replaceChildren();
    $(cadId(t, 'Busca')).value = '';
    $(cadId(t, 'Info')).textContent = '';
    cadMsg('', false, cadId(t, 'Msg'));
    cadPanel(t).hidden = true;
  }
}
function syncCad() {
  const ok = cadAdmin();
  $('cadFuncionariosDev2').hidden = !acAdmin();
  $('cadUsuariosDev2').hidden = !acCan54('cadastrar_usuarios');
  $('cadFuncionariosDev2').disabled = busy;
  $('cadUsuariosDev2').disabled = busy;
  $('tabCadastros').hidden = true;
  $('tabCadastros').disabled = busy || !ok;
  cadSyncPanels();
  for (const t of cadTipos) {
    const s = cadListas[t],
      vis = cadVisivel(t);
    for (const suffix of t === 'entregadores'
      ? ['Busca', 'Atualizar', 'Status', 'Funcao', 'Limpar']
      : ['Busca', 'Atualizar'])
      $(cadId(t, suffix)).disabled = busy || !vis;
    const n = $(cadId(t, 'Novo'));
    n.hidden = !cadCanCreate(t);
    n.disabled = busy || !vis || !cadCanCreate(t);
    for (const b of $(cadId(t, 'Linhas')).querySelectorAll('button')) {
      b.hidden = !cadCanEdit(t);
      b.disabled = busy || !vis || !cadCanEdit(t);
    }
    $(cadId(t, 'Anterior')).disabled = busy || !vis || s.page <= 0;
    $(cadId(t, 'Proxima')).disabled = busy || !vis || (s.page + 1) * 10 >= cadFiltered(t).length;
  }
  $('cadCampos').disabled = busy || !ok || !!cadCtx?.uncertain;
  $('cadSalvar').disabled = busy || !ok || !!cadCtx?.uncertain;
  $('cadCancelar').disabled = busy;
}
function cadError(e) {
  return portalMensagemErroCadastro(e);
}
function cadValidate(rows, t) {
  return portalValidarCadastros(rows, t);
}
function resetCadEntFiltros() {
  $('cadEntStatus').value = 'Ativo';
  $('cadEntFuncao').value = '';
  $('cadEntBusca').value = '';
}
function cadFiltered(t = 'lojas') {
  const q = portalNormalizarBusca($(cadId(t, 'Busca')).value);
  const st = t === 'entregadores' ? $('cadEntStatus').value : '',
    fn = t === 'entregadores' ? $('cadEntFuncao').value : '';
  return cadListas[t].rows.filter(
    (r) =>
      (!st || portalNormalizarBusca(r.status) === portalNormalizarBusca(st)) &&
      (!fn || portalNormalizarBusca(r.funcao) === portalNormalizarBusca(fn)) &&
      [r.nome, r.numero, r.chapa, r.status, r.funcao].some((v) =>
        portalNormalizarBusca(v).includes(q)
      )
  );
}
async function excluirLojaDev88(r) {
  if (busy || !acRoot54() || !cadVisivel('lojas')) return;
  if (
    !confirm(
      'Excluir Loja ' +
        r.numero +
        ' - ' +
        r.nome +
        '? A operação será bloqueada se houver vínculos ou histórico.'
    )
  )
    return;
  const active = token;
  let ok = false;
  setBusy(true);
  cadMsg('Verificando vínculos da loja...');
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_excluir_loja_dev88',
      { p_id: r.id, p_revisao: r.revisao },
      true
    );
    if (token !== active) return;
    if (data?.sucesso !== true) throw Error('Exclusão não confirmada.');
    ok = true;
  } catch (e) {
    if (token === active)
      cadMsg(
        e.code === '23514' ? 'Loja em uso ou com histórico. Exclusão bloqueada.' : cadError(e),
        true
      );
  } finally {
    setBusy(false);
  }
  if (ok && token === active) {
    await cadLoad();
    if (token === active) cadMsg('Loja excluída.');
  }
}
function motivoExclusaoModelo(r) {
  if (r.protegido === true) return 'Perfil protegido pelo sistema. Exclusão bloqueada.';
  if (r.contas_vinculadas > 0)
    return 'Perfil vinculado a ' + r.contas_vinculadas + ' conta(s). Desvincule antes de excluir.';
  if (r.protegido !== false || !Number.isSafeInteger(r.contas_vinculadas) || r.contas_vinculadas < 0)
    return 'Atualize a lista para confirmar se o perfil pode ser excluído.';
  return '';
}
async function excluirModeloDev88(r) {
  if (busy || !acRoot54() || !modelData) return;
  const impedimento = motivoExclusaoModelo(r);
  if (impedimento) {
    acMessage(impedimento, true, 'modelosMsg');
    return;
  }
  if (
    !confirm(
      'Excluir o perfil ' + r.nome + '? Perfis em uso ou protegidos não podem ser excluídos.'
    )
  )
    return;
  const active = token;
  let ok = false;
  setBusy(true);
  acMessage('Verificando vínculos do perfil...', false, 'modelosMsg');
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_excluir_modelo_dev88',
      { p_id: r.id, p_revisao: r.revisao },
      true
    );
    if (token !== active) return;
    if (data?.sucesso !== true) throw Error('Exclusão não confirmada.');
    ok = true;
  } catch (e) {
    if (token === active) {
      if (e.status === 401) modelError(e, 'modelosMsg');
      else
        acMessage(
          e.code === '23514'
            ? (e.message === 'Perfil protegido. Exclusão bloqueada.' || e.message === 'Perfil de permissões vinculado a uma conta. Remova o vínculo antes de excluir.'
                ? e.message
                : 'O perfil está protegido ou passou a ter um vínculo. Atualize a lista.')
            : e.code === '23503'
              ? 'O perfil possui um vínculo. Atualize a lista.'
              : acError(e),
          true,
          'modelosMsg'
        );
    }
  } finally {
    setBusy(false);
  }
  if (ok && token === active) {
    await modelOpen(true);
    if (token === active) acMessage('Perfil excluído.', false, 'modelosMsg');
  }
}
function cadRender(t = 'lojas') {
  const state = cadListas[t],
    rows = cadFiltered(t);
  state.page = Math.min(state.page, Math.max(0, Math.ceil(rows.length / 10) - 1));
  const cols =
    t === 'lojas'
      ? [
          ['numero', 'Número'],
          ['nome', 'Nome'],
          ['endereco', 'Endereço'],
          ['cnpj', 'CNPJ'],
        ]
      : [
          ['chapa', 'Chapa'],
          ['nome', 'Nome'],
          ['funcao', 'Atuação de entrega (legado)'],
          ['tarifa', 'Tarifa'],
          ['status', 'Situação'],
          ['acessoIndividualAtivo', 'Acesso individual'],
        ];
  const th = document.createElement('tr');
  for (const label of [...cols.map((c) => c[1]), 'Ações']) {
    const x = document.createElement('th');
    x.textContent = label;
    th.append(x);
  }
  $(cadId(t, 'Head')).replaceChildren(th);
  const frag = document.createDocumentFragment();
  for (const r of rows.slice(state.page * 10, (state.page + 1) * 10)) {
    const tr = document.createElement('tr');
    for (const [k] of cols) {
      const td = document.createElement('td');
      td.textContent =
        k === 'tarifa' && r[k] != null
          ? entMoney.format(Number(r[k]))
          : k === 'acessoIndividualAtivo'
            ? r[k]
              ? 'Ativo'
              : 'Não vinculado ou revogado'
            : (r[k] ?? '—');
      tr.append(td);
    }
    const td = document.createElement('td'),
      b = document.createElement('button');
    b.type = 'button';
    b.className = 'sec';
    b.textContent = 'Editar';
    b.addEventListener('click', () => cadOpen(r, t));
    td.append(b);
    if (t === 'lojas' && acRoot54()) {
      const del = btnDev3('Excluir', () => excluirLojaDev88(r));
      del.className = 'sec';
      del.title = 'Excluir somente se não houver vínculos';
      td.append(' ', del);
    }
    tr.append(td);
    frag.append(tr);
  }
  if (t === 'entregadores') {
    if (!rows.length) {
      const tr = document.createElement('tr'),
        td = document.createElement('td');
      td.colSpan = cols.length + 1;
      td.textContent = 'Nenhum entregador encontrado.';
      tr.append(td);
      frag.append(tr);
    }
    $('cadEntContagem').textContent = rows.length + ' de ' + state.rows.length + ' entregador(es)';
  }
  $(cadId(t, 'Linhas')).replaceChildren(frag);
  $(cadId(t, 'Info')).textContent =
    `${rows.length} cadastros · Página ${state.page + 1} de ${Math.max(1, Math.ceil(rows.length / 10))}`;
  $(cadId(t, 'Novo')).textContent = t === 'lojas' ? '+ Nova loja' : '+ Novo entregador';
  syncCad();
}
function cadUpdateStores(rows) {
  if (!acRoot54()) return;
  permissions = contextoValido({
    ...permissions,
    lojas: rows.map((r) => ({ id: r.id, rotulo: `Loja ${r.numero} - ${r.nome}` })),
  });
  storeOptions(permissions, false);
}
async function cadFetchStores() {
  const active = token;
  const { data } = await post(
    '/rest/v1/rpc/bigmais_exp_listar_cadastros',
    { p_tipo: 'lojas' },
    true
  );
  if (active !== token || !cadAdmin()) return;
  cadUpdateStores(cadValidate(data, 'lojas'));
}
async function cadLoad(t = 'lojas', refresh = false) {
  if (busy || !cadVisivel(t)) return;
  const active = token,
    state = cadListas[t],
    msgId = cadId(t, 'Msg'),
    paginaAnterior = state.page;
  if (!refresh) {
    state.rows = [];
    state.page = 0;
    cadRender(t);
  }
  setBusy(true);
  if (!refresh) cadMsg('Consultando cadastros...', false, msgId);
  try {
    const { data } = await post('/rest/v1/rpc/bigmais_exp_listar_cadastros', { p_tipo: t }, true);
    if (token !== active || !cadAdmin()) return;
    state.rows = cadValidate(data, t);
    state.page = paginaAnterior;
    if (t === 'lojas') cadUpdateStores(state.rows);
    cadRender(t);
    cadMsg('', false, msgId);
    return true;
  } catch (e) {
    if (token !== active) return;
    if (e.status === 401) {
      clearSession();
      msg('Sessão encerrada. Entre novamente.', true);
    } else {
      if (e.status === 403 || e.code === '42501') {
        state.rows = [];
        cadRender(t);
      }
      cadMsg(cadError(e), true, msgId);
    }
    return false;
  } finally {
    setBusy(false);
  }
}
function cadOpen(row = null, t = 'lojas') {
  if (
    busy ||
    !cadAdmin() ||
    $('painelAcessos').hidden ||
    !cadCanRead(t) ||
    (row ? !cadCanEdit(t) : !cadCanCreate(t))
  )
    return;
  cadClearEditor();
  cadTipo = t;
  cadCtx = { tipo: cadTipo, row, key: row ? null : crypto.randomUUID(), uncertain: false };
  $('cadTitulo').textContent =
    (row ? 'Editar ' : 'Cadastrar ') + (cadTipo === 'lojas' ? 'loja' : 'entregador');
  for (const [k, label, kind, limit, required] of cadFields[cadTipo]) {
    const div = document.createElement('div'),
      lab = document.createElement('label'),
      input = document.createElement(kind === 'select' ? 'select' : 'input');
    input.id = 'cadF_' + k;
    lab.htmlFor = input.id;
    lab.textContent = label + (required ? ' *' : '');
    input.required = required;
    input.autocomplete = 'off';
    if (kind === 'select') {
      for (const v of limit) input.add(new Option(v, v));
    } else {
      input.type = 'text';
      input.maxLength = limit;
      if (['numero', 'cnpj', 'cpf', 'telefone'].includes(k)) input.inputMode = 'numeric';
      if (k === 'tarifa') input.inputMode = 'decimal';
    }
    if (row) {
      input.value = row[k] ?? '';
      if ((cadTipo === 'lojas' && ['numero', 'nome'].includes(k)) || (k === 'chapa' && String(row.chapa ?? '').trim()))
        input.readOnly = true;
      if (!cadFieldCanEdit(cadTipo, k)) {
        if (kind === 'select') input.disabled = true;
        else input.readOnly = true;
      }
    } else if (k === 'tarifa') input.value = '';
    div.append(lab, input);
    $('cadCampos').append(div);
    preparaMascaraDev6(input);
  }
  $('cadNota').textContent =
    cadTipo === 'lojas'
      ? 'Número e nome são fixos após o cadastro para preservar referências.'
      : 'A chapa já cadastrada é fixa. Preencher uma chapa ausente atualiza os lançamentos sem chapa das competências abertas autorizadas. Se houver conta vinculada, use a gestão de funcionários. Alterar a tarifa não recalcula comissões antigas. Inativar revoga o acesso individual; reativar não o restabelece.';
  $('cadDialog').showModal();
  syncCad();
}
function cadPayload(ctx) {
  return portalDadosCadastro(ctx, cadFields, $, tarifaDev6);
}
$('tabCadastros').addEventListener('click', adminDev3);
for (const t of cadTipos) {
  const s = cadListas[t];
  $(cadId(t, 'Atualizar')).addEventListener('click', () => cadLoad(t, true));
  $(cadId(t, 'Busca')).addEventListener('input', () => {
    s.page = 0;
    cadRender(t);
  });
  $(cadId(t, 'Anterior')).addEventListener('click', () => {
    if (!busy && s.page > 0) {
      s.page--;
      cadRender(t);
    }
  });
  $(cadId(t, 'Proxima')).addEventListener('click', () => {
    if (!busy && (s.page + 1) * 10 < cadFiltered(t).length) {
      s.page++;
      cadRender(t);
    }
  });
  $(cadId(t, 'Novo')).addEventListener('click', () => cadOpen(null, t));
}
for (const id of ['cadEntStatus', 'cadEntFuncao'])
  $(id).addEventListener('change', () => {
    cadListas.entregadores.page = 0;
    cadRender('entregadores');
  });
$('cadEntLimpar').addEventListener('click', () => {
  resetCadEntFiltros();
  cadListas.entregadores.page = 0;
  cadRender('entregadores');
});
$('cadCancelar').addEventListener('click', () => {
  if (!busy) cadClearEditor();
});
$('cadDialog').addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) cadClearEditor();
});
$('cadForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || !cadAdmin() || !cadCtx || cadCtx.uncertain) return;
  const ctx = cadCtx,
    active = token;
  let p;
  try {
    p = cadPayload(ctx);
  } catch (e) {
    cadMsg(e.message, true, 'cadEditMsg');
    return;
  }
  if (
    ctx.tipo === 'entregadores' &&
    p.p_status === 'Inativo' &&
    ctx.row?.status !== 'Inativo' &&
    !confirm('Inativar este entregador e revogar seu acesso individual?')
  )
    return;
  setBusy(true);
  cadMsg('Salvando...', false, 'cadEditMsg');
  let done = false;
  try {
    const { data } = await post(
      '/rest/v1/rpc/' +
        (ctx.tipo === 'lojas' ? 'bigmais_exp_salvar_loja' : 'bigmais_exp_salvar_entregador'),
      p,
      true
    );
    if (token !== active || ctx !== cadCtx) return;
    if (
      data?.sucesso !== true ||
      typeof data.id !== 'string' ||
      (ctx.row && data.id !== ctx.row.id)
    )
      throw Error('Resposta de gravação não confirmada.');
    done = true;
    cadClearEditor();
  } catch (e) {
    if (token !== active || ctx !== cadCtx) return;
    if (e.status === 401) {
      clearSession();
      msg('Sessão encerrada. Confira o cadastro antes de repetir.', true);
    } else {
      ctx.uncertain = !['22023', '23505', '23514'].includes(e.code);
      cadMsg(
        cadError(e) + (ctx.uncertain ? ' Feche a janela e atualize a lista antes de repetir.' : ''),
        true,
        'cadEditMsg'
      );
    }
  } finally {
    setBusy(false);
  }
  if (done && token === active) {
    if (cadVisivel(ctx.tipo) && (await cadLoad(ctx.tipo)))
      cadMsg('Cadastro salvo.', false, cadId(ctx.tipo, 'Msg'));
    if (acRoot54() && !$('painelAcessos').hidden) await acLoad();
  }
});

// 041: administracao de contas. Nenhuma senha ou chave elevada na interface.
const acGroupsBase = [
  [
    'Solicitações',
    [
      ['consultar', 'Consultar solicitações'],
      ['criar_dev_trc', 'Criar devoluções e trocas'],
      ['editar_dev_trc', 'Editar devoluções e trocas'],
      ['concluir_dev_trc', 'Concluir devoluções e trocas'],
      ['cancelar_solicitacoes', 'Cancelar solicitações'],
      ['reabrir_solicitacoes', 'Reabrir solicitações'],
      ['criar_estorno', 'Solicitar estornos'],
    ],
  ],
  [
    'Financeiro',
    [
      ['encaminhar_financeiro', 'Encaminhar ao financeiro'],
      ['concluir_estorno', 'Concluir estornos'],
      ['cancelar_estorno_financeiro', 'Cancelar estornos no financeiro'],
    ],
  ],
  [
    'Entregas',
    [
      ['consultar_entregas', 'Consultar entregas'],
      ['criar_entregas', 'Criar lançamentos'],
      ['editar_entregas', 'Editar lançamentos'],
      ['excluir_entregas', 'Excluir lançamentos'],
      ['fechar_competencias', 'Fechar competências'],
      ['emitir_relatorios', 'Emitir relatórios'],
    ],
  ],
  [
    'Cadastros',
    [
      ['consultar_lojas', 'Consultar lojas'],
      ['cadastrar_lojas', 'Cadastrar lojas'],
      ['editar_lojas', 'Editar lojas'],
      ['consultar_entregadores', 'Consultar entregadores'],
      ['cadastrar_entregadores', 'Cadastrar entregadores'],
      ['editar_entregadores', 'Editar entregadores'],
      ['inativar_entregadores', 'Alterar situação de entregadores'],
      ['alterar_tarifas', 'Alterar tarifas'],
    ],
  ],
  [
    'Produtos',
    [
      ['consultar_produtos', 'Consultar produtos e pendências de cadastro'],
      ['cadastrar_produtos', 'Cadastrar, importar e completar produtos pendentes'],
      ['editar_produtos', 'Editar produtos cadastrados'],
      ['excluir_produtos', 'Excluir produtos sem vínculos'],
      ['gerenciar_departamentos', 'Criar departamentos de produtos'],
      ['gerenciar_cestas', 'Criar e editar composições de cestas'],
      ['imprimir_cestas', 'Imprimir A4 e etiquetas de cestas'],
    ],
  ],
  [
    'Administração',
    [
      ['consultar_usuarios', 'Consultar usuários'],
      ['cadastrar_usuarios', 'Cadastrar usuários'],
      ['editar_usuarios', 'Editar usuários'],
      ['inativar_usuarios', 'Inativar e reativar usuários'],
      ['redefinir_senhas', 'Redefinir senhas'],
      ['gerenciar_perfis', 'Gerenciar perfis e permissões'],
      ['gerenciar_usuarios', 'Administração principal (protegida)'],
    ],
  ],
];
let acGroups = acGroupsBase,
  acKeys = acGroups.flatMap((g) => g[1].map((x) => x[0]));
const acNames = { admin: 'Administrador', atendimento: 'Operacional', financeiro: 'Financeiro' },
  acDep = [
    'criar_entregas',
    'editar_entregas',
    'excluir_entregas',
    'fechar_competencias',
    'emitir_relatorios',
  ],
  acPriv = ['gerenciar_usuarios'];
let acData = null,
  acCtx = null,
  acPage = 0,
  conta46Ctx = null;
const adminKeys54 = [
  'consultar_usuarios',
  'cadastrar_usuarios',
  'editar_usuarios',
  'inativar_usuarios',
  'redefinir_senhas',
  'gerenciar_perfis',
];
function acRoot54() {
  return politicaAdministrativaPortal.administradorPrincipal();
}
function acAdmin() {
  return politicaAdministrativaPortal.podeAdministrarAcessos();
}
function acCan54(acao) {
  return politicaAdministrativaPortal.podeExecutarAcaoAdministrativa(acao);
}
function acGrant54(k) {
  return politicaAdministrativaPortal.podeConcederPermissao(k);
}
function acTarget54(r) {
  return politicaAdministrativaPortal.podeAdministrarConta(r);
}
function acFuncionario54(a) {
  return politicaAdministrativaPortal.podeAdministrarFuncionario(a);
}
function adminDeps54(prefix, admin) {
  portalDependenciasAdministrativas(prefix, admin, $, adminKeys54, acGrant54);
}
function acMessage(t = '', error = false, id = 'acMsg') {
  $(id).textContent = t;
  $(id).classList.toggle('erro', error);
}
function acClose() {
  centralRestaurarForm('ac');
  acCtx = null;
  if ($('acDialog').open) $('acDialog').close();
  $('acForm').reset();
  $('acConta').replaceChildren();
  $('acLoja').replaceChildren();
  $('acGrupos').replaceChildren();
  $('acContagem').textContent = '';
  acMessage('', false, 'acEditMsg');
}
function conflitoFuncionarioDev810() {
  const ctx = conta46Ctx;
  if (!ctx?.importado || ctx.existente || ctx.row) return null;
  return portalConflitoFuncionario(func48Rows, $('conta50Cpf').value, $('conta48Chapa').value);
}
function podeReconhecerDev17(c, ctx = conta46Ctx) {
  if (!ctx?.importado?.conta_existente || !c?.cpfConfirmado || !c.row?.auth_id || !c.row.chapa)
    return false;
  return portalPodeReconhecerFuncionario(c, ctx, $('conta48Chapa').value);
}
function mostrarVinculoDev810() {
  const root = $('contaVinculoDev810'),
    b = $('contaVincularDev810'),
    t = $('contaVinculoTextoDev810');
  const c = conflitoFuncionarioDev810();
  root.hidden = !c;
  if (!c) {
    b.hidden = true;
    t.textContent = '';
    return;
  }
  const a = c.row,
    ok = !!a && a.situacao === 'Ativo' && !a.auth_id && !!a.chapa,
    reconhecer = podeReconhecerDev17(c);
  b.hidden = !(ok || reconhecer);
  b.textContent = reconhecer ? 'Reconhecer conta existente' : 'Vincular funcionário existente';
  t.textContent = reconhecer
    ? 'Este funcionário já possui conta vinculada. Confirme que corresponde ao usuário importado. Nenhuma conta ou senha será criada.'
    : ok
      ? 'CPF encontrado: ' +
        a.nome +
        ' · Chapa ' +
        a.chapa +
        '. Vincule o cadastro existente para preservar o histórico.'
      : a
        ? 'CPF já cadastrado. Confira a situação e o acesso do funcionário na administração.'
        : 'CPF ou chapa já cadastrado. Confira se os dois identificadores pertencem à mesma pessoa.';
}
async function vincularFuncionarioDev810() {
  if (busy || !acRoot54()) return;
  const c = conflitoFuncionarioDev810(),
    a = c?.row,
    ctx = conta46Ctx;
  if (podeReconhecerDev17(c, ctx)) {
    if (
      !confirm(
        'Confirma que o usuário importado ' +
          ctx.importado.usuario_id +
          ' corresponde ao funcionário ' +
          a.nome +
          ' (chapa ' +
          a.chapa +
          ')? A conta, senha, permissões e histórico serão preservados.'
      )
    )
      return;
    const active = token;
    setBusy(true);
    let ok = false;
    try {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_reconhecer_importado_dev17',
        {
          p_usuario_id: ctx.importado.usuario_id,
          p_chapa: $('conta48Chapa').value.trim().toUpperCase(),
          p_cpf: $('conta50Cpf').value.replace(/\D/g, ''),
        },
        true
      );
      if (token !== active || conta46Ctx !== ctx) return;
      if (
        data?.sucesso !== true ||
        data.usuario_id !== ctx.importado.usuario_id ||
        data.auth_id !== a.auth_id
      )
        throw Error('Reconhecimento não confirmado. Atualize os cadastros antes de repetir.');
      ok = true;
      clearConta46();
    } catch (e) {
      if (token === active && conta46Ctx === ctx) $('conta46Msg').textContent = e.message;
    } finally {
      setBusy(false);
    }
    if (ok && token === active) {
      await acLoad();
      acMessage('Conta existente reconhecida. Nenhuma senha ou permissão foi alterada.');
    }
    return;
  }
  if (!a || a.situacao !== 'Ativo' || a.auth_id || !a.chapa || !c.cpfConfirmado) return;
  if (
    !confirm(
      'Vincular o usuário ' +
        ctx.importado.usuario_id +
        ' ao funcionário ' +
        a.nome +
        ' (chapa ' +
        a.chapa +
        ')? Confirme que são a mesma pessoa. O histórico de entregas será preservado.'
    )
  )
    return;
  ctx.existente = a;
  $('conta46Nome').value = a.nome;
  $('conta46Nome').readOnly = true;
  $('conta48Chapa').value = a.chapa;
  $('conta48Chapa').readOnly = true;
  $('conta50Cpf').value = a.cpf;
  $('conta50Cpf').readOnly = true;
  if (!$('conta50Tel').value) $('conta50Tel').value = a.telefone || '';
  const lojas = [...new Set([...escopo51Valores('conta'), ...(a.lojas || [])])];
  escopo51Montar('conta', lojas);
  $('conta48Motorista').value = a.motorista ?? '';
  $('conta48Ajudante').value = a.ajudante ?? '';
  $('conta50M').checked = a.motorista != null && Number(a.motorista) > 0;
  $('conta50A').checked = a.ajudante != null && Number(a.ajudante) > 0;
  $('conta50Tipo').value = 'operacional';
  $('conta50Tipo').options[0].disabled = true;
  contaTipo51();
  $('conta46Title').textContent = 'Vincular acesso ao funcionário';
  $('conta46Nota').textContent =
    'Cadastro existente selecionado. Confira função, lojas, tarifas e permissões antes de salvar.';
  $('conta46Msg').textContent = 'Funcionário vinculado ao formulário. Nenhuma gravação realizada.';
  mostrarVinculoDev810();
}
for (const id of ['conta50Cpf', 'conta48Chapa'])
  $(id).addEventListener('input', mostrarVinculoDev810);
$('contaVincularDev810').addEventListener('click', vincularFuncionarioDev810);
function limparUsuariosImportadosDev89() {
  const root = $('usuariosImportadosDev89');
  if (root) {
    root.hidden = true;
    $('usuariosImportadosListaDev89').replaceChildren();
    $('usuariosImportadosMsgDev89').textContent = '';
  }
}
async function carregarUsuariosImportadosDev89(refresh = false) {
  if (refresh !== true) limparUsuariosImportadosDev89();
  if (!acRoot54() || !acData || busy || $('painelAcessos').hidden) return;
  const active = token;
  const root = $('usuariosImportadosDev89');
  root.hidden = false;
  const out = $('usuariosImportadosMsgDev89');
  out.textContent = 'Consultando cadastros importados...';
  setBusy(true);
  try {
    const { data } = await post('/rest/v1/rpc/bigmais_exp_usuarios_importados_dev89', {}, true);
    if (token !== active || !acRoot54() || $('painelAcessos').hidden) return;
    if (
      !Array.isArray(data) ||
      data.some(
        (r) =>
          typeof r.usuario_id !== 'string' ||
          typeof r.nome !== 'string' ||
          typeof r.cargo !== 'string' ||
          !Array.isArray(r.lojas) ||
          r.lojas.some((x) => typeof x !== 'string') ||
          typeof r.conta_vinculada !== 'boolean' ||
          typeof r.admin_preservado !== 'boolean'
      )
    )
      throw Error('Lista de usuários importados inválida.');
    const rows = data.filter((r) => !r.admin_preservado && !r.conta_vinculada);
    const t = tableDev3([
      'Usuário / Login',
      'Nome de origem',
      'Perfil original',
      'Lojas vinculadas',
      'Situação',
      'Ações',
    ]);
    for (const r of rows) {
      const tr = t.tBodies[0].insertRow();
      for (const v of [r.usuario_id, r.nome, r.cargo, r.lojas.join(' · ')])
        tr.insertCell().textContent = v;
      tr.insertCell().textContent = r.conta_existente
        ? 'Conta existente · confirmar vínculo'
        : 'Pendente de ativação';
      const b = btnDev3(r.conta_existente ? 'Reconhecer conta' : 'Completar cadastro', () => {
        if (busy || !acRoot54() || !acData) return;
        openConta46();
        if (!conta46Ctx || !$('conta46Dialog').open) return;
        conta46Ctx.importado = r;
        $('conta46Nome').value = r.nome;
        $('conta46Exibicao').value = r.nome;
        gestaoCargos.preencher('conta48Cargo', r.cargo);
        $('conta50Tipo').value = 'operacional';
        contaTipo51();
        $('conta46Login').value = r.usuario_id.toLowerCase();
        $('conta46Login').readOnly = true;
        escopo51Montar(
          'conta',
          acData.lojas.filter((l) => r.lojas.includes(l.rotulo)).map((l) => l.id)
        );
        $('conta46Nota').textContent =
          'Informe o nome completo, a chapa e o CPF. O nome de exibição e o usuário de acesso foram recuperados do cadastro anterior. Confira a identidade antes de ativar.';
      });
      tr.insertCell().append(b);
    }
    mountTableDev3($('usuariosImportadosListaDev89'), t);
    out.textContent =
      rows.length +
      ' cadastro(s) aguardando ativação. Os dados de origem não continham chapa e CPF. Nenhuma senha antiga foi importada.';
    root.hidden = !rows.length;
    return true;
  } catch (e) {
    if (token === active) {
      if (e.status === 401 || e.status === 403 || e.code === '42501')
        limparUsuariosImportadosDev89();
      out.textContent = e.message || 'Não foi possível consultar os usuários importados.';
    }
    return false;
  } finally {
    setBusy(false);
  }
}
function acClear() {
  gestaoFuncionariosLocais.limpar();
  $('modeloStatusFiltro').value = 'true';
  $('modeloBuscaFiltro').value = '';
  modeloPaginaDev7 = 0;
  limparFila819();
  limparUsuariosImportadosDev89();
  $('acStatusDev').value = 'true';
  atualizarFiltroCargo('acCargoDev', []);
  $('acLojaDev').replaceChildren(new Option('Todas', ''));
  acIndicadoresDev();
  func48Clear();
  clearConta46();
  modelClear();
  scopeClose();
  acClose();
  acData = null;
  acIndicadoresDev();
  acPage = 0;
  $('acBusca').value = '';
  $('acLinhas').replaceChildren();
  $('acInfo').textContent = '—';
  acMessage();
  $('painelAcessos').hidden = true;
}
function legadoIndividualDev6(r) {
  return portalContaIndividualLegada(r, func48Rows);
}
function atualizarFiltroCargo(id, funcionarios) {
  const select = $(id),
    anterior = select.value;
  const cargos = portalCargosParaFiltro(funcionarios);
  select.replaceChildren(new Option('Todos os cargos', ''));
  for (const cargo of cargos) select.add(new Option(cargo, cargo));
  select.value = cargos.includes(anterior) ? anterior : '';
}
function acFiltered() {
  return portalFiltrarContas(
    acData?.contas || [],
    func48Rows,
    $('acBusca').value,
    $('acStatusDev').value,
    $('acLojaDev').value,
    $('acCargoDev').value
  );
}
function acIndicadoresDev() {
  const rows = (acData?.contas || []).filter((r) => !legadoIndividualDev6(r)),
    lojas = acData?.lojas || [],
    sel = $('acLojaDev'),
    v = sel.value;
  sel.replaceChildren(new Option('Todas', ''));
  for (const l of lojas) sel.add(new Option(l.rotulo, l.id));
  sel.value = lojas.some((l) => l.id === v) ? v : '';
  for (const [id, n] of [
    ['acTotalDev', rows.length],
    ['acAtivosDev', rows.filter((r) => r.ativo).length],
    ['acInativosDev', rows.filter((r) => !r.ativo).length],
    ['acLojasDev', lojas.length],
  ])
    $(id).textContent = acData ? n : '—';
}

function syncAc() {
  syncFila819();
  const ok = acAdmin();
  $('acLojasLinkDev2').hidden = !cadCanRead('lojas');
  $('acAbrirLojasDev2').disabled = busy || !cadCanRead('lojas');
  $('acPerfisLinkDev2').hidden = !acCan54('gerenciar_perfis');
  $('tabAcessos').hidden = !(ok || cadAdmin() || funcLocalPermitido());
  $('tabAcessos').disabled = busy || !(ok || cadAdmin() || funcLocalPermitido());
  gestaoFuncionariosLocais.sync();
  $('acUsuariosDev3').hidden = !ok;
  $('cargosFuncionaisAbrir').hidden = !acRoot54();
  $('cargosFuncionaisAbrir').disabled = busy;
  $('admin-kpis').hidden = !ok;
  $('acNoticeDev3').hidden = !ok;
  $('func48Dialog').hidden = !acRoot54();
  $('modelosDialog').hidden = !acCan54('gerenciar_perfis');
  cadSyncPanels();
  for (const id of ['acBusca', 'acAtualizar']) $(id).disabled = busy || !ok;
  $('acNovo').hidden = !acRoot54() || !acData?.pendentes.length;
  $('acNovo').disabled = busy || !acRoot54() || !acData?.pendentes.length;
  $('acCriarConta46').hidden = !acCan54('cadastrar_usuarios');
  $('acCriarConta46').disabled = busy || !acCan54('cadastrar_usuarios') || !acData;
  $('modelosAbrir').hidden = !acCan54('gerenciar_perfis');
  $('func48Abrir').hidden = !ok;
  syncConta46();
  $('acAnterior').disabled = busy || !ok || acPage === 0;
  $('acProxima').disabled = busy || !ok || (acPage + 1) * 10 >= acFiltered().length;
  for (const b of $('acLinhas').querySelectorAll('button'))
    b.disabled = busy || !ok || b.dataset.propria === 'true';
  $('acCampos').disabled = busy || !ok || !!acCtx?.uncertain;
  $('acSalvar').disabled = busy || !ok || !acCtx || !!acCtx?.uncertain;
  $('acCancelar').disabled = busy;
  syncScope();
  syncModels();
}
function acValidate(d) {
  return portalValidarContasAcesso(d, acKeys, acNames);
}
function acRender() {
  acIndicadoresDev();
  const contas = new Set((acData?.contas || []).map((r) => r.auth_id));
  atualizarFiltroCargo(
    'acCargoDev',
    func48Rows.filter((r) => contas.has(r.auth_id))
  );
  const rows = acFiltered();
  $('acTotalFiltroDev2').textContent = rows.length + ' usuário(s) no filtro';
  acPage = Math.min(acPage, Math.max(0, Math.ceil(rows.length / 10) - 1));
  const frag = document.createDocumentFragment();
  for (const r of rows.slice(acPage * 10, (acPage + 1) * 10)) {
    const tr = document.createElement('tr');
    const values = [
      r.login || portalRotuloLogin(r.email),
      r.nome,
      r.perfil === 'admin'
        ? ['Todas as lojas']
        : [r.loja_id, ...r.lojas_adicionais].map(
            (id) => acData.lojas.find((l) => l.id === id)?.rotulo || 'Loja indisponível'
          ),
      perfilNomeDev7(r),
      `${r.acoes.length}/${acKeys.length}`,
      r.ativo ? 'Ativo' : 'Inativo',
    ];
    for (const [i, value] of values.entries()) {
      const td = document.createElement('td');
      if (i === 2 || i === 5) {
        for (const v of Array.isArray(value) ? value : [value]) {
          const span = document.createElement('span');
          span.className = i === 2 ? 'tag-admin-original' : 'situacao-dev';
          span.dataset.situacao = v;
          span.textContent = v;
          td.append(span);
        }
      } else td.textContent = value;
      tr.append(td);
    }
    const td = document.createElement('td'),
      b = document.createElement('button');
    b.type = 'button';
    b.className = 'sec';
    b.textContent = r.propria ? 'Seu acesso' : 'Editar acesso';
    b.dataset.propria = String(r.propria);
    b.addEventListener('click', () => acOpen(r));
    if (acTarget54(r) && (acCan54('editar_usuarios') || acCan54('inativar_usuarios'))) td.append(b);
    if (acTarget54(r) && acCan54('redefinir_senhas') && r.ativo && r.perfil !== 'admin') {
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'sec';
      reset.textContent = 'Redefinir senha';
      reset.addEventListener('click', () => abrirRecuperacao819(r));
      td.append(reset);
    }
    if (acTarget54(r) && acCan54('redefinir_senhas') && !r.ativo && r.perfil !== 'admin') {
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'sec';
      reset.textContent = 'Redefinir senha';
      reset.addEventListener('click', () => openConta46(r));
      td.append(reset);
    }
    if (acTarget54(r) && acCan54('editar_usuarios') && r.ativo && r.perfil !== 'admin') {
      const scope = document.createElement('button');
      scope.type = 'button';
      scope.className = 'sec';
      scope.textContent = 'Lojas adicionais';
      scope.dataset.propria = 'false';
      scope.addEventListener('click', () => scopeOpen(r));
      td.append(scope);
    }
    if (!td.hasChildNodes()) td.textContent = '—';
    tr.append(td);
    frag.append(tr);
  }
  if (!rows.length && acData) {
    const tr = document.createElement('tr'),
      td = document.createElement('td');
    td.colSpan = 7;
    td.textContent = 'Nenhum usuário encontrado.';
    tr.append(td);
    frag.append(tr);
  }
  $('acLinhas').replaceChildren(frag);
  acComplementarDev3(rows.slice(acPage * 10, (acPage + 1) * 10));
  $('acInfo').textContent =
    `${rows.length} contas · ${acData?.pendentes.length || 0} pendentes · Página ${acPage + 1} de ${Math.max(1, Math.ceil(rows.length / 10))}`;
  syncAc();
}
function acError(e) {
  return portalMensagemErroAcesso(e);
}
async function acLoadBaseDev3(refresh = false) {
  if (busy || !acAdmin()) return false;
  const active = token,
    lojaFiltro = $('acLojaDev').value,
    paginaAnterior = acPage;
  if (!refresh) {
    acData = null;
    acPage = 0;
    acRender();
  }
  setBusy(true);
  if (!refresh) acMessage('Consultando acessos...');
  try {
    // Leituras independentes: uma viagem de rede não precisa aguardar a outra.
    const [base, catalogo] = await Promise.allSettled([
      post('/rest/v1/rpc/bigmais_exp_admin_listar_acessos_dev7', {}, true),
      gestaoCargos.carregar(),
    ]);
    if (token !== active) return false;
    if (!acAdmin() || base.status === 'rejected' || catalogo.status === 'rejected') {
      gestaoCargos.limpar();
    }
    if (!acAdmin()) return false;
    if (base.status === 'rejected') throw base.reason;
    acData = acValidate(base.value.data);
    acPage = paginaAnterior;
    acIndicadoresDev();
    $('acLojaDev').value = acData.lojas.some((l) => l.id === lojaFiltro) ? lojaFiltro : '';
    acRender();
    acMessage(
      acData.pendentes.length
        ? 'Há contas confirmadas aguardando vínculo.'
        : 'Nenhuma conta pendente de vínculo.'
    );
    return true;
  } catch (e) {
    if (token !== active) return false;
    if (e.status === 401) {
      clearSession();
      msg('Sessão encerrada. Entre novamente.', true);
    } else {
      if (e.status === 403 || e.code === '42501') {
        acData = null;
        func48Rows = [];
        acRender();
        func48Render();
        limparFila819();
        limparUsuariosImportadosDev89();
      }
      acMessage(acError(e), true);
    }
    return false;
  } finally {
    setBusy(false);
  }
}
function cadPermissionDeps(prefix, admin) {
  portalDependenciasCadastros(prefix, admin, $);
}
function acSelected() {
  return portalPermissoesSelecionadas('acP_', $, acKeys);
}
function acRules() {
  const admin = $('acPerfil').value === 'admin';
  const edit = acRoot54() || acCan54('editar_usuarios');
  $('acPerfil').disabled = !acRoot54() || !!acCtx?.modelo;
  $('acAtivo').disabled = !acCan54('inativar_usuarios');
  const func =
    acCtx?.row &&
    func48Rows.find((x) => x.auth_id === acCtx.row.auth_id && x.entregador_id && x.lojas?.length);
  $('acLoja').disabled = admin || !edit || !!func;
  $('acLoja').required = !admin;
  if (admin) $('acLoja').value = '';
  else if (func) $('acLoja').value = func.lojas[0];
  $('acLoja').parentElement.hidden = !!func;
  portalRegrasFormularioContaExistente(
    $,
    admin,
    edit,
    acKeys,
    acPriv,
    acDep,
    adminKeys54,
    acGrant54
  );
  regrasModeloDev7();
  const semAcesso = $('acTipo18').value === 'nenhum';
  const individual = semAcesso || $('acTipo18').value === 'individual';
  $('acGrupos').hidden = individual;
  $('acModeloWrapDev7').hidden = individual || admin;
  $('acContagem').hidden = individual;
  $('acAtivo').parentElement.hidden = individual;
  $('acAtivo').disabled = individual || !acCan54('inativar_usuarios');
  $('acPadrao').parentElement.hidden = individual;
  $('acTipoNota18').textContent = semAcesso
    ? 'Somente cadastro funcional. O portal, o coletor e a credencial individual serão bloqueados; o cadastro, as atuações e o histórico serão preservados.'
    : individual
    ? 'Sem acesso ao portal. Ao salvar, o perfil e as permissões do portal serão removidos; atuações individuais e senha do coletor serão preservadas.'
    : admin
      ? 'Acesso global e todas as permissões. Separação exige habilitação própria.'
      : 'Usuário e senha obrigatórios. Selecione o perfil de permissões e as permissões extras.';
  $('acPadrao').hidden = !acCan54('gerenciar_perfis');
  $('acContagem').textContent =
    `${acSelected().length} de ${acKeys.length} permissões selecionadas`;
}
function acApply(a) {
  for (const k of acKeys) $('acP_' + k).checked = a.includes(k);
  acRules();
}
function acDefault() {
  const p = acData.perfis.find((x) => x.id === $('acPerfil').value);
  if (p) acApply(p.id === 'admin' ? p.acoes : []);
}
function acOpenBaseDev7(r = null, central = false) {
  if (
    busy ||
    !acAdmin() ||
    !acData ||
    (r && (!acTarget54(r) || (!acCan54('editar_usuarios') && !acCan54('inativar_usuarios')))) ||
    (!r && (!acRoot54() || !acData.pendentes.length))
  )
    return;
  acClose();
  acCtx = { row: r, uncertain: false };
  $('acTitulo').textContent = r ? 'Editar acesso' : 'Vincular conta confirmada';
  const c = $('acConta');
  for (const a of r ? [r] : acData.pendentes)
    c.add(new Option(a.login || portalRotuloLogin(a.email), a.auth_id));
  c.disabled = !!r;
  $('acNome').value = r?.nome || '';
  $('acNome').readOnly = !!r;
  $('acPerfil').value = r?.perfil || 'atendimento';
  $('acTipo18').querySelector('option[value="nenhum"]').disabled = !(acRoot54() && r && func48Rows.some(f => f.auth_id === r.auth_id && f.entregador_id));
  $('acTipo18').value = r?.sem_acesso ? 'nenhum' : r?.tipo_acesso || 'operacional';
  $('acTipo18').disabled = !acRoot54();
  $('acLoja').replaceChildren(new Option('Selecione uma loja', ''));
  for (const l of acData.lojas) $('acLoja').add(new Option(l.rotulo, l.id));
  $('acLoja').value = r?.loja_id || '';
  $('acAtivo').value = String(r?.ativo ?? true);
  for (const [group, actions] of acGroups) {
    const f = document.createElement('fieldset'),
      leg = document.createElement('legend');
    leg.textContent = group;
    f.append(leg);
    for (const [k, name] of actions) {
      const label = document.createElement('label'),
        cb = document.createElement('input'),
        span = document.createElement('span');
      label.className = 'acCheck';
      cb.type = 'checkbox';
      cb.id = 'acP_' + k;
      span.textContent = name;
      label.append(cb, span);
      cb.addEventListener('change', acRules);
      f.append(label);
    }
    $('acGrupos').append(f);
  }
  portalMontarProducaoPendente($('acGrupos'), document, acKeys);
  montarEscolhaPerfilDev7(r);
  if (r) acApply(r.acoes);
  else acDefault();
  if (central) centralMontarForm('ac');
  else $('acDialog').showModal();
  syncAc();
}
function acPayload() {
  return portalDadosContaAcesso(acCtx, $, acSelected);
}
$('tabAcessos').addEventListener('click', adminDev3);
$('acAtualizar').addEventListener('click', adminRefreshDev3);
$('acBusca').addEventListener('input', () => {
  acPage = 0;
  acRender();
});
$('acAnterior').addEventListener('click', () => {
  if (!busy && acPage) {
    acPage--;
    acRender();
  }
});
$('acProxima').addEventListener('click', () => {
  if (!busy && (acPage + 1) * 10 < acFiltered().length) {
    acPage++;
    acRender();
  }
});
$('acNovo').addEventListener('click', () => acOpen());
$('acCancelar').addEventListener('click', () => {
  if (!busy) acClose();
});
$('acDialog').addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) acClose();
});
$('acTipo18').addEventListener('change', () => {
  if (!acCtx) return;
  const tipo = $('acTipo18').value,
    old = $('acPerfil').value;
  if (tipo === 'admin' && old !== 'admin') {
    if (
      !confirm('Conceder acesso administrativo global? A alteração só será aplicada ao salvar.')
    ) {
      $('acTipo18').value = 'operacional';
      acRules();
      return;
    }
    acCtx.modelo = null;
    $('acModeloDev7').value = '';
    $('acPerfil').value = 'admin';
    $('acAtivo').value = 'true';
    acDefault();
    return;
  }
  if (old === 'admin' && tipo !== 'admin') {
    if (!confirm('Remover o tipo administrativo? O último administrador permanece protegido.')) {
      $('acTipo18').value = 'admin';
      acRules();
      return;
    }
    $('acPerfil').value = 'atendimento';
    acCtx.modelo = null;
    $('acModeloDev7').value = '';
    acDefault();
  }
  if (!['nenhum', 'individual'].includes(tipo) && acCtx.row?.tipo_acesso === 'individual') {
    const pendente = func48Rows.some(f => f.auth_id === acCtx.row.auth_id && f.ativacao_pendente);
    $('acAtivo').value = pendente ? 'false' : 'true';
  }
  acRules();
});
$('acPerfil').addEventListener('change', () => {
  if (acCtx) {
    acCtx.modelo = null;
    $('acModeloDev7').value = '';
    acDefault();
  }
});
$('acPadrao').addEventListener('click', () => {
  if (acCtx) aplicarEscolhaDev7(true);
});
$('acForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (func48Ctx && centralForm('ac').parentElement === centralPainel('ac')) {
    await salvarCadastro22();
    return;
  }
  if (busy || !acAdmin() || !acCtx || acCtx.uncertain) return;
  const ctx = acCtx,
    active = token;
  let p;
  try {
    p = acPayload();
  } catch (e) {
    acMessage(e.message, true, 'acEditMsg');
    return;
  }
  if (
    func48Ctx &&
    centralForm('ac').parentElement === centralPainel('ac') &&
    func48Ctx.atuacoesInicial !== assinaturaAtuacoes17() &&
    !confirm(
      'Há alterações de tarifas ainda não salvas. Descartar essas alterações e salvar somente o acesso ao portal?'
    )
  )
    return;
  if (
    !confirm(
      p.p_tipo_acesso === 'nenhum'
        ? 'Remover todos os acessos? O portal, o coletor e as sessões serão bloqueados. O cadastro funcional permanecerá ativo.'
        : p.p_tipo_acesso === 'individual' && ctx.row?.tipo_acesso !== 'individual'
        ? 'Alterar para Individual? O perfil e todas as permissões do portal serão removidos. A senha do coletor e as atuações serão preservadas.'
        : 'Confirma salvar estas permissões? As lojas vinculadas serão preservadas.'
    )
  )
    return;
  setBusy(true);
  acMessage('Salvando permissões...', false, 'acEditMsg');
  let done = false;
  try {
    const { data } = await post('/rest/v1/rpc/bigmais_exp_salvar_tipo_acesso_dev20', p, true);
    if (token !== active || ctx !== acCtx) return;
    if (
      data?.sucesso !== true ||
      data.auth_id !== p.p_auth_id ||
      data.ativo !== p.p_ativo ||
      data.tipo_acesso !== p.p_tipo_acesso ||
      !/^[a-f0-9]{32}$/.test(data.revisao || '')
    )
      throw Error('Gravação não confirmada.');
    done = true;
    acClose();
  } catch (e) {
    if (token !== active || ctx !== acCtx) return;
    if (e.status === 401) {
      clearSession();
      msg('Sessão encerrada. Confira o acesso antes de repetir.', true);
    } else {
      ctx.uncertain = !['22023', '23514', '42501'].includes(e.code);
      acMessage(
        acError(e) + (ctx.uncertain ? ' Feche a janela e atualize a lista antes de repetir.' : ''),
        true,
        'acEditMsg'
      );
    }
  } finally {
    setBusy(false);
  }
  if (done && token === active && (await acLoad()))
    acMessage(
      'Acesso salvo. Para conferir a interface do usuário alterado, saia e entre novamente.'
    );
});

// 041: escopo adicional, separado da gravacao do perfil para evitar gravacao parcial.
function scopeClose() {
  centralRestaurarForm('scope');
  scopeCtx = null;
  if ($('scopeDialog').open) $('scopeDialog').close();
  $('scopeLojas').replaceChildren();
  $('scopeConta').textContent = '';
  acMessage('', false, 'scopeMsg');
}
function syncScope() {
  const ok = acAdmin() && !!scopeCtx && !scopeCtx.uncertain;
  $('scopeCampos').disabled = busy || !ok;
  $('scopeSalvar').disabled = busy || !ok;
  $('scopeCancelar').disabled = busy;
}
function scopeOpen(r, central = false) {
  const a = func48Rows.find((x) => x.auth_id === r?.auth_id && x.entregador_id && x.lojas?.length);
  if (a && !central) {
    func48Edit(a);
    return;
  }
  if (
    busy ||
    !acCan54('editar_usuarios') ||
    !acData ||
    !acTarget54(r) ||
    !r.ativo ||
    r.perfil === 'admin'
  )
    return;
  scopeClose();
  acClose();
  scopeCtx = { row: r, uncertain: false };
  const principal = acData.lojas.find((l) => l.id === r.loja_id);
  if (!principal || r.lojas_adicionais.some((id) => !acData.lojas.some((l) => l.id === id))) {
    scopeClose();
    acMessage('Escopo indisponível. Atualize a lista.', true);
    return;
  }
  $('scopeConta').textContent =
    r.nome + ' · ' + (r.login || portalRotuloLogin(r.email)) + ' · Principal: ' + principal.rotulo;
  for (const l of acData.lojas) {
    if (l.id === r.loja_id) continue;
    const lab = document.createElement('label'),
      cb = document.createElement('input'),
      span = document.createElement('span');
    lab.className = 'acCheck';
    cb.type = 'checkbox';
    cb.value = l.id;
    cb.checked = r.lojas_adicionais.includes(l.id);
    span.textContent = l.rotulo;
    lab.append(cb, span);
    $('scopeLojas').append(lab);
  }
  if (central) centralMontarForm('scope');
  else $('scopeDialog').showModal();
  syncScope();
}
$('scopeCancelar').addEventListener('click', () => {
  if (!busy) scopeClose();
});
$('scopeDialog').addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) scopeClose();
});
$('scopeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || !acAdmin() || !scopeCtx || scopeCtx.uncertain) return;
  const ctx = scopeCtx,
    active = token,
    lojas = Array.from($('scopeLojas').querySelectorAll('input:checked'), (el) => el.value).sort();
  if (
    lojas.length > 100 ||
    lojas.some((x) => x === ctx.row.loja_id || !acData.lojas.some((l) => l.id === x))
  ) {
    acMessage('Seleção inválida.', true, 'scopeMsg');
    return;
  }
  if (!confirm('Confirma alterar as lojas adicionais desta conta?')) return;
  setBusy(true);
  acMessage('Salvando lojas...', false, 'scopeMsg');
  let done = false;
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_admin_salvar_escopo',
      { p_auth_id: ctx.row.auth_id, p_revisao: ctx.row.revisao, p_lojas: lojas },
      true
    );
    if (token !== active || ctx !== scopeCtx) return;
    if (
      data?.sucesso !== true ||
      !Array.isArray(data.lojas_adicionais) ||
      JSON.stringify(data.lojas_adicionais.slice().sort()) !== JSON.stringify(lojas) ||
      !/^[a-f0-9]{32}$/.test(data.revisao || '')
    )
      throw Error('Gravação não confirmada.');
    done = true;
    scopeClose();
  } catch (e) {
    if (token !== active || ctx !== scopeCtx) return;
    if (e.status === 401) {
      clearSession();
      msg('Sessão encerrada. Entre novamente.', true);
    } else {
      ctx.uncertain = !['22023', '42501', '23514'].includes(e.code);
      acMessage(
        acError(e) + (ctx.uncertain ? ' Feche e atualize a lista antes de repetir.' : ''),
        true,
        'scopeMsg'
      );
    }
  } finally {
    setBusy(false);
  }
  if (done && token === active && (await acLoad()))
    acMessage(
      'Lojas adicionais salvas. Saia e entre com a conta alterada para atualizar a interface.'
    );
});

// 045: modelos reutilizaveis. Nenhum acesso reservado e liberado pelo cliente.
let modelData = null,
  modelCtx = null,
  modelTarget = null,
  modelUncertain = false;
const modelUuid = (x) =>
  typeof x === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
function modelClose(id) {
  if ($(id).open) $(id).close();
}
function modelClear() {
  modelClose('modelosDialog');
  modelClose('modeloEditor');
  modelClose('modeloAplicar');
  modelData = null;
  modelCtx = null;
  modelTarget = null;
  modelUncertain = false;
  modeloPaginaDev7 = 0;
  $('modeloTotalFiltro').textContent = '';
  $('modelosLista').replaceChildren();
  $('acPerfisDev3').textContent = '—';
  $('modeloGrupos').replaceChildren();
  $('modeloEscolha').replaceChildren();
  $('modeloPrevia').replaceChildren();
  $('modeloForm').reset();
  $('modeloAplicarForm').reset();
  $('modeloAplicarConta').textContent = '';
  for (const id of ['modelosMsg', 'modeloMsg', 'modeloAplicarMsg']) acMessage('', false, id);
}
function syncModels() {
  const ok = acAdmin();
  for (const id of [
    'modelosAbrir',
    'modelosNovo',
    'modelosFechar',
    'modeloCancelar',
    'modeloAplicarCancelar',
    'modeloStatusFiltro',
    'modeloBuscaFiltro',
    'modeloLimparFiltro',
  ])
    $(id).disabled = busy || !ok;
  for (const id of ['modeloCampos', 'modeloSalvar', 'modeloAplicarCampos', 'modeloAplicarSalvar'])
    $(id).disabled = busy || !ok || modelUncertain;
  for (const el of $('modelosLista').querySelectorAll('button')) el.disabled = busy || !ok;
}
function modelValidate(d) {
  return portalValidarModelosAcesso(d, acKeys, acPriv, modelUuid, acKeys.length);
}
function modelFiltered() {
  return portalFiltrarPerfis(
    modelData?.modelos || [],
    $('modeloStatusFiltro').value,
    $('modeloBuscaFiltro').value
  );
}
function modelRender() {
  const rows = modelFiltered();
  modeloPaginaDev7 = Math.min(modeloPaginaDev7, Math.max(0, Math.ceil(rows.length / 8) - 1));
  const t = tableDev3(['Perfil', 'Permissões liberadas', 'Vínculos', 'Situação', 'Ações']);
  for (const r of rows.slice(modeloPaginaDev7 * 8, (modeloPaginaDev7 + 1) * 8)) {
    const tr = t.tBodies[0].insertRow();
    tr.insertCell().textContent = r.nome;
    const c = tr.insertCell();
    c.className = 'perfil-resumo-dev3';
    for (const [grupo, acoes] of acGroups) {
      const liberadas = acoes.filter(([k]) => r.acoes.includes(k));
      if (!liberadas.length) continue;
      const bloco = document.createElement('div'),
        tag = document.createElement('span'),
        txt = document.createElement('span');
      bloco.className = 'perfil-grupo-dev7';
      tag.className = 'tag-admin-original';
      tag.textContent = grupo;
      txt.textContent = liberadas.map((x) => x[1]).join(' · ');
      bloco.append(tag, txt);
      c.append(bloco);
    }
    if (!c.hasChildNodes()) c.textContent = 'Sem permissões';
    const vinc = tr.insertCell();
    vinc.textContent = String(r.contas_vinculadas ?? 0);
    if (r.contas_desatualizadas) {
      const info = document.createElement('small');
      info.className = 'func-detalhe-dev3';
      info.textContent = r.contas_desatualizadas + ' aguardando sincronização';
      vinc.append(info);
    }
    tr.insertCell().append(tagDev3(r.ativo ? 'Ativo' : 'Inativo'));
    const td = tr.insertCell();
    if (acCan54('gerenciar_perfis') && r.acoes.every(acGrant54))
      td.append(btnDev3('Editar', () => modelEdit(r)));
    if (acRoot54()) {
      const del = btnDev3('Excluir', () => excluirModeloDev88(r));
      del.className = 'sec';
      const impedimento = motivoExclusaoModelo(r);
      del.title = impedimento || 'Excluir somente o perfil de permissões, sem alterar cargos funcionais.';
      del.disabled = !!impedimento;
      if (impedimento) {
        del.textContent = r.protegido === true ? 'Protegido' : r.contas_vinculadas > 0 ? 'Em uso' : 'Indisponível';
        const info = document.createElement('small');
        info.className = 'func-detalhe-dev3';
        info.textContent = impedimento;
        td.append(info);
      }
      td.append(' ', del);
    }
  }
  mountTableDev3($('modelosLista'), t);
  $('modeloPagDev7').hidden = rows.length <= 8;
  $('modeloAntDev7').disabled = modeloPaginaDev7 === 0;
  $('modeloProxDev7').disabled = (modeloPaginaDev7 + 1) * 8 >= rows.length;
  $('modeloInfoDev7').textContent =
    'Página ' + (modeloPaginaDev7 + 1) + ' de ' + Math.max(1, Math.ceil(rows.length / 8));
  $('acPerfisDev3').textContent = modelData.modelos.length;
  $('modeloTotalFiltro').textContent =
    rows.length + ' de ' + modelData.modelos.length + ' perfis no filtro';
  acMessage(
    rows.length ? '' : 'Nenhum perfil encontrado com os filtros selecionados.',
    false,
    'modelosMsg'
  );
}
async function modelFetch() {
  const { data } = await post('/rest/v1/rpc/bigmais_exp_admin_listar_modelos', {}, true);
  return modelValidate(data);
}
async function modelOpen(refresh = false) {
  if (busy || !acCan54('gerenciar_perfis')) return;
  const paginaAnterior = modeloPaginaDev7;
  if (refresh !== true) modelClear();
  const active = token;
  setBusy(true);
  acMessage('Consultando perfis...');
  try {
    const data = await modelFetch();
    if (token !== active || !acCan54('gerenciar_perfis')) return;
    modelData = data;
    modeloPaginaDev7 = paginaAnterior;
    modelRender();
    $('modelosDialog').hidden = false;
    acMessage();
    return true;
  } catch (e) {
    if (token === active) {
      if (e.status === 403 || e.code === '42501') modelClear();
      modelError(e, 'acMsg');
    }
    return false;
  } finally {
    setBusy(false);
  }
}
function modelError(e, id) {
  if (e.status === 401) {
    clearSession();
    msg('Sessão encerrada. Entre novamente.', true);
    return;
  }
  acMessage(acError(e), true, id);
}
function modelSelected() {
  return portalPermissoesSelecionadas('modP_', $, acKeys);
}
function modelRules() {
  portalRegrasFormularioPerfil($, acKeys, acDep, adminKeys54, acGrant54);
}
function modelSetDefault() {
  const d = [];
  for (const k of acKeys) {
    const e = $('modP_' + k);
    if (e) e.checked = d.includes(k) && !acPriv.includes(k);
  }
  modelRules();
}
function modelEdit(r = null) {
  if (busy || !acCan54('gerenciar_perfis') || !modelData || (r && !r.acoes.every(acGrant54)))
    return;
  // A lista é uma seção da página e permanece montada sob o editor.
  modelCtx = { row: r };
  modelUncertain = false;
  $('modeloNome').value = r?.nome || '';
  $('modeloBase').value = r?.base || 'atendimento';
  $('modeloAtivo').value = String(r?.ativo ?? true);
  const groups = $('modeloGrupos');
  groups.replaceChildren();
  for (const modulo of [...new Set(modelData.catalogo.map((x) => x.modulo))]) {
    const f = document.createElement('fieldset'),
      legend = document.createElement('legend');
    legend.textContent =
      { Solicitacoes: 'Solicitações', Administracao: 'Administração', Producao: 'Produção' }[
        modulo
      ] || modulo;
    f.append(legend);
    for (const p of modelData.catalogo.filter(
      (x) => x.modulo === modulo && x.estado === 'existente'
    )) {
      const l = document.createElement('label'),
        cb = document.createElement('input'),
        t = document.createElement('span');
      const blocked =
        p.estado !== 'existente' ||
        acPriv.includes(p.codigo) ||
        !acKeys.includes(p.codigo) ||
        !acGrant54(p.codigo);
      l.className = 'acCheck';
      cb.type = 'checkbox';
      cb.id = 'modP_' + p.codigo;
      cb.disabled = blocked;
      cb.checked = !blocked && !!r?.acoes.includes(p.codigo);
      t.textContent =
        (acGroups.flatMap((g) => g[1]).find((x) => x[0] === p.codigo)?.[1] || p.descricao).replace(
          /(?:\s*\(protegida\))+/gi,
          ''
        ) + (blocked ? ' (protegida)' : '');
      l.append(cb, t);
      cb.addEventListener('change', modelRules);
      f.append(l);
    }
    groups.append(f);
  }
  if (!r) {
    for (const k of acKeys) {
      const el = $('modP_' + k);
      if (el) el.checked = false;
    }
  }
  portalMontarProducaoPendente(groups, document, acKeys);
  modelRules();
  $('modeloTitulo').textContent = r ? 'Editar perfil personalizado' : 'Novo perfil personalizado';
  acMessage('', false, 'modeloMsg');
  $('modeloEditor').showModal();
  syncModels();
}
function modelBack() {
  if (busy) return;
  modelClose('modeloEditor');
  modelCtx = null;
  modelUncertain = false;
  $('modeloGrupos').replaceChildren();
  $('modeloForm').reset();
  $('modelosDialog').hidden = false;
  syncModels();
}
$('modelosAbrir').addEventListener('click', modelOpen);
$('modelosNovo').addEventListener('click', () => modelEdit());
$('modelosFechar').addEventListener('click', () => {
  if (!busy) modelClear();
});
$('modelosDialog').addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) modelClear();
});
$('modeloCancelar').addEventListener('click', modelBack);
$('modeloEditor').addEventListener('cancel', (e) => {
  e.preventDefault();
  modelBack();
});
$('modeloBase').addEventListener('change', modelSetDefault);
$('modeloForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || !acAdmin() || !modelCtx || modelUncertain) return;
  const active = token,
    ctx = modelCtx,
    params = {
      p_id: ctx.row?.id ?? null,
      p_revisao: ctx.row?.revisao ?? null,
      p_nome: $('modeloNome').value.trim(),
      p_base: $('modeloBase').value,
      p_acoes: modelSelected(),
      p_ativo: $('modeloAtivo').value === 'true',
    };
  if (!params.p_nome) return;
  setBusy(true);
  let done = false;
  try {
    const { p_nome, ...pre } = params;
    const { data: impacto } = await post('/rest/v1/rpc/bigmais_exp_previa_modelo_dev19', pre, true);
    if (token !== active || modelCtx !== ctx) return;
    const resumo = portalResumoImpactoPerfil(impacto, acGroups);
    if (
      !confirm(
        'Salvar perfil e sincronizar ' +
          impacto.total +
          ' conta(s) vinculada(s)? Lojas e situação serão preservadas.\n\n' +
          resumo
      )
    )
      return;
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_salvar_modelo_dev19',
      { ...params, p_assinatura: impacto.assinatura },
      true
    );
    if (token !== active || modelCtx !== ctx) return;
    portalValidarGravacaoPerfil(data, params, modelUuid);
    done = true;
  } catch (e) {
    if (token === active && ctx === modelCtx) {
      modelUncertain = !['22023', '23505', '42501', '23514'].includes(e.code);
      if (e.code === '23514')
        acMessage(
          e.message || 'Perfil em uso: revise os vínculos antes de alterar.',
          true,
          'modeloMsg'
        );
      else modelError(e, 'modeloMsg');
      if (modelUncertain)
        acMessage(
          'Operação não confirmada ou revisão alterada. Cancele e reabra a lista antes de repetir.',
          true,
          'modeloMsg'
        );
    }
  } finally {
    setBusy(false);
  }
  if (done && token === active) {
    modelBack();
    await acLoadBaseDev3(true);
    if (token === active && acCan54('gerenciar_perfis')) {
      await modelOpen(true);
      acMessage('Perfil salvo e contas vinculadas sincronizadas.', false, 'modelosMsg');
    }
  }
});
async function modelStartApply(r) {
  if (
    busy ||
    !acCan54('gerenciar_perfis') ||
    !acCan54('editar_usuarios') ||
    !acTarget54(r) ||
    r.tipo_acesso !== 'operacional'
  )
    return;
  modelClear();
  await acOpen(r, true);
}

function modelPreview() {
  const m = modelData?.modelos.find((x) => x.id === $('modeloEscolha').value && x.ativo),
    div = $('modeloPrevia');
  div.replaceChildren();
  $('modeloConfirmar').checked = false;
  if (!m || !modelTarget) return;
  const title = document.createElement('p');
  title.textContent = 'Permissões que serão adicionadas ou removidas:';
  div.append(title);
  for (const texto of portalPreviaPermissoesPerfil(m, modelTarget, acGroups)) {
    const p = document.createElement('p');
    p.textContent = texto;
    div.append(p);
  }
}
$('modeloEscolha').addEventListener('change', modelPreview);
$('modeloAplicarCancelar').addEventListener('click', () => {
  if (!busy) {
    modelClear();
    if (!$('painelAcessos').hidden) modelOpen();
  }
});
$('modeloAplicar').addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) {
    modelClear();
    if (!$('painelAcessos').hidden) modelOpen();
  }
});
$('modeloAplicarForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || !acAdmin() || !modelTarget || modelUncertain || !$('modeloConfirmar').checked) return;
  const active = token,
    r = modelTarget,
    m = modelData?.modelos.find((x) => x.id === $('modeloEscolha').value && x.ativo);
  if (!m) return;
  setBusy(true);
  let done = false;
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_admin_aplicar_modelo',
      {
        p_auth_id: r.auth_id,
        p_revisao_acesso: r.revisao,
        p_modelo_id: m.id,
        p_revisao_modelo: m.revisao,
      },
      true
    );
    if (token !== active || modelTarget !== r) return;
    if (
      data?.sucesso !== true ||
      data.auth_id !== r.auth_id ||
      data.modelo_id !== m.id ||
      !/^[a-f0-9]{32}$/.test(data.revisao || '') ||
      JSON.stringify(data.acoes?.slice().sort()) !== JSON.stringify(m.acoes.slice().sort()) ||
      JSON.stringify(data.lojas_adicionais?.slice().sort()) !==
        JSON.stringify(r.lojas_adicionais.slice().sort())
    )
      throw Error('Aplicação não confirmada. Atualize os acessos.');
    done = true;
    modelClear();
  } catch (e) {
    if (token === active && modelTarget === r) {
      modelUncertain = !['22023', '42501', '23514'].includes(e.code);
      modelError(e, 'modeloAplicarMsg');
      if (modelUncertain)
        acMessage(
          'Aplicação não confirmada ou revisão alterada. Feche e atualize os acessos antes de repetir.',
          true,
          'modeloAplicarMsg'
        );
    }
  } finally {
    setBusy(false);
  }
  if (done && token === active && (await acLoad())) {
    acMessage('Perfil aplicado. As lojas autorizadas foram mantidas.');
    if (acCan54('gerenciar_perfis')) await modelOpen();
  }
});

// 047: user/password management. Account creation never exposes the internal email or server key.

function clearConta46() {
  $('conta46Login').readOnly = false;
  $('conta46Exibicao').required = false;
  $('conta50Cpf').readOnly = false;
  $('contaVinculoDev810').hidden = true;
  $('contaExtrasDev7').replaceChildren();
  conta46Ctx = null;
  configContaDev3(false);
  const d = $('conta46Dialog');
  if (d.open) d.close();
  $('conta46Form').reset();
  $('conta46Loja').replaceChildren();
  $('conta46Target').textContent = '';
  $('conta46Msg').textContent = '';
}
function syncConta46() {
  const ok = !!conta46Ctx && acAdmin();
  $('conta46Fields').disabled = busy || !ok || !!conta46Ctx?.uncertain;
  $('conta46Salvar').disabled = busy || !ok || !!conta46Ctx?.uncertain;
  $('conta46Cancelar').disabled = busy;
}
function conta17Aba(k) {
  const reset = !!conta46Ctx?.row;
  const dados = k === 'dados' && !reset;
  $('conta17Dados').hidden = !dados;
  $('conta17Acessos').hidden = dados || reset;
  $('conta17TabDados').setAttribute('aria-pressed', String(dados));
  $('conta17TabAcessos').setAttribute('aria-pressed', String(!dados));
  $('conta17Avancar').hidden = !dados;
  $('conta46Salvar').hidden = dados;
}
function conta17Avancar() {
  if (busy || !conta46Ctx || conta46Ctx.row) return;
  const c = conflitoFuncionarioDev810();
  if (c) {
    mostrarVinculoDev810();
    $('conta46Msg').textContent = podeReconhecerDev17(c)
      ? 'Clique em Reconhecer conta existente para concluir sem duplicar o cadastro.'
      : c.row && !c.row.auth_id
        ? 'Vincule o funcionário existente antes de continuar.'
        : 'Confira a chapa, o CPF e a conta vinculada. Não será criado cadastro duplicado.';
    $('contaVinculoDev810').scrollIntoView({ block: 'center' });
    return;
  }
  if (conta46Ctx.importado?.conta_existente) {
    $('conta46Msg').textContent =
      'Já existe uma conta com esse login. Informe a chapa e o CPF do funcionário correspondente para reconhecê-la.';
    return;
  }
  for (const el of $('conta17Dados').querySelectorAll('input,select'))
    if (!el.disabled && !el.checkValidity()) {
      el.reportValidity();
      return;
    }
  conta17Aba('ac');
}
$('conta17TabDados').onclick = () => {
  if (!busy) conta17Aba('dados');
};
$('conta17TabAcessos').onclick = conta17Avancar;
$('conta17Avancar').onclick = conta17Avancar;
$('conta46Form').addEventListener(
  'invalid',
  (e) => {
    if (conta46Ctx && !conta46Ctx.row) {
      const k = $('conta17Dados').contains(e.target) ? 'dados' : 'ac';
      conta17Aba(k);
    }
  },
  true
);
$('conta17Sep').addEventListener('change', () => {
  if ($('conta50Tipo').value === 'nenhum') $('conta50Tipo').value = 'individual';
  contaTipo51();
});
$('conta50Tipo').addEventListener('change', () => {
  if ($('conta50Tipo').value === 'nenhum') $('conta17Sep').checked = false;
});
function openConta46(r = null, existente = null, origemEntrega = false) {
  if (
    busy ||
    !acData ||
    (r
      ? !acCan54('redefinir_senhas') || !acTarget54(r) || r.ativo || r.perfil === 'admin'
      : !acCan54('cadastrar_usuarios') || (existente && !acCan54('editar_usuarios')))
  )
    return;
  clearConta46();
  conta46Ctx = { row: r, existente, uncertain: false, origemEntrega };
  $('conta46Title').textContent = r
    ? 'Redefinir senha'
    : existente
      ? 'Habilitar acesso'
      : 'Novo funcionário';
  $('conta46New').hidden = !!r;
  $('conta50Reset').hidden = !r;
  for (const id of ['conta46Nome', 'conta46Loja', 'conta48Chapa', 'conta48Cargo', 'conta50Cpf'])
    $(id).required = !r;
  for (const id of ['conta46Senha', 'conta46Senha2']) $(id).required = !!r;
  $('conta46Target').textContent = r
    ? r.nome + ' · ' + (r.login || portalRotuloLogin(r.email))
    : '';
  $('conta46Nota').textContent = r
    ? 'Conta legada inativa: mantenha-a inativa até expirar os tokens anteriores.'
    : '';
  for (const id of ['conta46Nome', 'conta48Chapa']) $(id).readOnly = !!existente;
  $('conta46Nome').value = existente?.nome || '';
  $('conta46Exibicao').value = existente?.nome_exibicao || existente?.nome || '';
  $('conta48Chapa').value = existente?.chapa || '';
  $('conta50Cpf').value = existente?.cpf || '';
  $('conta50Tel').value = existente?.telefone || '';
  gestaoCargos.preencher('conta48Cargo', existente?.cargo || '');
  $('conta48Motorista').value = existente?.motorista ?? '';
  $('conta48Ajudante').value = existente?.ajudante ?? '';
  $('conta50M').checked = !!existente?.motorista;
  $('conta50A').checked = !!existente?.ajudante;
  $('conta50Tipo').value = existente ? 'operacional' : 'nenhum';
  $('conta50Tipo').options[0].disabled = !!existente;
  escopo51Montar('conta', existente?.lojas || []);
  contaTipo51();
  configContaDev3(origemEntrega);
  $('conta17SepWrap').hidden = origemEntrega || !acRoot54();
  $('conta17Sep').checked = false;
  contaTipo51();
  conta17Aba(r ? 'ac' : 'dados');
  $('conta46Dialog').showModal();
  syncConta46();
  if (!r) carregarPerfisConta48(conta46Ctx);
}
function callConta46(method, p) {
  return edgeDev(method, p);
}
$('acCriarConta46').addEventListener('click', () => openConta46());
$('conta46Cancelar').addEventListener('click', () => {
  if (!busy) clearConta46();
});
$('conta46Dialog').addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) clearConta46();
});
$('conta46Form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || !acAdmin() || !conta46Ctx || conta46Ctx.uncertain) return;
  const ctx = conta46Ctx,
    active = token,
    r = ctx.row;
  if (!r && !$('conta17Dados').hidden) {
    conta17Avancar();
    return;
  }
  const conflito = conflitoFuncionarioDev810();
  if (conflito || (ctx.importado?.conta_existente && !ctx.existente)) {
    conta17Aba('dados');
    conta17Avancar();
    return;
  }
  const habilitarSeparador =
    !r && acRoot54() && !$('conta17SepWrap').hidden && $('conta17Sep').checked;
  let payload;
  if (r) {
    const senha = $('conta46Senha').value;
    if (!portalConfirmacaoSenhaValida(senha, $('conta46Senha2').value)) {
      $('conta46Msg').textContent = 'Confira a confirmação da senha.';
      return;
    }
    payload = { token: active, auth_id: r.auth_id, revisao: r.revisao, senha };
  } else {
    const preparo = portalPrepararNovaConta(
      ctx,
      active,
      habilitarSeparador,
      $,
      () => escopo51Valores('conta'),
      contaAcoesDev7,
      tarifaDev6
    );
    if (preparo.erro) {
      if (preparo.aba) conta17Aba(preparo.aba);
      $('conta46Msg').textContent = preparo.erro;
      return;
    }
    payload = preparo.payload;
  }
  if (
    !confirm(
      r
        ? 'Redefinir senha da conta inativa?'
        : ctx.importado
          ? 'Confirme que o nome completo, a chapa e o CPF pertencem ao cadastro importado. Ativar este usuário?'
          : ctx.existente
            ? 'Vincular acesso ao funcionário existente?'
            : 'Salvar funcionário?'
    )
  )
    return;
  $('conta46Senha').value = '';
  $('conta46Senha2').value = '';
  setBusy(true);
  let res = null,
    gravacaoIniciada = false;
  try {
    if (!r) {
      const { data: ok } = await post(
        '/rest/v1/rpc/bigmais_exp_preparar_funcionario608',
        {
          p_login:
            payload.tipo === 'nenhum'
              ? null
              : payload.tipo === 'individual'
                ? payload.chapa.toLowerCase()
                : payload.login,
          p_nome: payload.nome,
          p_tipo: payload.tipo,
          p_acoes: payload.acoes,
          p_chapa: payload.chapa,
          p_cpf: payload.cpf,
          p_telefone: payload.telefone,
          p_cargo: payload.cargo,
          p_lojas: payload.lojas,
          p_motorista: payload.motorista,
          p_ajudante: payload.ajudante,
          p_existente: payload.existente,
          p_revisao: payload.revisao,
          p_nome_exibicao: payload.nome_exibicao,
        },
        true
      );
      if (active !== token || ctx !== conta46Ctx) return;
      if (ok !== true) throw Error('Cadastro não autorizado.');
    }
    if (!r) {
      const mid = payload.tipo === 'operacional' ? $('conta46Perfil').value : '';
      const m = mid ? conta48Modelos.find((x) => x.id === mid && x.ativo) : null;
      if (mid && !m) throw Error('Perfil indisponível. Atualize a lista.');
      payload.cadastro_integrado = true;
      payload.modelo_id = m?.id ?? null;
      payload.revisao_modelo = m?.revisao ?? null;
      payload.separador = habilitarSeparador;
    }
    gravacaoIniciada = true;
    res = await callConta46(r ? 'redefinirSenhaExperimental' : 'criarUsuarioExperimental', payload);
    if (active !== token || ctx !== conta46Ctx) return;
    if (res?.ok !== true) throw Error(res?.mensagem || 'Operação não confirmada.');
    if (
      !r &&
      (res.cadastro_integrado !== true ||
        res.modelo_id !== payload.modelo_id ||
        res.separador_habilitado !== payload.separador)
    )
      throw Error('Cadastro integrado não confirmado. Atualize a lista antes de repetir.');
    clearConta46();
  } catch (err) {
    if (active === token && ctx === conta46Ctx) {
      ctx.uncertain = gravacaoIniciada || err.code === '40001';
      $('conta46Msg').textContent =
        err.message +
        (ctx.uncertain
          ? ' Feche e atualize antes de repetir.'
          : ' Nenhuma gravação iniciada. Confira e corrija os campos.');
    }
    res = null;
  } finally {
    payload.senha = '';
    setBusy(false);
  }
  if (res?.ok && active === token) {
    if (ctx.origemEntrega) {
      await refreshEntregaDev3(res);
      return;
    }
    await acLoad();
    if (res.codigo && active === token) {
      mostrarCodigo51(res.login, res.codigo);
      if (!r)
        $('codigo51StatusDev7').textContent =
          'Cadastro e habilitações confirmados. O funcionário deve concluir o primeiro acesso.';
    } else
      acMessage(
        r
          ? 'Senha redefinida. Conta mantida inativa.'
          : 'Funcionário cadastrado sem conta de acesso.'
      );
  }
});

// 49: cadastro funcional, modelos sem categoria visivel e consulta propria de funcionarios internos.

function solDeps48(prefix, admin) {
  portalDependenciasSolicitacoes(prefix, admin, $);
}
function filtrarFuncDev87(rows, situacao, funcao, busca, cargo) {
  return portalFiltrarFuncionarios(rows, situacao, funcao, busca, cargo);
}
function resetFuncFiltrosDev87() {
  $('func48StatusDev87').value = 'Ativo';
  $('func48FuncaoDev87').value = '';
  $('func48CargoDev').value = '';
  $('func48Busca').value = '';
}
function func48Clear() {
  centralFecharSecoes();
  funcPageDev3 = 0;
  func48Rows = [];
  func48Ctx = null;
  for (const id of ['func48Editor', 'func48Dialog']) if ($(id).open) $(id).close();
  $('func48Lista').replaceChildren();
  $('func48AvulsosListaDev3').replaceChildren();
  $('func48AvulsosDev3').hidden = true;
  $('func48TotalDev3').textContent = '';
  resetFuncFiltrosDev87();
  $('func48Form').reset();
  $('func48Conta').replaceChildren();
  $('func48Msg').textContent = '';
  $('func48EditMsg').textContent = '';
}
function func48Render() {
  const seen = new Set(
    (acData?.contas || []).filter((x) => !legadoIndividualDev6(x)).map((x) => x.auth_id)
  );
  atualizarFiltroCargo(
    'func48CargoDev',
    func48Rows.filter((r) => !r.auth_id || !seen.has(r.auth_id))
  );
  const rows = filtrarFuncDev87(
    func48Rows,
    $('func48StatusDev87').value,
    $('func48FuncaoDev87').value,
    $('func48Busca').value,
    $('func48CargoDev').value
  );
  const no = rows.filter((x) => !x.auth_id || !seen.has(x.auth_id)),
    other = [];
  $('func48TotalDev3').textContent = no.length + ' funcionário(s) sem acesso operacional';
  funcPageDev3 = Math.min(funcPageDev3, Math.max(0, Math.ceil(no.length / 10) - 1));
  $('funcPagInfoDev3').textContent =
    'Página ' + (funcPageDev3 + 1) + ' de ' + Math.max(1, Math.ceil(no.length / 10));
  $('funcAntDev3').disabled = funcPageDev3 === 0;
  $('funcProxDev3').disabled = (funcPageDev3 + 1) * 10 >= no.length;
  renderFuncTableDev3($('func48Lista'), no.slice(funcPageDev3 * 10, (funcPageDev3 + 1) * 10));
  renderFuncTableDev3($('func48AvulsosListaDev3'), other);
  $('func48AvulsosDev3').hidden = !other.length;
}
async function func48Open(refresh = false) {
  if (busy || !acRoot54()) return;
  const paginaAnterior = funcPageDev3,
    filtros = ['func48StatusDev87', 'func48FuncaoDev87', 'func48CargoDev', 'func48Busca'].map(
      (id) => [id, $(id).value]
    );
  if (refresh !== true) {
    func48Clear();
    for (const [id, value] of filtros) $(id).value = value;
  }
  const active = token;
  setBusy(true);
  try {
    const { data } = await post('/rest/v1/rpc/bigmais_exp_funcionarios50', {}, true);
    if (token !== active || !acAdmin()) return;
    portalValidarListaFuncionarios(data);
    func48Rows = data;
    funcPageDev3 = paginaAnterior;
    func48Render();
    if (!$('painelAcessos').hidden) $('func48Dialog').hidden = false;
    acRender();
    return true;
  } catch (e) {
    if (active === token) {
      if (e.status === 401) {
        clearSession();
        msg('Sessão encerrada. Entre novamente.', true);
      } else {
        if (e.status === 403 || e.code === '42501') {
          func48Rows = [];
          func48Render();
          acRender();
        }
        acMessage(e.message, true);
      }
    }
    return false;
  } finally {
    setBusy(false);
  }
}
function podeSituacaoFunc(a) {
  return portalPodeAlterarSituacaoFuncionario(a, cadCanEdit, temAcao);
}
// Central de cadastro: reutiliza as operações autorizadas sem misturar escopo funcional e de acesso.
function centralForm(k) {
  return $(k === 'ac' ? 'acForm' : 'scopeForm');
}
function centralDialog(k) {
  return $(k === 'ac' ? 'acDialog' : 'scopeDialog');
}
function centralPainel(k) {
  return $(k === 'ac' ? 'funcCentralAcessoPainel' : 'funcCentralLojasPainel');
}
function centralAssinatura(form) {
  return JSON.stringify(
    [...form.querySelectorAll('input,select')].map((el) => [
      el.id || el.value,
      el.type === 'checkbox' ? el.checked : el.value,
    ])
  );
}
function centralMostrar(k) {
  const mudou =
    $('funcCentral' + { dados: 'Dados', ac: 'Acesso', scope: 'Lojas' }[k]).getAttribute(
      'aria-pressed'
    ) !== 'true';
  for (const [key, id] of [
    ['dados', 'Dados'],
    ['ac', 'Acesso'],
    ['scope', 'Lojas'],
  ]) {
    $('funcCentral' + id + 'Painel').hidden = key !== k;
    $('funcCentral' + id).setAttribute('aria-pressed', String(key === k));
  }
  if (mudou && $('func48Editor').open) {
    const corpo = $('func48Editor').querySelector(':scope > [data-modal-body-dev24]');
    if (corpo) corpo.scrollTop = 0;
    else $('func48Editor').scrollTop = 0;
  }
}
function centralRestaurarForm(k) {
  const f = centralForm(k);
  if (f.parentElement !== centralPainel(k)) return;
  centralDialog(k).append(f);
  delete f.dataset.centralInicial;
  if (!centralPainel(k).hidden) centralMostrar('dados');
}
function centralMontarForm(k) {
  const f = centralForm(k);
  centralPainel(k).append(f);
  f.dataset.centralInicial = centralAssinatura(f);
  centralMostrar(k);
}
function centralFecharSecoes(destino = 'dados') {
  centralMostrar(destino);
  if (centralForm('ac').parentElement === centralPainel('ac')) acClose();
  if (centralForm('scope').parentElement === centralPainel('scope')) scopeClose();
}
function centralLojasTexto(r) {
  return portalResumoLojasFuncionario(r, acData);
}
function centralPreparar(r) {
  centralFecharSecoes();
  $('funcCentralMsg').textContent = '';
  $('func22Msg').textContent = '';
  $('func22Salvar').disabled = false;
  const a = func48Ctx?.row,
    ac = !!(r && acTarget54(r) && (acCan54('editar_usuarios') || acCan54('inativar_usuarios')));
  const unificado = !!a?.entregador_id && Array.isArray(a.lojas) && a.lojas.length > 0;
  $('funcCentralAcesso').hidden = false;
  $('funcCentralOrientacao').hidden = false;
  $('func48AcessoAcao').hidden = true;
  $('funcCentralLojas').hidden = true;
  $('funcCentralAcessoResumo').textContent = centralLojasTexto(r);
  $('funcCentralLojasResumo').textContent = centralLojasTexto(r);
  $('funcCentralEscopoUnico').textContent = unificado
    ? 'As atuações e permissões usam as lojas do cadastro funcional. ' +
      a.lojas.map((id) => acData?.lojas.find((l) => l.id === id)?.rotulo || id).join(' · ') +
      '. Salve as alterações das duas abas no botão ao final.'
    : 'Complete os dados funcionais e vincule as lojas antes de alterar as atuações. Contas administrativas globais mantêm sua proteção.';
  $('funcCentralPortalStatus').textContent =
    (a?.sem_acesso || r?.sem_acesso || (a?.entregador_id && !a?.auth_id)
      ? 'Sem acesso'
      : r?.tipo_acesso === 'admin'
      ? 'Administrador' + (r.ativo ? '' : ' · inativo')
      : r?.tipo_acesso === 'operacional'
        ? 'Operacional · ' + perfilNomeDev7(r) + (r.ativo ? '' : ' · portal inativo')
        : 'Individual · sem portal') + (a?.login ? ' · ' + a.login : '');
  $('funcCentralSepNota18').textContent = !unificado
    ? 'Complete o cadastro funcional e as lojas para habilitar a separação.'
    : a?.auth_id && (a.sem_acesso || r?.sem_acesso)
      ? 'Para habilitar a separação, restabeleça o acesso individual ou operacional primeiro.'
      : a?.ativacao_pendente
      ? 'Primeiro acesso pendente. Conclua a definição da senha.'
      : r?.ativo && (r.perfil === 'admin' || r.acoes.length)
        ? 'Utiliza o mesmo usuário e senha do portal.'
        : a?.auth_id
          ? 'Utiliza a credencial individual, sem acesso ao portal.'
          : 'Ao habilitar, será necessário criar uma senha individual para o coletor.';
  $('funcCentralCriarConta').hidden = !(
    a?.entregador_id &&
    !a.auth_id &&
    a.situacao === 'Ativo' &&
    acCan54('cadastrar_usuarios') &&
    acCan54('editar_usuarios')
  );
  $('funcCentralSepStatus').textContent = a?.separador_ativo
    ? 'Habilitado'
    : a?.separador_habilitado
      ? a.situacao === 'Inativo'
        ? 'Bloqueado · funcionário inativo'
        : 'Habilitado · aguardando conta ativa'
      : 'Não habilitado';
  $('funcCentralSepAcao').textContent = a?.separador_habilitado
    ? 'Desabilitar separador'
    : 'Habilitar separador';
  $('funcCentralSepAcao').hidden = !(
    acRoot54() &&
    a?.entregador_id &&
    !(a.auth_id && (a.sem_acesso || r?.sem_acesso)) &&
    (a.separador_habilitado || (a.situacao === 'Ativo' && unificado))
  );
  $('funcCentralSepMsg').textContent = '';
  $('funcCentralAtuacoesMsg').textContent = '';
  $('funcCentralAtuacoesForm').hidden = !unificado;
  $('funcCentralAtuacoesSalvar').disabled =
    !acCan54('editar_usuarios') || (!acRoot54() && !temAcao('alterar_tarifas'));
  $('funcCentralPortalTitulo').hidden = !ac;
  $('funcCentralPortalNota').textContent = ac
    ? 'Configure o acesso e o perfil abaixo.'
    : r?.propria
      ? 'Seu próprio acesso administrativo está protegido.'
      : !r
        ? 'A conta individual não concede acesso ao portal.'
        : 'Permissões protegidas ou indisponíveis.';
  montarAtuacoes17(a);
  if (func48Ctx) func48Ctx.atuacoesInicial = assinaturaAtuacoes17();
}
function montarAtuacoes17(a) {
  for (const [campo, ck, valor] of [
    ['func48Motorista', 'func17Motorista', a?.motorista],
    ['func48Ajudante', 'func17Ajudante', a?.ajudante],
  ]) {
    $(campo).value = valor ?? '';
    $(ck).checked = valor != null && Number(valor) > 0;
    $(ck).disabled = !acRoot54() && !temAcao('alterar_tarifas');
    $(campo).disabled = !$(ck).checked || $(ck).disabled;
  }
}
for (const [campo, ck] of [
  ['func48Motorista', 'func17Motorista'],
  ['func48Ajudante', 'func17Ajudante'],
])
  $(ck).addEventListener('change', () => {
    if (!$(ck).checked) $(campo).value = '';
    $(campo).disabled = !$(ck).checked;
  });
function assinaturaAtuacoes17() {
  return portalAssinaturaAtuacoesFuncionario($, tarifaDev6);
}
function centralMudancas22() {
  const c = func48Ctx,
    f = centralForm('ac');
  return {
    dados: !!c && c.inicial !== assinaturaFunc48(),
    atuacoes: !!c && c.atuacoesInicial !== assinaturaAtuacoes17(),
    acesso:
      !!c &&
      f.parentElement === centralPainel('ac') &&
      f.dataset.centralInicial !== centralAssinatura(f),
  };
}
function centralAlterado() {
  return Object.values(centralMudancas22()).some(Boolean);
}
async function centralAbrir(k) {
  if (busy || !func48Ctx || !$('func48Editor').open) return;
  const btn = $('funcCentral' + { dados: 'Dados', ac: 'Acesso', scope: 'Lojas' }[k]);
  if (btn.hidden || btn.getAttribute('aria-pressed') === 'true') return;
  const ctx = func48Ctx,
    r = acData?.contas.find((x) => x.auth_id === ctx.row.auth_id),
    msg = $('funcCentralMsg');
  centralMostrar(k);
  msg.textContent = '';
  if (
    k === 'ac' &&
    r &&
    acTarget54(r) &&
    (acCan54('editar_usuarios') || acCan54('inativar_usuarios')) &&
    centralForm('ac').parentElement !== centralPainel('ac')
  ) {
    msg.textContent = 'Carregando permissões…';
    await acOpen(r, false, true);
    if (func48Ctx !== ctx || !$('func48Editor').open) return;
    if (centralForm('ac').parentElement === centralPainel('ac')) msg.textContent = '';
    else
      msg.textContent =
        'Não foi possível carregar permissões. Alterne de aba para tentar novamente.';
  }
}

$('funcCentralDados').addEventListener('click', () => centralAbrir('dados'));
$('funcCentralAcesso').addEventListener('click', () => centralAbrir('ac'));
$('funcCentralLojas').addEventListener('click', () => centralAbrir('scope'));
function atualizarIdentidadeFunc608() {
  const conta = acData?.contas.find((r) => r.auth_id === $('func48Conta').value),
    campo = $('func48NomeExibicao');
  $('func48IdentidadeExibicao').hidden = !conta;
  campo.disabled = !conta;
  campo.required = !!conta;
  campo.value = conta?.nome || '';
}
$('func48Conta').addEventListener('change', atualizarIdentidadeFunc608);
async function abrirCadastroColaboradorV1(id, nav, fechar) {
  if (busy || !acRoot54() || !acCan54('editar_usuarios') || $('painelColaboradoresReal').hidden) return;
  const active = token;
  if (!(await acLoadBaseDev3(true)) || active !== token || $('painelColaboradoresReal').hidden)
    throw Error('Não foi possível consultar o cadastro funcional.');
  if (!(await func48Open(true)) || active !== token || $('painelColaboradoresReal').hidden)
    throw Error('Não foi possível consultar o funcionário.');
  const a = func48Rows.find(x => x.entregador_id === id);
  if (!a || !acFuncionario54(a)) throw Error('Cadastro indisponível para edição.');
  if (!fechar()) return;
  func48Edit(a);
  if (!func48Ctx || !$('func48Editor').open) throw Error('Editor indisponível.');
  func48Ctx.origemColaborador = {nav, token:active};
  // A ficha oferece edição funcional; credenciais, tarifas e permissões continuam na central.
  $('funcCentralAcesso').hidden = true;
  $('func48Conta').disabled = true;
  $('func48HabilitarAcao').hidden = true;
  func48Ctx.inicial = assinaturaFunc48();
}
function func48Edit(a) {
  if (busy || !acCan54('editar_usuarios') || !acFuncionario54(a)) return;
  func48Ctx = { row: a };
  $('func48Pessoa').textContent = a.nome;
  $('func48NomeCompleto').value = a.nome;
  $('func48Chapa').value = a.chapa || '';
  $('func48Chapa').readOnly = !!a.entregador_id && !!String(a.chapa ?? '').trim();
  gestaoCargos.preencher('func48Cargo', a.cargo || '');
  $('func50Cpf').value = a.cpf || '';
  $('func50Tel').value = a.telefone || '';
  escopo51Montar('func', a.lojas || []);
  $('func48Motorista').value = a.motorista ?? '';
  $('func48Ajudante').value = a.ajudante ?? '';
  for (const id of ['func48Motorista', 'func48Ajudante'])
    $(id).readOnly = !acRoot54() && !temAcao('alterar_tarifas');
  const sel = $('func48Conta');
  sel.replaceChildren();
  if (a.auth_id) {
    sel.add(new Option(a.login || 'Conta existente', a.auth_id));
    sel.disabled = true;
  } else {
    sel.add(new Option('Sem conta vinculada', ''));
    for (const u of func48Rows.filter(
      (x) =>
        !x.entregador_id &&
        x.auth_id &&
        x.interno &&
        acFuncionario54(x) &&
        x.nome.trim().toLowerCase() === a.nome.trim().toLowerCase()
    ))
      sel.add(new Option(u.nome + ' · ' + (u.login || 'conta'), u.auth_id));
    sel.disabled = false;
  }
  atualizarIdentidadeFunc608();
  $('func48EditMsg').textContent = '';
  const conta = acData?.contas.find((r) => r.auth_id === a.auth_id);
  $('func48SituacaoResumo').textContent = a.situacao || 'Não informada';
  $('func48AcessoResumo').textContent = a.sem_acesso || conta?.sem_acesso
    ? 'Sem acesso'
    : conta
    ? (conta.ativo ? 'Conta ativa · ' : 'Conta inativa · ') + perfilNomeDev7(conta)
    : a.auth_id
      ? 'Conta individual vinculada'
      : 'Sem conta vinculada';
  $('func48SituacaoAcao').hidden = !(
    a.entregador_id &&
    acRoot54() &&
    !conta?.propria &&
    conta?.perfil !== 'admin'
  );
  $('func48AcessoAcao').hidden = !(
    conta &&
    acTarget54(conta) &&
    (acCan54('editar_usuarios') || acCan54('inativar_usuarios'))
  );
  $('func48HabilitarAcao').hidden = !(
    a.entregador_id &&
    !a.auth_id &&
    a.situacao === 'Ativo' &&
    acCan54('cadastrar_usuarios') &&
    acCan54('editar_usuarios')
  );
  centralPreparar(conta);
  func48Ctx.inicial = assinaturaFunc48();
  $('func48Editor').showModal();
}
// Compare dados de gravação, não a aparência aplicada pelas máscaras ao abrir o diálogo.
function assinaturaFunc48() {
  return portalAssinaturaCadastroFuncionario(
    $('func48Campos').querySelectorAll('input,select'),
    tarifaDev6
  );
}
function sairParaAcaoFunc48(acao) {
  if (busy || !func48Ctx) return;
  const ctx = func48Ctx;
  if (centralAlterado() && !confirm('Há alterações não salvas. Descartar e abrir a outra ação?'))
    return;
  func48Back();
  acao(ctx.row);
}
$('func48SituacaoAcao').addEventListener('click', () => alterarSituacao17());
$('funcCentralCriarConta').addEventListener('click', () =>
  sairParaAcaoFunc48((a) => openConta46(null, a))
);
async function reabrirCadastro17(id, auth, aba) {
  if (!(await acLoad())) return;
  const a = func48Rows.find((x) => (id ? x.entregador_id === id : x.auth_id === auth));
  if (a) {
    func48Edit(a);
    if (aba === 'ac') await centralAbrir('ac');
  }
}
async function alterarSituacao17() {
  const c = func48Ctx,
    a = c?.row;
  if (!a?.entregador_id || busy || !acRoot54() || centralAlterado()) {
    $('func48EditMsg').textContent = 'Salve ou descarte as alterações antes de mudar a situação.';
    return;
  }
  const status = portalProximaSituacaoFuncionario(a);
  if (
    !confirm(
      status === 'Inativo'
        ? 'Inativar funcionário? O portal e a separação serão bloqueados e as novas entregas impedidas. O histórico será preservado.'
        : 'Reativar funcionário? O acesso ao portal não é reabilitado automaticamente; confira as permissões.'
    )
  )
    return;
  const active = token;
  setBusy(true);
  $('func48SituacaoAcao').disabled = true;
  let ok = false;
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_situacao_funcionario_dev17',
      portalDadosSituacaoFuncionario(a, status),
      true
    );
    if (active !== token || func48Ctx !== c) return;
    portalValidarResultadoSituacaoFuncionario(data, status);
    ok = true;
  } catch (e) {
    if (active === token && func48Ctx === c) $('func48EditMsg').textContent = e.message;
  } finally {
    setBusy(false);
    $('func48SituacaoAcao').disabled = false;
  }
  if (ok && active === token) {
    func48Back();
    if (c.origemColaborador) return;
    if (await acLoad()) acMessage('Situação do funcionário atualizada.');
    else acMessage('Situação salva. Atualize a lista.', true);
  }
}
$('funcCentralSepAcao').addEventListener('click', async () => {
  const c = func48Ctx,
    a = c?.row;
  if (busy || !a?.entregador_id || !acRoot54()) return;
  if (!a.auth_id && centralAlterado()) {
    $('funcCentralSepMsg').textContent =
      'Salve as alterações antes de criar a credencial individual.';
    return;
  }
  if (!a.auth_id) {
    if (
      !confirm(
        'Criar conta individual para separação? O funcionário definirá a senha no primeiro acesso e não terá acesso ao portal.'
      )
    )
      return;
    func48Back();
    openConta46(null, a);
    if (conta46Ctx && $('conta46Dialog').open) {
      $('conta50Tipo').value = 'individual';
      $('conta17Sep').checked = true;
      contaTipo51();
      conta17Aba('ac');
    }
    return;
  }
  const habilitado = !a.separador_habilitado;
  if (
    !confirm(
      (habilitado ? 'Habilitar' : 'Desabilitar') +
        ' acesso à separação para ' +
        a.nome +
        '? As demais atuações serão mantidas.'
    )
  )
    return;
  const active = token;
  setBusy(true);
  $('funcCentralSepAcao').disabled = true;
  let ok = false;
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_separador_cadastro_dev17',
      { p_entregador_id: a.entregador_id, p_habilitado: habilitado },
      true
    );
    if (active !== token || func48Ctx !== c) return;
    if (data?.sucesso !== true || data.habilitado !== habilitado)
      throw Error('Habilitação não confirmada.');
    ok = true;
  } catch (e) {
    if (active === token && func48Ctx === c) $('funcCentralSepMsg').textContent = e.message;
  } finally {
    setBusy(false);
    $('funcCentralSepAcao').disabled = false;
  }
  if (ok && active === token && func48Ctx === c) {
    a.separador_habilitado = habilitado;
    a.separador_ativo = habilitado && !a.ativacao_pendente && a.situacao === 'Ativo';
    $('funcCentralSepStatus').textContent = habilitado
      ? 'Habilitado · verificando situação'
      : 'Não habilitado';
    $('funcCentralSepAcao').textContent = habilitado
      ? 'Desabilitar separador'
      : 'Habilitar separador';
    $('funcCentralSepMsg').textContent = 'Habilitação atualizada.';
    setBusy(true);
    try {
      const { data: rows } = await post('/rest/v1/rpc/bigmais_exp_funcionarios50', {}, true);
      if (active !== token || func48Ctx !== c) return;
      const atual = Array.isArray(rows) && rows.find((x) => x.entregador_id === a.entregador_id);
      if (!atual) throw Error('Status não confirmado');
      a.separador_habilitado = atual.separador_habilitado;
      a.separador_ativo = atual.separador_ativo;
      a.ativacao_pendente = atual.ativacao_pendente;
      $('funcCentralSepStatus').textContent = a.separador_ativo
        ? 'Habilitado'
        : a.separador_habilitado
          ? 'Habilitado · aguardando conta ativa'
          : 'Não habilitado';
      $('funcCentralSepAcao').textContent = a.separador_habilitado
        ? 'Desabilitar separador'
        : 'Habilitar separador';
      func48Render();
    } catch {
      if (active === token && func48Ctx === c) {
        $('funcCentralSepStatus').textContent = habilitado
          ? 'Habilitação salva · situação a conferir'
          : 'Não habilitado';
        $('funcCentralSepMsg').textContent =
          'Habilitação salva. Não foi possível conferir o status atual.';
      }
    } finally {
      setBusy(false);
    }
  }
});
$('func48AcessoAcao').addEventListener('click', () => centralAbrir('ac'));
$('func48HabilitarAcao').addEventListener('click', () =>
  sairParaAcaoFunc48((a) => openConta46(null, a))
);
function func48Back() {
  if (busy) return;
  const origem = func48Ctx?.origemColaborador;
  centralFecharSecoes();
  if ($('func48Editor').open) $('func48Editor').close();
  func48Ctx = null;
  if (origem && origem.token === token && !$('painelColaboradoresReal').hidden) {
    gestaoEquipeColaboradores.carregar(origem.nav.situacao,origem.nav);
    return;
  }
  if (acAdmin()) $('func48Dialog').hidden = false;
}
$('func48Abrir').addEventListener('click', func48Open);
$('func48Fechar').addEventListener('click', () => func48Open(true));
$('func48Busca').addEventListener('input', () => {
  funcPageDev3 = 0;
  func48Render();
});
for (const id of ['func48StatusDev87', 'func48FuncaoDev87', 'func48CargoDev'])
  $(id).addEventListener('change', () => {
    funcPageDev3 = 0;
    func48Render();
  });
$('func48LimparDev87').addEventListener('click', () => {
  resetFuncFiltrosDev87();
  funcPageDev3 = 0;
  func48Render();
});
function cancelarCadastro22() {
  if (busy) return;
  if (centralAlterado() && !confirm('Descartar as alterações ainda não salvas?')) return;
  func48Back();
}
$('func48Cancelar').addEventListener('click', cancelarCadastro22);
$('func48Editor').addEventListener('cancel', (e) => {
  e.preventDefault();
  cancelarCadastro22();
});
$('func48Dialog').addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) func48Clear();
});
async function salvarCadastro22() {
  if (busy || !acAdmin() || !func48Ctx || func48Ctx.uncertain) return;
  const ctx = func48Ctx,
    a = ctx.row,
    active = token,
    mud = centralMudancas22(),
    status = $('func22Msg');
  status.textContent = '';
  if (!Object.values(mud).some(Boolean)) {
    func48Back();
    return;
  }
  let funcional = null,
    acesso = null;
  try {
    if (mud.dados || mud.atuacoes) {
      const args = {
        p_auth_id: $('func48Conta').value || null,
        p_entregador_id: a.entregador_id,
        p_revisao: a.revisao,
        p_chapa: $('func48Chapa').value.trim().toUpperCase(),
        p_cargo: $('func48Cargo').value.trim(),
        p_cpf: $('func50Cpf').value.replace(/\D/g, ''),
        p_telefone: $('func50Tel').value.replace(/\D/g, ''),
        p_lojas: escopo51Valores('func'),
        p_motorista: $('func17Motorista').checked ? tarifaDev6($('func48Motorista').value) : '',
        p_ajudante: $('func17Ajudante').checked ? tarifaDev6($('func48Ajudante').value) : '',
        p_nome_completo: $('func48NomeCompleto').value.trim(),
        p_nome_exibicao: $('func48NomeExibicao').disabled
          ? ''
          : $('func48NomeExibicao').value.trim(),
        p_nome_exibicao_anterior:
          acData?.contas.find((r) => r.auth_id === $('func48Conta').value)?.nome ?? null,
      };
      if (!mud.atuacoes) {
        args.p_motorista = String(a.motorista ?? '');
        args.p_ajudante = String(a.ajudante ?? '');
      }
      if (
        !args.p_nome_completo ||
        !args.p_cargo ||
        !/^[A-Z0-9]{1,40}$/.test(args.p_chapa) ||
        args.p_cpf.length !== 11 ||
        !args.p_lojas.length ||
        (!$('func48NomeExibicao').disabled && !args.p_nome_exibicao)
      ) {
        centralMostrar('dados');
        throw Error('Complete os dados pessoais e as lojas antes de salvar.');
      }
      if (
        mud.atuacoes &&
        (($('func17Motorista').checked && !(Number(args.p_motorista) > 0)) ||
          ($('func17Ajudante').checked && !(Number(args.p_ajudante) > 0)))
      ) {
        centralMostrar('ac');
        throw Error('Informe a tarifa de cada atuação habilitada.');
      }
      funcional = args;
    }
    if (mud.acesso) {
      try {
        acesso = acPayload();
      } catch (e) {
        centralMostrar('ac');
        throw e;
      }
    }
  } catch (e) {
    status.textContent = e.message;
    return;
  }
  const resumo = ['Salvar todas as alterações do cadastro?'];
  if (funcional && JSON.stringify(funcional.p_lojas) !== JSON.stringify(a.lojas || []))
    resumo.push('A mudança de lojas altera o escopo das atuações autorizadas.');
  if (acesso?.p_tipo_acesso === 'nenhum')
    resumo.push('Todos os acessos e as sessões serão bloqueados. O cadastro funcional e o histórico permanecerão.');
  if (acesso?.p_tipo_acesso === 'individual' && acCtx?.row?.tipo_acesso !== 'individual')
    resumo.push(
      'A conversão para Individual remove o perfil e as permissões do portal, mantendo a credencial do coletor.'
    );
  if (!confirm(resumo.join('\n\n'))) return;
  setBusy(true);
  $('func22Salvar').disabled = true;
  $('func48Cancelar').disabled = true;
  $('func48Campos').disabled = true;
  $('funcCentralAtuacoesCampos').disabled = true;
  $('funcCentralSepAcao').disabled = true;
  $('func48SituacaoAcao').disabled = true;
  let ok = false;
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_editar_cadastro_dev22',
      { p_funcional: funcional, p_acesso: acesso },
      true
    );
    if (active !== token || ctx !== func48Ctx) return;
    if (
      data?.sucesso !== true ||
      (funcional && data.funcional?.sucesso !== true) ||
      (acesso && data.acesso?.sucesso !== true)
    )
      throw Error('Gravação não confirmada.');
    ok = true;
  } catch (e) {
    if (active === token && ctx === func48Ctx) {
      ctx.uncertain = !['22023', '23505', '23514', '42501'].includes(e.code);
      status.textContent =
        e.message +
        (ctx.uncertain
          ? ' Feche e atualize a lista antes de repetir.'
          : ' Nenhuma alteração foi gravada.');
    }
  } finally {
    $('func48Campos').disabled = false;
    $('funcCentralAtuacoesCampos').disabled = false;
    $('funcCentralSepAcao').disabled = false;
    $('func48SituacaoAcao').disabled = false;
    $('func48Cancelar').disabled = false;
    $('func22Salvar').disabled = !!ctx.uncertain;
    setBusy(false);
  }
  if (ok && active === token) {
    func48Back();
    if (ctx.origemColaborador) return;
    const atualizado = await acLoad();
    if (active === token)
      acMessage(
        atualizado ? 'Cadastro atualizado com sucesso.' : 'Dados salvos. Atualize a lista.',
        !atualizado
      );
  }
}
$('func22Salvar').addEventListener('click', salvarCadastro22);
$('func48Form').addEventListener('submit', (e) => {
  e.preventDefault();
  salvarCadastro22();
});
$('funcCentralAtuacoesForm').addEventListener('submit', (e) => {
  e.preventDefault();
  salvarCadastro22();
});

async function carregarPerfisConta48(ctx) {
  conta48Modelos = [];
  const sel = $('conta46Perfil');
  sel.replaceChildren(new Option('Sem permissões operacionais', ''));
  const active = token;
  setBusy(true);
  try {
    const data = await modelFetch();
    if (token !== active || conta46Ctx !== ctx) return;
    conta48Modelos = data.modelos.filter((x) => x.ativo && x.acoes.every(acGrant54));
    for (const x of conta48Modelos) sel.add(new Option(x.nome, x.id));
    renderContaAcoesDev7();
  } catch (e) {
    if (token === active && conta46Ctx === ctx)
      $('conta46Msg').textContent =
        'Não foi possível carregar os perfis. O acesso sem permissões operacionais permanece disponível.';
  } finally {
    setBusy(false);
  }
}
$('tabMinhas48').addEventListener('click', () => {
  if (busy || !token || !minDisponivel48) return;
  setModule('min');
  minMode = true;
  $('painelMinhas').hidden = false;
  const d = new Date(),
    end = new Date(d.getFullYear(), d.getMonth(), 0),
    start = new Date(end.getFullYear(), end.getMonth(), 1),
    iso = (x) =>
      `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  minQuery({ p_inicio: iso(start), p_fim: iso(end), p_limite: 10 }, [null]);
});

// 51: explicit employee scopes, account-free registration and first access.
function escopo51Ids(prefix) {
  return prefix === 'conta'
    ? ['conta46Loja', 'conta50Lojas', 'conta50Todas']
    : ['func50Loja', 'func50Lojas', 'func50Todas'];
}
function escopo51Montar(prefix, ids) {
  const [p, g, t] = escopo51Ids(prefix),
    sel = $(p),
    grid = $(g),
    all = $(t);
  sel.replaceChildren(new Option('Selecione', ''));
  grid.replaceChildren();
  all.checked = false;
  for (const loja of acData?.lojas || []) {
    sel.add(new Option(loja.rotulo, loja.id));
    const l = document.createElement('label'),
      c = document.createElement('input');
    l.className = 'acCheck';
    c.type = 'checkbox';
    c.value = loja.id;
    c.checked = ids.includes(loja.id);
    l.append(c, document.createTextNode(loja.rotulo));
    grid.append(l);
  }
  sel.value = ids[0] || '';
  escopo51Sincronizar(prefix);
}
function escopo51Sincronizar(prefix) {
  const [p, g, t] = escopo51Ids(prefix),
    checks = [...$(g).querySelectorAll('input')];
  for (const c of checks) {
    if (c.value === $(p).value) c.checked = true;
    c.disabled = c.value === $(p).value;
  }
  const n = checks.filter((c) => c.checked).length;
  $(t).checked = checks.length > 0 && n === checks.length;
  $(t).indeterminate = n > 0 && n < checks.length;
  if (prefix === 'func')
    $('funcCentralFuncResumo').textContent =
      `${n} de ${checks.length} lojas vinculadas e autorizadas`;
}
function escopo51Valores(prefix) {
  const [p, g, t] = escopo51Ids(prefix),
    principal = $(p).value;
  if (!principal) return [];
  return [
    principal,
    ...Array.from($(g).querySelectorAll('input:checked'))
      .map((c) => c.value)
      .filter((x) => x !== principal),
  ];
}
for (const prefix of ['conta', 'func']) {
  const [p, g, t] = escopo51Ids(prefix);
  $(p).addEventListener('change', () => escopo51Sincronizar(prefix));
  $(t).addEventListener('change', () => {
    const all = $(t).checked;
    for (const c of $(g).querySelectorAll('input')) c.checked = all || c.value === $(p).value;
    escopo51Sincronizar(prefix);
  });
  $(g).addEventListener('change', () => escopo51Sincronizar(prefix));
}
function nomeExibicao608() {
  return portalNomeExibicaoFuncionario($('conta46Nome').value);
}
function contaTipo51() {
  const tipo = $('conta50Tipo').value,
    operacional = tipo === 'operacional' && !conta46Ctx?.row;
  const sep = $('conta17Sep').checked;
  $('conta18TipoNota').textContent = operacional
    ? 'Acesso ao portal com usuário, senha e permissões. Para conceder Administração global, conclua o primeiro acesso e altere o tipo no cadastro existente.'
    : tipo === 'nenhum'
      ? 'Somente cadastro funcional, sem criação de credencial. As atuações em entregas podem ser mantidas.'
      : 'Acesso individual, sem acesso operacional ao portal. Habilite a separação para criar a credencial do coletor.';
  $('conta18SepNota').textContent = operacional
    ? 'Utilizará o mesmo usuário e senha do portal.'
    : sep
      ? 'Será gerado um código para cadastrar a senha individual do coletor, sem acesso ao portal.'
      : 'Habilitar separação exige criar senha para o coletor.';
  $('conta18SenhaNota').textContent =
    operacional || sep
      ? 'Código de primeiro acesso válido por 48 horas. O próprio funcionário define a senha. Não é necessário e-mail.'
      : 'Nenhuma senha ou conta de autenticação será criada.';
  $('conta50Operacional').hidden = tipo !== 'operacional';
  $('conta46Login').required = operacional;
  $('conta46Exibicao').required = operacional;
  if (operacional && !$('conta46Exibicao').value.trim())
    $('conta46Exibicao').value = nomeExibicao608();
  const pode = acRoot54() || temAcao('alterar_tarifas');
  $('conta50M').disabled = !pode;
  $('conta50A').disabled = !pode;
  $('conta48Motorista').disabled = !pode || !$('conta50M').checked;
  $('conta48Ajudante').disabled = !pode || !$('conta50A').checked;
}
for (const id of ['conta50Tipo', 'conta50M', 'conta50A'])
  $(id).addEventListener('change', contaTipo51);
$('conta46Nome').addEventListener('change', () => {
  if (
    !conta46Ctx?.importado &&
    $('conta50Tipo').value === 'operacional' &&
    !$('conta46Exibicao').value.trim()
  )
    $('conta46Exibicao').value = nomeExibicao608();
});
// Recuperação de conta operacional ativa, separada da ativação inicial.
let recuperar819Ctx = null;
async function chamadaRecuperacao819(op, dados, jwt = '') {
  return portalEnviarRecuperacao(BASE, EDGE_PUBLIC_KEY, op, dados, jwt);
}
// Fila de recuperação: solicitação pública de resposta neutra; gestão autorizada.
function fecharSolicitar819() {
  if ($('solicitar819Dialog').open) $('solicitar819Dialog').close();
  $('solicitar819Form').reset();
  $('solicitar819Msg').textContent = '';
}
function abrirSolicitar819() {
  if (busy) return;
  fecharSolicitar819();
  $('solicitar819Login').value = $('email').value;
  $('solicitar819Dialog').showModal();
}
$('solicitar819Cancelar').addEventListener('click', () => {
  if (!busy) fecharSolicitar819();
});
$('solicitar819Dialog').addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) fecharSolicitar819();
});

$('solicitar819Form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  const login = $('solicitar819Login').value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(login)) {
    $('solicitar819Msg').textContent = 'Confira o usuário ou chapa.';
    return;
  }
  setBusy(true);
  for (const id of ['solicitar819Enviar', 'solicitar819Cancelar']) $(id).disabled = true;
  $('solicitar819Msg').textContent = 'Enviando...';
  try {
    await chamadaRecuperacao819('solicitar', { login });
    $('solicitar819Msg').textContent =
      'Se a conta estiver elegível, o pedido poderá ser registrado. Confirme sua identidade com o administrador por um canal conhecido.';
  } catch (e) {
    $('solicitar819Msg').textContent =
      'Não foi possível confirmar o envio. Procure o administrador.';
  } finally {
    for (const id of ['solicitar819Enviar', 'solicitar819Cancelar']) $(id).disabled = false;
    setBusy(false);
  }
});
function limparFila819() {
  $('filaReset819Linhas').replaceChildren();
  $('filaReset819Msg').textContent = '';
  $('filaReset819').hidden = true;
}
function syncFila819() {
  const ok = acCan54('redefinir_senhas');
  if (!ok) {
    limparFila819();
  }
  $('filaReset819').hidden = !ok;
  $('filaReset819Atualizar').disabled = busy || !ok;
  for (const b of $('filaReset819Linhas').querySelectorAll('button'))
    b.disabled = busy || !ok || b.dataset.bloqueado === 'true';
}
function renderFila819(rows) {
  const frag = document.createDocumentFragment();
  for (const item of rows) {
    const tr = document.createElement('tr'),
      r = acData?.contas.find((x) => x.auth_id === item.auth_id);
    const data = new Date(item.solicitado_em);
    for (const value of [
      item.login || '—',
      item.nome || '—',
      item.loja || '—',
      Number.isFinite(data.getTime()) ? data.toLocaleString('pt-BR') : '—',
    ]) {
      const td = document.createElement('td');
      td.textContent = value;
      tr.append(td);
    }
    const td = document.createElement('td');
    const pode =
      !!r && r.ativo && r.perfil !== 'admin' && acTarget54(r) && r.revisao === item.revisao;
    for (const [rotulo, acao, permitido] of [
      ['Gerar link', () => abrirRecuperacao819(r), pode],
      ['Atendida', () => encerrarFila819(item.id, 'Atendida'), true],
      ['Recusar', () => encerrarFila819(item.id, 'Recusada'), true],
    ]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sec';
      b.textContent = rotulo;
      b.dataset.bloqueado = String(!permitido);
      b.disabled = !permitido;
      b.addEventListener('click', acao);
      td.append(b);
    }
    tr.append(td);
    frag.append(tr);
  }
  $('filaReset819Linhas').replaceChildren(frag);
  $('filaReset819Msg').textContent = rows.length
    ? rows.length + ' pedido(s) pendente(s)' + (rows.length === 100 ? ' — limite de exibição.' : '')
    : 'Nenhuma solicitação pendente.';
  syncFila819();
}
async function carregarFila819(refresh = false) {
  if (busy || !acCan54('redefinir_senhas')) return;
  const active = token;
  setBusy(true);
  $('filaReset819Msg').textContent = 'Consultando pedidos...';
  if (refresh !== true) $('filaReset819Linhas').replaceChildren();
  try {
    const r = await chamadaRecuperacao819('listar', {}, active);
    if (token !== active || !acCan54('redefinir_senhas')) return;
    if (
      !Array.isArray(r.solicitacoes) ||
      r.solicitacoes.length > 100 ||
      r.solicitacoes.some(
        (x) =>
          !x ||
          typeof x.id !== 'string' ||
          !/^reset-dev819-[0-9a-f-]{36}$/.test(x.id) ||
          typeof x.auth_id !== 'string'
      )
    )
      throw Error('Resposta inválida.');
    renderFila819(r.solicitacoes);
    return true;
  } catch (e) {
    if (token === active) {
      if (e.status === 401 || e.status === 403 || e.code === '42501') limparFila819();
      $('filaReset819Msg').textContent =
        'Não foi possível consultar os pedidos. Atualize para tentar novamente.';
    }
    return false;
  } finally {
    setBusy(false);
  }
}
async function encerrarFila819(id, status) {
  if (
    busy ||
    !acCan54('redefinir_senhas') ||
    !confirm(status === 'Atendida' ? 'Marcar este pedido como atendido?' : 'Recusar este pedido?')
  )
    return;
  const active = token;
  setBusy(true);
  try {
    await chamadaRecuperacao819('encerrar', { id, status }, active);
  } catch (e) {
    if (token === active)
      $('filaReset819Msg').textContent =
        'Encerramento não confirmado. Confira a fila antes de repetir.';
    return;
  } finally {
    setBusy(false);
  }
  if (token === active) await carregarFila819();
}
$('filaReset819Atualizar').addEventListener('click', () => carregarFila819(true));
function fecharRecuperacao819() {
  recuperar819Ctx = null;
  if ($('recuperar819Dialog').open) $('recuperar819Dialog').close();
  $('recuperar819Alvo').textContent = '';
  $('recuperar819Msg').textContent = '';
  $('recuperar819Link').value = '';
  $('recuperar819LinkArea').hidden = true;
}
function abrirRecuperacao819(r) {
  if (busy || !acCan54('redefinir_senhas') || !acTarget54(r) || !r.ativo || r.perfil === 'admin')
    return;
  fecharRecuperacao819();
  recuperar819Ctx = r;
  $('recuperar819Alvo').textContent = r.nome + ' · ' + (r.login || portalRotuloLogin(r.email));
  $('recuperar819Gerar').disabled = false;
  $('recuperar819Cancelar').disabled = false;
  $('recuperar819Dialog').showModal();
}
$('recuperar819Cancelar').addEventListener('click', () => {
  if (!busy) fecharRecuperacao819();
});
$('recuperar819Dialog').addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) fecharRecuperacao819();
});
function protegerLink609(link, callback) {
  const tokenHash = link.searchParams.get('token') || '';
  if (!/^[A-Za-z0-9_-]{16,512}$/.test(tokenHash))
    throw Error('Link de recuperação inválido. Solicite um novo link.');
  const destino = new URL(callback);
  destino.searchParams.set('v', 'v7.2.4');
  destino.hash = 'bigmais_recovery=' + encodeURIComponent(tokenHash);
  return destino.href;
}
$('recuperar819Gerar').addEventListener('click', async () => {
  const r = recuperar819Ctx;
  if (
    busy ||
    !r ||
    !acCan54('redefinir_senhas') ||
    !acTarget54(r) ||
    !r.ativo ||
    r.perfil === 'admin'
  )
    return;
  const active = token;
  setBusy(true);
  $('recuperar819Gerar').disabled = true;
  $('recuperar819Cancelar').disabled = true;
  $('recuperar819Msg').textContent = 'Gerando link...';
  $('recuperar819LinkArea').hidden = true;
  $('recuperar819Link').value = '';
  try {
    const res = await chamadaRecuperacao819(
      'emitir',
      { auth_id: r.auth_id, revisao: r.revisao },
      active
    );
    if (token !== active || recuperar819Ctx !== r) return;
    let link;
    try {
      link = new URL(res.link);
    } catch {
      throw Error('Link não confirmado. Atualize a lista antes de repetir.');
    }
    if (
      link.origin !== new URL(BASE).origin ||
      link.pathname !== '/auth/v1/verify' ||
      link.searchParams.get('type') !== 'recovery' ||
      link.searchParams.get('redirect_to') !==
        new URL('./recuperar-senha.html', location.href).href ||
      !link.searchParams.get('token') ||
      link.username ||
      link.password ||
      link.hash
    )
      throw Error('Link não confirmado. Atualize a lista antes de repetir.');
    $('recuperar819Link').value = protegerLink609(
      link,
      new URL('./recuperar-senha.html', location.href).href
    );
    $('recuperar819LinkArea').hidden = false;
    $('recuperar819Msg').textContent =
      'Link protegido gerado. Envie ao funcionário em conversa privada; ele deve clicar em Continuar para cadastrar a senha.';
  } catch (e) {
    if (token === active && recuperar819Ctx === r) $('recuperar819Msg').textContent = e.message;
  } finally {
    $('recuperar819Gerar').disabled = false;
    $('recuperar819Cancelar').disabled = false;
    setBusy(false);
  }
});
$('recuperar819Copiar').addEventListener('click', async () => {
  if (busy || !recuperar819Ctx || !acCan54('redefinir_senhas') || !$('recuperar819Link').value)
    return;
  try {
    await navigator.clipboard.writeText($('recuperar819Link').value);
    if (recuperar819Ctx)
      $('recuperar819Msg').textContent = 'Link copiado. Envie somente ao funcionário.';
  } catch {
    $('recuperar819Link').select();
    $('recuperar819Msg').textContent =
      'Não foi possível copiar automaticamente. Selecione e copie o link.';
  }
});
function fecharCodigo51() {
  if ($('codigo51').open) $('codigo51').close();
  $('codigo51Valor').value = '';
  $('codigo51Barras').replaceChildren();
  $('codigo51Barras').setAttribute('hidden', '');
  $('codigo51Login').textContent = '';
  $('codigo51StatusDev7').textContent = '';
}
function mostrarCodigo51(login, codigo) {
  if (!/^[a-f0-9]{32}$/.test(codigo || '')) return;
  $('codigo51Login').textContent = 'Usuário ou chapa: ' + (login || 'Consulte o cadastro');
  $('codigo51Valor').value = codigo;
  portalDesenharCodigoAtivacao($('codigo51Barras'), codigo);
  $('codigo51StatusDev7').textContent = '';
  $('codigo51Copiar').textContent = 'Copiar código';
  $('codigo51').showModal();
}
$('codigo51Fechar').addEventListener('click', fecharCodigo51);
$('codigo51').addEventListener('cancel', (e) => {
  e.preventDefault();
  fecharCodigo51();
});
$('codigo51Copiar').addEventListener('click', copiarCodigoDev7);
async function reemitir51(a) {
  if (
    busy ||
    !acCan54('redefinir_senhas') ||
    !acFuncionario54(a) ||
    a.sem_acesso || !a.ativacao_pendente ||
    !confirm('Invalidar o código anterior e gerar outro?')
  )
    return;
  const active = token;
  setBusy(true);
  try {
    const r = await callConta46('reemitirAtivacaoExperimental', {
      token: active,
      auth_id: a.auth_id,
    });
    if (active !== token) return;
    if (!r?.ok) throw Error(r?.mensagem || 'Reemissão não confirmada.');
    /* lista funcional permanece na administração */ mostrarCodigo51(a.login, r.codigo);
  } catch (e) {
    if (active === token) $('func48Msg').textContent = e.message;
  } finally {
    setBusy(false);
  }
}
function fecharAtivacao51() {
  if ($('ativar51').open) $('ativar51').close();
  $('ativar51Form').reset();
  $('ativar51Msg').textContent = '';
}
$('primeiro51').addEventListener('click', () => {
  if (busy) return;
  fecharAtivacao51();
  $('ativar51Login').value = $('email').value;
  $('ativar51').showModal();
});
$('ativar51Cancelar').addEventListener('click', () => {
  if (!busy) fecharAtivacao51();
});
$('ativar51').addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) fecharAtivacao51();
});
$('ativar51Form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  const login = $('ativar51Login').value.trim().toLowerCase(),
    codigo = $('ativar51Codigo').value.trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(codigo)) {
    $('ativar51Msg').textContent = 'Confira o código de primeiro acesso.';
    return;
  }
  const callback = new URL('./recuperar-senha.html', location.href).href;
  if (
    ![
      'https://portalbigmaisemcasa.com.br/recuperar-senha.html',
      'https://bigmaisemcasa.github.io/portal-bigmaisemcasa/recuperar-senha.html',
      'https://paixa-o.github.io/portal-bigmaisemcasa/recuperar-senha.html',
    ].includes(callback)
  ) {
    $('ativar51Msg').textContent =
      'Primeiro acesso disponível no endereço oficial autorizado.';
    return;
  }
  setBusy(true);
  $('ativar51Salvar').disabled = true;
  try {
    const r = await callConta46('ativarFuncionarioExperimental', { login, codigo });
    if (!r?.ok || typeof r.link !== 'string')
      throw Error(r?.mensagem || 'Ativação não confirmada.');
    const link = new URL(r.link);
    if (
      link.origin !== new URL(BASE).origin ||
      link.pathname !== '/auth/v1/verify' ||
      link.searchParams.get('type') !== 'recovery' ||
      link.searchParams.get('redirect_to') !== callback ||
      !link.searchParams.get('token') ||
      link.username ||
      link.password ||
      link.hash
    )
      throw Error('Link de primeiro acesso não confirmado. Procure o responsável.');
    const protegido = protegerLink609(link, callback);
    fecharAtivacao51();
    location.replace(protegido);
  } catch (err) {
    $('ativar51Msg').textContent = err.message;
  } finally {
    $('ativar51Salvar').disabled = false;
    setBusy(false);
  }
});
$('minAtalho51').addEventListener('click', () => {
  if (!busy) window.open('./entregas/motorista/index.html', '_blank', 'noopener,noreferrer');
});
function minPeriodo51() {
  return portalPeriodoAtualEntregaIndividual();
}

// 53: operacoes e documentos. Toda autorizacao efetiva e validada no SQL 52.

function clearDoc53() {
  limparImpressaoDev8(false);
  doc53Ctx = null;
  const dlg = $('doc53');
  if (dlg.open) dlg.close();
  delete dlg.dataset.acao;
  $('doc53Fechar').parentElement.hidden = false;
  $('doc53FecharConfDev814').hidden = true;
  $('doc53Conteudo').replaceChildren();
  $('print53').replaceChildren();
  $('print53').hidden = true;
  document.body.classList.remove('print53Ativo');
  $('doc53Form').reset();
  $('doc53Form').hidden = true;
  $('doc53Msg').textContent = '';
  $('doc53Imprimir').hidden = true;
}
function syncDoc53() {
  syncRelDev2();
  syncPdfDev8();
  const b = $('relatorio53');
  b.hidden = !temAcao('emitir_relatorios') || !temAcao('consultar_entregas');
  b.disabled = busy || !entFilters || entAcesso !== true;
  for (const x of document.querySelectorAll('.acao53')) x.disabled = busy;
  $('doc53Fechar').disabled = busy;
  $('doc53FecharConfDev814').disabled = busy;
  $('doc53Campos').disabled = busy || !doc53Ctx?.ready;
  $('doc53Salvar').disabled = busy || !doc53Ctx?.ready || !$('doc53Aceite').checked;
  $('doc53Imprimir').disabled = busy;
}
function appendActions53(td, r) {
  const add = (name, action) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sec acao53';
    b.textContent = name;
    b.disabled = busy;
    b.onclick = () => openDoc53(r, action);
    td.append(b);
  };
  portalAcoesDocumentoSolicitacao(r, podeLoja, add);
}
const renderer53 = portalCriarRenderizadorDocumentos();
function doc53Text(tag, t, parent) {
  const e = document.createElement(tag);
  e.textContent = String(t ?? '—');
  parent.append(e);
  return e;
}
async function openDoc53(r, action) {
  if (busy || !token) return;
  clearDoc53();
  const active = token;
  const ctx = { r, action, ready: false };
  doc53Ctx = ctx;
  $('doc53').dataset.acao = action === 'Concluída' ? 'conferencia' : action === 'documento' ? 'outra' : 'status';
  $('doc53FecharConfDev814').hidden = action === 'documento';
  $('doc53Fechar').parentElement.hidden = false;
  $('doc53Salvar').textContent =
    action === 'Concluída' ? 'Concluir solicitação' : action === 'Cancelada' ? 'Confirmar cancelamento' : 'Confirmar reabertura';
  $('doc53AceiteTextoDev814').textContent =
    action === 'Concluída'
      ? 'Confirmo que os produtos e as quantidades foram conferidos.'
      : 'Confirmo os dados e a alteração de status.';
  $('doc53Titulo').textContent =
    action === 'documento'
      ? 'Documento da solicitação'
      : action === 'Concluída'
        ? 'Conferir produtos e concluir'
        : action === 'Cancelada'
          ? 'Cancelar solicitação'
          : 'Reabrir solicitação';
  $('doc53').showModal();
  $('doc53Msg').textContent = 'Consultando...';
  setBusy(true);
  try {
    const { data: d } = await post(
      '/rest/v1/rpc/bigmais_exp_documento52',
      { p_protocolo: r.protocolo },
      true
    );
    if (active !== token || ctx !== doc53Ctx) return;
    portalValidarDocumentoSolicitacao(r, d);
    ctx.d = d;
    const el = $('doc53Conteudo');
    if (action === 'documento') {
      if (d.tipo === 'EST') {
        el.append(renderer53.estorno(document, d));
      } else {
        const m = renderer53.canhoto({ ...d, canhotoLiberado: true });
        if (!m) throw Error('Dados insuficientes para gerar canhoto. Confira a solicitação.');
        el.append(...renderer53.render(document, m));
      }
      $('doc53Imprimir').hidden = false;
    } else {
      if (action === 'Concluída') {
        portalValidarConferenciaSolicitacao(d);
        const info = document.createElement('div');
        info.className = 'confIdentDev814';
        for (const [k, v] of [
          ['Protocolo', d.protocolo],
          ['Loja', d.loja],
          ['Pedido', '#' + d.numeroPedido],
          ['Cliente', d.cliente?.nome || '—'],
        ]) {
          const box = document.createElement('div');
          doc53Text('span', k, box);
          doc53Text('strong', v, box);
          info.append(box);
        }
        el.append(info);
        $('conf_compraNota').textContent = d.compraInteira
          ? 'Compra inteira: a discriminação dos produtos recebidos é opcional.'
          : 'Confira os produtos recebidos. Ajuste as quantidades, adicione ou remova itens se necessário.';
        catResetConfDev814.seed(d.produtos);
      } else {
        const info = document.createElement('div');
        info.className = 'confIdentDev814';
        for (const [k, v] of [
          ['Protocolo', d.protocolo],
          ['Loja', d.loja],
          ['Pedido', '#' + d.numeroPedido],
          ['Cliente', d.cliente?.nome || '—'],
          ['Status atual', d.status],
        ]) {
          const box = document.createElement('div');
          doc53Text('span', k, box);
          doc53Text('strong', v, box);
          info.append(box);
        }
        el.append(info);
        if (Array.isArray(d.produtos) && d.produtos.length) {
          const ul = document.createElement('ul');
          for (const item of d.produtos)
            doc53Text(
              'li',
              item.sku + ' · ' + item.descricao + ' · ' + item.quantidade + ' ' + item.unidade,
              ul
            );
          el.append(ul);
        }
      }
      $('doc53Conferencia').hidden = action !== 'Concluída';
      $('doc53MotivoWrap').hidden = action !== 'Cancelada';
      $('doc53Form').hidden = false;
      ctx.ready = true;
      $('doc53Fechar').parentElement.hidden = true;
    }
    $('doc53Msg').textContent = '';
  } catch (e) {
    if (active === token && ctx === doc53Ctx) $('doc53Msg').textContent = e.message;
  } finally {
    setBusy(false);
  }
}
$('doc53Aceite').onchange = syncDoc53;
$('doc53Fechar').onclick = $('doc53FecharConfDev814').onclick = () => {
  if (!busy) clearDoc53();
};
$('doc53').addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) clearDoc53();
});
$('doc53Form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const ctx = doc53Ctx,
    active = token;
  if (busy || !ctx?.ready || !$('doc53Aceite').checked || !active) return;
  let parametros;
  try {
    parametros = portalParametrosAlterarStatus(ctx, $, () => catResetConfDev814.payload());
  } catch (err) {
    $('doc53Msg').textContent = err.message;
    return;
  }
  ctx.ready = false;
  setBusy(true);
  try {
    const { data } = await post('/rest/v1/rpc/bigmais_exp_status52', parametros, true);
    if (active !== token || ctx !== doc53Ctx) return;
    portalValidarResultadoStatus(data, ctx.action);
    clearDoc53();
    await page(filters, [null]);
    msg('Status atualizado.');
  } catch (err) {
    if (active === token && ctx === doc53Ctx)
      $('doc53Msg').textContent = portalMensagemErroStatus(err);
  } finally {
    setBusy(false);
  }
});
$('doc53Imprimir').onclick = imprimirDocDev8;
$('relatorio53').onclick = () => {
  if (busy || !token) return;
  try {
    resolveHistDev2();
    geraPdfDev2(entReadFilters());
  } catch (e) {
    entMsg(e.message, true);
  }
};

let previaProducaoFecharV1 = null,
  previaProducaoGeracaoV1 = 0,
  previaProducaoAbrindoV1 = false;
let memoriaProducaoV1 = null, moduloMemoriaProducaoV1 = null;
let previaProducaoModoV1 = null, diaProducaoAbertaV1 = '';
const navegacaoProducaoV1 = new Map();
let escopoNavegacaoProducaoV1 = null;
const leiturasSemMutacaoProducao = new Set([
  'departamentos', 'painel', 'detalhe', 'historico', 'previa',
  'gestao_acougue_listar', 'gestao_acougue_buscar', 'gestao_acougue_avulsas',
  'gestao_acougue_consultar_avulsa',
]);
function invalidarMemoriaProducaoV1() {
  memoriaProducaoV1?.invalidar();
}
function diaProducaoV1() {
  return moduloMemoriaProducaoV1?.diaOperacionalProducao() ||
    new Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo'}).format(new Date());
}
function registrarConsultaProducaoV1(em, memoria = false) {
  if (!Number.isFinite(em)) return;
  $('producaoUltimaConsulta').textContent = 'Última consulta confirmada: ' +
    new Date(em).toLocaleString('pt-BR', {timeZone:'America/Sao_Paulo'}) +
    (memoria ? ' · dados em memória' : '');
}
function sincronizarEscopoProducaoV1() {
  const dia = diaProducaoV1(), escopo = JSON.stringify(permissions);
  const anterior = escopoNavegacaoProducaoV1;
  if (!anterior || anterior.sessao !== sessaoDev83 || anterior.escopo !== escopo || anterior.dia !== dia) {
    navegacaoProducaoV1.clear();
    escopoNavegacaoProducaoV1 = {sessao:sessaoDev83, escopo, dia};
  }
  memoriaProducaoV1?.sincronizar(sessaoDev83, escopo, dia);
}
const producaoAbas615 = [
  ['departamentos', 'producaoSeparacao615'],
  ['designacoes', 'producaoDesignacoes615'],
  ['mapas', 'producaoMapas615'],
  ['relatorio', 'producaoRelatorio616'],
  ['painel', 'producaoPedidos615'],
  ['importacao', 'producaoImportacao615'],
  ['acougue','producaoAcougueGestao'],
  ['pendencias','producaoPendencias'],
  ['conferencia-pendencias','producaoConferenciaPendencias'],
];
function podeGerenciarPendencias() {
  return !!token && !minMode && temAcao('consultar_pedidos_producao') &&
    (permissions?.perfil === 'admin' || (permissions?.pendencias_catalogo === 'v1' && temAcao('gerenciar_pendencias_producao')));
}
function podeConferirPendencias(){
  return !!token&&!minMode&&(permissions?.perfil==='admin'||(temAcao('consultar_designacoes_producao')&&temAcao('conferir_retiradas_producao')));
}
function producaoAbasPermitidas() {
  if (!token || minMode) return [];
  const abas=portalAbasProducaoAutorizadas(permissions, acRoot54());
  if (abas.includes('designacoes')) abas.push('acougue');
  if (abas.includes('painel') && podeGerenciarPendencias()) abas.push('pendencias');
  if (podeConferirPendencias()) abas.push('conferencia-pendencias');
  return abas;
}
function producaoAba615(modo) {
  for (const [m, id] of producaoAbas615) {
    const b = $(id);
    b.hidden = !producaoAbasPermitidas().includes(m);
    b.classList.toggle('sec', m !== modo);
    b.setAttribute('aria-pressed', String(m === modo));
  }
  previaProducaoModoV1 = modo;
  guardarAbaProducaoDev83(modo);
}
function fecharPreviaProducaoV1() {
  previaProducaoGeracaoV1++;
  previaProducaoAbrindoV1 = false;
  const f = previaProducaoFecharV1;
  sincronizarEscopoProducaoV1();
  const nav = f?.estadoNavegacao?.();
  if (nav?.aba && diaProducaoAbertaV1 === diaProducaoV1()) navegacaoProducaoV1.set(nav.aba, nav);
  previaProducaoFecharV1 = null;
  $('producaoUltimaConsulta').textContent = 'Nenhuma consulta confirmada nesta abertura.';
  if (f) f();
  $('producaoConteudo615').replaceChildren();
  $('producaoStatus615').textContent = '';
}
async function abrirPreviaProducaoV1(modo = null, navegacao = null, forcar = false) {
  const abas = producaoAbasPermitidas();
  if (busy || !abas.length || previaProducaoAbrindoV1) return;
  if (!abas.includes(modo)) modo = abas[0];
  const delegado = !acRoot54();
  // Liberação gradual: somente leitores delegados em Separação/Mapas usam v3.
  // Admin, Designações e Relatórios continuam com seus contratos completos.
  const consultaV3Delegada = delegado && ['departamentos','mapas'].includes(modo);
  const consultaAdminV4 = !delegado && ['departamentos','mapas'].includes(modo);
  // Apenas a rota efetivamente utilizada; não armazena identidades nem dados comerciais.
  let rotaUltimaConsulta = delegado ? 'delegado-v2' : 'admin-v1';
  let operacoesDelegadas = [];
  const status = $('producaoStatus615');
  if (previaProducaoFecharV1?.podeNavegar && !previaProducaoFecharV1.podeNavegar()) {
    status.textContent = 'Conclua a operação em andamento antes de trocar de área.';
    return;
  }
  if (
    !forcar && !delegado &&
    diaProducaoAbertaV1 === diaProducaoV1() &&
    !$('painelProducao').hidden &&
    previaProducaoFecharV1?.mostrarAba &&
    ['departamentos', 'designacoes', 'mapas', 'relatorio'].includes(modo) &&
    // A resposta v4 e so operacional. Abrir nova instancia ao entrar ou sair da visao diaria.
    !['departamentos','mapas'].includes(modo) &&
    !['departamentos','mapas'].includes(previaProducaoFecharV1?.estadoNavegacao?.()?.aba)
  ) {
    if (previaProducaoFecharV1.mostrarAba(modo)) {
      producaoAba615(modo);
      status.textContent = '';
    }
    return;
  }
  fecharPreviaProducaoV1();
  setModule('producao');
  producaoAba615(modo);
  status.textContent = 'Abrindo área de Produção…';
  status.classList.remove('erro');
  const sessao = sessaoDev83,
    g = ++previaProducaoGeracaoV1;
  previaProducaoAbrindoV1 = true;
  const atual = () =>
    !!token &&
    sessaoDev83 === sessao &&
    g === previaProducaoGeracaoV1 &&
    producaoAbasPermitidas().includes(modo) &&
    !$('painelProducao').hidden &&
    !$('portal').hidden;
  let contextoMemoria = null, contextoFresco = false;
  const autorizar = async () => {
    if (!atual()) throw Error('Sessão indisponível.');
    const data = delegado || modo==='acougue'
      ? await portalValidarProducao(BASE, EDGE_PUBLIC_KEY, () => token, atual, {
          op: 'contexto_v2',
          area: modo==='acougue'?'designacoes':modo,
        })
      : (await post('/rest/v1/rpc/bigmais_exp_producao_contexto_v1', {}, true)).data;
    if (
      !atual() ||
      data?.modo !== 'PREVIA' ||
      data.gravacao_liberada !== false ||
      ((delegado||modo==='acougue') && data.area !== (modo==='acougue'?'designacoes':modo))
    )
      throw Error('Acesso à prévia indisponível.');
    contextoMemoria = data;
    contextoFresco = true;
    return data;
  };
  const consultarServidor = (body, signal) => {
    if(modo==='acougue'){
      if(!['gestao_acougue_listar','gestao_acougue_buscar','gestao_acougue_enviar','gestao_acougue_avulsas','gestao_acougue_enviar_avulsa','gestao_acougue_consultar_avulsa','gestao_acougue_decidir_sugestao','cancelar_designacao_v2'].includes(body.op))throw Error('Operação inválida.');
      return portalValidarProducao(BASE,EDGE_PUBLIC_KEY,()=>token,atual,body,signal);
    }
    if (consultaAdminV4 && body.op === 'departamentos') {
      rotaUltimaConsulta = 'admin-v4';
      return portalValidarProducao(BASE,EDGE_PUBLIC_KEY,()=>token,atual,
        {op:'consulta_admin_operacional_v4',periodo:body.dados?.periodo},signal)
        .catch((erro)=>{
          if(signal?.aborted||!atual())throw erro;
          // Retorno compatível: o listar da v1 NÃO aceita parametros adicionais.
          // O modulo continua filtrando Hoje/Amanha localmente quando o fallback ocorrer.
          rotaUltimaConsulta = 'admin-v1-fallback';
          return portalValidarProducao(BASE,EDGE_PUBLIC_KEY,()=>token,atual,
            {op:'departamentos',dados:{}},signal);
        });
    }
    if (delegado) {
      if (modo === 'painel' && ['painel', 'detalhe'].includes(body.op))
        body = { ...body, op: body.op + '_v2' };
      else if (modo !== 'painel' && body.op === 'departamentos') {
        rotaUltimaConsulta = consultaV3Delegada ? 'delegado-v3' : 'delegado-v2';
        body = consultaV3Delegada
          ? { op: 'consulta_operacional_v3', area: modo, periodo: body.dados?.periodo }
          : { op: 'consulta_area_v2', area: modo };
      }
      else if (
        operacoesDelegadas.includes(body.op) &&
        portalProducaoOperacoesDelegadas(permissions, modo).includes(body.op)
      )
        body = { ...body, op: body.op + '_v2' };
      else throw Error('Operação não autorizada para esta área.');
    }
    if(body.op==='cancelar_designacao')body={...body,op:'cancelar_designacao_v2'};
    if (!delegado && body.op === 'departamentos') rotaUltimaConsulta = 'admin-v1';
    return portalValidarProducao(BASE, EDGE_PUBLIC_KEY, () => token, atual, body, signal);
  };

  // Gravações nunca usam respostas em memória. Leituras reaproveitadas
  // exigem contexto confirmado e a mesma sessão, data, área e filtros.
  const validarServidor = async (body, signal) => {
    if (!atual() || signal?.aborted) throw Error('Sessão indisponível.');
    if (!leiturasSemMutacaoProducao.has(body.op)) invalidarMemoriaProducaoV1();
    if (!moduloMemoriaProducaoV1.leituraCacheavelProducao(modo, body))
      return consultarServidor(body, signal);
    sincronizarEscopoProducaoV1();
    const areaCache = consultaAdminV4 ? 'admin-operacional' : modo;
    const chave = () => {
      const c = memoriaProducaoV1.contexto(areaCache, contextoMemoria);
      return c ? JSON.stringify([areaCache, c, body]) : null;
    };
    let k = chave(), entrada = k && memoriaProducaoV1.obter(k);
    if (entrada && !contextoFresco) {
      try { await autorizar(); }
      catch (e) { invalidarMemoriaProducaoV1(); throw e; }
      if (!atual() || signal?.aborted) throw Error('Sessão indisponível.');
      sincronizarEscopoProducaoV1();
      k = chave();
      entrada = k && memoriaProducaoV1.obter(k);
    }
    contextoFresco = false;
    if (entrada) {
      rotaUltimaConsulta = entrada.rota;
      if (body.op !== 'detalhe') registrarConsultaProducaoV1(entrada.em, true);
      return entrada.resposta;
    }
    const epoca = memoriaProducaoV1.versao(), dia = diaProducaoV1();
    const r = await consultarServidor(body, signal);
    if (!atual() || signal?.aborted || dia !== diaProducaoV1()) throw Error('Consulta não confirmada.');
    if (moduloMemoriaProducaoV1.respostaCacheavelProducao(body, r)) {
      const em = rotaUltimaConsulta !== 'admin-v1-fallback' &&
        (!r.revisao || r.revisao === contextoMemoria?.revisao)
        ? memoriaProducaoV1.guardar(k, r, rotaUltimaConsulta, epoca) : null;
      if (body.op !== 'detalhe') registrarConsultaProducaoV1(em ?? Date.now());
    }
    return r;
  };

  try {
    if (modo === 'conferencia-pendencias') {
      const m=await import('../../producao/pendencias/conferencia.mjs?v=20270101-operacao');if(!atual())return;
      diaProducaoAbertaV1=diaProducaoV1();
      const rpc=async(p_acao,p_dados={})=>{if(!atual()||!podeConferirPendencias())throw Error('Conferência não autorizada.');const {data}=await post('/rest/v1/rpc/bigmais_pendencias_conferencia_v1',{p_acao,p_dados},true);if(!atual()||!podeConferirPendencias())throw Error('Conferência não autorizada.');registrarConsultaProducaoV1(Date.now());return data;};
      previaProducaoFecharV1=m.abrirConferencia({host:$('producaoConteudo615'),atual,rpc,lojas:permissions?.lojas||[],navegacaoInicial:navegacao||navegacaoProducaoV1.get(modo)||null});status.textContent='';return;
    }
    if (modo === 'pendencias') {
      const m = await import('../../producao/pendencias/central.mjs?v=20270101-botoes');
      if (!atual()) return;
      diaProducaoAbertaV1 = diaProducaoV1();
      const exigir = () => {
        if (!atual() || !podeGerenciarPendencias()) throw Error('Acesso não autorizado.');
      };
      const rpc = async (p_acao,p_dados={}) => {
        exigir();
        const {data} = await post('/rest/v1/rpc/bigmais_pendencias_central_v1',{p_acao,p_dados},true);
        exigir();
        registrarConsultaProducaoV1(Date.now());
        return data;
      };
      const staffRpc = async (p_acao,p_pedido,p_dados={}) => {
        exigir();
        const {data} = await post('/rest/v1/rpc/bigmais_pendencias_staff_v1',{p_acao,p_pedido,p_dados},true);
        exigir();
        return data;
      };
      previaProducaoFecharV1 = m.abrirCentralPendencias({
        host: $('producaoConteudo615'), atual, rpc, staffRpc,
        lojas: permissions?.lojas || [],
        podeConfigurar: permissions?.perfil==='admin',
        navegacaoInicial: navegacao || navegacaoProducaoV1.get('pendencias') || null,
      });
      status.textContent = '';
      return;
    }
    moduloMemoriaProducaoV1 ??= await import('../../producao/cache-consultas.mjs?v=20261231');
    if (!atual()) return;
    memoriaProducaoV1 ??= moduloMemoriaProducaoV1.criarMemoriaConsultasProducao();
    sincronizarEscopoProducaoV1();
    diaProducaoAbertaV1 = diaProducaoV1();
    if (!forcar && !navegacao) navegacao = navegacaoProducaoV1.get(modo) || null;
    const contexto = await autorizar();
    if (!atual()) return;
    if (delegado) {
      const confirmadas = portalProducaoOperacoesDelegadas(
        { ...permissions, acoes: contexto.acoes },
        modo
      );
      operacoesDelegadas = portalProducaoOperacoesDelegadas(permissions, modo).filter((op) =>
        confirmadas.includes(op)
      );
    }
    let contextoInicialPainel = modo === 'painel' ? contexto : null;
    const opcoes = {
      autorizar: async () => {
        if (!atual()) throw Error('Sessão indisponível.');
        if (contextoInicialPainel) {
          const inicial = contextoInicialPainel;
          contextoInicialPainel = null;
          return inicial;
        }
        return autorizar();
      },
      validarServidor,
      atualizacaoCentral: true,
      invalidarConsulta: invalidarMemoriaProducaoV1,
      notificarConsulta: () => { if (atual()) registrarConsultaProducaoV1(Date.now()); },
      obterRotaConsulta: () => rotaUltimaConsulta,
      atual,
      host: $('producaoConteudo615'),
      onClose: () => {
        if (g === previaProducaoGeracaoV1) previaProducaoFecharV1 = null;
      },
    };
    if(modo==='acougue'){
      const m=await import('../../producao/acougue-gestao.mjs?v=v7.3.2-r13-memoria-20261231');
      if(!atual())return;
      previaProducaoFecharV1=m.abrirGestaoAcougue({...opcoes,pedidoInicial:navegacao?.pedido||''});
    } else if (modo === 'importacao') {
      const m = await import('../../producao/previa-ui.mjs?v=v740-importacao-20261230-memoria-20261231');
      if (!atual()) return;
      previaProducaoFecharV1 = m.abrirPreviaProducao({
        ...opcoes,
        delegado,
        pilotoReal: contexto.piloto_real === true,
      });
    } else if (modo === 'painel') {
      const m = await import('../../producao/painel-ui.mjs?v=v740-pendencias-20270101');
      if (!atual()) return;
      previaProducaoFecharV1 = m.abrirPainelProducao({
        ...opcoes,
        navegacaoInicial: navegacao?.aba === 'painel' ? navegacao : null,
        consultarPendencias: podeGerenciarPendencias() ? async (p_acao,p_pedido,p_dados) => {
          if (!atual() || !podeGerenciarPendencias()) throw Error('Acesso não autorizado.');
          const {data} = await post('/rest/v1/rpc/bigmais_pendencias_staff_v1',{p_acao,p_pedido,p_dados},true);
          if (!atual()) throw Error('Sessão indisponível.');
          return data;
        } : null,
      });
    } else {
      const m = await import('../../producao/departamentos-ui.mjs?v=v740-consultas-20261230-memoria-20261231');
      if (!atual()) return;
      previaProducaoFecharV1 = m.abrirDepartamentosProducao({
        ...opcoes,
        abaInicial: modo,
        navegacaoInicial: navegacao?.aba === modo ? navegacao : null,
        somenteLeitura: delegado,
        operacoesDelegadas,
        consultaOperacionalV3: consultaV3Delegada || consultaAdminV4,
        // A mesma instância é reutilizada ao navegar entre as quatro abas.
        configurarGrupos: !delegado ? async (op, dados) => {
          if (!atual() || !token || permissions?.perfil !== 'admin') throw Error('Configuração não autorizada.');
          if (!['listar','elegibilidade_listar'].includes(op)) invalidarMemoriaProducaoV1();
          const {data} = await post('/rest/v1/rpc/bigmais_exp_producao_grupos_v1',{p_operacao:op,p_dados:dados},true);
          if (!atual()) throw Error('Sessão alterada.');
          return data;
        } : null,
      });
    }
    status.textContent = '';
  } catch (e) {
    if (atual()) {
      invalidarMemoriaProducaoV1();
      status.textContent =
        'Não foi possível abrir esta área. Confira o acesso e selecione a área novamente.';
      status.classList.add('erro');
    }
  } finally {
    if (g === previaProducaoGeracaoV1) previaProducaoAbrindoV1 = false;
  }
}
for (const [m, id] of producaoAbas615)
  $(id).addEventListener('click', () => {
    // Um clique na aba operacional já aberta não é uma solicitação de atualização.
    // A ação Atualizar dados continua consultando o servidor explicitamente.
    if (!busy && !$('painelProducao').hidden && producaoAbasPermitidas().includes(m) &&
        previaProducaoFecharV1?.podeReaproveitarAba?.(m)) return;
    abrirPreviaProducaoV1(m);
  });
$('producaoAtualizarDados').addEventListener('click', async () => {
  if (!token || busy || previaProducaoAbrindoV1 || $('painelProducao').hidden) return;
  if (previaProducaoFecharV1?.podeNavegar && !previaProducaoFecharV1.podeNavegar()) {
    $('producaoStatus615').textContent = 'Conclua a operação em andamento antes de atualizar.';
    return;
  }
  const botao = $('producaoAtualizarDados');
  botao.disabled = true;
  invalidarMemoriaProducaoV1();
  try {
    if (diaProducaoAbertaV1 !== diaProducaoV1() && !['importacao','acougue','pendencias','conferencia-pendencias'].includes(previaProducaoModoV1))
      await abrirPreviaProducaoV1(previaProducaoModoV1, null, true);
    else if (previaProducaoFecharV1?.atualizarDados)
      await previaProducaoFecharV1.atualizarDados();
    else await abrirPreviaProducaoV1(previaProducaoModoV1, null, true);
  } finally { botao.disabled = false; }
});
// Verificação local da virada do dia, sem polling no Supabase.
function verificarDiaProducaoV1() {
  if (!token || busy || previaProducaoAbrindoV1 || $('painelProducao').hidden ||
      document.visibilityState !== 'visible' || !diaProducaoAbertaV1 ||
      diaProducaoAbertaV1 === diaProducaoV1()) return;
  if (previaProducaoFecharV1?.podeNavegar && !previaProducaoFecharV1.podeNavegar()) return;
  invalidarMemoriaProducaoV1();
  navegacaoProducaoV1.clear();
  if (['importacao','acougue','pendencias','conferencia-pendencias'].includes(previaProducaoModoV1)) {
    diaProducaoAbertaV1 = diaProducaoV1();
    return;
  }
  void abrirPreviaProducaoV1(previaProducaoModoV1, null, true);
}
document.addEventListener('visibilitychange', verificarDiaProducaoV1);
setInterval(verificarDiaProducaoV1, 60000);
function fecharAcessoColetor() {
  const d = $('producaoColetorDialog');
  if (d.open) d.close();
}
$('producaoColetorAcesso').addEventListener('click', () => {
  if (!token || busy || $('painelProducao').hidden || !producaoAbasPermitidas().length) return;
  const d = $('producaoColetorDialog');
  if (!d.open) d.showModal();
});
$('producaoColetorFechar').addEventListener('click', fecharAcessoColetor);
let fecharColetorUI = null,
  geracaoColetor = 0;
function fecharColetorDev() {
  geracaoColetor++;
  if (fecharColetorUI) {
    fecharColetorUI();
    fecharColetorUI = null;
  }
  $('coletorConteudoDev').replaceChildren();
  $('painelColetorDev').hidden = true;
}
async function abrirColetorDev() {
  if (
    !token ||
    busy ||
    !permissions ||
    $('portal').hidden ||
    minMode ||
    sessaoDev83?.tipo !== 'interno'
  )
    return;
  fecharColetorDev();
  setModule('coletor');
  const g = ++geracaoColetor,
    sessao = sessaoDev83,
    host = $('coletorConteudoDev');
  const atual = () =>
    !!token &&
    sessaoDev83 === sessao &&
    g === geracaoColetor &&
    !$('painelColetorDev').hidden &&
    !$('portal').hidden;
  host.textContent = 'Abrindo coletor de teste…';
  try {
    const m = await import('../../producao/coletor-ui.mjs?v=v740-pendencias-20270101');
    if (!atual()) return;
    fecharColetorUI = m.abrirColetor({
      host,
      atual,
      designacaoInicial: sessao.coletorDesignacao,
      aoMudarDesignacao: (id) => {
        if (!atual()) return;
        sessao.coletorDesignacao = id;
        salvarSessaoDev83();
      },
      request: (op, dados, signal) =>
        portalSolicitarColetor(BASE, EDGE_PUBLIC_KEY, () => token, atual, op, dados, signal),
    });
  } catch (e) {
    if (atual())
      host.textContent = 'Não foi possível abrir o coletor. Volte ao início e tente novamente.';
  }
}
let assinaturaHome54 = null;
function renderHome54() {
  previaAgendaHome.sync();
  const root = $('homeCards54');
  const cards = [
    ['tabDashboard', 'Dashboard', 'Indicadores comerciais e conciliação', podeAbrirDashboard()],
    ['tabSolicitacoes', 'DEV / TRC / EST', 'Devoluções, trocas e estornos', temAcao('consultar')],
    [
      'tabEntregas',
      'Entregas',
      'Lançamento e acompanhamento de entregas',
      temAcao('consultar_entregas'),
    ],
    ['tabMinhas48', 'Minhas entregas', 'Consulta individual das suas comissões', minDisponivel48],
    [
      'tabAcessos',
      'Central administrativa',
      'Funcionários, cargos, acessos, perfis e lojas',
      acAdmin() || cadAdmin() || funcLocalPermitido(),
    ],
  ];
  const producao = producaoAbasPermitidas().length > 0;
  const colaboradoresVisivel = temAcao('consultar_colaboradores');
  const agendaVisivel = temAcao('consultar_agenda');
  const produtosVisivel = temAcao('consultar_produtos');
  const assinatura = JSON.stringify([
    email,
    cards.map((c) => c[3]),
    producao,
    !!permissions,
    colaboradoresVisivel,
    agendaVisivel,
    produtosVisivel,
  ]);
  if (assinaturaHome54 === assinatura && root.childElementCount > 0) {
    // Alterar apenas a disponibilidade evita recriar elementos e perder foco.
    for (const b of root.querySelectorAll('button.card-modulo'))
      b.disabled = busy || b.dataset.carregando === 'true';
    return;
  }
  assinaturaHome54 = assinatura;
  root.replaceChildren();
  $('homeUsuario54').textContent = email ? `Usuário: ${email}` : '';
  for (const [id, t, d, ok] of cards) {
    if (!ok) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'card-modulo';
    if (id === 'tabAcessos') b.dataset.adminDev3 = 'true';
    b.disabled = busy;
    const s = document.createElement('strong'),
      p = document.createElement('small');
    s.textContent = t;
    p.textContent = d;
    b.append(s, p);
    b.addEventListener('click', () => $(id).click());
    root.append(b);
  }
  if (produtosVisivel) {
    const b = document.createElement('button');
    b.type='button';b.className='card-modulo';b.disabled=busy;
    const titulo=document.createElement('strong'),descricao=document.createElement('small');
    titulo.textContent='Produtos';
    descricao.textContent='Consulta de cadastro, composições e etiquetas';
    b.append(titulo,descricao);
    b.addEventListener('click',()=>setModule('produtos'));
    root.append(b);
  }
  if (producao) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'card-modulo';
    b.disabled = busy;
    const s = document.createElement('strong'),
      p = document.createElement('small');
    s.textContent = 'Produção';
    p.textContent = 'Separação por departamento e mapas de produção';
    b.append(s, p);
    b.addEventListener('click', () => abrirPreviaProducaoV1());
    root.append(b);
  }
  const a = document.createElement('a');
  a.className = 'card-modulo';
  a.href = document.querySelector('nav.modulos a.link51').href;
  const s = document.createElement('strong'),
    p = document.createElement('small');
  s.textContent = 'Cálculo de Horas';
  p.textContent = 'Simulação de saída, jornada 08h24 e hora extra';
  a.append(s, p);
  root.append(a);
  if (agendaVisivel) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'card-modulo';
    b.disabled = busy;
    const titulo = document.createElement('strong'),
      descricao = document.createElement('small');
    titulo.textContent = 'Agenda interna';
    descricao.textContent = 'Eventos, reuniões, férias e folgas do setor';
    b.append(titulo, descricao);
    b.addEventListener('click', () => {
      if (!token || busy || !temAcao('consultar_agenda')) return;
      setModule('agenda');
      gestaoAgendaReal.abrir();
    });
    root.append(b);
  }
  // Consulta real, com autorização validada novamente pelo servidor.
  if (colaboradoresVisivel) {
    const colaboradores = document.createElement('button');
    colaboradores.type = 'button';
    colaboradores.className = 'card-modulo';
    colaboradores.disabled = busy;
    const titulo = document.createElement('strong');
    const descricao = document.createElement('small');
    titulo.textContent = 'Colaboradores';
    descricao.textContent = 'Equipe do setor, jornada, ocorrências e férias';
    colaboradores.append(titulo, descricao);
    colaboradores.addEventListener('click', () => {
      if (!token || busy || !temAcao('consultar_colaboradores')) return;
      setModule('colaboradores');
      gestaoEquipeColaboradores.carregar();
    });
    root.append(colaboradores);
  }
}
$('tabDashboard').addEventListener('click', () => {
  if (!busy && podeAbrirDashboard()) setModule('dashboard');
});
$('tabProdutos').addEventListener('click', () => {
  if (!busy && token && temAcao('consultar_produtos')) setModule('produtos');
});
$('tabHome54').addEventListener('click', () => {
  if (token && !busy) {
    if (
      !$('painelProducao').hidden &&
      previaProducaoFecharV1?.podeNavegar &&
      !previaProducaoFecharV1.podeNavegar()
    ) {
      $('producaoStatus615').textContent =
        'Conclua a operação em andamento antes de voltar ao início.';
      return;
    }
    setModule('home');
    msg();
  }
});

// Relatórios de Entregas e XLSX do RH foram isolados em
// global/js/entregas/relatorios.js (carregado antes deste arquivo).
// devRelatorios e devRH conservam suas APIs e validações originais.
function rh57Montar(d, f, preview = false) {
  return portalMontarRelatorioRh(d, f, preview, podeLoja, devRH);
}
$('rh57').addEventListener('click', async () => {
  if (
    busy ||
    !token ||
    !entFilters ||
    !temAcao('emitir_relatorios') ||
    !temAcao('consultar_entregas')
  )
    return;
  const active = token,
    f = { ...entFilters };
  if (f.p_inicio.slice(0, 7) !== f.p_fim.slice(0, 7)) {
    entMsg('Selecione datas de uma única competência para exportar ao RH.', true);
    return;
  }
  setBusy(true);
  entMsg('Preparando Excel de conferência...');
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_exportar_rh56',
      {
        p_inicio: f.p_inicio,
        p_fim: f.p_fim,
        p_loja: f.p_loja,
        p_entregador_id: f.p_entregador_id,
      },
      true
    );
    if (active !== token) return;
    const mes = f.p_inicio.slice(0,7)+'-01';
    const {data:estado} = await post('/rest/v1/rpc/bigmais_exp_competencia_relatorio_v2',{p_mes:mes,p_loja:f.p_loja||null},true);
    if(active!==token)return;
    const situacao = portalSituacaoRelatorioMensal(estado,mes,f.p_loja||null);
    const res = portalIdentificarRelatorioMensal(rh57Montar(data,f,true),situacao);
    const bytes = devRH.excel(res),
      url = URL.createObjectURL(
        new Blob([bytes], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        })
      );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Bigmais-RH-CONFERENCIA-' + estado.situacao.toUpperCase().replaceAll(' ','-') + '-' + f.p_inicio.slice(0,7) + '.xlsx';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    entMsg('Excel de conferência gerado. Nenhum pagamento ou e-mail foi enviado.');
  } catch (e) {
    if (active === token) {
      if (e.status === 401) {
        clearSession();
        msg('Sessão expirada.', true);
      } else entMsg(e.message || 'Não foi possível exportar.', true);
    }
  } finally {
    setBusy(false);
  }
});

// 58: presentation only. Keep all 57 business handlers intact.
function saudacaoPortal58(nome) {
  const primeiro = typeof nome === 'string' ? nome.trim().split(/\s+/)[0] : '';
  return primeiro
    ? `Olá, ${primeiro.charAt(0).toLocaleUpperCase('pt-BR') + primeiro.slice(1).toLocaleLowerCase('pt-BR')}, seja bem-vindo!`
    : 'Olá, seja bem-vindo!';
}
function visual58() {
  const a = $('acesso'),
    p = $('portal'),
    home = $('painelHome54');
  const modulos = [
    [
      'painelSolicitacoes',
      'Central de Solicitações de Devolução (DEV), Troca (TRC) e Estorno (EST)',
    ],
    ['painelEntregas', 'Lançamento de Entregas, Equipe e Comissões'],
    ['painelAcessos', 'Administração de usuários, perfis e lojas'],
    ['painelProducao', 'Central de Produção'],
    ['painelColetorDev', 'Coletor de Produção'],
    ['painelMinhas', 'Acompanhamento individual de entregas e comissões'],
    ['painelHorasIntegrado', 'Cálculo de Horas'],
  ];
  const active = modulos.find(([id]) => !$(id).hidden && (!p.hidden || id === 'painelMinhas'));
  $('moduloTitulo58').textContent = active ? active[1] : 'Portal Bigmais em Casa';
  $('usuario58').textContent = saudacaoPortal58(permissions?.nome);
  document.body.dataset.vista59 = !a.hidden
    ? 'login'
    : !home.hidden && !p.hidden
      ? 'home'
      : 'modulo';
  document.body.classList.toggle('visual-original-dev', document.body.dataset.vista59 === 'modulo');
  document.body.classList.toggle('painel-dev', document.body.dataset.vista59 === 'modulo');
  document.body.classList.toggle('motorista-dev', active?.[0] === 'painelMinhas');
  const info = document.querySelector('header .info-usuario-home span');
  info.textContent = permissions
    ? [permissions.perfil, ...permissions.lojas.map((l) => l.rotulo)].join(' • ')
    : 'Acesso conforme perfil';
}
const observer58 = new MutationObserver(visual58);
for (const id of [
  'acesso',
  'portal',
  'painelHome54',
  'painelSolicitacoes',
  'painelEntregas',
  'painelCadastros',
  'painelAcessos',
  'painelMinhas',
  'painelProducao',
  'painelColetorDev',
  'painelHorasIntegrado',
])
  observer58.observe($(id), { attributes: true, attributeFilter: ['hidden'] });
visual58();
// Restore original three-dot action menu; move existing buttons, not their handlers.
// Os menus apenas reorganizam os botões já autorizados; seus handlers são preservados.
function portalPosicionarMenuAcoes(summary, menu) {
  const r = summary.getBoundingClientRect(),
    margem = 8,
    intervalo = 6;
  const abaixo = Math.max(0, innerHeight - r.bottom - margem - intervalo);
  const acima = Math.max(0, r.top - margem - intervalo);
  menu.style.maxHeight = Math.max(1, innerHeight - margem * 2) + 'px';
  const subir = menu.offsetHeight > abaixo && acima > abaixo;
  const espaco = subir ? acima : abaixo;
  menu.style.maxHeight = Math.max(1, espaco) + 'px';
  const altura = menu.offsetHeight;
  menu.style.left =
    Math.max(margem, Math.min(innerWidth - menu.offsetWidth - margem, r.right - menu.offsetWidth)) +
    'px';
  menu.style.top =
    Math.max(margem, subir ? r.top - intervalo - altura : r.bottom + intervalo) + 'px';
}
function portalGrupoAcao(b) {
  const t = b.textContent.trim();
  if (/cancelar|excluir|remover|inativar/i.test(t)) return 'risco';
  if (/concluir|confirmar|finalizar|aprovar/i.test(t)) return 'concluir';
  if (/detalhes|prévia|consultar|visualizar|comprovante|histórico/i.test(t)) return 'consulta';
  return 'gerenciar';
}
function portalIconeAcao(b) {
  if (b.querySelector('svg')) return;
  const t = b.textContent.trim();
  const formas = /motorista/i.test(t)
    ? ['M3 5h12v13H3zM15 9h4l3 4v5h-7M6 18a2 2 0 1 0 4 0M17 18a2 2 0 1 0 4 0']
    : /whatsapp|mensagem/i.test(t)
    ? [
        'M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a8.5 8.5 0 1 1 16.1-4Z',
        'M8 11h8M8 14h5',
      ]
    : /cancelar|excluir|remover|inativar/i.test(t)
      ? ['M6 6l12 12M18 6 6 18', 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z']
      : /concluir|confirmar|finalizar|aprovar/i.test(t)
        ? ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z', 'M14 2v6h6M8 15l3 3 5-6']
        : /editar/i.test(t)
          ? ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L9 17l-4 1 1-4Z']
          : /estorno|comprovante|pdf/i.test(t)
            ? ['M5 3h14v18l-3-2-4 2-4-2-3 2Z', 'M8 8h8M8 12h8M8 16h4']
            : /detalhes|consultar|visualizar|histórico/i.test(t)
              ? [
                  'M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z',
                  'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
                ]
              : ['M4 7h16M4 12h16M4 17h10'];
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
    class: 'icone-menu-acao',
  }))
    svg.setAttribute(k, v);
  for (const desenho of formas) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', desenho);
    svg.append(p);
  }
  b.prepend(svg);
}
function portalOrganizarMenuAcoes(menu) {
  const botoes = [...menu.querySelectorAll(':scope > button')];
  const grupos = [
    ['consulta', 'Consultar'],
    ['gerenciar', 'Gerenciar'],
    ['concluir', 'Concluir'],
    ['risco', 'Atenção'],
  ];
  for (const [grupo, titulo] of grupos) {
    const itens = botoes.filter((b) => portalGrupoAcao(b) === grupo);
    if (!itens.length) continue;
    const label = document.createElement('span');
    label.className = 'menu-acao-grupo';
    label.textContent = titulo;
    menu.append(label);
    for (const b of itens) {
      b.dataset.menuGrupo = grupo;
      portalIconeAcao(b);
      menu.append(b);
    }
  }
}
function fecharMenus58(exc) {
  for (const d of document.querySelectorAll('.menu-acoes58[open]')) if (d !== exc) d.open = false;
}
function menus58() {
  for (const cell of $('linhas').querySelectorAll('td:last-child')) {
    if (cell.querySelector('.menu-acoes58') || !cell.querySelector('button')) continue;
    const d = document.createElement('details'),
      summary = document.createElement('summary'),
      list = document.createElement('div');
    d.className = 'menu-acoes58';
    summary.textContent = '⋮';
    summary.setAttribute('aria-label', 'Ações da solicitação');
    summary.title = 'Ações da solicitação';
    list.className = 'acoes58';
    const linha = document.createElement('div');
    linha.className = 'acoes-linha-dev4';
    for (const b of [...cell.children]) {
      const t = b.textContent.trim();
      if (t === 'Canhoto' || t === 'E-mail Fin.') {
        b.classList.add('btn-acao-tabela', t === 'Canhoto' ? 'btn-canhoto' : 'btn-email-fin');
        linha.append(b);
      } else {
        b.classList.add(
          t === 'Prévia WhatsApp'
            ? 'acao-whatsapp-dev'
            : /Cancelar/.test(t)
              ? 'acao-risco-dev'
              : /Concluir/.test(t)
                ? 'acao-confirmar-dev'
                : /Comprovante|Registro de estorno/.test(t)
                  ? 'acao-comprovante-dev'
                  : 'acao-auxiliar-dev'
        );
        list.append(b);
      }
    }
    portalOrganizarMenuAcoes(list);
    d.append(summary, list);
    if (list.children.length) linha.append(d);
    cell.append(linha);
    d.addEventListener('toggle', () => {
      if (!d.open) return;
      fecharMenus58(d);
      portalPosicionarMenuAcoes(summary, list);
    });
    list.addEventListener('click', (e) => {
      if (e.target.closest('button')) d.open = false;
    });
  }
}
new MutationObserver(menus58).observe($('linhas'), { childList: true });
document.addEventListener('click', (e) => {
  if (!e.target.closest('.menu-acoes58')) fecharMenus58();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') fecharMenus58();
});
window.addEventListener('resize', () => fecharMenus58());
window.addEventListener(
  'scroll',
  (e) => {
    if (!e.target.closest?.('.acoes58')) fecharMenus58();
  },
  true
);
menus58();

// 59 — original controls bound to the already authorized operations.
// Seleções aplicam imediatamente; texto digitado exige Enter ou Buscar.
function filtrosPendentes59() {
  return portalFiltrosSolicitacoesPendentes(currentFilters(), filters);
}
function syncBuscaManual59() {
  portalSincronizarBuscaSolicitacoes($, filtrosPendentes59(), busy, cursors, next);
}
async function aplicarSelecao59() {
  if (!token || busy || !temAcao('consultar')) return;
  const active = token,
    rascunho = $('busca-sol').value,
    f = currentFilters();
  f.p_busca = filters?.p_busca || null;
  try {
    await runQuery(f, [null]);
  } finally {
    if (token === active) {
      $('busca-sol').value = rascunho;
      syncBuscaManual59();
    }
  }
}
$('busca-sol').addEventListener('input', syncBuscaManual59);
for (const id of ['loja', 'tipo', 'status']) $(id).addEventListener('change', aplicarSelecao59);
$('solAtualizar59').addEventListener('click', () => atualizarDados6(false));
$('limpar-filtros').addEventListener('click', () => {
  if (!token || busy || !temAcao('consultar')) return;
  for (const id of ['busca-sol', 'loja', 'tipo', 'status']) $(id).value = '';
  return runQuery(currentFilters(), [null]);
});
$('modo-acesso').addEventListener('change', () => {
  if ($('modo-acesso').value === 'primeiro-acesso') {
    if (!busy) $('primeiro51').click();
    $('modo-acesso').value = 'login';
  }
});
$('pedir-reset-dev').addEventListener('click', abrirSolicitar819);
function orientarMigracaoDev811() {
  const v = $('email').value.trim();
  $('orientacaoMigracaoDev811').hidden = !v;
}
$('email').addEventListener('input', orientarMigracaoDev811);
$('email').addEventListener('change', orientarMigracaoDev811);
$('abrirAtivacaoDev811').addEventListener('click', () => {
  if (!busy) $('primeiro51').click();
});
$('codigo51InstrucoesDev811').addEventListener('click', async () => {
  if (!$('codigo51').open || !$('codigo51Valor').value) return;
  const codigo = $('codigo51Valor').value,
    login = $('codigo51Login').textContent;
  const texto = [
    'Portal Bigmais em Casa — primeiro acesso',
    login,
    'Código de uso único: ' + codigo,
    'Válido por 48 horas.',
    'Acesse ' + new URL('./index.html?primeiro=1', location.href).href,
    'Informe seu usuário e o código, escolha sua nova senha e confirme.',
    'Se utilizar o coletor, acesse ' +
      new URL('./coletor/', location.href).href +
      ' e escolha Primeiro acesso.',
    'Não compartilhe este código.',
  ].join('\n');
  try {
    await navigator.clipboard.writeText(texto);
    $('codigo51StatusDev7').textContent = 'Instruções copiadas. Entregue somente ao funcionário.';
  } catch {
    $('codigo51StatusDev7').textContent =
      'Não foi possível copiar as instruções. Utilize Copiar código.';
  }
});
function resetEntBusca59() {
  funcaoEnt59 = '';
  $('entEdBusca59').value = '';
  $('entEdResumo59').textContent = 'Nenhum entregador selecionado.';
  $('entSugDev2').hidden = true;
  $('entMostrarDev2').setAttribute('aria-expanded', 'false');
  $('entEdComissaoVisDev2').value = 'R$ 0,00';
  for (const b of document.querySelectorAll('[data-funcao59]'))
    b.setAttribute('aria-pressed', String(b.dataset.funcao59 === ''));
}
function filtraEnt59() {
  const sel = $('entEdPessoa'),
    old = sel.value,
    q = portalNormalizarBusca($('entEdBusca59').value);
  const selected = entCatalog.find((x) => portalChaveEntregador(x) === old);
  const rows = entCatalog.filter(
    (x) =>
      (!funcaoEnt59 || x.funcao === funcaoEnt59) &&
      (!q ||
        [x.nome, x.chapa, x.funcao, `${x.nome} · ${x.chapa} · ${x.funcao}`].some((v) =>
          portalNormalizarBusca(v).includes(q)
        ))
  );
  sel.replaceChildren(new Option('Selecione', ''));
  for (const x of entCatalog)
    sel.add(new Option(`${x.nome} · ${x.chapa ?? '—'} · ${x.funcao}`, portalChaveEntregador(x)));
  if (selected) {
    sel.value = old;
    $('entEdBusca59').value = `${selected.nome} · ${selected.chapa ?? '—'} · ${selected.funcao}`;
  }
  $('entEdResumo59').textContent = selected
    ? `${selected.nome} · Chapa ${selected.chapa ?? '—'} · ${selected.funcao} · ${entMoney.format(Number(selected.tarifa))} por entrega`
    : 'Nenhum entregador selecionado.';
  const root = $('entSugDev2'),
    frag = document.createDocumentFragment();
  for (const x of rows) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sugestao-entregador-dev';
    b.textContent = `${x.nome} · ${x.chapa ?? '—'} · ${x.funcao}`;
    b.onclick = () => {
      if (busy) return;
      sel.value = portalChaveEntregador(x);
      $('entEdBusca59').value = b.textContent;
      filtraEnt59();
      fechaSugDev2();
      entPreview();
      const qtd = $('entEdQtd');
      if (!qtd.disabled) {
        qtd.focus();
        qtd.select();
      }
    };
    frag.append(b);
  }
  if (!rows.length) {
    const p = document.createElement('p');
    p.textContent = 'Nenhum entregador encontrado.';
    frag.append(p);
  }
  root.replaceChildren(frag);
}
function fechaSugDev2() {
  $('entSugDev2').hidden = true;
  $('entMostrarDev2').setAttribute('aria-expanded', 'false');
}
function abreSugDev2() {
  if (busy || !entCatalogReady) return;
  filtraEnt59();
  $('entSugDev2').hidden = false;
  $('entMostrarDev2').setAttribute('aria-expanded', 'true');
}
$('entEdBusca59').addEventListener('input', () => {
  $('entEdPessoa').value = '';
  abreSugDev2();
  entPreview();
});
$('entEdBusca59').addEventListener('focus', () => {
  if (!$('entEdPessoa').value) abreSugDev2();
});
$('entMostrarDev2').addEventListener('click', () => {
  if (!$('entSugDev2').hidden) fechaSugDev2();
  else {
    if ($('entEdPessoa').value) {
      $('entEdPessoa').value = '';
      $('entEdBusca59').value = '';
      entPreview();
    }
    abreSugDev2();
  }
});
$('entLimparPessoaDev2').addEventListener('click', () => {
  $('entEdPessoa').value = '';
  $('entEdBusca59').value = '';
  filtraEnt59();
  entPreview();
  $('entEdBusca59').focus();
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.seletor59')) fechaSugDev2();
});
$('entEdBusca59').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') fechaSugDev2();
  if (e.key === 'Enter' && !$('entSugDev2').hidden) {
    e.preventDefault();
    $('entSugDev2').querySelector('button')?.click();
  }
});
for (const b of document.querySelectorAll('[data-funcao59]'))
  b.addEventListener('click', () => {
    if (busy) return;
    funcaoEnt59 = b.dataset.funcao59;
    for (const x of document.querySelectorAll('[data-funcao59]'))
      x.setAttribute('aria-pressed', String(x === b));
    $('entEdPessoa').value = '';
    $('entEdBusca59').value = '';
    abreSugDev2();
    entPreview();
  });
$('entMes59').addEventListener('click', () => {
  if (!token || busy || entAcesso !== true) return;
  entDefaultDates();
  entSubmit();
});

function hoje59() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value])
  );
  return p.year + '-' + p.month + '-' + p.day;
}

for (const id of ['acStatusDev', 'acLojaDev', 'acCargoDev'])
  $(id).addEventListener('change', () => {
    acPage = 0;
    acRender();
  });
$('acLimparDev').addEventListener('click', () => {
  $('acStatusDev').value = 'true';
  $('acLojaDev').value = '';
  $('acCargoDev').value = '';
  $('acBusca').value = '';
  acPage = 0;
  acRender();
});

// DEV Supabase 2: original report controls, direct Supabase RPC, no Google Script.

function histLabelDev2(r) {
  return `${r.entregador_nome || r.entregador_id} · ${r.entregador_chapa || '—'}`;
}
function addHistDev2(rows) {
  for (const r of rows || []) {
    if (r.entregador_id) histPeopleDev2.set(r.entregador_id, histLabelDev2(r));
  }
  if (!$('entPessoasMenu').hidden) renderHistDev2();
}
function portalOpcoesHistoricoEntregas(pessoas, busca, selecionado) {
  const termo = portalNormalizarBusca(busca);
  const todos = !termo || (selecionado && pessoas.get(selecionado) === busca);
  return [...pessoas]
    .filter(
      ([id, label]) =>
        todos ||
        portalNormalizarBusca(label).includes(termo) ||
        portalNormalizarBusca(id).includes(termo)
    )
    .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR', { sensitivity: 'base', numeric: true }));
}
function podeAbrirHistDev2() {
  return (
    !!token &&
    temAcao('consultar_entregas') &&
    !busy &&
    entAcesso !== false &&
    !$('painelEntregas').hidden
  );
}
function fecharHistDev2() {
  $('entPessoasMenu').hidden = true;
  $('entBuscaHistoricoDev2').setAttribute('aria-expanded', 'false');
  $('entBuscaHistoricoDev2').removeAttribute('aria-activedescendant');
  $('entPessoasAlternar').setAttribute('aria-expanded', 'false');
  $('entPessoasAlternar').setAttribute('aria-label', 'Abrir lista de entregadores');
}
function selecionarHistDev2(id) {
  if (!podeAbrirHistDev2() || (id && !histPeopleDev2.has(id))) return;
  $('entId').value = id;
  $('entBuscaHistoricoDev2').value = id ? histPeopleDev2.get(id) : '';
  $('entBuscaHistoricoDev2').focus();
  fecharHistDev2();
}
function renderHistDev2() {
  const input = $('entBuscaHistoricoDev2'),
    lista = $('entPessoasDev2'),
    id = $('entId').value;
  const opcoes = portalOpcoesHistoricoEntregas(histPeopleDev2, input.value, id);
  input.removeAttribute('aria-activedescendant');
  lista.replaceChildren();
  function opcao(chave, nome, chapa) {
    const item = document.createElement('div');
    item.id = 'entPessoaOpcao' + lista.children.length;
    item.className = 'ent-seletor-opcao';
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', String(chave === id && (chave || !input.value.trim())));
    const dados = document.createElement('span'),
      titulo = document.createElement('strong');
    titulo.textContent = nome;
    dados.append(titulo);
    if (chapa) {
      const sub = document.createElement('small');
      sub.textContent = chapa;
      dados.append(sub);
    }
    item.append(dados);
    item.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType === 'mouse') ev.preventDefault();
    });
    item.addEventListener('click', () => selecionarHistDev2(chave));
    lista.append(item);
  }
  opcao('', 'Todos os entregadores', 'Limpar seleção individual');
  for (const [chave, label] of opcoes) {
    const pos = label.lastIndexOf(' · ');
    opcao(
      chave,
      pos < 0 ? label : label.slice(0, pos),
      pos < 0 ? '' : 'Chapa ' + label.slice(pos + 3)
    );
  }
  $('entPessoasAviso').textContent = opcoes.length
    ? opcoes.length + ' entregador(es) disponível(is)'
    : histPeopleDev2.size
      ? 'Nenhum entregador encontrado.'
      : 'Nenhum entregador carregado. Consulte o histórico.';
}
function abrirHistDev2() {
  if (!podeAbrirHistDev2()) return false;
  renderHistDev2();
  $('entPessoasMenu').hidden = false;
  $('entBuscaHistoricoDev2').setAttribute('aria-expanded', 'true');
  $('entPessoasAlternar').setAttribute('aria-expanded', 'true');
  $('entPessoasAlternar').setAttribute('aria-label', 'Fechar lista de entregadores');
  return true;
}
$('entBuscaHistoricoDev2').addEventListener('focus', abrirHistDev2);
$('entBuscaHistoricoDev2').addEventListener('click', () => {
  if ($('entPessoasMenu').hidden) abrirHistDev2();
});
$('entBuscaHistoricoDev2').addEventListener('input', () => {
  $('entId').value = '';
  abrirHistDev2();
});
$('entPessoasAlternar').addEventListener('click', () => {
  if (!$('entPessoasMenu').hidden) {
    fecharHistDev2();
    return;
  }
  $('entBuscaHistoricoDev2').focus();
  abrirHistDev2();
});
$('entBuscaHistoricoDev2').addEventListener('keydown', (ev) => {
  const input = ev.currentTarget;
  if (ev.key === 'Escape' && !$('entPessoasMenu').hidden) {
    ev.preventDefault();
    ev.stopPropagation();
    fecharHistDev2();
    return;
  }
  if (ev.key === 'Tab') {
    fecharHistDev2();
    return;
  }
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    if ($('entPessoasMenu').hidden && !abrirHistDev2()) return;
    const itens = [...$('entPessoasDev2').children];
    if (!itens.length) return;
    ev.preventDefault();
    const atual = itens.findIndex((i) => i.id === input.getAttribute('aria-activedescendant'));
    const proximo =
      atual < 0
        ? ev.key === 'ArrowDown'
          ? 0
          : itens.length - 1
        : Math.max(0, Math.min(itens.length - 1, atual + (ev.key === 'ArrowDown' ? 1 : -1)));
    for (const i of itens) i.classList.toggle('ent-opcao-foco', i === itens[proximo]);
    input.setAttribute('aria-activedescendant', itens[proximo].id);
    itens[proximo].scrollIntoView({ block: 'nearest' });
  } else if (
    ev.key === 'Enter' &&
    !$('entPessoasMenu').hidden &&
    input.hasAttribute('aria-activedescendant')
  ) {
    ev.preventDefault();
    $(input.getAttribute('aria-activedescendant'))?.click();
  }
});
document.addEventListener('pointerdown', (ev) => {
  if (!$('entPessoasMenu').hidden && !$('entSeletorPessoa').contains(ev.target)) fecharHistDev2();
});
$('entSeletorPessoa').addEventListener('focusout', (ev) => {
  if (ev.relatedTarget && !$('entSeletorPessoa').contains(ev.relatedTarget)) fecharHistDev2();
});
function resolveHistDev2() {
  const q = $('entBuscaHistoricoDev2').value.trim();
  if (!q) {
    $('entId').value = '';
    return;
  }
  const selecionado = $('entId').value;
  if (selecionado && histPeopleDev2.get(selecionado) === q) return;
  const exact = [...histPeopleDev2].filter(
    ([id, v]) =>
      portalNormalizarBusca(v) === portalNormalizarBusca(q) ||
      id === q ||
      portalNormalizarBusca(v.split(' · ').at(-1)) === portalNormalizarBusca(q)
  );
  if (exact.length !== 1) throw Error('Selecione um entregador disponível pelo nome e chapa.');
  $('entId').value = exact[0][0];
}
function limpaRelDev2() {
  if ($('rh-email').open) $('rh-email').close();
  fechaJanelasDev6();
  for (const id of ['relatorio', 'rh-email']) $(id).hidden = true;
  for (const id of ['relatorio-resumo', 'relatorio-itens', 'relatorio-kpis'])
    $(id).replaceChildren();
  for (const id of ['rh-assunto', 'rh-corpo']) $(id).value = '';
  for (const id of ['rh-status', 'pdf-retorno']) $(id).textContent = '';
  rhPreviewDev2 = null;
}
function optsDev2(id, items) {
  const el = $(id),
    v = el.value;
  const values = items.map(([k, n]) => new Option(n, k));
  el.replaceChildren(...values);
  if (values.some((x) => x.value === v)) el.value = v;
}
function syncRelDev2() {
  const ok =
    !!token && temAcao('emitir_relatorios') && temAcao('consultar_entregas') && entAcesso === true;
  for (const id of ['pdfSetorDev2', 'rh']) $(id).hidden = !ok;
  for (const id of ['pdf-gerar', 'pdf-carregar-pessoas-dev2', 'rh-excel', 'abrir-rh'])
    $(id).disabled = busy || !ok;
  const comp = !!token && temAcao('fechar_competencias') && temAcao('consultar_entregas') && entAcesso === true;
  $('compConsultaDev2').hidden = !(!!token && entAcesso === true && (!ok || !comp));
  $('compVerDev2').disabled = busy;
  $('rh-fechamento').hidden = !comp;
  $('rh-fechar-competencia').hidden = !comp;
  $('rh-fechar-competencia').disabled = busy || !comp;
  if (!ok) return;
  const lojas = [['', 'Todas autorizadas'], ...entLojas.map((l) => [l, l])];
  optsDev2('pdf-loja', lojas);
  optsDev2('rh-loja', lojas);
  if (!$('pdf-inicio').value) $('pdf-inicio').value = $('entInicio').value;
  if (!$('pdf-fim').value) $('pdf-fim').value = $('entFim').value;
  if (!$('rh-mes').value) $('rh-mes').value = hoje59().slice(0, 7);
  if (!$('pdf-entregador').options.length)
    optsDev2('pdf-entregador', [['', 'Todos'], ...[...histPeopleDev2]]);
}
function filtroPdfDev2() {
  return portalFiltroPdfEntregas($);
}
function filtroRhDev2() {
  return portalFiltroRhEntregas($);
}
function validaRelFiltroDev2(f) {
  return portalValidarFiltroRelatorioEntregas(f);
}
async function dadosRelDev2(f) {
  const p = validaRelFiltroDev2(f);
  const { data: d } = await post('/rest/v1/rpc/bigmais_exp_exportar_rh56', p, true);
  return portalMontarRelatorioEntregas(d, p, podeLoja, devRelatorios);
}

function renderPdfDev2(f, rows, sum) {
  portalRenderizarRelatorioEntregas(
    f,
    rows,
    sum,
    $,
    document,
    devRelatorios,
    histPeopleDev2,
    entMoney
  );
}
async function geraPdfDev2(f) {
  if (busy || !token || !temAcao('emitir_relatorios') || !temAcao('consultar_entregas')) return;
  const active = token,
    popup = abreJanelaDev6('Relatório de Uso do Setor');
  if (!popup) {
    $('pdf-retorno').textContent = 'Permita pop-ups para visualizar o relatório.';
    return;
  }
  $('relatorio').hidden = true;
  setBusy(true);
  $('pdf-retorno').textContent = 'Gerando relatório...';
  try {
    const { rows, sum } = await dadosRelDev2(f);
    if (token !== active || $('painelEntregas').hidden) {
      popup.close();
      return;
    }
    renderPdfDev2(f, rows, sum);
    preencheJanelaDev6(popup, $('relatorio'), 'Relatório de Uso do Setor');
    $('pdf-retorno').textContent = 'Relatório de conferência gerado.';
  } catch (e) {
    popup.close();
    if (active === token) {
      $('pdf-retorno').textContent = e.message;
      entMsg(e.message, true);
    }
  } finally {
    setBusy(false);
  }
}
$('pdf-gerar').onclick = () => geraPdfDev2(filtroPdfDev2());
$('fechar-relatorio').onclick = () => {
  $('relatorio').hidden = true;
};
$('imprimir').onclick = () => {
  if (token && !$('relatorio').hidden) window.print();
};
$('pdf-carregar-pessoas-dev2').onclick = async () => {
  if (busy || !token || !temAcao('emitir_relatorios')) return;
  const active = token;
  setBusy(true);
  try {
    const { rows } = await dadosRelDev2({ ...filtroPdfDev2(), p_entregador_id: null });
    if (token !== active) return;
    const people = new Map(rows.map((r) => [r.entregadorId, `${r.nome} · ${r.chapa}`]));
    optsDev2('pdf-entregador', [
      ['', 'Todos'],
      ...[...people].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')),
    ]);
    $('pdf-retorno').textContent = `${people.size} entregador(es) no período.`;
  } catch (e) {
    if (active === token) $('pdf-retorno').textContent = e.message;
  } finally {
    setBusy(false);
  }
};
for (const id of ['pdf-inicio', 'pdf-fim', 'pdf-loja'])
  $(id).addEventListener('change', () => {
    optsDev2('pdf-entregador', [['', 'Todos']]);
    $('relatorio').hidden = true;
  });
async function rhDev2(download) {
  if (busy || !token || !temAcao('emitir_relatorios') || !temAcao('consultar_entregas')) return;
  const active = token;
  setBusy(true);
  $('rh-status').textContent = 'Preparando relatório do RH...';
  try {
    const f = filtroRhDev2();
    const { d } = await dadosRelDev2(f);
    if (active !== token || $('painelEntregas').hidden) return;
    const {data:estado} = await post('/rest/v1/rpc/bigmais_exp_competencia_relatorio_v2',{p_mes:f.p_inicio,p_loja:f.p_loja},true);
    if (active !== token || $('painelEntregas').hidden) return;
    const situacao = portalSituacaoRelatorioMensal(estado,f.p_inicio,f.p_loja);
    const res = portalIdentificarRelatorioMensal(rh57Montar(d, f, true),situacao);
    $('rh-fechamento-status').textContent = situacao;
    rhPreviewDev2 = res;
    $('rh-copia-status-dev811').textContent = '';
    if (download) {
      const bytes = devRH.excel(res),
        url = URL.createObjectURL(
          new Blob([bytes], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          })
        ),
        a = document.createElement('a');
      a.href = url;
      a.download = 'Bigmais-RH-CONFERENCIA-' + estado.situacao.toUpperCase().replaceAll(' ','-') + '-' + f.p_inicio.slice(0, 7) + '.xlsx';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } else {
      $('rh-assunto').value = res.assunto;
      $('rh-corpo').value = res.corpo;
      $('rh-email').hidden = false;
      if (!$('rh-email').open) $('rh-email').showModal();
    }
    $('rh-status').textContent = download
      ? 'Excel gerado. Nenhum pagamento ou e-mail foi enviado.'
      : 'Prévia de mensagem gerada. Confira antes de enviar.';
  } catch (e) {
    if (token === active) $('rh-status').textContent = e.message;
  } finally {
    setBusy(false);
  }
}
$('rh-excel').onclick = () => rhDev2(true);
$('abrir-rh').onclick = () => rhDev2(false);
$('rh-fechar').onclick = () => {
  if ($('rh-email').open) $('rh-email').close();
  $('rh-email').hidden = true;
};
async function copiarRhDev811(id, rotulo) {
  const el = $(id),
    out = $('rh-copia-status-dev811');
  try {
    await navigator.clipboard.writeText(el.value);
    out.textContent = rotulo + ' copiado.';
  } catch {
    el.focus();
    el.select();
    out.textContent = 'Texto selecionado. Copie pelo menu do navegador ou Ctrl+C.';
  }
}
$('rh-copiar').onclick = () => copiarRhDev811('rh-corpo', 'Mensagem');
$('rh-copiar-assunto-dev811').onclick = () => copiarRhDev811('rh-assunto', 'Assunto');
for (const id of ['rh-mes', 'rh-loja'])
  $(id).addEventListener('change', () => {
    $('rh-email').hidden = true;
    rhPreviewDev2 = null;
  });
$('rh-fechar-competencia').onclick = () => {
  $('entCompetencia').click();
  if ($('entCompDialog').open) {
    if (entMonthValid($('rh-mes').value)) $('entCompMes').value=$('rh-mes').value;
    const loja=$('rh-loja').value;
    if ([...$('entCompLoja').options].some(o=>o.value===loja)) $('entCompLoja').value=loja;
  }
};
$('compVerDev2').onclick = () => {
  $('entCompetencia').click();
};
$('acAbrirLojasDev2').onclick = () => {
  if (!busy && cadCanRead('lojas')) {
    $('tabCadastros').click();
  }
};
// DEV 3: shared administrative page, no cross-module shortcuts.
$('funcAntDev3').addEventListener('click', () => {
  if (!busy && funcPageDev3) {
    funcPageDev3--;
    func48Render();
  }
});
$('funcProxDev3').addEventListener('click', () => {
  if (!busy && !$('funcProxDev3').disabled) {
    funcPageDev3++;
    func48Render();
  }
});
function btnDev3(label, fn) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'acao-auxiliar-dev';
  b.textContent = label;
  b.addEventListener('click', fn);
  return b;
}
function tagDev3(v) {
  const s = document.createElement('span');
  s.className = 'situacao-dev';
  s.dataset.situacao = v;
  s.textContent = v;
  return s;
}
function tableDev3(cols) {
  const t = document.createElement('table'),
    r = t.createTHead().insertRow();
  for (const label of cols) {
    const th = document.createElement('th');
    th.textContent = label;
    r.append(th);
  }
  t.createTBody();
  return t;
}
function mountTableDev3(root, t) {
  const wrap = document.createElement('div');
  wrap.className = 'table-scroll';
  wrap.append(t);
  root.replaceChildren(wrap);
}
function funcActionsDev3(a) {
  const f = document.createDocumentFragment();
  portalAcoesFuncionario(a, acCan54, acFuncionario54, podeSituacaoFunc, (acao) => {
    if (acao === 'editar') f.append(btnDev3('Editar cadastro', () => func48Edit(a)));
    if (acao === 'habilitar')
      f.append(btnDev3('Habilitar acesso operacional', () => openConta46(null, a)));
    if (acao === 'codigo' && !a.sem_acesso) f.append(btnDev3('Novo código', () => reemitir51(a)));
    if (acao === 'situacao') f.append(btnDev3('Alterar situação', () => editarLegadoDev3(a)));
  });
  return f;
}
function renderFuncTableDev3(root, rows) {
  const t = tableDev3([
    'Chapa',
    'Nome completo',
    'Cargo profissional',
    'Lojas funcionais',
    'Tarifa motorista',
    'Tarifa ajudante',
    'Situação do cadastro',
    'Ações',
  ]);
  for (const a of rows) {
    const tr = t.tBodies[0].insertRow();
    const ls = (a.lojas || []).map((id) => acData?.lojas.find((x) => x.id === id)?.rotulo || id);
    for (const v of [
      a.chapa || '—',
      a.nome,
      a.cargo || '—',
      ls.join(' · ') || '—',
      a.motorista ? entMoney.format(Number(a.motorista)) : '—',
      a.ajudante ? entMoney.format(Number(a.ajudante)) : '—',
    ])
      tr.insertCell().textContent = v;
    tr.insertCell().append(tagDev3(a.situacao || '—'));
    const td = tr.insertCell();
    td.append(funcActionsDev3(a));
    if (!td.hasChildNodes()) td.textContent = '—';
  }
  if (!rows.length) {
    const td = t.tBodies[0].insertRow().insertCell();
    td.colSpan = 8;
    td.textContent = 'Nenhum funcionário encontrado.';
  }
  mountTableDev3(root, t);
}
function acComplementarDev3(rows) {
  for (const [i, r] of rows.entries()) {
    const a = func48Rows.find((x) => x.auth_id === r.auth_id),
      tr = $('acLinhas').rows[i];
    if (!a || !tr) continue;
    const sub = document.createElement('small');
    sub.className = 'func-detalhe-dev3';
    sub.textContent = [
      a.nome !== r.nome ? a.nome : null,
      a.chapa,
      a.cargo,
      a.ativacao_pendente ? 'Primeiro acesso pendente' : null,
    ]
      .filter(Boolean)
      .join(' · ');
    tr.cells[1].append(sub);
    const td = tr.cells[tr.cells.length - 1],
      actions = funcActionsDev3(a);
    if (actions.hasChildNodes() && td.textContent === '—') td.textContent = '';
    if ([...actions.childNodes].some((b) => b.textContent === 'Editar cadastro'))
      for (const b of td.querySelectorAll('button'))
        if (['Editar acesso', 'Lojas adicionais'].includes(b.textContent.trim())) b.remove();
    td.append(actions);
  }
}
async function acLoad() {
  if (busy || !acAdmin()) return false;
  limparFila819();
  limparUsuariosImportadosDev89();
  const ok = await acLoadBaseDev3();
  if (ok && acRoot54() && !$('painelAcessos').hidden) {
    await func48Open();
    await carregarUsuariosImportadosDev89();
  }
  if (ok && acCan54('redefinir_senhas') && !$('painelAcessos').hidden) await carregarFila819();
  return ok;
}
async function adminRefreshDev3() {
  if (busy || $('painelAcessos').hidden) return;
  const t = token;
  const ok = await atualizarAdmin6(t);
  if (ok && t === token) registrarAtualizacao6('ac');
}
async function adminDev3() {
  if (busy || !(acAdmin() || cadAdmin() || funcLocalPermitido())) return;
  setModule('ac');
  msg();
  await adminRefreshDev3();
}
async function editarLegadoDev3(a) {
  if (busy || !cadCanEdit('entregadores')) return;
  const t = token;
  let row;
  setBusy(true);
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_listar_cadastros',
      { p_tipo: 'entregadores' },
      true
    );
    if (t !== token) return;
    row = cadValidate(data, 'entregadores').find((x) => x.id === a.entregador_id);
  } catch (e) {
    if (t === token) acMessage(e.message, true);
  } finally {
    setBusy(false);
  }
  if (!row || t !== token) return;
  if (!['Motorista', 'Ajudante'].includes(row.funcao) || !(Number(row.tarifa) > 0)) {
    acMessage(
      'Este cadastro utiliza as tarifas funcionais. A alteração de situação pelo editor legado não se aplica.',
      true
    );
    return;
  }
  cadOpen(row, 'entregadores');
  if (cadCtx) {
    cadCtx.somenteSituacao = true;
    $('cadTitulo').textContent = 'Alterar situação do cadastro';
    for (const [k] of cadFields.entregadores)
      if (k !== 'status') {
        const field = $('cadF_' + k);
        field.disabled = true;
        field.parentElement.hidden = true;
      }
    const summary = document.createElement('p');
    summary.className = 'confirmRegistro';
    summary.textContent = a.nome + ' · Chapa ' + (a.chapa || '—');
    $('cadCampos').prepend(summary);
    $('cadNota').textContent =
      'Esta ação altera somente a situação do cadastro de entregas. Inativar revoga o acesso individual sem acesso operacional; reativar não o restabelece. O histórico e o cargo profissional permanecem intactos.';
    $('cadF_status').disabled = !temAcao('inativar_entregadores');
  }
}
// Restore stores list after legacy action; keep its existing permissions and server validations.
// The selected store is prefilled, and only delivery roles can be created from the delivery screen.
function funcaoEntrega604() {
  if (!conta46Ctx?.origemEntrega) return;
  const v = $('conta604Funcao').value,
    m = v === 'Motorista' || v === 'Motorista e ajudante',
    a = v === 'Ajudante' || v === 'Motorista e ajudante';
  gestaoCargos.preencher('conta48Cargo', m || a ? v : '');
  $('conta50M').checked = m;
  $('conta50A').checked = a;
  $('conta604Participacao').hidden = !m && !a;
  for (const [ativo, campo, rotulo] of [
    [m, 'conta48Motorista', 'conta604MotoristaLabel'],
    [a, 'conta48Ajudante', 'conta604AjudanteLabel'],
  ]) {
    $(campo).hidden = !ativo;
    $(rotulo).hidden = !ativo;
    $(campo).required = ativo;
  }
  contaTipo51();
}
function configContaDev3(fromEnt) {
  const sel = $('conta50Tipo'),
    cargo = $('conta48Cargo'),
    funcao = $('conta604Funcao');
  sel.options[2].disabled = fromEnt;
  sel.options[2].hidden = fromEnt;
  cargo.readOnly = fromEnt;
  cargo.hidden = fromEnt;
  $('conta48CargoLabel').hidden = fromEnt;
  $('conta48CargoDescricao').hidden = fromEnt;
  if (fromEnt) cargo.required = false;
  funcao.hidden = !fromEnt;
  funcao.disabled = !fromEnt;
  funcao.required = fromEnt;
  $('conta604FuncaoLabel').hidden = !fromEnt;
  $('conta604TarifasTitulo').textContent = fromEnt
    ? 'Tarifas por entrega'
    : 'Participação em entregas';
  for (const id of ['conta604MotoristaCheck', 'conta604AjudanteCheck']) $(id).hidden = fromEnt;
  if (!fromEnt) {
    $('conta604Participacao').hidden = false;
    funcao.value = '';
    for (const id of ['conta48Motorista', 'conta48Ajudante']) {
      $(id).hidden = false;
      $(id).required = false;
    }
    for (const id of ['conta604MotoristaLabel', 'conta604AjudanteLabel']) $(id).hidden = true;
    return;
  }
  $('conta46Title').textContent = 'Novo entregador';
  sel.value = 'nenhum';
  funcao.value = '';
  const id = acData?.lojas.find(
    (l) => l.rotulo === ($('entEdLoja').value || $('entLoja').value)
  )?.id;
  if (id) escopo51Montar('conta', [id]);
  funcaoEntrega604();
}
$('conta604Funcao').addEventListener('change', funcaoEntrega604);
$('entNovoFuncionarioDev3').addEventListener('click', async () => {
  if (busy || !podeCadastrarEntDev7() || $('painelEntregas').hidden || entEditor?.original) return;
  const t = token,
    ctx = entEditor;
  if (!(await acLoadBaseDev3()) || t !== token || ctx !== entEditor) return;
  openConta46(null, null, true);
});
async function refreshEntregaDev3(res) {
  const ctx = entEditor,
    t = token;
  if (ctx) {
    setBusy(true);
    try {
      await entLoadCatalog(ctx, res.id || '');
      if (t === token && ctx === entEditor)
        entEdMsg('Funcionário cadastrado. Selecione a atuação para lançar.');
    } catch (e) {
      if (t === token)
        entEdMsg('Cadastro realizado. Atualize a lista de entregadores: ' + e.message, true);
    } finally {
      setBusy(false);
    }
  }
  if (res.codigo && t === token) mostrarCodigo51(res.login, res.codigo);
}

// Read-only details and previews, revalidated against the active Supabase session.
function appendComDev4(td, r) {
  if (!podeLoja('consultar', r.loja)) return;
  for (const [label, mode] of [
    ['Detalhes', 'detalhes'],
    ['Prévia WhatsApp', r.motorista_em_rota === true ? 'rota' : 'whatsapp'],
    ...(r.tipo === 'EST' ? [['E-mail Fin.', 'email']] : []),
  ]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.className = 'sec comDev4';
    b.disabled = busy;
    b.onclick = () => openComDev4(r, mode);
    td.append(b);
  }
}
function clearComDev4() {
  limparWhatsDev8('com');
  const d = $('comDev4');
  if (d.open) d.close();
  $('comDev4Dados').replaceChildren();
  $('comDev4Texto').value = '';
  $('comDev4Assunto').value = '';
  $('comDev4Msg').textContent = '';
  $('comDev4Copiar').hidden = true;
}
// O link individual é emitido pelo servidor; o envio continua manual.
async function portalGerarLinkConsultaCliente(protocolo, curto = false) {
  const { data: codigo } = await post(
    '/rest/v1/rpc/bigmais_exp_emitir_consulta_cliente',
    { p_protocolo: protocolo },
    true
  );
  if (typeof codigo !== 'string' || !/^[0-9a-f]{32}$/.test(codigo))
    throw Error('Link de acompanhamento indisponível.');
  const link = new URL('acompanhar/', location.href);
  if (curto) {
    const bytes = codigo.match(/../g).map((par) => parseInt(par, 16));
    const compacto = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const atalho = new URL('a/', location.href);
    atalho.hash = compacto;
    return atalho.href;
  }
  link.hash = codigo;
  return link.href;
}
async function portalAcaoConsultaCliente(root, r, active, d, curto = false) {
  const wrap = document.createElement('p');
  root.append(wrap);
  try {
    const link = await portalGerarLinkConsultaCliente(r.protocolo, curto);
    if (token !== active || !d.open || !wrap.isConnected) return null;
    const ver = document.createElement('a');
    ver.href = link;
    ver.target = '_blank';
    ver.rel = 'noopener noreferrer';
    ver.textContent = 'Consulta completa do cliente';
    const copiar = document.createElement('button');
    copiar.type = 'button';
    copiar.className = 'sec';
    copiar.textContent = 'Copiar link';
    const aviso = document.createElement('span');
    aviso.setAttribute('role', 'status');
    copiar.onclick = async () => {
      if (token !== active || !d.open || !wrap.isConnected) return;
      try {
        await navigator.clipboard.writeText(link);
        if (wrap.isConnected) aviso.textContent = 'Link copiado.';
      } catch {
        if (!wrap.isConnected) return;
        const campo = document.createElement('input');
        campo.readOnly = true;
        campo.value = link;
        campo.setAttribute('aria-label', 'Link de acompanhamento para cópia manual');
        aviso.replaceChildren(campo, document.createTextNode('Selecione e copie o endereço.'));
        campo.select();
      }
    };
    wrap.append(ver, document.createTextNode(' '), copiar, document.createTextNode(' '), aviso);
    return link;
  } catch {
    if (token === active && d.open && wrap.isConnected)
      wrap.textContent = 'Link completo indisponível. Reabra a solicitação para tentar novamente.';
    return null;
  }
}
async function openComDev4(r, mode) {
  if (busy || !token || !podeLoja('consultar', r.loja)) return;
  const active = token;
  clearComDev4();
  const d = $('comDev4');
  $('comDev4Titulo').textContent =
    mode === 'detalhes'
      ? 'Detalhes da solicitação'
      : mode === 'email'
        ? 'Rascunho para o Financeiro'
        : mode === 'rota' ? 'Prévia WhatsApp — Motorista a caminho' : 'Prévia WhatsApp';
  $('comDev4Campos').hidden = true;
  $('comDev4Msg').textContent = 'Consultando...';
  d.showModal();
  setBusy(true);
  try {
    const { data: o } = await post(
      '/rest/v1/rpc/bigmais_exp_documento52',
      { p_protocolo: r.protocolo },
      true
    );
    if (token !== active || !d.open) return;
    portalValidarDocumentoComunicacao(r, o);
    if (mode === 'detalhes') {
      const root = $('comDev4Dados'),
        dl = document.createElement('dl');
      for (const [k, v] of portalCamposDetalhesSolicitacao(r, o)) {
        if (v == null || v === '') continue;
        doc53Text('dt', k, dl);
        doc53Text('dd', v, dl);
      }
      organizarDetalhesDev7(root, dl, o);
      await portalAcaoConsultaCliente(root, r, active, d);
    } else {
      let emRota = false;
      if (mode === 'rota') {
        const { data: rotas } = await post('/rest/v1/rpc/bigmais_exp_motorista_rota_lista_v1', { p_protocolos: [r.protocolo] }, true);
        if (token !== active || !d.open) return;
        if (rotas?.[r.protocolo] !== true) throw Error('O motorista não está mais em rota. Atualize a lista.');
        emRota = true;
      }
      const incluirLink = mode === 'whatsapp' && !['Cancelada', 'Concluída'].includes(o.status);
      const m = devComMontar({ ...o, motorista_em_rota: emRota, bloqueadaPorEstorno: r.dev_vinculada === true }, mode);
      if (!m) throw Error('Dados insuficientes para gerar a prévia. Confira os detalhes.');
      let link = null;
      if (mode === 'whatsapp' || mode === 'rota') {
        link = await portalAcaoConsultaCliente($('comDev4Dados'), r, active, d, incluirLink);
        if (token !== active || !d.open) return;
      }
      if (incluirLink && link) {
        m.texto = devComMontar({ ...o, bloqueadaPorEstorno: r.dev_vinculada === true }, mode, link).texto;
      }
      $('comDev4Campos').hidden = false;
      $('comDev4Campos').querySelector('.notice').textContent = portalComunicacaoEmEnsaio()
        ? 'Ambiente de teste — confira os dados. Use somente solicitações de teste ou autorizadas. Não solicite pagamentos.'
        : 'Confira os dados e o destinatário antes do envio manual. Nenhuma mensagem ou pagamento é executado automaticamente.';
      $('comDev4AssuntoWrap').hidden = !m.assunto;
      $('comDev4Assunto').value = m.assunto || '';
      $('comDev4Texto').value =
        (o.tipo === 'EST' && o.status === 'Concluída' && mode === 'email'
          ? 'REGISTRO CONCLUÍDO — NÃO SOLICITAR NOVO PAGAMENTO.\n\n'
          : '') + m.texto;
      $('comDev4Copiar').hidden = false;
      $('comDev4Copiar').textContent =
        mode === 'email' ? 'Copiar assunto e e-mail' : 'Copiar mensagem';
      if (mode === 'whatsapp' || mode === 'rota') {
        prepararWhatsDev8('com', o, active);
      }
    }
    if (!['whatsapp', 'rota'].includes(mode) || whatsNumeroDev8(o.cliente?.telefone))
      $('comDev4Msg').textContent = '';
  } catch (e) {
    if (token === active && d.open) $('comDev4Msg').textContent = e.message;
  } finally {
    setBusy(false);
  }
}
const PORTAL_COMUNICACAO_PRODUCAO = document.querySelector('meta[name="portal-comunicacao"]')?.content === 'producao';
const PORTAL_ENSAIO = !PORTAL_COMUNICACAO_PRODUCAO;
$('comDev4Fechar').onclick = clearComDev4;
$('comDev4').addEventListener('cancel', (e) => {
  e.preventDefault();
  clearComDev4();
});
$('comDev4Copiar').onclick = async () => {
  if (!token || busy || !$('comDev4').open) return;
  const a = $('comDev4Assunto').value;
  try {
    await navigator.clipboard.writeText(
      (a ? 'Assunto: ' + a + '\n\n' : '') + $('comDev4Texto').value
    );
    $('comDev4Msg').textContent = portalComunicacaoEmEnsaio()
      ? 'Prévia copiada. Não enviar: ambiente de teste.'
      : 'Prévia copiada. Confira o destinatário antes de enviar.';
  } catch {
    $('comDev4Texto').select();
    $('comDev4Msg').textContent = 'Use Ctrl+C para copiar.';
  }
};
if (new URLSearchParams(location.search).get('primeiro') === '1') {
  $('modo-acesso').value = 'primeiro-acesso';
  $('modo-acesso').dispatchEvent(new Event('change'));
}

// DEV5: explicit entry point for the same approved linked-refund flow.
const estMenuDev5 = $('estMenuDev5');
function syncEstMenuDev5() {
  const estMenuDev5 = $('estMenuDev5');
  if (!estMenuDev5) return;
  estMenuDev5.hidden = !(
    token &&
    temAcao('criar_estorno') &&
    !$('portal').hidden &&
    !$('painelSolicitacoes').hidden &&
    $('acesso').hidden
  );
  estMenuDev5.querySelector('button').disabled = busy;
}
const estMenuObserverDev5 = new MutationObserver(syncEstMenuDev5);
for (const id of ['portal', 'painelSolicitacoes', 'acesso'])
  estMenuObserverDev5.observe($(id), { attributes: true, attributeFilter: ['hidden'] });
$('estAtalhoDev5').addEventListener('click', abrirSeletorEstDev6);
syncEstMenuDev5();
// Compact administration actions; retain the existing handlers and permission checks.
function decorarAcaoAdminDev817(b) {
  const rotulo = b.textContent.trim(),
    senha = /senha|código/i.test(rotulo);
  const tipo = senha
    ? 'senha'
    : /lojas/i.test(rotulo)
      ? 'loja'
      : /perfil/i.test(rotulo)
        ? 'perfil'
        : /situação/i.test(rotulo)
          ? 'situacao'
          : /editar/i.test(rotulo)
            ? 'editar'
            : 'outro';
  const formas = {
    senha: [
      'M15.5 3a5.5 5.5 0 0 0-5 7.8L3 18.3V21h3v-3h3v-3l3.2-3.2A5.5 5.5 0 1 0 15.5 3Z',
      'M17 7h.01',
    ],
    loja: [
      'M3 9l2-5h14l2 5',
      'M3 9v2a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9',
      'M5 14v6h14v-6',
      'M10 20v-5h4v5',
    ],
    perfil: [
      'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
      'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
      'M22 21v-2a4 4 0 0 0-3-3.87',
      'M16 3.13a4 4 0 0 1 0 7.75',
    ],
    situacao: ['M8 5h8a7 7 0 0 1 0 14H8A7 7 0 0 1 8 5Z', 'M8 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6'],
    editar: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L9 17l-4 1 1-4Z'],
    outro: ['M5 12h14', 'M12 5v14'],
  };
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
    class: 'icone-admin-dev817',
  }))
    svg.setAttribute(k, v);
  for (const desenho of formas[tipo]) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', desenho);
    svg.append(p);
  }
  b.dataset.adminAcao = tipo;
  b.prepend(svg);
}
function adminMenusDev5() {
  for (const id of ['acLinhas', 'func48Lista', 'func48AvulsosListaDev3'])
    for (const tr of $(id).querySelectorAll('tr')) {
      const td = tr.lastElementChild;
      if (!td || td.querySelector('.menu-admin-dev5')) continue;
      const bs = [...td.querySelectorAll(':scope > button')];
      if (bs.length < 2) continue;
      const primary =
        bs.find((b) => b.textContent.trim() === 'Editar cadastro') ||
        bs.find((b) => b.textContent.trim() === 'Editar acesso') ||
        bs[0];
      const d = document.createElement('details'),
        sum = document.createElement('summary'),
        menu = document.createElement('div');
      d.className = 'menu-admin-dev5';
      sum.textContent = '⋮';
      sum.setAttribute('aria-label', 'Mais ações do funcionário');
      sum.title = 'Mais ações';
      menu.className = 'acoes-admin-dev5';
      const ordem = [
        'Lojas adicionais',
        'Editar acesso',
        'Editar dados',
        'Redefinir senha',
        'Situação',
      ];
      const pos = (b) => {
        const i = ordem.indexOf(b.textContent.trim());
        return i < 0 ? ordem.length : i;
      };
      for (const b of bs.filter((b) => b !== primary).sort((a, b) => pos(a) - pos(b))) {
        decorarAcaoAdminDev817(b);
        menu.append(b);
      }
      portalOrganizarMenuAcoes(menu);
      d.append(sum, menu);
      td.append(d);
      d.addEventListener('toggle', () => {
        if (!d.open) return;
        for (const other of document.querySelectorAll('.menu-admin-dev5[open]'))
          if (other !== d) other.open = false;
        portalPosicionarMenuAcoes(sum, menu);
      });
      menu.addEventListener('click', (e) => {
        if (e.target.closest('button')) d.open = false;
      });
    }
}
for (const id of ['acLinhas', 'func48Lista', 'func48AvulsosListaDev3'])
  new MutationObserver(adminMenusDev5).observe($(id), { childList: true, subtree: true });
document.addEventListener('click', (e) => {
  if (!e.target.closest('.menu-admin-dev5'))
    for (const d of document.querySelectorAll('.menu-admin-dev5[open]')) d.open = false;
  if (!e.target.closest('#estMenuDev5')) estMenuDev5.open = false;
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    for (const d of document.querySelectorAll('.menu-admin-dev5[open]')) d.open = false;
    estMenuDev5.open = false;
  }
});

// DEV6: preserve canonical payloads while presenting the original masks.
function tarifaDev6(v) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  if (/^R\$/.test(s) || s.includes(',')) {
    const c = portalMoedaCanonica(s);
    return c ? c.replace('R$ ', '').replace(',', '.') : s;
  }
  return s;
}
function mascaraTipoDev6(x) {
  const id = x.id;
  return ['novoCpf', 'ed_novoCpf'].includes(id)
    ? 'doc'
    : ['conta50Cpf', 'func50Cpf', 'cadF_cpf'].includes(id)
      ? 'cpf'
      : id === 'cadF_cnpj'
        ? 'cnpj'
        : /^(?:ed_)?novoTelefone$|^(?:conta50|func50)Tel$|^cadF_telefone$/.test(id)
          ? 'tel'
          : /^(?:ed_)?end_cep$/.test(id)
            ? 'cep'
            : /^estValor|^(?:conta48|func48)(?:Motorista|Ajudante)$|^cadF_tarifa$/.test(id)
              ? 'moeda'
              : x.dataset.digitos === 'true'
                ? 'digitos'
                : null;
}
function preparaMascaraDev6(x) {
  const tipo = mascaraTipoDev6(x);
  if (!tipo) return;
  const limites = { doc: 14, cpf: 11, cnpj: 14, tel: 11, cep: 8, moeda: 11 };
  if (limites[tipo]) {
    x.dataset.maxDigitos = String(limites[tipo]);
    x.maxLength = { doc: 18, cpf: 14, cnpj: 18, tel: 15, cep: 9, moeda: 20 }[tipo];
    x.inputMode = tipo === 'moeda' ? 'decimal' : tipo === 'tel' ? 'tel' : 'numeric';
  }
  if (tipo === 'moeda' && /^\d+(?:\.\d{1,2})?$/.test(x.value)) {
    x.value = entMoney.format(Number(x.value));
  } else if (tipo !== 'moeda') aplicaMascaraDev6(x);
}
function aplicaMascaraDev6(x) {
  const tipo = mascaraTipoDev6(x);
  if (!tipo || x.disabled || x.readOnly) return;
  const digits = x.value.replace(/\D/g, '');
  const max = Number(x.dataset.maxDigitos || x.maxLength);
  if (max > 0 && digits.length > max) {
    x.setCustomValidity('Valor acima do limite permitido.');
    return;
  }
  x.setCustomValidity('');
  if (tipo === 'doc') {
    if (digits.length > 11) {
      x.value = digits;
      portalMascaraCNPJ(x);
    } else portalMascaraCPF(x);
  } else if (tipo === 'cpf') portalMascaraCPF(x);
  else if (tipo === 'cnpj') {
    x.value = digits;
    portalMascaraCNPJ(x);
  } else if (tipo === 'tel') portalMascaraTelefone(x);
  else if (tipo === 'cep') portalMascaraCEP(x);
  else if (tipo === 'moeda') x.value = portalMoedaDigitada(x.value);
  else if (tipo === 'digitos') x.value = digits;
}
document.addEventListener('input', (e) => {
  if (e.target instanceof HTMLInputElement) aplicaMascaraDev6(e.target);
  if (['estValorPedido', 'estValorDevolvido', 'estNaoPago', 'estPagamento'].includes(e.target.id))
    previaEstDev6();
});
for (const d of document.querySelectorAll('dialog'))
  new MutationObserver(() => {
    if (d.open) for (const x of d.querySelectorAll('input')) preparaMascaraDev6(x);
  }).observe(d, { attributes: true, attributeFilter: ['open'] });
function previaEstDev6() {
  if ($('estNaoPago').checked) {
    $('estPreviaDev6').textContent = 'Pedido não pago — R$ 0,00.';
    return;
  }
  try {
    const a = portalInterpretarValorEstorno($('estValorPedido').value),
      b = portalInterpretarValorEstorno($('estValorDevolvido').value);
    $('estPreviaDev6').textContent =
      b.cents > a.cents
        ? 'O valor devolvido não pode superar o pedido.'
        : `Valor do pedido: ${entMoney.format(a.cents / 100)} · Valor do estorno: ${entMoney.format(b.cents / 100)}`;
  } catch {
    $('estPreviaDev6').textContent =
      'Informe valores positivos. O valor devolvido não pode superar o pedido.';
  }
}
$('estIntegralDev6').onclick = () => {
  if (busy || $('estNaoPago').checked) return;
  $('estValorDevolvido').value = $('estValorPedido').value;
  previaEstDev6();
};
$('estNaoPago').addEventListener('change', previaEstDev6);
// Eligible-refund picker. The server applies the same permissions and pagination as history.
let estOrigemDev6 = false,
  estPagDev6 = [null],
  estNextDev6 = null,
  estBuscaDev6 = '';
function abrirSeletorEstDev6() {
  if (busy || !token || !temAcao('criar_estorno')) return;
  estOrigemDev6 = false;
  estPagDev6 = [null];
  estNextDev6 = null;
  estBuscaDev6 = '';
  $('escolherEstBuscaDev6').value = '';
  $('escolherEstLinhasDev6').replaceChildren();
  $('escolherEstTotalDev6').textContent = '';
  if (!$('escolherEstDev6').open) $('escolherEstDev6').showModal();
  consultaEstDev6();
}
async function consultaEstDev6() {
  if (busy || !token || !$('escolherEstDev6').open) return;
  const active = token;
  setBusy(true);
  $('escolherEstMsgDev6').textContent = 'Consultando devoluções elegíveis...';
  for (const id of ['escolherEstConsultarDev6', 'escolherEstAntDev6', 'escolherEstProxDev6'])
    $(id).disabled = true;
  $('escolherEstLinhasDev6').replaceChildren();
  try {
    const { data } = await post(
      '/rest/v1/rpc/bigmais_exp_historico_dev6',
      {
        p_loja: null,
        p_tipo: 'DEV',
        p_status: 'Concluída',
        p_limite: 10,
        p_antes: estPagDev6.at(-1),
        p_busca: estBuscaDev6 || null,
        p_elegiveis: true,
      },
      true
    );
    if (active !== token || !$('escolherEstDev6').open) return;
    portalValidarDevolucoesElegiveis(data, canRequestEst);
    estNextDev6 = data.proximo_cursor;
    const frag = document.createDocumentFragment();
    for (const r of data.registros) {
      const tr = document.createElement('tr');
      for (const v of [r.protocolo, r.loja, r.pedido]) tr.insertCell().textContent = v;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'Selecionar';
      b.onclick = () => {
        if (busy) return;
        askEst(r, true);
      };
      tr.insertCell().append(b);
      frag.append(tr);
    }
    $('escolherEstLinhasDev6').replaceChildren(frag);
    $('escolherEstMsgDev6').textContent = data.registros.length
      ? ''
      : 'Nenhuma devolução elegível encontrada.';
    $('escolherEstTotalDev6').textContent =
      `${data.total_filtrado} devolução(ões) elegível(is) · Página ${estPagDev6.length}`;
  } catch (e) {
    if (token === active) $('escolherEstMsgDev6').textContent = e.message;
  } finally {
    setBusy(false);
    $('escolherEstConsultarDev6').disabled = false;
    $('escolherEstAntDev6').disabled = estPagDev6.length < 2;
    $('escolherEstProxDev6').disabled = !estNextDev6;
  }
}
$('escolherEstFecharDev6').onclick = () => {
  if (!busy) $('escolherEstDev6').close();
};
$('escolherEstDev6').addEventListener('cancel', (e) => {
  if (busy) e.preventDefault();
});
$('escolherEstConsultarDev6').onclick = () => {
  estBuscaDev6 = $('escolherEstBuscaDev6').value.trim();
  estPagDev6 = [null];
  estNextDev6 = null;
  consultaEstDev6();
};
$('escolherEstBuscaDev6').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    $('escolherEstConsultarDev6').click();
  }
});
$('escolherEstAntDev6').onclick = () => {
  if (!busy && estPagDev6.length > 1) {
    estPagDev6.pop();
    consultaEstDev6();
  }
};
$('escolherEstProxDev6').onclick = () => {
  if (!busy && estNextDev6) {
    estPagDev6.push(estNextDev6);
    consultaEstDev6();
  }
};
// Separate print window, opened synchronously in the click; no client credentials transferred.
const janelasDev6 = new Set();
function fechaJanelasDev6() {
  for (const w of janelasDev6)
    try {
      w.close();
    } catch {}
  janelasDev6.clear();
}
function abreJanelaDev6(titulo) {
  const w = window.open('', '_blank', 'popup,width=1150,height=850,resizable=yes,scrollbars=yes');
  if (!w) return null;
  w.opener = null;
  janelasDev6.add(w);
  w.document.title = titulo;
  w.document.body.textContent = 'Preparando documento...';
  return w;
}
function preencheJanelaDev6(w, source, titulo) {
  if (w.closed) throw Error('Janela fechada. Gere novamente.');
  const d = w.document;
  d.title = titulo;
  const m = d.createElement('meta');
  m.name = 'viewport';
  m.content = 'width=device-width, initial-scale=1';
  d.head.append(m);
  for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
    const l = d.createElement('link');
    l.rel = 'stylesheet';
    l.href = link.href;
    d.head.append(l);
  }
  const css = d.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('global/css/impressao.css?v=v7.0.0', document.baseURI).href;
  d.head.append(css);
  d.body.className = 'janela-impressao-dev6';
  const bar = d.createElement('div');
  bar.className = 'barra-impressao-dev6';
  for (const [txt, fn] of [
    ['Imprimir / Salvar PDF', () => w.print()],
    ['Fechar', () => w.close()],
  ]) {
    const b = d.createElement('button');
    b.type = 'button';
    b.textContent = txt;
    b.addEventListener('click', fn);
    bar.append(b);
  }
  const clone = d.importNode(source, true);
  clone.hidden = false;
  for (const x of clone.querySelectorAll(
    '.actions,.paginacao-dev,[data-paginar-interno]>.paginacao-dev'
  ))
    x.remove();
  for (const x of clone.querySelectorAll('.fora-pagina-dev')) x.classList.remove('fora-pagina-dev');
  d.body.replaceChildren(bar, clone);
  w.focus();
}
$('rh-email').addEventListener('cancel', (e) => {
  e.preventDefault();
  $('rh-fechar').click();
});

// DEV7 — Named permission profiles are persistent assignments, not labels inferred from an action set.
function podeCadastrarEntDev7() {
  return acCan54('cadastrar_usuarios') && (acRoot54() || temAcao('alterar_tarifas'));
}
function perfilNomeDev7(r) {
  return portalNomePerfil(r);
}
let modeloPaginaDev7 = 0;
function atualizarFiltroModelo() {
  modeloPaginaDev7 = 0;
  if (modelData) modelRender();
}
$('modeloStatusFiltro').addEventListener('change', atualizarFiltroModelo);
$('modeloBuscaFiltro').addEventListener('input', atualizarFiltroModelo);
$('modeloLimparFiltro').addEventListener('click', () => {
  $('modeloStatusFiltro').value = 'true';
  $('modeloBuscaFiltro').value = '';
  atualizarFiltroModelo();
});
let perfisEditorDev7 = [];
async function acOpen(r = null, escolher = false, central = false) {
  if (busy || !acAdmin() || !acData) return;
  const active = token;
  perfisEditorDev7 = [];
  setBusy(true);
  try {
    const d = await modelFetch();
    if (token !== active) return;
    perfisEditorDev7 = d.modelos;
  } catch (e) {
    if (token === active) {
      acMessage('Não foi possível carregar os perfis: ' + e.message, true);
      if (central)
        $('funcCentralMsg').textContent = 'Não foi possível carregar os perfis: ' + e.message;
    }
    return;
  } finally {
    setBusy(false);
  }
  if (token !== active || $('painelAcessos').hidden) return;
  if (central && (!$('func48Editor').open || func48Ctx?.row.auth_id !== r?.auth_id)) return;
  acOpenBaseDev7(r, central);
  if (escolher && $('acDialog').open) $('acModeloDev7').focus();
}
function montarEscolhaPerfilDev7(r) {
  const sel = $('acModeloDev7');
  sel.replaceChildren(new Option('Sem perfil vinculado (manual)', ''));
  for (const m of perfisEditorDev7.filter((m) => m.ativo && m.acoes.every(acGrant54)))
    sel.add(new Option(m.nome, m.id));
  acCtx.modelo = null;
  if (r?.modelo_id && Array.isArray(r.modelo_base_acoes) && modelUuid(r.modelo_revisao)) {
    if (!Array.from(sel.options).some((x) => x.value === r.modelo_id))
      sel.add(new Option(r.modelo_nome + ' (inativo ou restrito)', r.modelo_id));
    sel.value = r.modelo_id;
    acCtx.modelo = {
      id: r.modelo_id,
      revisao: r.modelo_revisao,
      acoes: r.modelo_base_acoes.slice(),
      nome: r.modelo_nome,
      base: r.perfil,
    };
  }
}
function regrasModeloDev7() {
  if (!acCtx) return;
  const adm = $('acPerfil').value === 'admin',
    m = acCtx.modelo,
    perm = acCan54('gerenciar_perfis') && acCan54('editar_usuarios');
  $('acModeloWrapDev7').hidden = adm;
  $('acModeloDev7').disabled = adm || !perm;
  $('acPadrao').disabled =
    adm ||
    !perm ||
    !m ||
    !perfisEditorDev7.some((x) => x.id === m.id && x.ativo && x.acoes.every(acGrant54));
  if (m && !adm) {
    for (const k of m.acoes) {
      const cb = $('acP_' + k);
      if (cb) {
        cb.checked = true;
        cb.disabled = true;
      }
    }
  }
  for (const k of acKeys) {
    const cb = $('acP_' + k);
    if (!cb) continue;
    const inherited = !!m && !adm && m.acoes.includes(k);
    cb.closest('label').classList.toggle('permissao-base-dev7', inherited);
    cb.closest('label').title = inherited ? 'Permissão herdada do perfil' : '';
  }
  const extras = m ? acSelected().filter((k) => !m.acoes.includes(k)) : [];
  const atual = m && perfisEditorDev7.find((x) => x.id === m.id);
  $('acModeloNotaDev7').textContent = m
    ? `${m.acoes.length} permissões do perfil (marcadas em verde) · ${extras.length} adicionais neste funcionário.${atual && atual.revisao !== m.revisao ? ' O perfil foi alterado; use Reaplicar para atualizar a base.' : ''}`
    : 'Escolha um perfil para herdar as permissões ou configure manualmente.';
}
function aplicarEscolhaDev7(reaplicar = false) {
  if (!acCtx || !acCan54('gerenciar_perfis') || !acCan54('editar_usuarios')) return;
  const id = $('acModeloDev7').value,
    old = acCtx.modelo;
  if (!id) {
    acCtx.modelo = null;
    acRules();
    return;
  }
  const m = perfisEditorDev7.find((x) => x.id === id && x.ativo && x.acoes.every(acGrant54));
  if (!m) {
    $('acModeloDev7').value = old?.id || '';
    return;
  }
  const extras = old ? acSelected().filter((k) => !old.acoes.includes(k)) : [];
  if (reaplicar || old?.id !== id || old?.revisao !== m.revisao) {
    acCtx.modelo = { ...m, acoes: m.acoes.slice() };
    $('acPerfil').value = m.base;
    acApply([...new Set([...m.acoes, ...extras])]);
  }
}
$('acModeloDev7').addEventListener('change', () => aplicarEscolhaDev7());
$('modeloAntDev7').onclick = () => {
  if (!busy && modeloPaginaDev7 > 0 && modelData) {
    modeloPaginaDev7--;
    modelRender();
  }
};
$('modeloProxDev7').onclick = () => {
  if (!busy && modelData && (modeloPaginaDev7 + 1) * 8 < modelFiltered().length) {
    modeloPaginaDev7++;
    modelRender();
  }
};
// New operational accounts: explicit base selection and optional individual extras.
function contaAcoesDev7() {
  return portalPermissoesSelecionadas('novoP7_', $, acKeys);
}
function regrasContaDev7() {
  const m = conta48Modelos.find((x) => x.id === $('conta46Perfil').value);
  portalRegrasFormularioNovaConta($, m, acKeys, acPriv, acDep, adminKeys54, acGrant54);
}
function renderContaAcoesDev7() {
  const root = $('contaExtrasDev7');
  root.replaceChildren();
  const m = conta48Modelos.find((x) => x.id === $('conta46Perfil').value);
  for (const [name, actions] of acGroups) {
    const fs = document.createElement('fieldset'),
      legend = document.createElement('legend');
    legend.textContent = name;
    fs.append(legend);
    for (const [k, n] of actions) {
      const label = document.createElement('label'),
        cb = document.createElement('input'),
        text = document.createElement('span');
      label.className = 'acCheck';
      cb.type = 'checkbox';
      cb.id = 'novoP7_' + k;
      cb.checked = !!m?.acoes.includes(k);
      text.textContent = n;
      label.append(cb, text);
      cb.addEventListener('change', regrasContaDev7);
      fs.append(label);
    }
    root.append(fs);
  }
  portalMontarProducaoPendente(root, document, acKeys);
  regrasContaDev7();
}
$('conta46Perfil').addEventListener('change', renderContaAcoesDev7);
// Inherit text exactly; a nonstandard reason gets a temporary select option, editable via the original choices.
function herdarEstDev7(dev) {
  const sel = $('estMotivo'),
    motivo = typeof dev.motivo === 'string' ? dev.motivo.trim() : '';
  if (motivo) {
    if (!Array.from(sel.options).some((o) => o.value === motivo)) {
      const opt = new Option(motivo, motivo);
      opt.dataset.herdadoDev7 = 'true';
      sel.add(opt);
    }
    sel.value = motivo;
  }
  $('estObs').value = typeof dev.observacao === 'string' ? dev.observacao : '';
}
function organizarDetalhesDev7(root, dl, o) {
  const grupos = [
    [
      'Identificação',
      ['Protocolo', 'Data', 'Tipo', 'Status', 'Loja', 'CNPJ da loja', 'Pedido', 'Solicitante'],
    ],
    ['Cliente e recebimento', ['Cliente', 'CPF/CNPJ', 'Telefone', 'Recebimento', 'Endereço']],
    [
      'Dados fiscais e financeiros',
      [
        'Devolução vinculada',
        'NF do pedido',
        'NF devolução',
        'SEQ',
        'Forma de pagamento',
        'Valor do pedido',
        'Valor devolvido',
        'Valor estorno',
        'Proteção financeira',
      ],
    ],
    ['Motivo e observação', ['Motivo', 'Observação', 'Motivo cancelamento']],
  ];
  const itens = new Map();
  for (let i = 0; i < dl.children.length; i += 2)
    itens.set(dl.children[i].textContent, [dl.children[i], dl.children[i + 1]]);
  for (const [titulo, campos] of grupos) {
    const box = document.createElement('section'),
      lista = document.createElement('dl');
    box.className = 'detalhe-bloco-dev7';
    for (const k of campos) {
      const a = itens.get(k);
      if (a) {
        lista.append(...a);
        itens.delete(k);
      }
    }
    if (lista.children.length) {
      doc53Text('h3', titulo, box);
      box.append(lista);
      root.append(box);
    }
  }
  if (o.tipo !== 'EST') {
    const box = document.createElement('section');
    box.className = 'detalhe-bloco-dev7';
    doc53Text('h3', 'Produtos', box);
    doc53Text('p', 'Compra inteira: ' + (o.compraInteira ? 'Sim' : 'Não'), box);
    for (const item of o.produtos || [])
      doc53Text(
        'p',
        [item.sku, item.descricao, item.quantidade, item.unidade].filter(Boolean).join(' · '),
        box
      );
    root.append(box);
    itens.delete('Compra inteira');
  }
  if (itens.size) {
    const box = document.createElement('section'),
      lista = document.createElement('dl');
    box.className = 'detalhe-bloco-dev7';
    for (const a of itens.values()) lista.append(...a);
    box.append(lista);
    root.append(box);
  }
}
async function copiarCodigoDev7() {
  const input = $('codigo51Valor'),
    status = $('codigo51StatusDev7');
  if (!$('codigo51').open || !input.value) return;
  let ok = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(input.value);
      ok = true;
    }
  } catch {}
  if (!ok) {
    input.focus();
    input.select();
    try {
      ok = document.execCommand('copy') === true;
    } catch {}
  }
  $('codigo51Copiar').textContent = ok ? 'Código copiado' : 'Copiar código';
  status.textContent = ok
    ? 'Código copiado para a área de transferência.'
    : 'Código selecionado. Pressione Ctrl+C ou copie pelo menu do navegador.';
}
// A scrollable modal is the only vertical scroll surface while open. Close menus when the page moves.
window.addEventListener(
  'scroll',
  (e) => {
    if (e.target.closest?.('.acoes-admin-dev5')) return;
    for (const d of document.querySelectorAll('.menu-admin-dev5[open]')) d.open = false;
  },
  { capture: true, passive: true }
);
window.addEventListener('resize', () => {
  for (const d of document.querySelectorAll('.menu-admin-dev5[open]')) d.open = false;
});
new MutationObserver(() => syncEntEditor()).observe($('painelEntregas'), {
  attributes: true,
  attributeFilter: ['hidden'],
});

// Calculadora integrada, link direto legado preservado.
function fecharHorasPortal() {
  const p = $('painelHorasIntegrado');
  p.hidden = true;
  window.bigmaisHorasIntegrado?.reset();
}
function abrirHorasPortalDev83(navegacao = null) {
  if (!token || busy || $('portal').hidden || !window.bigmaisHorasIntegrado) return false;
  setModule('horas');
  window.bigmaisHorasIntegrado.abrir(navegacao);
  return true;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]');
  if (
    !a ||
    e.defaultPrevented ||
    e.button !== 0 ||
    e.ctrlKey ||
    e.metaKey ||
    e.shiftKey ||
    e.altKey ||
    a.target === '_blank' ||
    !token ||
    busy ||
    $('portal').hidden
  )
    return;
  if (a.href !== new URL('./horas/index.html', location.href).href || !window.bigmaisHorasIntegrado)
    return;
  if (abrirHorasPortalDev83()) e.preventDefault();
});

// Inicialização dos fluxos operacionais restaurados.
async function iniciarPortalDev84() {
  try {
    iniciarOperacionalDev8();
    await restaurarSessaoDev83();
    // A restauração seleciona o módulo autorizado antes de liberar a primeira tela.
    visual58();
  } catch (e) {
    console.error('Falha ao iniciar o portal', e);
    $('inicializacaoTextoDev84').textContent =
      'Não foi possível iniciar o portal. Recarregue a página.';
    return;
  }
  $('inicializacaoDev84').hidden = true;
  document.body.removeAttribute('data-inicializando');
  if (token && sessaoDev83) novidadesPortal.abrir();
}
// Revisão 6 — atualização de dados sem navegar ou recarregar a página.

function moduloAtualizacao6() {
  if (!token || !$('acesso').hidden) return null;
  if (minMode && !$('painelMinhas').hidden) return 'min';
  if ($('portal').hidden) return null;
  if (!$('painelSolicitacoes').hidden && temAcao('consultar')) return 'sol';
  if (!$('painelEntregas').hidden && temAcao('consultar_entregas') && entAcesso !== false)
    return 'ent';
  if (!$('painelAcessos').hidden && (acAdmin() || cadAdmin() || funcLocalPermitido())) return 'ac';
  return null;
}
function sessaoAtualizacao6() {
  if (atualizacao6.sessao !== token) {
    atualizacao6.sessao = token;
    atualizacao6.ultimas.clear();
    atualizacao6.ultimaTentativa.clear();
  }
}
function sincronizarAtualizacao6() {
  sessaoAtualizacao6();
  if (eventos7.sessao !== token) conectarEventos7();
  const m = moduloAtualizacao6(),
    btn = $('atualizarDados6'),
    s = $('statusAtualizacao6');
  $('barraAtualizacaoDados6').hidden = !m;
  btn.disabled = busy || atualizacao6.emCurso;
  const data = atualizacao6.ultimas.get(m);
  s.textContent = atualizacao6.emCurso
    ? 'Atualizando dados…'
    : eventos7.pendentes.has(m)
      ? 'Novos dados disponíveis. Clique em Atualizar dados.'
      : data
        ? 'Última atualização: ' + data.toLocaleTimeString('pt-BR')
        : 'Atualize os dados sem recarregar a página.';
}
function registrarAtualizacao6(m) {
  sessaoAtualizacao6();
  atualizacao6.ultimas.set(m, new Date());
  atualizacao6.ultimaTentativa.set(m, Date.now());
  if (!atualizacao6.emCurso) sincronizarAtualizacao6();
}
function filtrosEntregaPendentes6() {
  if (!entFilters) return false;
  try {
    const q = $('entBuscaHistoricoDev2').value.trim(),
      id = entFilters.p_entregador_id;
    const esperado = id ? histPeopleDev2.get(id) || id : '';
    return (
      !portalFiltrosIguais(entReadFilters(), entFilters, [
        'p_inicio',
        'p_fim',
        'p_loja',
        'p_entregador_id',
      ]) ||
      !!q !== !!id ||
      (id &&
        portalNormalizarBusca(q) !== portalNormalizarBusca(esperado) &&
        q !== id &&
        portalNormalizarBusca(q) !== portalNormalizarBusca(esperado.split(' · ').at(-1)))
    );
  } catch {
    return true;
  }
}
function bloqueioAtualizacao6(m, auto) {
  return portalBloqueioAtualizacao(m, auto, {
    busy,
    emCurso: atualizacao6.emCurso,
    editor: entEditor,
    filtrosSolicitacoes: filtrosPendentes59,
    filtrosEntregas: filtrosEntregaPendentes6,
    filtrosMin: minFilters,
    obter: $,
  });
}
async function atualizarAdmin6(active) {
  let ok = true;
  const ainda = () => token === active && moduloAtualizacao6() === 'ac';
  if (acAdmin()) {
    const base = await acLoadBaseDev3(true);
    if (!base || !ainda()) return false;
    if (acRoot54()) {
      ok = (await func48Open(true)) === true && ok;
      if (!ainda()) return false;
      ok = (await carregarUsuariosImportadosDev89(true)) === true && ok;
    }
    if (!ainda()) return false;
    if (acCan54('redefinir_senhas')) ok = (await carregarFila819(true)) === true && ok;
  }
  for (const t of cadTipos) {
    if (!ainda()) return false;
    if (cadVisivel(t)) ok = (await cadLoad(t, true)) === true && ok;
  }
  if (!ainda()) return false;
  if (acCan54('gerenciar_perfis')) ok = (await modelOpen(true)) === true && ok;
  if (!ainda()) return false;
  if (funcLocalPermitido()) ok = (await gestaoFuncionariosLocais.carregar()) === true && ok;
  return ok;
}
async function atualizarDados6(auto = false) {
  sessaoAtualizacao6();
  const m = moduloAtualizacao6(),
    status = $('statusAtualizacao6'),
    bloqueio = bloqueioAtualizacao6(m, auto);
  if (bloqueio) {
    if (!auto && m) status.textContent = bloqueio;
    return false;
  }
  const agora = Date.now(),
    haviaEvento = eventos7.pendentes.delete(m);
  atualizacao6.ultimaTentativa.set(m, agora);
  atualizacao6.emCurso = true;
  const active = token;
  sincronizarAtualizacao6();
  status.textContent = 'Atualizando dados…';
  let ok = false;
  try {
    if (m === 'ac') ok = await atualizarAdmin6(active);
    else if (m === 'ent') {
      if (!entFilters) {
        resolveHistDev2();
        ok = await entQuery(entReadFilters(), [null], null, true);
      } else ok = await entQuery({ ...entFilters }, entCursors.slice(), null, true);
    } else {
      setBusy(true);
      try {
        if (m === 'sol') await page(filters ? { ...filters } : currentFilters(), cursors.slice());
        else await minPage(minFilters ? { ...minFilters } : minReadFilters(), minCursors.slice());
        ok = token === active;
      } finally {
        setBusy(false);
      }
    }
  } catch (e) {
    if (token === active) {
      if (e.status === 401) {
        clearSession();
        msg('Sessão encerrada. Entre novamente.', true);
      } else if (e.status === 403 || e.code === '42501') {
        if (m === 'min') {
          clearSession();
          msg('Acesso individual indisponível. Entre novamente.', true);
        } else if (m === 'sol') {
          $('linhas').replaceChildren();
          for (const id of [
            'total',
            'solAndamento59',
            'solConcluidas59',
            'solCanceladas59',
            'solTotalFiltro59',
            'pagina',
          ])
            $(id).textContent = '—';
          filters = null;
          cursors = [null];
          next = null;
          msg('Consulta não autorizada.', true);
        }
      }
    }
  } finally {
    atualizacao6.emCurso = false;
    if (token === active && ok) registrarAtualizacao6(m);
    if (token === active && !ok && haviaEvento) eventos7.pendentes.add(m);
    sincronizarAtualizacao6();
    if (token === active && !ok && moduloAtualizacao6() === m)
      status.textContent = 'Não foi possível atualizar todos os dados. Tente novamente.';
  }
  return ok && token === active;
}
for (const tipo of ['input', 'change'])
  $('entEditorForm').addEventListener(tipo, (e) => {
    if (e.isTrusted && entEditor) entEditor.rascunhoAtualizacao6 = true;
  });
$('atualizarDados6').addEventListener('click', () => {
  eventos7.tentativas = 0;
  conectarEventos7();
  atualizarDados6(false);
});
const obsAtualizacao6 = new MutationObserver(sincronizarAtualizacao6);
for (const id of [
  'acesso',
  'portal',
  'painelSolicitacoes',
  'painelEntregas',
  'painelAcessos',
  'painelMinhas',
  'painelHome54',
  'painelProdutos',
  'painelProducao',
])
  obsAtualizacao6.observe($(id), { attributes: true, attributeFilter: ['hidden'] });
// r7: nenhuma consulta de dados por tempo, foco ou retorno de conexão.
// Botão de administração existente usa a mesma rotina, sem reiniciar a paginação.
$('acAtualizar').removeEventListener('click', adminRefreshDev3);
$('acAtualizar').addEventListener('click', () => atualizarDados6(false));
// O botão de solicitações agora preserva a página, em vez de retornar à primeira.
// Notificações privadas: o servidor envia somente uma indicação de módulo alterado.
// As consultas continuam usando as RPCs existentes, com a sessão e o escopo atuais.
const eventos7 = {
  socket: null,
  sessao: null,
  heartbeat: null,
  reconectar: null,
  debounce: null,
  pendentes: new Set(),
  tentativas: 0,
  ref: 0,
  join: null,
  heartbeatRef: null,
  pronto: false,
};
function encerrarEventos7() {
  portalEncerrarEventos(eventos7);
}
function sinalDados7(m) {
  if (!['sol', 'ent', 'min', 'ac'].includes(m) || !token) return;
  eventos7.pendentes.add(m);
  if (m !== moduloAtualizacao6()) return;
  // Agrupa alterações próximas: não é uma consulta periódica.
  clearTimeout(eventos7.debounce);
  eventos7.debounce = setTimeout(async () => {
    const atual = moduloAtualizacao6();
    if (!atual || !eventos7.pendentes.has(atual)) return;
    if (bloqueioAtualizacao6(atual, true)) {
      if (!atualizacao6.emCurso)
        $('statusAtualizacao6').textContent =
          'Novos dados disponíveis. Clique em Atualizar dados quando terminar a edição.';
      return;
    }
    if (!(await atualizarDados6(true)) && token) {
      eventos7.pendentes.add(atual);
      if (moduloAtualizacao6() === atual)
        $('statusAtualizacao6').textContent = 'Novos dados disponíveis. Clique em Atualizar dados.';
    }
  }, 400);
}
function conectarEventos7() {
  portalConectarEventos(
    eventos7,
    () => token,
    BASE,
    EDGE_PUBLIC_KEY,
    encerrarEventos7,
    conectarEventos7,
    sinalDados7
  );
}
window.addEventListener('online', () => {
  eventos7.tentativas = 0;
  conectarEventos7();
});
window.addEventListener('pagehide', encerrarEventos7);
window.addEventListener('pageshow', (e) => {
  if (e.persisted) conectarEventos7();
});

iniciarPortalDev84();

// DEV24: cada abertura começa no início da área rolável; formulários e botões mantêm sua associação original.
for (const d of document.querySelectorAll('dialog[data-modal-layout-dev24]'))
  d.addEventListener('close', () => {
    if (!d.open) {
      for (const c of d.querySelectorAll('[data-modal-body-dev24]')) c.scrollTop = 0;
    }
  });
