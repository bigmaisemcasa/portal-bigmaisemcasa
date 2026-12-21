'use strict';

// Dados reais somente no portal autenticado; a demonstração permanece isolada.
function portalValidarEquipeColaboradores(d, contexto) {
  const data = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const texto = (v) => typeof v === 'string';
  const ids = (a) => new Set(a.map((x) => x.id)).size === a.length;
  const lojas = contexto?.lojas || [];
  const falhar = () => {
    throw Error('Resposta da equipe inválida ou fora do escopo.');
  };
  if (
    !d ||
    d.limite !== 250 ||
    !data(d.hoje) ||
    typeof d.pode_vincular !== 'boolean' ||
    !Array.isArray(d.lojas) ||
    !Array.isArray(d.equipe) ||
    !Array.isArray(d.candidatos) ||
    d.equipe.length > 250 ||
    d.candidatos.length > 250 ||
    d.lojas.some(
      (l) => !l || !texto(l.id) || !texto(l.rotulo) || !lojas.some((x) => x.id === l.id)
    ) ||
    !ids(d.lojas) ||
    (d.pode_vincular && contexto.perfil !== 'admin') ||
    (!d.pode_vincular && d.candidatos.length)
  )
    falhar();
  if (
    d.equipe.some(
      (p) =>
        !p ||
        !texto(p.id) ||
        !texto(p.nome) ||
        !texto(p.cargo) ||
        !d.lojas.some((l) => l.id === p.loja) ||
        !['Ativo', 'Inativo'].includes(p.situacao) ||
        !data(p.inicio) ||
        (p.fim !== null && (!data(p.fim) || p.fim < p.inicio)) ||
        Object.hasOwn(p, 'cpf') ||
        Object.hasOwn(p, 'telefone') ||
        (p.chapa !== undefined && p.chapa !== null && !texto(p.chapa)) ||
        (p.tipo_acesso_efetivo !== undefined && !['admin','operacional','individual','sem_acesso'].includes(p.tipo_acesso_efetivo)) ||
        (p.finalidades !== undefined &&
          (!Array.isArray(p.finalidades) ||
            p.finalidades.some(
              (f) =>
                !['setor', 'usuario', 'consulta', 'motorista', 'ajudante', 'separacao'].includes(f)
            ))) ||
        (d.pode_vincular ? !/^[a-f0-9]{32}$/.test(p.revisao || '') : p.revisao !== null) ||
        !Array.isArray(p.historico) ||
        p.historico.length > 50 ||
        (!d.pode_vincular && p.historico.length > 0) ||
        p.historico.some(
          (h) =>
            !h ||
            !data(h.inicio) ||
            !data(h.fim) ||
            h.fim < h.inicio ||
            !texto(h.encerrado_em) ||
            !Number.isFinite(Date.parse(h.encerrado_em))
        )
    ) ||
    !ids(d.equipe)
  )
    falhar();
  if (
    d.candidatos.some(
      (p) =>
        !p ||
        !texto(p.id) ||
        !texto(p.nome) ||
        (p.chapa !== null && !texto(p.chapa)) ||
        (p.cargo !== null && !texto(p.cargo)) ||
        !/^[a-f0-9]{32}$/.test(p.revisao || '') ||
        !Array.isArray(p.lojas) ||
        !p.lojas.length ||
        p.lojas.some((id) => !d.lojas.some((l) => l.id === id)) ||
        d.equipe.some((e) => e.id === p.id) ||
        Object.hasOwn(p, 'cpf') ||
        Object.hasOwn(p, 'telefone')
    ) ||
    !ids(d.candidatos)
  )
    falhar();
  if (
    !Array.isArray(d.cargos) ||
    (!d.pode_vincular && d.cargos.length) ||
    !ids(d.cargos) ||
    d.cargos.some(
      (c) =>
        !c ||
        !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(c.id || '') ||
        !texto(c.nome) ||
        !c.nome.trim() ||
        !texto(c.descricao)
    )
  )
    falhar();
  return d;
}

// Classificação visual: não modifica o cadastro nem concede acesso.
function portalFinalidadesEfetivas(p) {
  const atuais = p.finalidades || ['setor'];
  if (p.tipo_acesso_efetivo === undefined) return atuais;
  const tipos = {admin:'admin',operacional:'usuario',individual:'consulta',sem_acesso:'sem_acesso'};
  return [...atuais.filter(f=>!['usuario','consulta'].includes(f) &&
    !(f==='separacao' && p.tipo_acesso_efetivo==='sem_acesso')), tipos[p.tipo_acesso_efetivo]];
}

// Filtros da lista autorizada de candidatos; nenhuma consulta ou permissão adicional.
function portalFiltrarPessoasCadastradas(candidatos, busca, loja, cargo) {
  const normal = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const termo = normal(busca);
  return candidatos.filter((p) =>
    (!loja || p.lojas.includes(loja)) &&
    (!cargo || (p.cargo?.trim() ? 'cargo:' + p.cargo : 'sem-cargo') === cargo) &&
    (!termo || normal(p.nome + ' ' + (p.chapa || '')).includes(termo))
  );
}
function portalPaginaPessoasCadastradas(itens, pagina) {
  const total = itens.length;
  const paginas = Math.max(1, Math.ceil(total / 10));
  const atual = Math.min(Math.max(0, pagina), paginas - 1);
  return { pagina: atual, paginas, total, itens: itens.slice(atual * 10, (atual + 1) * 10) };
}

function portalPrepararColaboradorSetorial(campos, dados) {
  const nome = String(campos.nome || '').trim(),
    chapa = String(campos.chapa || '')
      .trim()
      .toUpperCase();
  const cpf = String(campos.cpf || '').replace(/\D/g, ''),
    telefone = String(campos.telefone || '').replace(/\D/g, '');
  if (
    !nome ||
    nome.length > 160 ||
    /^[=+@-]/.test(nome) ||
    /[<>\x00-\x1f\x7f]/.test(nome) ||
    !/^[A-Z0-9]{1,40}$/.test(chapa) ||
    !/^[0-9]{11}$/.test(cpf) ||
    !/^([0-9]{10,11})?$/.test(telefone)
  )
    throw Error('Confira nome, chapa, CPF e telefone.');
  if (
    !dados?.pode_vincular ||
    !dados.cargos.some((c) => c.id === campos.cargo) ||
    !dados.lojas.some((l) => l.id === campos.loja)
  )
    throw Error('Selecione cargo e loja autorizada.');
  return {
    p_nome: nome,
    p_chapa: chapa,
    p_cpf: cpf,
    p_telefone: telefone,
    p_cargo: campos.cargo,
    p_loja: campos.loja,
  };
}

// Datas civis do servidor; a versão programada ainda não é a jornada vigente.
function portalJornadaVigenteResumo(p, d) {
  if (p.situacao !== 'Ativo' || p.inicio > d.hoje || (p.fim && p.fim <= d.hoje)) return null;
  return (
    d.versoes
      .filter((v) => v.ciclo_atual && v.inicio <= d.hoje && (!v.fim || v.fim >= d.hoje))
      .sort((a, b) => b.inicio.localeCompare(a.inicio))[0] || null
  );
}
function portalTempoVinculoResumo(p, hoje) {
  const fim = p.fim && p.fim < hoje ? p.fim : hoje;
  if (fim < p.inicio) return 'Ainda não iniciado';
  const [ai, mi, di] = p.inicio.split('-').map(Number),
    [af, mf, df] = fim.split('-').map(Number);
  let meses = (af - ai) * 12 + mf - mi - (df < di ? 1 : 0);
  meses = Math.max(0, meses);
  if (!meses) {
    const dias = Math.round((Date.parse(fim) - Date.parse(p.inicio)) / 86400000);
    return dias + ' ' + (dias === 1 ? 'dia' : 'dias');
  }
  const anos = Math.floor(meses / 12),
    resto = meses % 12;
  return [
    anos ? anos + ' ' + (anos === 1 ? 'ano' : 'anos') : '',
    resto ? resto + ' ' + (resto === 1 ? 'mês' : 'meses') : '',
  ]
    .filter(Boolean)
    .join(' e ');
}
// Vincula ocorrências somente pelo ID do registro autorizado, nunca pelo nome.
function portalCompromissosResumo(p, registros, itens) {
  const ids = new Set(
    registros
      .filter((r) => r.ciclo_atual === true && r.compartilhar_agenda === true)
      .map((r) => r.id)
  );
  return itens
    .filter((i) => i.categoria === 'evento' && i.loja === p.loja && (ids.has(i.registro) || (i.registro.startsWith('google:') && i.pessoa_externa === p.id)))
    .sort(
      (a, b) =>
        a.inicio.localeCompare(b.inicio) || (a.hora_inicio || '').localeCompare(b.hora_inicio || '')
    )
    .slice(0, 5);
}
function portalDescansoResumo(registros, tipo, hoje) {
  return (
    registros
      .filter(
        (r) => r.ciclo_atual === true && r.tipo === tipo && (r.data_fim || r.data_inicio) >= hoje
      )
      .sort((a, b) => a.data_inicio.localeCompare(b.data_inicio))[0] || null
  );
}
function portalCriarEquipeColaboradores({
  post,
  sessao,
  contexto,
  podeAcessar,
  ocupado,
  definirOcupado,
  editarEvento,
  detalharEvento,
  podeEditarCadastro,
  editarCadastro,
  atualizarAgenda,
}) {
  const $ = (id) => document.getElementById(id);
  const painel = $('painelColaboradoresReal'),
    lista = $('colRealLista'),
    filtro = $('colRealFiltro');
  const pessoa = $('colRealPessoa'),
    loja = $('colRealLoja'),
    mensagem = $('colRealMsg');
  const novoDialog = $('colRealNovoDialog'),
    novoForm = $('colRealNovoForm');
  const jornadas = portalCriarJornadasReais({
    post,
    sessao,
    contexto,
    podeAcessar,
    ocupado,
    definirOcupado,
  });
  const registros = portalCriarRegistrosReais({
    post,
    sessao,
    contexto,
    podeAcessar,
    ocupado,
    definirOcupado,
    aoSalvarEvento: (modo) => {
      if (!painel.hidden && modo) mensagem.textContent = modo === 'evento' ? 'Evento salvo.' : 'Registro salvo.';
      if (!painel.hidden && modo === 'registro' && dados) {
        descansos = null;
        feriasLista = null;
        feriasConsulta++;
        carregarDescansos(sessao(), geracao);
        if (aba === 'ferias') consultarFerias();
      }
      atualizarAgenda?.();
    },
  });
  let dados = null,
    geracao = 0,
    emCurso = false,
    pagina = 0,
    assinatura = '',
    aba = 'equipe',
    descansos = null;
  let feriasLista = null, feriasConsulta = 0, feriasCarregando = false, feriasErro = '';
  let agendaLista = null,
    agendaGeracao = 0,
    agendaConsultando = false,
    agendaErro = '';
  let modoRapido = '';
  let dadosRapidos = null,
    geracaoRapida = 0,
    assinaturaRapida = '',
    consultaRapida = false;
  const ficha = $('colFichaDialog'),
    rapido = $('colEventoRapido');
  let fichaPessoa = null,
    fichaAba = 'resumo',
    geracaoResumo = 0;
  const labelsVinculo = {
    setor: 'Equipe do setor',
    motorista: 'Motorista',
    ajudante: 'Ajudante',
    usuario: 'Acesso operacional',
    admin: 'Administrador',
    sem_acesso: 'Sem acesso',
    consulta: 'Consulta individual',
    separacao: 'Separação',
  };
  const escopo = () => JSON.stringify([contexto()?.perfil, contexto()?.acoes, contexto()?.lojas]);
  const vigente = (t, g) =>
    sessao() === t && geracao === g && podeAcessar() && !painel.hidden && assinatura === escopo();
  const rotulo = (id) => dados?.lojas.find((l) => l.id === id)?.rotulo || id;
  const formatar = (v) => (v ? v.split('-').reverse().join('/') : '—');

  function limpar() {
    geracao++;
    dados = null;
    assinatura = '';
    pagina = 0;
    aba = 'equipe';
    descansos = null;
    feriasLista = null; feriasConsulta++; feriasCarregando=false; feriasErro='';
    $('colFeriasFiltros').hidden=true; $('colFeriasFiltros').reset();
    $('colFeriasLoja').replaceChildren();
    fecharFicha();
    agendaGeracao++;
    agendaLista = null;
    agendaConsultando = false;
    agendaErro = '';
    $('colAgendaFiltros').reset();
    $('colAgendaFiltros').hidden = true;
    $('colAgendaLoja').replaceChildren();
    $('colRealBusca').value = '';
    $('colPessoasBusca').value = '';
    $('colPessoasLoja').replaceChildren();
    $('colPessoasCargo').replaceChildren();
    $('colPessoasFiltros').hidden = true;
    $('colRealTipoVinculo').value = '';
    for (const id of ['colKpiAtivos', 'colKpiMotoristas', 'colKpiFerias', 'colKpiFolgas'])
      $(id).textContent = '—';
    lista.replaceChildren();
    pessoa.replaceChildren();
    loja.replaceChildren();
    filtro.replaceChildren();
    $('colRealSituacao').value = 'ativos';
    $('colRealVincular').hidden = true;
    $('colRealNovo').hidden = true;
    $('colRegistroRapidoNovo').hidden = true;
    limparNovo();
    jornadas.limpar();
    registros.limpar();
    fecharNovoEvento();
    $('colRealPagina').textContent = '';
    $('colRealResumo').textContent = '';
    mensagem.textContent = '';
  }

  function sync() {
    if(agendaExternaDlg.open && (!podeAgendaExterna() || assinatura!==escopo() || painel.hidden))fecharAgendaExterna();
    registros.sync();
    syncRapido();
    const atalho = $('colRegistroRapidoNovo');
    atalho.hidden = painel.hidden || !modosRapidos().length;
    atalho.disabled = ocupado() || emCurso || consultaRapida;
    if (painel.hidden) return;
    jornadas.sync();
    if (!podeAcessar() || (dados && assinatura !== escopo())) {
      limpar();
      mensagem.textContent = 'A autorização mudou. Atualize a equipe ou volte ao início.';
    }
    const bloqueado = !podeAcessar() || ocupado() || emCurso;
    for (const id of [
      'colRealAtualizar',
      'colRealFiltro',
      'colRealSituacao',
      'colRealBusca',
      'colPessoasBusca',
      'colPessoasLoja',
      'colPessoasCargo',
      'colRealTipoVinculo',
      'colRealPessoa',
      'colRealLoja',
      'colRealSalvar',
      'colRealAnterior',
      'colRealProxima',
    ])
      $(id).disabled = bloqueado;
    $('colRealNovo').hidden = !dados?.pode_vincular || aba === 'pessoas';
    for (const b of painel.querySelectorAll('[data-col-aba]')) {
      const k = b.dataset.colAba;
      b.hidden =
        k === 'pessoas'
          ? !dados?.pode_vincular
          : k === 'agenda'
            ? !contexto()?.acoes?.includes('consultar_agenda')
            : k === 'registros'
              ? !registros.podeConsultar()
              : ['ferias', 'folgas'].includes(k)
                ? !contexto()?.acoes?.some((a) =>
                    ['consultar_agenda', 'consultar_ferias_folgas'].includes(a)
                  )
                : false;
      b.disabled = bloqueado;
      b.setAttribute('aria-pressed', String(k === aba));
      b.classList.toggle('sec', k !== aba);
    }
    $('colRealVincular').hidden = !(dados?.pode_vincular && aba === 'pessoas');
    $('colRealNovo').disabled = bloqueado || !dados?.cargos.length || !dados?.lojas.length;
    for (const el of novoForm.querySelectorAll('input,select,button')) el.disabled = bloqueado;
    for (const b of lista.querySelectorAll('button')) b.disabled = bloqueado;
    $('colRealSalvar').disabled =
      bloqueado || !dados?.pode_vincular || !pessoa.value || !loja.value;
    $('colRealAnterior').disabled = bloqueado || pagina === 0;
    $('colRealProxima').disabled =
      bloqueado ||
      (pagina + 1) * tamanhoPagina() >=
        totalPaginavel();
    for (const el of $('colAgendaFiltros').querySelectorAll('input,select,button'))
      el.disabled = bloqueado || agendaConsultando;
    $('colAgendaNovo').hidden = !podeNovoEvento();
    for(const el of $('colFeriasFiltros').querySelectorAll('input,select,button')) el.disabled=bloqueado||feriasCarregando;
    $('colFeriasImprimir').disabled=bloqueado||feriasCarregando||!feriasFiltradas().length;
    for (const b of $('colFichaAcoes').querySelectorAll('button')) b.disabled = bloqueado;
    for (const b of $('colFichaAbas').querySelectorAll('button')) b.disabled = bloqueado;
    $('colFichaFechar').disabled = bloqueado;
  }

  function pessoasFiltradas() {
    return portalFiltrarPessoasCadastradas(dados?.candidatos || [], $('colPessoasBusca').value,
      $('colPessoasLoja').value, $('colPessoasCargo').value);
  }
  const tamanhoPagina = () => ['pessoas','ferias'].includes(aba) ? 10 : aba === 'agenda' ? 20 : 15;
  const totalPaginavel = () => aba === 'pessoas' ? pessoasFiltradas().length :
    aba === 'agenda' ? agendaLista?.itens.length || 0 : aba === 'ferias' ? feriasFiltradas().length : filtrados().length;

  function filtrados() {
    return (dados?.equipe || []).filter((p) => {
      if (filtro.value && p.loja !== filtro.value) return false;
      const normal = (v) =>
        String(v || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
      const busca = normal($('colRealBusca').value.trim());
      if (busca && !normal(p.nome + ' ' + (p.chapa || '')).includes(busca)) return false;
      const vinculo = $('colRealTipoVinculo').value;
      if (vinculo && !portalFinalidadesEfetivas(p).includes(vinculo)) return false;
      const ativo =
        p.situacao === 'Ativo' && p.inicio <= dados.hoje && (!p.fim || p.fim > dados.hoje);
      const s = $('colRealSituacao').value;
      return s === 'todos' || (s === 'ativos' ? ativo : !ativo);
    });
  }

  const ativo = (p) =>
    p.situacao === 'Ativo' && p.inicio <= dados.hoje && (!p.fim || p.fim > dados.hoje);
  const situacao = (p) =>
    ativo(p)
      ? 'Ativo'
      : p.fim && p.fim <= dados.hoje
        ? 'Encerrado'
        : p.situacao === 'Inativo'
          ? 'Inativo'
          : 'Previsto';
  function badge(texto, tipo) {
    const b = document.createElement('span');
    b.className = 'col-equipe-badge';
    b.dataset.tipo = tipo;
    b.textContent = texto;
    return b;
  }
  function botao(texto, fn, risco = false) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sec' + (risco ? ' col-acao-risco' : '');
    b.textContent = texto;
    b.onclick = fn;
    return b;
  }
  function tabela(titulos) {
    const t = document.createElement('table'),
      head = t.createTHead().insertRow();
    for (const nome of titulos) {
      const th = document.createElement('th');
      th.textContent = nome;
      head.append(th);
    }
    return [t, t.createTBody()];
  }

  // Vínculo de remetente: não conecta nem lê a agenda particular.
  const agendaExternaDlg = $('colAgendaExternaDialog');
  const agendaExternaForm = $('colAgendaExternaForm');
  const agendaExternaMsg = $('colAgendaExternaMsg');
  let agendaExternaGeracao = 0;
  const podeAgendaExterna = () => podeAcessar() && contexto()?.perfil === 'admin' &&
    contexto()?.acoes?.includes('gerenciar_usuarios');
  function fecharAgendaExterna() {
    agendaExternaGeracao++;
    if (agendaExternaDlg.open) agendaExternaDlg.close();
    agendaExternaForm.reset();
    $('colAgendaExternaCampos').disabled = true;
    $('colAgendaExternaDesvincular').hidden = true;
    $('colAgendaExternaPessoa').textContent = '';
    agendaExternaMsg.textContent = '';
  }
  function agendaExternaVigente(p,t,g) {
    return g===agendaExternaGeracao && t===sessao() && fichaPessoa===p &&
      agendaExternaDlg.open && ficha.open && assinatura===escopo() && podeAgendaExterna();
  }
  async function abrirAgendaExterna(p) {
    if (!podeAgendaExterna() || fichaPessoa!==p || ocupado() || emCurso) return;
    fecharAgendaExterna();
    const t=sessao(),g=++agendaExternaGeracao;
    $('colAgendaExternaPessoa').textContent=p.nome+' · '+rotulo(p.loja);
    agendaExternaMsg.textContent='Consultando vínculo...';
    agendaExternaDlg.showModal();
    try {
      const {data:r}=await post('/rest/v1/rpc/bigmais_exp_agenda_externa_vinculo_ler_v1',{p_pessoa:p.id},true);
      if(!agendaExternaVigente(p,t,g))return;
      if(r?.pessoa!==p.id||typeof r.ativo!=='boolean')throw Error('Resposta inválida.');
      $('colAgendaExternaEmail').value=r.email||'';
      $('colAgendaExternaAtivo').checked=r.ativo;
      $('colAgendaExternaConfirmado').checked=false;
      $('colAgendaExternaCampos').disabled=false;
      $('colAgendaExternaDesvincular').hidden=!r.email;
      agendaExternaMsg.textContent=r.ativo?'Remetente autorizado para sincronização.':r.email?'Vínculo desativado.':'Nenhum e-mail vinculado.';
    }catch(err){if(agendaExternaVigente(p,t,g))agendaExternaMsg.textContent=err.message||'Consulta indisponível.';}
  }
  $('colAgendaExternaFechar').onclick=fecharAgendaExterna;
  agendaExternaDlg.addEventListener('cancel',ev=>{ev.preventDefault();fecharAgendaExterna();});
  agendaExternaForm.onsubmit=async ev=>{
    ev.preventDefault();
    const p=fichaPessoa,t=sessao(),g=agendaExternaGeracao;
    if(!p||!agendaExternaVigente(p,t,g)||ocupado()||emCurso)return;
    const email=$('colAgendaExternaEmail').value.trim(),ativo=$('colAgendaExternaAtivo').checked,
      confirmado=$('colAgendaExternaConfirmado').checked;
    if(ativo&&!confirmado){agendaExternaMsg.textContent='Confirme a titularidade do e-mail com o colaborador.';return;}
    $('colAgendaExternaCampos').disabled=true;
    try {
      const {data:r}=await post('/rest/v1/rpc/bigmais_exp_agenda_externa_vinculo_salvar_v1',
        {p_pessoa:p.id,p_email:email,p_ativo:ativo,p_confirmado:confirmado},true);
      if(!agendaExternaVigente(p,t,g))return;
      if(r?.pessoa!==p.id||r.ativo!==ativo)throw Error('Gravação não confirmada.');
      $('colAgendaExternaEmail').value=r.email;
      $('colAgendaExternaConfirmado').checked=false;
      $('colAgendaExternaDesvincular').hidden=!r.email;
      agendaExternaMsg.textContent='Vínculo salvo. A autorização externa não altera as permissões internas.';
    }catch(err){if(agendaExternaVigente(p,t,g))agendaExternaMsg.textContent=err.message||'Não foi possível salvar.';}
    finally{if(agendaExternaVigente(p,t,g))$('colAgendaExternaCampos').disabled=false;}
  };

  $('colAgendaExternaDesvincular').onclick=async()=>{
    const p=fichaPessoa,t=sessao(),g=agendaExternaGeracao;
    if(!p||!agendaExternaVigente(p,t,g)||ocupado()||emCurso||$('colAgendaExternaCampos').disabled)return;
    if(!window.confirm('Desvincular o e-mail deste colaborador? Os eventos externos deixam de aparecer no portal e o endereço poderá ser associado a outra ficha. O Google Agenda não será alterado.'))return;
    $('colAgendaExternaCampos').disabled=true;
    try {
      const {data:r}=await post('/rest/v1/rpc/bigmais_exp_agenda_externa_vinculo_salvar_v1',
        {p_pessoa:p.id,p_email:null,p_ativo:false,p_confirmado:true},true);
      if(!agendaExternaVigente(p,t,g))return;
      if(r?.pessoa!==p.id||r.email!==null||r.ativo!==false)throw Error('Desvinculação não confirmada.');
      agendaExternaForm.reset();
      $('colAgendaExternaDesvincular').hidden=true;
      agendaExternaMsg.textContent='E-mail desvinculado. Agora pode ser associado a outro colaborador.';
      if(typeof atualizarAgenda==='function') atualizarAgenda();
    }catch(err){if(agendaExternaVigente(p,t,g))agendaExternaMsg.textContent=err.message||'Não foi possível desvincular.';}
    finally{if(agendaExternaVigente(p,t,g))$('colAgendaExternaCampos').disabled=false;}
  };

  function fecharFicha() {
    fecharAgendaExterna();
    fecharEditorVinculo();
    if (fichaPessoa) {
      jornadas.limpar();
      registros.limpar();
    }
    limparResumo();
    fichaPessoa = null;
    fichaAba = 'resumo';
    if (ficha.open) ficha.close();
    for (const id of ['colFichaDados', 'colFichaAcoes', 'colFichaHistorico'])
      $(id).replaceChildren();
    for (const id of ['colFichaJornada', 'colFichaRegistros', 'colFichaHistorico'])
      $(id).hidden = true;
    $('colFichaResumo').hidden = false;
  }
  $('colFichaFechar').onclick = () => {
    if (!ocupado() && !emCurso) fecharFicha();
  };
  ficha.addEventListener('cancel', (ev) => {
    ev.preventDefault();
    if (!ocupado() && !emCurso) fecharFicha();
  });
  function selecionarFicha(k, categoria = '') {
    if (!ficha.open || !fichaPessoa || !podeAcessar() || ocupado() || emCurso) return;
    if (
      (k === 'jornada' && !jornadas.podeConsultar()) ||
      (k === 'registros' && !registros.podeConsultar())
    )
      return;
    if (k === fichaAba && k !== 'resumo') return;
    // Descarrega dados privados ao mudar de área, mas mantém a janela e a pessoa.
    jornadas.limpar();
    registros.limpar();
    limparResumo();
    fichaAba = k;
    for (const [key, id] of [
      ['resumo', 'colFichaResumo'],
      ['jornada', 'colFichaJornada'],
      ['registros', 'colFichaRegistros'],
      ['historico', 'colFichaHistorico'],
    ])
      $(id).hidden = key !== k;
    for (const b of $('colFichaAbas').querySelectorAll('button')) {
      const ativo = b.dataset.fichaAba === k;
      b.classList.toggle('sec', !ativo);
      b.setAttribute('aria-pressed', String(ativo));
    }
    if (k === 'resumo') carregarResumo(fichaPessoa);
    if (k === 'jornada') jornadas.abrir(fichaPessoa, $('colFichaJornada'), ficha);
    if (k === 'registros')
      registros.abrir(fichaPessoa, categoria, false, $('colFichaRegistros'), ficha);
  }
  for (const b of $('colFichaAbas').querySelectorAll('button'))
    b.onclick = () => selecionarFicha(b.dataset.fichaAba);
  function abrirFicha(p, abaInicial = 'resumo', categoria = '') {
    if (!podeAcessar() || ocupado() || emCurso || !dados?.equipe.includes(p)) return;
    fecharFicha();
    fichaPessoa = p;
    const box = $('colFichaDados'),
      acoes = $('colFichaAcoes'),
      hist = $('colFichaHistorico');
    const nome = document.createElement('h3');
    nome.textContent = p.nome;
    box.append(nome);
    const grid = document.createElement('dl');
    grid.className = 'col-ficha-dados';
    for (const [label, valor] of [
      ['Chapa', p.chapa || '—'],
      ['Cargo funcional', p.cargo || '—'],
      ['Loja do setor', rotulo(p.loja)],
      ['Situação', situacao(p)],
      ['Início do vínculo', formatar(p.inicio)],
      ['Encerramento', formatar(p.fim)],
    ]) {
      const c = document.createElement('div'),
        dt = document.createElement('dt'),
        dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = valor;
      c.append(dt, dd);
      grid.append(c);
    }
    box.append(grid);
    const vinculos = document.createElement('div');
    vinculos.className = 'col-equipe-vinculos';
    for (const f of portalFinalidadesEfetivas(p)) vinculos.append(badge(labelsVinculo[f], f));
    box.append(vinculos);
    if (dados.pode_vincular && podeEditarCadastro?.())
      acoes.append(botao('Editar cadastro', () => abrirCadastroDaFicha(p)));
    if (podeAgendaExterna() && p.situacao === 'Ativo' && !p.fim)
      acoes.append(botao('Agenda externa', () => abrirAgendaExterna(p)));
    if (dados.pode_vincular && p.situacao === 'Ativo' && !p.fim && p.inicio <= dados.hoje &&
        Array.isArray(p.lojas_edicao) && p.lojas_edicao.includes(p.loja))
      acoes.append(botao('Editar vínculo', () => abrirEditorVinculo(p)));
    if (dados.pode_vincular && Array.isArray(p.entregas_historicas) && p.entregas_historicas.length) {
      const titulo = document.createElement('h4');
      titulo.textContent = 'Histórico de atuações em entregas';
      box.append(titulo);
      for (const item of p.entregas_historicas) {
        if (typeof item.funcao !== 'string' || !Number.isSafeInteger(item.total) || item.total < 1) continue;
        const linha = document.createElement('p');
        linha.className = 'nota';
        linha.textContent = item.funcao + ' · ' + item.total + ' lançamento(s) histórico(s)';
        box.append(linha);
      }
    }
    $('colFichaAbas').querySelector('[data-ficha-aba="jornada"]').hidden =
      !jornadas.podeConsultar();
    $('colFichaAbas').querySelector('[data-ficha-aba="registros"]').hidden =
      !registros.podeConsultar();
    $('colFichaAbas').querySelector('[data-ficha-aba="historico"]').hidden = !dados.pode_vincular;
    const encerrado = !!p.fim && p.fim <= dados.hoje;
    if (
      dados.pode_vincular &&
      ((encerrado && p.situacao === 'Ativo') || (!p.fim && p.inicio <= dados.hoje))
    )
      acoes.append(
        botao(
          encerrado ? 'Reativar vínculo' : 'Encerrar vínculo',
          () => alterarVinculo(p, encerrado ? 'reativar' : 'encerrar'),
          !encerrado
        )
      );
    if (p.historico.length) {
      const h = document.createElement('h3');
      h.textContent = 'Histórico de vínculos';
      hist.append(h);
      for (const v of p.historico) {
        const l = document.createElement('p');
        l.className = 'nota';
        l.textContent =
          (typeof v.loja === 'string' ? rotulo(v.loja) + ' · ' : '') + formatar(v.inicio) +
          ' a ' +
          formatar(v.fim) +
          ' · encerrado em ' +
          new Date(v.encerrado_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
        hist.append(l);
      }
    } else hist.textContent = 'Nenhum encerramento anterior registrado.';
    ficha.showModal();
    selecionarFicha(abaInicial, categoria);
  }
  function navegacaoFicha(p) {
    return { aba, situacao: $('colRealSituacao').value, loja: filtro.value,
      vinculo: $('colRealTipoVinculo').value, ...(aba === 'pessoas' ? estadoPessoas() : {}),
      fichaId: p.id, fichaAba };
  }
  async function abrirCadastroDaFicha(p) {
    if (!podeEditarCadastro?.() || ocupado() || emCurso || fichaPessoa !== p) return;
    const t = sessao(), g = geracao, nav = navegacaoFicha(p);
    try {
      await editarCadastro(p.id, nav, () => {
        if (!vigente(t,g) || fichaPessoa !== p) return false;
        fecharFicha();
        return true;
      });
    } catch (err) {
      if (vigente(t,g)) {
        if (fichaPessoa === p) {
          const aviso = document.createElement('p');
          aviso.className = 'nota';
          aviso.textContent = err.message || 'Cadastro indisponível.';
          $('colFichaAcoes').append(aviso);
        } else {
          mensagem.textContent = err.message || 'Cadastro indisponível.';
        }
      }
    }
  }
  function fecharEditorVinculo() {
    const editor = $('colVinculoEditor');
    if (editor.open) editor.close();
    $('colVinculoForm').onsubmit = null;
    $('colVinculoMsg').textContent = '';
  }
  $('colVinculoCancelar').onclick = () => {
    if (!emCurso && !ocupado()) fecharEditorVinculo();
  };
  $('colVinculoEditor').addEventListener('cancel', ev => {
    ev.preventDefault();
    if (!emCurso && !ocupado()) fecharEditorVinculo();
  });
  function abrirEditorVinculo(p) {
    if (!dados?.pode_vincular || fichaPessoa !== p || ocupado() || emCurso || p.fim ||
        p.situacao !== 'Ativo' || !Array.isArray(p.lojas_edicao) || !p.lojas_edicao.includes(p.loja)) return;
    const editor = $('colVinculoEditor'), form = $('colVinculoForm'),
      corrigir = $('colVinculoCorrigir'), transferir = $('colVinculoTransferir'),
      loja = $('colVinculoDestino'), inicio = $('colVinculoInicio'), motivo = $('colVinculoMotivo'),
      aviso = $('colVinculoMsg'), salvar = $('colVinculoSalvar'), cancelar = $('colVinculoCancelar'),
      nota = $('colVinculoNota'), hoje = dados.hoje;
    if (editor.open) return;
    const destinos = dados.lojas.filter(l => l.id !== p.loja);
    const controls = [corrigir, transferir, loja, inicio, motivo, salvar, cancelar];
    for (const el of controls) el.disabled = false;
    form.reset();
    $('colVinculoPessoa').textContent = p.nome;
    $('colVinculoLojaAtual').textContent = 'Loja atual: ' + rotulo(p.loja);
    $('colVinculoInicioAtual').textContent = 'Início do vínculo: ' + formatar(p.inicio);
    loja.replaceChildren(new Option('Selecione a loja de destino', ''));
    for (const l of destinos) loja.add(new Option(l.rotulo, l.id));
    inicio.max = hoje;
    corrigir.checked = true;
    transferir.disabled = !destinos.length;
    aviso.textContent = '';
    const bloqueiaDestino = () => transferir.checked && loja.value &&
      !p.lojas_edicao.includes(loja.value) && p.conta_vinculada !== false;
    function atualizarModo(alterouTipo = false) {
      const transfer = transferir.checked;
      $('colVinculoDestinoGrupo').hidden = !transfer;
      loja.required = transfer;
      loja.disabled = !transfer;
      inicio.readOnly = transfer;
      if (alterouTipo) inicio.value = transfer ? hoje : p.inicio;
      $('colVinculoDataLabel').textContent = transfer ? 'Data da transferência (hoje)' : 'Início do vínculo';
      salvar.textContent = transfer ? 'Confirmar transferência' : 'Salvar correção';
      if (!transfer) nota.textContent = 'Corrige somente a data de início deste vínculo, sem criar um novo ciclo.';
      else if (bloqueiaDestino()) nota.textContent = 'Este funcionário possui conta vinculada. Habilite a loja de destino explicitamente em Editar cadastro / Central administrativa. O acesso não será ampliado automaticamente.';
      else if (loja.value && !p.lojas_edicao.includes(loja.value)) nota.textContent = 'A loja de destino será incluída no cadastro funcional, sem criar conta ou conceder permissões. As lojas já cadastradas e o histórico serão preservados.';
      else nota.textContent = 'A transferência começa hoje e preserva o ciclo anterior, os registros e as permissões existentes.';
      salvar.disabled = !!bloqueiaDestino();
      aviso.textContent = '';
    }
    corrigir.onchange = transferir.onchange = () => atualizarModo(true);
    loja.onchange = () => atualizarModo();
    atualizarModo(true);
    form.onsubmit = async ev => {
      ev.preventDefault();
      if (!editor.open || !dados?.pode_vincular || fichaPessoa !== p || ocupado() || emCurso || !podeAcessar() ||
          bloqueiaDestino() || !form.reportValidity()) return;
      const transfer = transferir.checked;
      const destino = transfer ? loja.value : p.loja;
      if (transfer && !destinos.some(l => l.id === destino)) return;
      if (!transfer && inicio.value === p.inicio) { aviso.textContent = 'Nenhuma alteração informada.'; return; }
      if (motivo.value.trim().length < 10) { aviso.textContent = 'Informe uma justificativa de pelo menos 10 caracteres.'; return; }
      const t = sessao(), g = geracao, nav = navegacaoFicha(p);
      const payload = {p_pessoa:p.id,p_revisao:p.revisao,p_loja:destino,p_inicio:transfer ? hoje : inicio.value,p_motivo:motivo.value.trim()};
      emCurso = true; definirOcupado(true);
      for (const x of controls) x.disabled = true;
      aviso.textContent = 'Salvando alteração...';
      let ok = false, erro = '';
      try {
        const {data} = await post('/rest/v1/rpc/bigmais_exp_colaboradores_editar_vinculo_v1',payload,true);
        if (!vigente(t,g)) return;
        if (data?.id !== p.id || data.loja !== destino || data.inicio !== payload.p_inicio) throw Error('Gravação não confirmada.');
        ok = true;
      } catch (err) {
        if (vigente(t,g)) erro = (err.message || 'Não foi possível salvar.') + ' Atualize a ficha se houver divergência.';
      } finally {
        emCurso = false; definirOcupado(false);
        for (const x of controls) x.disabled = false;
        transferir.disabled = !destinos.length;
        if (editor.open && vigente(t,g)) { atualizarModo(); aviso.textContent = erro; }
        sync();
      }
      if (ok && vigente(t,g)) {
        fecharEditorVinculo();
        if (transfer && nav.loja === p.loja) nav.loja = destino;
        await carregar(nav.situacao,nav);
        if (sessao() === t && dados) {
          mensagem.textContent = transfer ? 'Transferência concluída.' : 'Data do vínculo atualizada.';
          atualizarAgenda?.();
        }
      }
    };
    editor.showModal();
    corrigir.focus();
  }
  function limparResumo() {
    geracaoResumo++;
    $('colFichaResumoDados').replaceChildren();
  }
  async function carregarResumo(p) {
    limparResumo();
    const t = sessao(),
      g = geracaoResumo,
      esc = escopo(),
      hoje = dados.hoje;
    const atual = () =>
      g === geracaoResumo &&
      sessao() === t &&
      ficha.open &&
      fichaAba === 'resumo' &&
      fichaPessoa === p &&
      !painel.hidden &&
      podeAcessar() &&
      escopo() === esc;
    const raiz = $('colFichaResumoDados');
    const criar = (tag, classe, txt) => {
      const n = document.createElement(tag);
      if (classe) n.className = classe;
      if (txt !== undefined) n.textContent = txt;
      return n;
    };
    const cards = criar('div', 'col-resumo-cards');
    const card = (label, valor) => {
      const c = criar('div', 'col-resumo-card'),
        v = criar('strong', '', valor);
      c.append(criar('span', '', label), v);
      cards.append(c);
      return v;
    };
    const podeJornada = jornadas.podeConsultar(),
      podeRegistro = registros.podeConsultar(),
      podeAgenda = podeRegistro && contexto()?.acoes?.includes('consultar_agenda');
    const carga = podeJornada ? card('Carga semanal líquida', 'Consultando…') : null;
    const dias = podeJornada ? card('Dias trabalhados', 'Consultando…') : null;
    card('Tempo no vínculo atual', portalTempoVinculoResumo(p, hoje));
    card('Situação', situacao(p));
    raiz.append(cards);
    function bloco(titulo) {
      const b = criar('div', 'col-resumo-bloco'),
        conteudo = criar('div', 'col-resumo-linhas');
      b.append(criar('h3', '', titulo), conteudo);
      raiz.append(b);
      return conteudo;
    }
    function linha(b, k, v) {
      const row = criar('div', 'col-resumo-linha');
      row.append(criar('span', '', k), criar('strong', '', v));
      b.append(row);
    }
    const info = bloco('Informações funcionais');
    linha(info, 'Início do vínculo', formatar(p.inicio));
    linha(info, 'Encerramento', p.fim ? formatar(p.fim) : 'Não registrado');
    const jornadaInfo = podeJornada ? criar('div', 'col-resumo-linhas') : null;
    if (jornadaInfo) info.append(jornadaInfo);
    const registrosInfo = podeRegistro ? criar('div', 'col-resumo-linhas') : null;
    if (registrosInfo) info.append(registrosInfo);
    if (jornadaInfo) linha(jornadaInfo, 'Jornada vigente', 'Consultando…');
    if (registrosInfo) linha(registrosInfo, 'Registros autorizados', 'Consultando…');
    const agendaInfo = podeAgenda ? bloco('Próximos compromissos · 30 dias') : null;
    if (agendaInfo) agendaInfo.append(criar('p', 'nota', 'Consultando agenda…'));
    const tarefas = [];
    if (podeJornada)
      tarefas.push(
        (async () => {
          try {
            const { data } = await post(
              '/rest/v1/rpc/bigmais_exp_colaboradores_jornada_listar_v1',
              { p_pessoa: p.id },
              true
            );
            if (!atual()) return;
            const d = portalValidarJornadaReal(data, p),
              v = portalJornadaVigenteResumo(p, d);
            carga.textContent = v
              ? Math.floor(v.minutos / 60) + 'h' + String(v.minutos % 60).padStart(2, '0')
              : 'Não cadastrada';
            dias.textContent = v ? String(v.dias.length) + ' por semana' : '—';
            jornadaInfo.replaceChildren();
            linha(
              jornadaInfo,
              'Jornada vigente',
              v
                ? v.dias
                    .slice()
                    .sort((a, b) => a.dia - b.dia)
                    .map((x) => portalDiasJornada[x.dia - 1].slice(0, 3))
                    .join(', ')
                : 'Sem jornada vigente'
            );
            if (v) linha(jornadaInfo, 'Vigência desde', formatar(v.inicio));
          } catch {
            if (atual()) {
              carga.textContent = 'Indisponível';
              dias.textContent = '—';
              jornadaInfo.replaceChildren();
              linha(jornadaInfo, 'Jornada vigente', 'Consulta indisponível');
            }
          }
        })()
      );
    if (podeRegistro)
      tarefas.push(
        (async () => {
          let d;
          try {
            const { data } = await post(
              '/rest/v1/rpc/bigmais_exp_colaboradores_registros_listar_v1',
              { p_pessoa: p.id },
              true
            );
            if (!atual()) return;
            d = portalValidarRegistrosReais(data, p);
            registrosInfo.replaceChildren();
            if (d.acoes.includes('consultar_ferias_folgas')) {
              for (const [tipo, label] of [
                ['ferias', 'Próximas férias'],
                ['folga', 'Próxima folga'],
              ]) {
                const r = portalDescansoResumo(d.registros, tipo, d.hoje);
                linha(
                  registrosInfo,
                  label,
                  r
                    ? formatar(r.data_inicio) +
                        (r.data_fim && r.data_fim !== r.data_inicio
                          ? ' a ' + formatar(r.data_fim)
                          : '')
                    : d.registros.length === 200
                      ? 'Não localizado na consulta'
                      : 'Não programada'
                );
              }
            }
            const recentes = d.registros
              .filter(
                (r) =>
                  r.ciclo_atual === true &&
                  !['evento', 'descanso'].includes(
                    portalTiposRegistroReal.find((x) => x[0] === r.tipo)?.[2]
                  )
              )
              .sort((a, b) => Date.parse(b.criado_em) - Date.parse(a.criado_em));
            if (
              d.acoes.some((a) =>
                [
                  'consultar_registros_funcionais',
                  'consultar_advertencias',
                  'consultar_atestados',
                ].includes(a)
              )
            ) {
              const r = recentes[0];
              linha(
                registrosInfo,
                'Último registro funcional lançado',
                r
                  ? portalTiposRegistroReal.find((x) => x[0] === r.tipo)[1] +
                      ' · ' +
                      formatar(r.data_inicio)
                  : 'Nenhum na consulta'
              );
            }
            if (!registrosInfo.children.length)
              linha(
                registrosInfo,
                'Registros funcionais',
                'Consulta restrita às categorias autorizadas'
              );
          } catch {
            if (atual()) {
              registrosInfo.replaceChildren();
              linha(registrosInfo, 'Registros autorizados', 'Consulta indisponível');
              if (agendaInfo) agendaInfo.textContent = 'Consulta de compromissos indisponível.';
            }
            return;
          }
          if (!agendaInfo || !atual() || !d.acoes.includes('consultar_agenda')) {
            if (agendaInfo && atual())
              agendaInfo.textContent = 'Sem acesso à agenda deste colaborador.';
            return;
          }
          try {
            const fim = new Date(d.hoje + 'T00:00:00Z');
            fim.setUTCDate(fim.getUTCDate() + 29);
            const f = portalValidarFiltroAgenda(
              {
                inicio: d.hoje,
                fim: fim.toISOString().slice(0, 10),
                loja: p.loja,
                categoria: 'evento',
              },
              contexto()
            );
            const { data } = await post(
              '/rest/v1/rpc/bigmais_exp_agenda_operacional_listar_v1',
              f,
              true
            );
            if (!atual()) return;
            const agenda = portalValidarAgendaReal(data, f, contexto()),
              itens = portalCompromissosResumo(p, d.registros, agenda.itens);
            agendaInfo.replaceChildren();
            for (const i of itens) {
              const row = criar('div', 'col-resumo-compromisso');
              row.dataset.corRegistro = i.categoria;
              row.append(
                criar('strong', '', i.titulo),
                criar(
                  'span',
                  '',
                  formatar(i.inicio) +
                    (i.fim !== i.inicio ? ' a ' + formatar(i.fim) : '') +
                    ' · ' +
                    (i.hora_inicio ? i.hora_inicio + ' às ' + i.hora_fim : 'Dia inteiro')
                )
              );
              if (i.pode_editar && typeof editarEvento === 'function') {
                const acoes = criar('div', 'col-agenda-acoes');
                for (const [acao, rotulo] of [
                  ['editar', 'Editar evento'],
                  ['cancelar', 'Excluir evento'],
                ]) {
                  acoes.append(
                    botao(
                      rotulo,
                      () => {
                        if (atual() && !ocupado() && !emCurso)
                          editarEvento(i, acao, {
                            valida: () => atual() && itens.includes(i),
                            atualizar: async (aviso) => {
                              if (atual()) {
                                await carregarResumo(p);
                                if (aviso && ficha.open && fichaPessoa === p) {
                                  const msg = criar('p', 'nota', aviso);
                                  $('colFichaResumoDados').prepend(msg);
                                }
                              }
                            },
                          });
                      },
                      acao === 'cancelar'
                    )
                  );
                }
                row.append(acoes);
              }
              agendaInfo.append(row);
            }
            if (!itens.length)
              agendaInfo.append(
                criar('p', 'nota', 'Nenhum compromisso encontrado no período consultado.')
              );
            if (d.registros.length === 200 || agenda.itens.length === 2000)
              agendaInfo.append(
                criar('p', 'nota', 'Consulta limitada; confira a agenda completa.')
              );
            else if (itens.length === 5)
              agendaInfo.append(criar('p', 'nota', 'Até cinco próximos compromissos.'));
          } catch {
            if (atual()) agendaInfo.textContent = 'Consulta de compromissos indisponível.';
          }
        })()
      );
    await Promise.allSettled(tarefas);
  }
  function indicadores() {
    if (!dados) return;
    const equipe = dados.equipe
      .filter(ativo)
      .filter((p) => !filtro.value || p.loja === filtro.value);
    $('colKpiAtivos').textContent = equipe.length + (dados.equipe.length === 250 ? '+' : '');
    $('colKpiMotoristas').textContent =
      equipe.filter((p) => p.finalidades?.includes('motorista')).length +
      (dados.equipe.length === 250 ? '+' : '');
    for (const [id, cat] of [
      ['colKpiFerias', 'ferias'],
      ['colKpiFolgas', 'folga'],
    ])
      $(id).textContent = descansos
        ? descansos.filter((i) => i.categoria === cat && (!filtro.value || i.loja === filtro.value))
            .length
        : '—';
  }
  async function carregarDescansos(t, g) {
    if (!contexto()?.acoes?.includes('consultar_agenda')) return;
    try {
      const p = portalMesAgenda(dados.hoje),
        f = portalValidarFiltroAgenda({ ...p, loja: '', categoria: 'todos' }, contexto());
      const { data } = await post('/rest/v1/rpc/bigmais_exp_agenda_operacional_listar_v1', f, true);
      if (!vigente(t, g)) return;
      descansos = portalValidarAgendaReal(data, f, contexto()).itens.filter((i) =>
        ['ferias', 'folga'].includes(i.categoria)
      );
      indicadores();
      if (['ferias', 'folgas'].includes(aba)) render();
    } catch {
      if (vigente(t, g) && ['ferias', 'folgas'].includes(aba)) render();
    }
  }
  function podeAgendaLista() {
    return (
      podeAcessar() &&
      contexto()?.acoes?.includes('consultar_agenda') &&
      !painel.hidden &&
      assinatura === escopo()
    );
  }
  async function consultarAgendaLista(aviso = '') {
    if (aba !== 'agenda' || !dados || !podeAgendaLista() || ocupado() || emCurso) return;
    let f;
    const g = ++agendaGeracao,
      t = sessao(),
      esc = escopo();
    const atual = () =>
      vigente(t, geracao) &&
      g === agendaGeracao &&
      aba === 'agenda' &&
      podeAgendaLista() &&
      esc === escopo();
    agendaLista = null;
    agendaErro = '';
    pagina = 0;
    agendaConsultando = false;
    try {
      f = portalValidarFiltroAgenda(
        {
          inicio: $('colAgendaInicio').value,
          fim: $('colAgendaFim').value,
          loja: $('colAgendaLoja').value,
          categoria: $('colAgendaCategoria').value,
        },
        contexto()
      );
    } catch (err) {
      agendaErro = err.message;
      render();
      return;
    }
    agendaConsultando = true;
    render();
    try {
      const { data } = await post('/rest/v1/rpc/bigmais_exp_agenda_operacional_listar_v1', portalFiltroAgendaServidor(f), true);
      if (!atual()) return;
      agendaLista = portalAgendaExibicao(data, f, contexto());
      const select = $('colAgendaLoja');
      select.replaceChildren(new Option('Todas as lojas habilitadas', ''));
      for (const l of agendaLista.lojas) select.add(new Option(l.rotulo, l.id));
      select.value = f.p_loja || '';
      agendaErro = aviso;
    } catch (err) {
      if (atual()) agendaErro = err.message || 'Consulta de agenda indisponível.';
    } finally {
      if (atual()) {
        agendaConsultando = false;
        render();
      }
    }
  }
  function renderAgendaLista() {
    $('colRealFiltros').hidden = true;
    $('colAgendaFiltros').hidden = false;
    $('colRealPaginacao').hidden = !agendaLista || !agendaLista.itens.length;
    $('colRealResumo').textContent = agendaLista
      ? agendaLista.itens.length +
        ' ocorrência(s) no período · ' +
        formatar(agendaLista.inicio) +
        ' a ' +
        formatar(agendaLista.fim)
      : 'Agenda do setor';
    $('colRealPagina').textContent = '';
    if (agendaConsultando) lista.textContent = 'Consultando agenda…';
    else if (!agendaLista)
      lista.textContent = agendaErro || 'Selecione o período e consulte a agenda.';
    else {
      const itens = agendaLista.itens;
      pagina = Math.min(pagina, Math.max(0, Math.ceil(itens.length / 20) - 1));
      $('colRealPagina').textContent =
        'Página ' + (pagina + 1) + ' de ' + Math.max(1, Math.ceil(itens.length / 20));
      if (agendaErro) {
        const p = document.createElement('p');
        p.className = 'nota';
        p.textContent = agendaErro;
        lista.append(p);
      }
      if (itens.length) {
        const origem = agendaLista,
          g = agendaGeracao,
          t = sessao();
        lista.append(
          portalTabelaAgendaReal(
            itens.slice(pagina * 20, (pagina + 1) * 20),
            origem.lojas,
            (i, acao) => {
              const valida = () =>
                sessao() === t &&
                agendaGeracao === g &&
                aba === 'agenda' &&
                podeAgendaLista() &&
                agendaLista === origem &&
                origem.itens.includes(i);
              if (valida() && !ocupado() && !emCurso)
                editarEvento?.(i, acao, { valida, atualizar: consultarAgendaLista });
            },
            (i) => {
              const valida = () =>
                sessao() === t && agendaGeracao === g && aba === 'agenda' &&
                podeAgendaLista() && agendaLista === origem && origem.itens.includes(i);
              if(valida() && !ocupado())
                detalharEvento?.(i,{valida,lojas:origem.lojas,atualizar:consultarAgendaLista});
            }
          )
        );
      } else {
        const p = document.createElement('p');
        p.className = 'nota';
        p.textContent = 'Nenhum evento, férias, folga ou feriado no período selecionado.';
        lista.append(p);
      }
      if (itens.filter(i=>i.categoria !== 'feriado').length === 2000) {
        const p = document.createElement('p');
        p.className = 'nota';
        p.textContent = 'Consulta limitada a 2.000 ocorrências. Reduza o período.';
        lista.append(p);
      }
    }
    sync();
  }
  $('colAgendaFiltros').onsubmit = (ev) => {
    ev.preventDefault();
    consultarAgendaLista();
  };
  $('colAgendaNovo').onclick = () => abrirNovoEvento();
  function selecionarAba(k, retomar = null) {
    if (!dados || ocupado() || emCurso) return;
    const b = painel.querySelector('[data-col-aba="' + k + '"]');
    if (!b || b.hidden) return;
    if (k === aba) return;
    if (aba === 'ferias') {feriasConsulta++;feriasLista=null;feriasCarregando=false;feriasErro='';}
    if (aba === 'agenda') {
      agendaGeracao++;
      agendaConsultando = false;
      agendaLista = null;
      agendaErro = '';
    }
    aba = k;
    pagina = 0;
    if(k==='ferias') {
      $('colFeriasLoja').replaceChildren(new Option('Todas as lojas autorizadas',''));
      for(const l of dados.lojas)$('colFeriasLoja').add(new Option(l.rotulo,l.id));
      $('colFeriasLoja').value=filtro.value;
      render();return consultarFerias();
    }
    if (k === 'agenda') {
      if (!$('colAgendaInicio').value) {
        const p = portalMesAgenda(dados.hoje);
        $('colAgendaInicio').value = p.inicio;
        $('colAgendaFim').value = p.fim;
        $('colAgendaLoja').replaceChildren(new Option('Todas as lojas habilitadas', ''));
        for (const l of dados.lojas) $('colAgendaLoja').add(new Option(l.rotulo, l.id));
        $('colAgendaLoja').value = filtro.value;
      }
      if (retomar) {
        try {
          const f = portalValidarFiltroAgenda({inicio:retomar.agendaInicio,fim:retomar.agendaFim,
            loja:retomar.agendaLoja || '',categoria:retomar.agendaCategoria},contexto());
          $('colAgendaInicio').value=f.p_inicio;
          $('colAgendaFim').value=f.p_fim;
          $('colAgendaLoja').value=f.p_loja || '';
          $('colAgendaCategoria').value=f.p_categoria;
        } catch {}
      }
      render();
      return consultarAgendaLista();
    }
    render();
  }
  for (const b of painel.querySelectorAll('[data-col-aba]'))
    b.onclick = () => selecionarAba(b.dataset.colAba);
  function feriasFiltradas() {
    const normal = v => String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const busca=normal($('colFeriasBusca').value.trim()), loja=$('colFeriasLoja').value, status=$('colFeriasStatus').value;
    const inicio=$('colFeriasInicio').value, fim=$('colFeriasFim').value;
    return (feriasLista||[]).filter(i=>(!busca||normal(i.nome+' '+(i.chapa||'')).includes(busca))&&
      (!loja||i.loja===loja)&&(status==='todos'||i.ferias_marcadas===(status==='marcadas'))&&
      (!inicio||i.fim>=inicio)&&(!fim||i.inicio<=fim))
      .sort((a,b)=>{
        // Em andamento, próximas e por último encerradas. Sempre a partir do dia atual.
        const hoje=dados?.hoje||new Date().toLocaleDateString('en-CA');
        const classe=x=>x.fim<hoje?2:x.inicio<=hoje?0:1;
        const ca=classe(a),cb=classe(b);
        if(ca!==cb)return ca-cb;
        const datas=ca===2?b.fim.localeCompare(a.fim):a.inicio.localeCompare(b.inicio);
        return datas||a.nome.localeCompare(b.nome,'pt-BR');
      });
  }
  async function consultarFerias() {
    if(!dados||aba!=='ferias'||!podeAcessar()||!contexto()?.acoes?.includes('consultar_ferias_folgas'))return;
    const t=sessao(),g=geracao,n=++feriasConsulta;
    feriasLista=null;feriasCarregando=true;feriasErro='';render();
    try{
      const {data}=await post('/rest/v1/rpc/bigmais_exp_colaboradores_ferias_relatorio_v1',{p_pessoa:null,p_loja:null},true);
      if(!vigente(t,g)||n!==feriasConsulta||aba!=='ferias')return;
      feriasLista=portalValidarRelatorioFerias(data,contexto());
    }catch(err){if(vigente(t,g)&&n===feriasConsulta)feriasErro=err.message||'Consulta indisponível.';}
    finally{if(vigente(t,g)&&n===feriasConsulta&&aba==='ferias'){feriasCarregando=false;render();}}
  }
  function imprimirFerias(itens, titulo, detalhe){
    if(!podeAcessar()||assinatura!==escopo()||ocupado()||emCurso||aba!=='ferias'||!feriasLista||
      !contexto()?.acoes?.includes('consultar_ferias_folgas'))return;
    try{portalImprimirFerias(itens,titulo,detalhe);}catch(err){mensagem.textContent=err.message;}
  }
  function renderFerias(){
    $('colRealFiltros').hidden=true;
    $('colRealPaginacao').hidden=true;
    $('colRealResumo').textContent='';
    if(!contexto()?.acoes?.includes('consultar_ferias_folgas')){lista.textContent='Consulta de férias não autorizada.';sync();return;}
    if(feriasCarregando||!feriasLista){lista.textContent=feriasErro||(feriasCarregando?'Consultando férias...':'Atualize para consultar as férias.');sync();return;}
    const inicio=$('colFeriasInicio').value,fim=$('colFeriasFim').value;
    if(inicio&&fim&&inicio>fim){lista.textContent='A data final deve ser igual ou posterior à inicial.';sync();$('colFeriasImprimir').disabled=true;return;}
    const itens=feriasFiltradas(),total=itens.length,paginas=Math.max(1,Math.ceil(total/10));
    pagina=Math.min(pagina,paginas-1);
    $('colRealResumo').textContent=new Set(itens.map(i=>i.pessoa)).size+' colaborador(es) · '+total+' período(s) · '+itens.filter(i=>i.ferias_marcadas).length+' marcado(s)';
    $('colRealPagina').textContent='Página '+(pagina+1)+' de '+paginas+' · '+total+' período(s)';
    $('colRealPaginacao').hidden=total<=10;
    if(!total){lista.textContent='Nenhum período de férias nos filtros selecionados.';sync();return;}
    const [t,body]=tabela(['Colaborador / chapa','Loja do registro','Início','Fim','Dias','Confirmação','Ações']);
    for(const i of itens.slice(pagina*10,(pagina+1)*10)){
      const tr=body.insertRow();
      for(const v of [i.nome+(i.chapa?' · '+i.chapa:''),i.loja_rotulo,formatar(i.inicio),formatar(i.fim),i.dias])tr.insertCell().textContent=v;
      const estado=badge(i.ferias_marcadas?'Marcadas':'Não marcadas','ferias');
      estado.classList.add('col-ferias-status');estado.dataset.confirmado=String(i.ferias_marcadas);
      tr.insertCell().append(estado);
      const td=tr.insertCell();td.className='col-ferias-acoes';
      td.append(botao('Imprimir individual',()=>imprimirFerias(feriasLista.filter(x=>x.pessoa===i.pessoa),'Relatório individual de férias',i.nome+' · Todos os períodos autorizados')));
      const p=dados.equipe.find(x=>x.id===i.pessoa&&x.loja===i.loja);
      if(p&&registros.podeConsultar())td.append(botao('Registros',()=>abrirFicha(p,'registros','descanso')));
    }
    lista.append(t);sync();
  }
  $('colFeriasFiltros').onsubmit=ev=>{ev.preventDefault();pagina=0;render();};
  for(const id of ['colFeriasBusca','colFeriasLoja','colFeriasStatus','colFeriasInicio','colFeriasFim'])
    $(id).addEventListener(id==='colFeriasBusca'?'input':'change',()=>{if(aba==='ferias'){pagina=0;render();}});
  $('colFeriasAtualizar').onclick=()=>consultarFerias();
  $('colFeriasImprimir').onclick=()=>{
    const a=$('colFeriasInicio').value,b=$('colFeriasFim').value;if(a&&b&&a>b)return;
    imprimirFerias(feriasFiltradas(),'Relatório geral de férias','Todos os períodos que atendem aos filtros selecionados');
  };
  function render() {
    if (!dados) return;
    lista.replaceChildren();
    indicadores();
    $('colAgendaFiltros').hidden = aba !== 'agenda';
    $('colPessoasFiltros').hidden = aba !== 'pessoas';
    $('colFeriasFiltros').hidden = aba !== 'ferias';
    if(aba==='ferias'){renderFerias();return;}
    if (aba === 'agenda') {
      renderAgendaLista();
      return;
    }
    const descanso = ['ferias', 'folgas'].includes(aba);
    const candidatos = aba === 'pessoas';
    $('colRealFiltros').hidden = candidatos;
    $('colRealPaginacao').hidden = descanso && descansos !== null;
    if (candidatos) {
      const resultado = portalPaginaPessoasCadastradas(pessoasFiltradas(), pagina);
      pagina = resultado.pagina;
      $('colRealResumo').textContent =
        resultado.total + ' de ' + dados.candidatos.length + ' funcionário(s) disponíveis para vinculação';
      $('colRealPagina').textContent = 'Página ' + (pagina + 1) + ' de ' + resultado.paginas +
        ' · ' + resultado.total + ' registro(s)';
      $('colRealPaginacao').hidden = resultado.total === 0;
      if (!resultado.total) {
        lista.textContent = 'Nenhum funcionário encontrado nos filtros selecionados.';
        sync();
        return;
      }
      const [t, body] = tabela(['Nome / chapa', 'Cargo funcional', 'Ação']);
      for (const p of resultado.itens) {
        const tr = body.insertRow();
        tr.insertCell().textContent = p.nome + (p.chapa ? ' · ' + p.chapa : '');
        tr.insertCell().textContent = p.cargo || '—';
        tr.insertCell().append(
          botao('Vincular', () => {
            pessoa.value = p.id;
            selecionarPessoa();
            $('colRealVincular').scrollIntoView({ block: 'start' });
          })
        );
      }
      lista.append(t);
      sync();
      return;
    }
    const itens = filtrados();
    if (descanso && descansos !== null) {
      const cat = aba === 'ferias' ? 'ferias' : 'folga';
      const nomes = new Set(itens.map((p) => p.nome + '|' + p.loja));
      const linhas = descansos.filter(
        (i) => i.categoria === cat && nomes.has(i.nome + '|' + i.loja)
      ).sort((a,b)=>{
        // Vigentes primeiro, depois próximos; históricos ao final por proximidade.
        const hoje=dados.hoje;
        const ordem=x=>x.fim<hoje?2:x.inicio<=hoje?0:1;
        const ca=ordem(a),cb=ordem(b);
        return ca-cb||(ca===2?b.fim.localeCompare(a.fim):a.inicio.localeCompare(b.inicio))
          ||a.nome.localeCompare(b.nome,'pt-BR');
      });
      $('colRealResumo').textContent = linhas.length + ' ocorrência(s) neste mês';
      const [t, body] = tabela(['Colaborador', 'Loja', 'Início', 'Fim', 'Ação']);
      for (const i of linhas) {
        const tr = body.insertRow();
        for (const v of [i.nome, rotulo(i.loja), formatar(i.inicio), formatar(i.fim)])
          tr.insertCell().textContent = v;
        const matches = dados.equipe.filter((p) => p.nome === i.nome && p.loja === i.loja);
        const td = tr.insertCell();
        if (matches.length === 1 && registros.podeConsultar())
          td.append(botao('Registros', () => abrirFicha(matches[0], 'registros', 'descanso')));
      }
      if (linhas.length) lista.append(t);
      else lista.textContent = 'Nenhum descanso no mês para a seleção atual.';
      sync();
      return;
    }
    pagina = Math.min(pagina, Math.max(0, Math.ceil(itens.length / 15) - 1));
    $('colRealResumo').textContent =
      itens.length +
      ' registro(s) no filtro' +
      (aba === 'registros'
        ? ' · Abra os registros do colaborador'
        : descanso
          ? ' · Consulte os descansos na ficha individual'
          : '');
    if (!itens.length) lista.textContent = 'Nenhum colaborador nesta seleção.';
    else {
      const [table, body] = tabela([
        'Nome / chapa',
        'Loja',
        'Cargo funcional',
        'Vínculos',
        'Situação',
        'Ação',
      ]);
      for (const p of itens.slice(pagina * 15, (pagina + 1) * 15)) {
        const tr = body.insertRow(),
          td = tr.insertCell(),
          nome = document.createElement('strong');
        nome.textContent = p.nome;
        td.append(nome);
        if (p.chapa) {
          const chapa = document.createElement('small');
          chapa.className = 'col-equipe-chapa';
          chapa.textContent = p.chapa;
          td.append(chapa);
        }
        tr.insertCell().textContent = rotulo(p.loja);
        tr.insertCell().textContent = p.cargo || '—';
        const vs = document.createElement('div');
        vs.className = 'col-equipe-vinculos';
        for (const v of portalFinalidadesEfetivas(p)) vs.append(badge(labelsVinculo[v], v));
        tr.insertCell().append(vs);
        tr.insertCell().append(badge(situacao(p), ativo(p) ? 'ativo' : 'inativo'));
        tr.insertCell().append(
          botao(aba === 'equipe' ? 'Abrir ficha' : 'Registros', () =>
            abrirFicha(p, aba === 'equipe' ? 'resumo' : 'registros', descanso ? 'descanso' : '')
          )
        );
      }
      lista.append(table);
    }
    $('colRealPagina').textContent =
      'Página ' + (pagina + 1) + ' de ' + Math.max(1, Math.ceil(itens.length / 15));
    sync();
  }

  function selecionarPessoa() {
    const p = dados?.candidatos.find((x) => x.id === pessoa.value);
    loja.replaceChildren(new Option('Selecione uma loja', ''));
    for (const id of p?.lojas || []) loja.add(new Option(rotulo(id), id));
    if (p?.lojas.length === 1) loja.value = p.lojas[0];
    sync();
  }

  function montar(d) {
    dados = portalValidarEquipeColaboradores(d, contexto());
    filtro.replaceChildren(new Option('Todas as lojas habilitadas', ''));
    for (const l of d.lojas) filtro.add(new Option(l.rotulo, l.id));
    $('colPessoasLoja').replaceChildren(new Option('Todas as lojas habilitadas', ''));
    for (const l of d.lojas) $('colPessoasLoja').add(new Option(l.rotulo, l.id));
    const cargos = [...new Set(d.candidatos.map(p => p.cargo).filter(c => c?.trim()))]
      .sort((a,b) => a.localeCompare(b,'pt-BR'));
    $('colPessoasCargo').replaceChildren(new Option('Todos os cargos', ''));
    for (const cargo of cargos) $('colPessoasCargo').add(new Option(cargo, 'cargo:' + cargo));
    if (d.candidatos.some(p => !p.cargo?.trim())) $('colPessoasCargo').add(new Option('Sem cargo', 'sem-cargo'));
    pessoa.replaceChildren(new Option('Selecione um funcionário', ''));
    for (const p of d.candidatos)
      pessoa.add(
        new Option(
          p.nome + (p.chapa ? ' · ' + p.chapa : '') + ' · ' + (p.cargo || 'Sem cargo'),
          p.id
        )
      );
    $('colRealVincular').hidden = true;
    $('colRealLimite').textContent =
      d.equipe.length === 250 || d.candidatos.length === 250
        ? 'A consulta está limitada a 250 registros por lista.'
        : '';
    selecionarPessoa();
    render();
  }

  function estadoPessoas() {
    return {aba:'pessoas',pessoasBusca:$('colPessoasBusca').value,
      pessoasLoja:$('colPessoasLoja').value,pessoasCargo:$('colPessoasCargo').value,pessoasPagina:pagina};
  }

  async function carregar(situacao = 'ativos', retomar = null) {
    if (!podeAcessar() || painel.hidden || ocupado() || emCurso) return;
    limpar();
    assinatura = escopo();
    const t = sessao(),
      g = geracao;
    emCurso = true;
    definirOcupado(true);
    mensagem.textContent = 'Consultando equipe...';
    try {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_colaboradores_equipe_visual_v1',
        {},
        true
      );
      if (!vigente(t, g)) return;
      $('colRealSituacao').value = typeof situacao === 'string' ? situacao : 'ativos';
      montar(data);
      if (retomar) {
        for (const [id,k] of [['colRealSituacao','situacao'],['colRealFiltro','loja'],['colRealTipoVinculo','vinculo']]) {
          const f = $(id);
          if ([...f.options].some(o=>o.value===retomar[k])) f.value=retomar[k];
        }
        if (retomar.aba === 'pessoas') {
          $('colPessoasBusca').value = retomar.pessoasBusca || '';
          for (const [id,k] of [['colPessoasLoja','pessoasLoja'],['colPessoasCargo','pessoasCargo']]) {
            const campo = $(id);
            if ([...campo.options].some(o => o.value === retomar[k])) campo.value = retomar[k];
          }
        }
        render();
      }
      mensagem.textContent = '';
      carregarDescansos(t, g);
    } catch (err) {
      if (vigente(t, g)) mensagem.textContent = err.message || 'Consulta indisponível.';
    } finally {
      emCurso = false;
      definirOcupado(false);
      sync();
    }
    if (retomar && vigente(t,g) && dados) {
      if (['equipe','ferias','folgas','agenda','pessoas','registros'].includes(retomar.aba))
        await selecionarAba(retomar.aba, retomar);
      if (aba === 'pessoas' && vigente(t,g) && Number.isInteger(retomar.pessoasPagina)) {
        pagina = retomar.pessoasPagina;
        render();
      }
      if (vigente(t,g) && !ocupado() && !emCurso) {
        const p = dados.equipe.find(x=>x.id===retomar.fichaId);
        let k = retomar.fichaAba;
        if (!['resumo','jornada','registros','historico'].includes(k) ||
            (k==='jornada' && !jornadas.podeConsultar()) || (k==='registros' && !registros.podeConsultar()) ||
            (k==='historico' && !dados.pode_vincular)) k='resumo';
        if (p) abrirFicha(p,k);
      }
    }
  }

  $('colRealAtualizar').onclick = () =>
    aba === 'agenda' ? consultarAgendaLista() : aba === 'pessoas' ?
      carregar($('colRealSituacao').value, estadoPessoas()) : carregar($('colRealSituacao').value);
  $('colRealSituacao').onchange = () => {
    if (dados) {
      pagina = 0;
      render();
    }
  };
  filtro.onchange = () => {
    if (dados) {
      pagina = 0;
      render();
    }
  };
  $('colRealBusca').oninput = () => {
    if (dados) {
      pagina = 0;
      render();
    }
  };
  $('colRealTipoVinculo').onchange = () => {
    if (dados) {
      pagina = 0;
      render();
    }
  };
  for (const id of ['colPessoasBusca','colPessoasLoja','colPessoasCargo']) {
    $(id).addEventListener(id === 'colPessoasBusca' ? 'input' : 'change', () => {
      if (!dados || aba !== 'pessoas') return;
      pagina = 0;
      render();
    });
  }
  pessoa.onchange = selecionarPessoa;
  loja.onchange = sync;
  $('colRealAnterior').onclick = () => {
    if (dados && pagina > 0) {
      pagina--;
      render();
    }
  };
  $('colRealProxima').onclick = () => {
    if (
      dados &&
      (pagina + 1) * tamanhoPagina() <
        totalPaginavel()
    ) {
      pagina++;
      render();
    }
  };
  $('colRealForm').onsubmit = async (e) => {
    e.preventDefault();
    const p = dados?.candidatos.find((x) => x.id === pessoa.value),
      l = loja.value;
    if (!podeAcessar() || ocupado() || emCurso || !dados?.pode_vincular || !p?.lojas.includes(l))
      return;
    if (
      !confirm(
        'Vincular ' +
          p.nome +
          ' à equipe de ' +
          rotulo(l) +
          '? A conta, tarifas e demais atuações serão preservadas.'
      )
    )
      return;
    const t = sessao(),
      g = geracao;
    let atualizar = false;
    emCurso = true;
    definirOcupado(true);
    mensagem.textContent = 'Registrando vínculo...';
    try {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_colaboradores_vincular_existente_v1',
        {
          p_pessoa: p.id,
          p_loja: l,
          p_revisao: p.revisao,
        },
        true
      );
      if (!vigente(t, g)) return;
      if (data?.id !== p.id || data.loja !== l) throw Error('Vínculo não confirmado.');
      atualizar = true;
    } catch (err) {
      if (vigente(t, g)) {
        limpar();
        mensagem.textContent =
          (err.message || 'Não foi possível confirmar o vínculo.') +
          ' Atualize antes de tentar novamente.';
      }
    } finally {
      emCurso = false;
      definirOcupado(false);
      sync();
    }
    if (atualizar && vigente(t, g)) await carregar($('colRealSituacao').value, estadoPessoas());
  };
  async function alterarVinculo(p, acao) {
    if (
      !podeAcessar() ||
      ocupado() ||
      emCurso ||
      !dados?.pode_vincular ||
      !dados.equipe.includes(p)
    )
      return;
    const encerrar = acao === 'encerrar';
    if (
      !confirm(
        (encerrar ? 'Encerrar' : 'Reativar') +
          ' o vínculo setorial de ' +
          p.nome +
          '? As demais atuações e acessos serão preservados.'
      )
    )
      return;
    const t = sessao(),
      g = geracao;
    let atualizar = false;
    emCurso = true;
    definirOcupado(true);
    mensagem.textContent = 'Atualizando vínculo...';
    try {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_colaboradores_situacao_vinculo_v1',
        {
          p_pessoa: p.id,
          p_revisao: p.revisao,
          p_acao: acao,
        },
        true
      );
      if (!vigente(t, g)) return;
      if (data?.id !== p.id || data.acao !== acao) throw Error('Alteração não confirmada.');
      atualizar = true;
    } catch (err) {
      if (vigente(t, g)) {
        limpar();
        mensagem.textContent =
          (err.message || 'Não foi possível confirmar a alteração.') + ' Atualize a equipe.';
      }
    } finally {
      emCurso = false;
      definirOcupado(false);
      sync();
    }
    if (atualizar && vigente(t, g)) await carregar(encerrar ? 'todos' : 'ativos');
  }
  function limparNovo() {
    if (novoDialog.open) novoDialog.close();
    novoForm.reset();
    $('colNovoCargo').replaceChildren();
    $('colNovoLoja').replaceChildren();
    $('colNovoDescricao').textContent = '';
    $('colNovoMsg').textContent = '';
  }
  function descreverCargo() {
    $('colNovoDescricao').textContent =
      dados?.cargos.find((c) => c.id === $('colNovoCargo').value)?.descricao || '';
  }
  $('colRealNovo').onclick = () => {
    if (!podeAcessar() || ocupado() || emCurso || !dados?.pode_vincular) return;
    limparNovo();
    $('colNovoCargo').add(new Option('Selecione um cargo', ''));
    for (const c of dados.cargos) $('colNovoCargo').add(new Option(c.nome, c.id));
    $('colNovoLoja').add(new Option('Selecione a loja', ''));
    for (const l of dados.lojas) $('colNovoLoja').add(new Option(l.rotulo, l.id));
    if (dados.lojas.length === 1) $('colNovoLoja').value = dados.lojas[0].id;
    novoDialog.showModal();
    sync();
  };
  $('colNovoCargo').onchange = descreverCargo;
  $('colNovoCpf').addEventListener('input', () => portalMascaraCPF($('colNovoCpf')));
  $('colNovoTelefone').addEventListener('input', () => portalMascaraTelefone($('colNovoTelefone')));
  $('colNovoCancelar').onclick = () => {
    if (!emCurso) limparNovo();
  };
  novoDialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (!emCurso) limparNovo();
  });
  novoForm.onsubmit = async (e) => {
    e.preventDefault();
    if (!podeAcessar() || ocupado() || emCurso || !dados?.pode_vincular || !novoDialog.open) return;
    let payload;
    try {
      payload = portalPrepararColaboradorSetorial(
        {
          nome: $('colNovoNome').value,
          chapa: $('colNovoChapa').value,
          cpf: $('colNovoCpf').value,
          telefone: $('colNovoTelefone').value,
          cargo: $('colNovoCargo').value,
          loja: $('colNovoLoja').value,
        },
        dados
      );
    } catch (err) {
      $('colNovoMsg').textContent = err.message;
      return;
    }
    const t = sessao(),
      g = geracao;
    let atualizar = false;
    emCurso = true;
    definirOcupado(true);
    $('colNovoMsg').textContent = 'Cadastrando colaborador...';
    try {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_colaboradores_criar_setorial_v1',
        payload,
        true
      );
      if (!vigente(t, g)) return;
      if (typeof data?.id !== 'string' || data.loja !== payload.p_loja)
        throw Error('Cadastro não confirmado.');
      limparNovo();
      atualizar = true;
    } catch (err) {
      if (vigente(t, g)) {
        limpar();
        mensagem.textContent =
          (err.message || 'Não foi possível confirmar o cadastro.') +
          ' Atualize a equipe antes de tentar novamente.';
      }
    } finally {
      emCurso = false;
      definirOcupado(false);
      sync();
    }
    if (atualizar && vigente(t, g)) await carregar();
  };
  function modosRapidos() {
    return podeAcessar() && registros.podeConsultar()
      ? portalModosRegistroRapido(contexto()?.acoes || [])
      : [];
  }
  function podeNovoEvento() {
    return modosRapidos().includes('evento');
  }
  function fecharNovoEvento() {
    geracaoRapida++;
    dadosRapidos = null;
    assinaturaRapida = '';
    consultaRapida = false;
    modoRapido = '';
    if (rapido.open) rapido.close();
    $('colEventoPessoa').replaceChildren();
    $('colEventoModo').replaceChildren();
    $('colEventoMsg').textContent = '';
  }
  function syncRapido() {
    if (!rapido.open) return;
    const modos = modosRapidos();
    if (!modos.length || (modoRapido === 'evento' && !modos.includes('evento')) ||
        assinaturaRapida !== escopo()) {
      fecharNovoEvento();
      return;
    }
    const bloqueado = ocupado() || consultaRapida;
    $('colEventoModo').disabled = bloqueado;
    $('colEventoPessoa').disabled = bloqueado;
    $('colEventoAbrir').disabled =
      bloqueado || !$('colEventoPessoa').value || !modos.includes($('colEventoModo').value);
    $('colEventoFechar').disabled = false;
  }
  async function abrirCadastroRapido(modo = '') {
    const modos = modosRapidos();
    if (!modos.length || (modo && !modos.includes(modo)) || (!modo && painel.hidden) ||
        ocupado() || emCurso || consultaRapida) return;
    fecharNovoEvento();
    modoRapido = modo;
    assinaturaRapida = escopo();
    const t = sessao(), g = geracaoRapida;
    const tipos = $('colEventoModo');
    tipos.replaceChildren(...modos.filter((k) => !modo || k === modo).map((k) =>
      new Option(k === 'evento' ? 'Evento na agenda' : 'Registro funcional', k)
    ));
    $('colEventoModoWrap').hidden = !!modo || tipos.options.length === 1;
    $('colEventoRapidoTitulo').textContent = modo === 'evento' ? 'Novo evento' : 'Novo registro ou evento';
    $('colEventoRapidoNota').textContent = 'Selecione o colaborador e continue para o cadastro.';
    consultaRapida = true;
    rapido.showModal();
    $('colEventoMsg').textContent = 'Consultando colaboradores...';
    syncRapido();
    try {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_colaboradores_equipe_visual_v1', {}, true
      );
      if (t !== sessao() || g !== geracaoRapida || !rapido.open ||
          !modosRapidos().includes(tipos.value) || assinaturaRapida !== escopo()) return;
      const d = portalValidarEquipeColaboradores(data, contexto());
      dadosRapidos = d.equipe.filter(
        (p) => p.situacao === 'Ativo' && p.inicio <= d.hoje && (!p.fim || p.fim > d.hoje)
      );
      const select = $('colEventoPessoa');
      select.replaceChildren(new Option('Selecione um colaborador', ''));
      for (const p of dadosRapidos)
        select.add(new Option(p.nome + ' · ' + (d.lojas.find((l) => l.id === p.loja)?.rotulo || p.loja), p.id));
      if (dadosRapidos.length === 1) select.selectedIndex = 1;
      $('colEventoMsg').textContent = dadosRapidos.length ? '' : 'Nenhum colaborador vigente nas lojas habilitadas.';
    } catch (err) {
      if (g === geracaoRapida && rapido.open)
        $('colEventoMsg').textContent = err.message || 'Consulta indisponível.';
    } finally {
      if (g === geracaoRapida) {
        consultaRapida = false;
        syncRapido();
      }
    }
  }
  function abrirNovoEvento() {
    return abrirCadastroRapido('evento');
  }
  $('colRegistroRapidoNovo').onclick = () => abrirCadastroRapido();
  $('colEventoModo').onchange = syncRapido;
  $('colEventoPessoa').onchange = syncRapido;
  $('colEventoFechar').onclick = fecharNovoEvento;
  rapido.addEventListener('cancel', (ev) => {
    ev.preventDefault();
    fecharNovoEvento();
  });
  $('colEventoAbrir').onclick = () => {
    const modo = $('colEventoModo').value;
    if (!modosRapidos().includes(modo) || ocupado() || consultaRapida ||
        !rapido.open || assinaturaRapida !== escopo()) return;
    const p = dadosRapidos?.find((x) => x.id === $('colEventoPessoa').value);
    if (!p) return;
    fecharNovoEvento();
    registros.abrir(p, modo === 'evento' ? 'evento' : '', modo === 'evento' ? true : 'registro');
  };
  return {
    carregar,
    limpar,
    sync,
    estadoNavegacao: () => dados ? {aba,situacao:$('colRealSituacao').value,loja:filtro.value,vinculo:$('colRealTipoVinculo').value,
      ...(aba==='pessoas' ? estadoPessoas() : {}),
      ...(aba==='agenda' ? {agendaInicio:$('colAgendaInicio').value,agendaFim:$('colAgendaFim').value,agendaLoja:$('colAgendaLoja').value,agendaCategoria:$('colAgendaCategoria').value} : {}),
      ...(ficha.open && fichaPessoa ? {fichaId:fichaPessoa.id,fichaAba} : {})} : null,
    abrirNovoEvento,
    atualizarAgenda: () => {
      if (aba === 'agenda') return consultarAgendaLista();
    },
  };
}
