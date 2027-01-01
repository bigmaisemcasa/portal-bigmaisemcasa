'use strict';

// Contratos de resposta da API e dependências dos controles de permissões.
// Os catálogos, a política de concessão e o acesso aos controles são fornecidos pelo controlador.

function portalValidarContextoAcesso(d, acKeys) {
  const fail = (reason) => {
    throw Error('Contexto de acesso inválido (55): ' + reason + '.');
  };
  if (!d || typeof d !== 'object' || Array.isArray(d)) fail('resposta da API não é um objeto');
  if (!['admin', 'atendimento', 'financeiro'].includes(d.perfil)) fail('perfil não reconhecido');
  if (!Array.isArray(d.acoes)) fail('lista de permissões ausente');
  if (d.acoes.some((x) => typeof x !== 'string' || !acKeys.includes(x)))
    fail('permissão não reconhecida nesta versão');
  if (new Set(d.acoes).size !== d.acoes.length) fail('permissões duplicadas');
  if (typeof d.escopo_global !== 'boolean')
    fail('escopo global ausente; confira a função de contexto do SQL 46');
  if (
    !Array.isArray(d.lojas) ||
    d.lojas.some(
      (l) =>
        !l ||
        typeof l.id !== 'string' ||
        !l.id.trim() ||
        typeof l.rotulo !== 'string' ||
        !l.rotulo.trim()
    )
  )
    fail('lista de lojas inválida');
  if (
    new Set(d.lojas.map((l) => l.id)).size !== d.lojas.length ||
    new Set(d.lojas.map((l) => l.rotulo)).size !== d.lojas.length
  )
    fail('lojas duplicadas');
  return { ...d, gerenciar: d.perfil === 'admin' && d.acoes.includes('gerenciar_usuarios') };
}

function portalValidarContasAcesso(d, acKeys, acNames) {
  const uid = (x) =>
    typeof x === 'string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
  const validActions = (a) =>
    Array.isArray(a) && a.every((x) => acKeys.includes(x)) && new Set(a).size === a.length;
  if (
    !d ||
    !['contas', 'pendentes', 'lojas', 'perfis'].every((k) => Array.isArray(d[k])) ||
    d.contas.some(
      (r) =>
        !uid(r.auth_id) ||
        typeof r.nome !== 'string' ||
        typeof r.email !== 'string' ||
        !Object.hasOwn(acNames, r.perfil) ||
        !['individual', 'operacional', 'admin'].includes(r.tipo_acesso) ||
        typeof r.ativo !== 'boolean' ||
        typeof r.propria !== 'boolean' ||
        !validActions(r.acoes) ||
        !Array.isArray(r.lojas_adicionais) ||
        r.lojas_adicionais.some((x) => typeof x !== 'string' || x === r.loja_id) ||
        new Set(r.lojas_adicionais).size !== r.lojas_adicionais.length ||
        !/^[a-f0-9]{32}$/.test(r.revisao || '')
    ) ||
    d.pendentes.some((r) => !uid(r.auth_id) || typeof r.email !== 'string') ||
    d.lojas.some((r) => typeof r.id !== 'string' || typeof r.rotulo !== 'string') ||
    d.perfis.length !== 3 ||
    d.perfis.some((r) => !Object.hasOwn(acNames, r.id) || !validActions(r.acoes)) ||
    new Set(d.perfis.map((r) => r.id)).size !== 3
  )
    throw Error('Resposta de acessos inválida. Confira o SQL 38.');
  return d;
}

function portalValidarModelosAcesso(d, acKeys, acPriv, modelUuid, quantidade = 31) {
  if (
    !d ||
    !Array.isArray(d.modelos) ||
    !Array.isArray(d.catalogo) ||
    d.catalogo.length !== quantidade ||
    new Set(d.catalogo.map((x) => x.codigo)).size !== quantidade ||
    (quantidade === acKeys.length && d.catalogo.some((x) => !x || !acKeys.includes(x.codigo))) ||
    d.catalogo.some(
      (x) =>
        !x ||
        typeof x.codigo !== 'string' ||
        typeof x.modulo !== 'string' ||
        typeof x.descricao !== 'string' ||
        !['existente', 'reservada'].includes(x.estado)
    ) ||
    d.modelos.some(
      (x) =>
        !modelUuid(x.id) ||
        !modelUuid(x.revisao) ||
        typeof x.nome !== 'string' ||
        !['atendimento', 'financeiro'].includes(x.base) ||
        typeof x.ativo !== 'boolean' ||
        !Array.isArray(x.acoes) ||
        x.acoes.some((k) => !acKeys.includes(k) || acPriv.includes(k)) ||
        new Set(x.acoes).size !== x.acoes.length
    )
  )
    throw Error('Resposta de perfis inválida. Confira SQL 44.');
  return d;
}

function portalDependenciasAdministrativas(prefix, admin, obter, adminKeys, podeConceder) {
  const e = obter(prefix + 'consultar_usuarios');
  if (!e) return;
  const dep = adminKeys.slice(1).some((k) => obter(prefix + k)?.checked);
  if (dep || admin) e.checked = true;
  e.disabled = admin || dep || !podeConceder('consultar_usuarios');
}

function portalDependenciasCadastros(prefix, admin, obter) {
  for (const [main, children] of [
    ['consultar_lojas', ['cadastrar_lojas', 'editar_lojas']],
    [
      'consultar_entregadores',
      ['cadastrar_entregadores', 'editar_entregadores', 'inativar_entregadores', 'alterar_tarifas'],
    ],
  ]) {
    const root = obter(prefix + main);
    if (!root) continue;
    const dep = children.some((k) => obter(prefix + k)?.checked);
    if (dep) root.checked = true;
    root.disabled = admin || dep;
  }
}

function portalDependenciasSolicitacoes(prefix, admin, obter) {
  const root = obter(prefix + 'consultar');
  if (!root) return;
  const dep = [
    'criar_dev_trc',
    'editar_dev_trc',
    'criar_estorno',
    'encaminhar_financeiro',
    'concluir_estorno',
    'concluir_dev_trc',
    'cancelar_solicitacoes',
    'reabrir_solicitacoes',
    'cancelar_estorno_financeiro',
  ].some((k) => obter(prefix + k)?.checked);
  if (dep || admin) root.checked = true;
  root.disabled = admin || dep;
}

// Catálogo candidato: não acrescentar a acKeys enquanto o servidor não estiver integrado.
const portalAcoesProducaoCandidatas = Object.freeze(
  [
    ['consultar_separacao_producao', 'Consultar separação'],
    ['consultar_designacoes_producao', 'Consultar designações e açougue'],
    ['gerenciar_designacoes_producao', 'Gerenciar designações e açougue'],
    ['emitir_mapas_producao', 'Emitir mapas de produção'],
    ['consultar_relatorios_producao', 'Consultar relatórios'],
    ['consultar_pedidos_producao', 'Consultar pedidos'],
    ['importar_pedidos_producao', 'Atualizar base de pedidos'],
    ['conferir_retiradas_producao', 'Conferir retiradas'],
  ].map(Object.freeze)
);

// Prévia explicitamente indisponível: sem id, name ou vínculo com o payload.
function portalMontarProducaoPendente(root, doc = document, ativas = []) {
  const pendentes = portalAcoesProducaoCandidatas.filter(([k]) => !ativas.includes(k));
  if (!pendentes.length) return null;
  const fs = doc.createElement('fieldset');
  const legend = doc.createElement('legend');
  const nota = doc.createElement('p');
  legend.textContent = ativas.some((k) => portalAcoesProducaoCandidatas.some(([a]) => a === k))
    ? 'Produção — permissões indisponíveis'
    : 'Produção';
  nota.className = 'nota';
  nota.textContent =
    'Estas permissões ainda não estão disponíveis para concessão.';
  fs.disabled = true;
  fs.append(legend, nota);
  for (const [, nome] of pendentes) {
    const label = doc.createElement('label');
    const cb = doc.createElement('input');
    const span = doc.createElement('span');
    label.className = 'acCheck';
    cb.type = 'checkbox';
    cb.disabled = true;
    span.textContent = nome;
    label.append(cb, span);
    fs.append(label);
  }
  root.append(fs);
  return fs;
}

// Só opera sobre controles reais com os prefixos administrativos.
// A prévia pendente não possui esses identificadores.
function portalDependenciasProducao(prefix, admin, obter, conceder) {
  for (const [main, children] of [
    ['consultar_separacao_producao', ['gerenciar_designacoes_producao']],
    ['consultar_pedidos_producao', ['gerenciar_pendencias_producao']],
    [
      'consultar_designacoes_producao',
      ['gerenciar_designacoes_producao', 'conferir_retiradas_producao'],
    ],
  ]) {
    const root = obter(prefix + main);
    if (!root) continue;
    const dep = children.some((k) => obter(prefix + k)?.checked);
    if (admin || dep) root.checked = true;
    root.disabled = admin || dep || !conceder(main);
  }
}

const portalAbasProducaoLeitura = Object.freeze({
  departamentos: 'consultar_separacao_producao',
  designacoes: 'consultar_designacoes_producao',
  mapas: 'emitir_mapas_producao',
  relatorio: 'consultar_relatorios_producao',
  painel: 'consultar_pedidos_producao',
});
function portalGruposProducao(base, contexto) {
  if (!['leitura-v2', 'gestao-v2', 'completo-v2'].includes(contexto?.producao_catalogo))
    return base;
  const chaves = Object.values(portalAbasProducaoLeitura);
  if (['gestao-v2', 'completo-v2'].includes(contexto.producao_catalogo))
    chaves.push('gerenciar_designacoes_producao', 'conferir_retiradas_producao');
  if (contexto.producao_catalogo === 'completo-v2') chaves.push('importar_pedidos_producao');
  const acoes = portalAcoesProducaoCandidatas.filter(([k]) => chaves.includes(k));
  if (contexto.pendencias_catalogo === 'v1') acoes.push(['gerenciar_pendencias_producao', 'Gerenciar pendências de pedidos']);
  return [...base, ['Produção', acoes]];
}
function portalAbasProducaoAutorizadas(contexto, raiz) {
  if (raiz) return [...Object.keys(portalAbasProducaoLeitura), 'importacao'];
  if (
    !['leitura-v2', 'gestao-v2', 'completo-v2'].includes(contexto?.producao_catalogo) ||
    !Array.isArray(contexto.acoes)
  )
    return [];
  const abas = Object.entries(portalAbasProducaoLeitura)
    .filter(([, k]) => contexto.acoes.includes(k))
    .map(([a]) => a);
  if (
    contexto.producao_catalogo === 'completo-v2' &&
    contexto.acoes.includes('importar_pedidos_producao')
  )
    abas.push('importacao');
  return abas;
}

function portalProducaoOperacoesDelegadas(contexto, aba) {
  if (
    !['gestao-v2', 'completo-v2'].includes(contexto?.producao_catalogo) ||
    !Array.isArray(contexto.acoes)
  )
    return [];
  const acoes = new Set(contexto.acoes);
  const gerir = [
    'consultar_separacao_producao',
    'consultar_designacoes_producao',
    'gerenciar_designacoes_producao',
  ].every((k) => acoes.has(k));
  const conferir = ['consultar_designacoes_producao', 'conferir_retiradas_producao'].every((k) =>
    acoes.has(k)
  );
  if (
    aba === 'importacao' &&
    contexto.producao_catalogo === 'completo-v2' &&
    acoes.has('importar_pedidos_producao')
  )
    return ['previa', 'confirmar', 'historico'];
  if (aba === 'departamentos') return gerir ? ['designar'] : [];
  if (aba === 'designacoes')
    return [
      ...(gerir ? ['cancelar_designacao', 'complementar_designacao'] : []),
      ...(conferir ? ['conferir_retirada'] : []),
    ];
  return [];
}

// Extensão do catálogo ÚNICO, habilitada somente pelo contrato explícito do servidor.
const portalCatalogoColaboradores = [
  [
    'Colaboradores',
    [
      ['consultar_colaboradores', 'Consultar colaboradores', []],
      ['cadastrar_colaboradores', 'Cadastrar colaboradores', ['consultar_colaboradores']],
      ['editar_colaboradores', 'Editar dados funcionais', ['consultar_colaboradores']],
      ['vincular_colaboradores', 'Vincular e desvincular do setor', ['consultar_colaboradores']],
      ['inativar_vinculo_colaborador', 'Encerrar vínculo setorial', ['consultar_colaboradores']],
      ['consultar_jornadas', 'Consultar jornadas', ['consultar_colaboradores']],
      [
        'gerenciar_jornadas',
        'Administrar jornadas',
        ['consultar_colaboradores', 'consultar_jornadas'],
      ],
      ['consultar_ferias_folgas', 'Consultar férias e folgas', ['consultar_colaboradores']],
      [
        'gerenciar_ferias_folgas',
        'Administrar férias e folgas',
        ['consultar_colaboradores', 'consultar_ferias_folgas'],
      ],
      [
        'consultar_registros_funcionais',
        'Consultar registros funcionais (restrita)',
        ['consultar_colaboradores'],
      ],
      [
        'gerenciar_registros_funcionais',
        'Administrar registros funcionais (restrita)',
        ['consultar_colaboradores', 'consultar_registros_funcionais'],
      ],
      [
        'consultar_advertencias',
        'Consultar medidas disciplinares (restrita)',
        ['consultar_colaboradores'],
      ],
      [
        'registrar_advertencias',
        'Registrar medidas disciplinares (restrita)',
        ['consultar_colaboradores', 'consultar_advertencias'],
      ],
      ['consultar_atestados', 'Consultar atestados (restrita)', ['consultar_colaboradores']],
      [
        'registrar_atestados',
        'Registrar atestados (restrita)',
        ['consultar_colaboradores', 'consultar_atestados'],
      ],
      [
        'consultar_auditoria_colaboradores',
        'Consultar auditoria funcional (restrita)',
        ['consultar_colaboradores'],
      ],
    ],
  ],
  [
    'Agenda',
    [
      ['consultar_agenda', 'Consultar agenda operacional', []],
      [
        'gerenciar_eventos',
        'Administrar eventos da equipe',
        ['consultar_colaboradores', 'consultar_agenda'],
      ],
    ],
  ],
];

function portalGruposColaboradores(base, contexto) {
  if (contexto?.colaboradores_catalogo !== 'unificado-v1') return base;
  return [
    ...base,
    ...portalCatalogoColaboradores.map(([grupo, acoes]) => [
      grupo,
      acoes.map(([codigo, descricao]) => [codigo, descricao]),
    ]),
  ];
}

function portalDependenciasColaboradores(prefix, admin, obter, conceder) {
  const entradas = portalCatalogoColaboradores.flatMap(([, acoes]) => acoes);
  // Quando o contrato ainda não está ativo, não existem controles reais.
  const controles = new Map(entradas.map(([codigo]) => [codigo, obter(prefix + codigo)]));
  const disponivel = (codigo) => !!controles.get(codigo);
  if (!entradas.some(([codigo]) => disponivel(codigo))) return;
  // Não permitir uma nova ação cujo pré-requisito não pode ser concedido.
  for (const [codigo, , deps] of entradas) {
    const campo = controles.get(codigo);
    if (!campo || admin || !conceder(codigo)) continue;
    if (deps.some((d) => !controles.get(d)?.checked && !conceder(d))) {
      campo.checked = false;
      campo.disabled = true;
    }
  }
  // Requisitos transitivos são explicitados no catálogo do servidor.
  const exigidas = new Set();
  for (const [codigo, , deps] of entradas) {
    if (controles.get(codigo)?.checked) for (const dep of deps) exigidas.add(dep);
  }
  for (const [codigo] of entradas) {
    const campo = controles.get(codigo);
    if (!campo) continue;
    if (admin || (exigidas.has(codigo) && conceder(codigo))) campo.checked = true;
    // Os formulários de perfil nem sempre reinicializam disabled entre alterações.
    // Não reabilitar controles herdados, protegidos ou não editáveis.
    if (admin || exigidas.has(codigo) || !conceder(codigo)) campo.disabled = true;
  }
}

// Permissões comerciais: catálogo ativado somente após migração do servidor.
const portalCatalogoDashboard=[
  [
    "consultar_dashboard",
    "Consultar Dashboard (visão geral)"
  ],
  [
    "consultar_dashboard_comercial",
    "Consultar Comercial"
  ],
  [
    "consultar_dashboard_produtos",
    "Consultar Produtos (indicadores)"
  ],
  [
    "consultar_dashboard_produtividade",
    "Consultar Produtividade"
  ],
  [
    "consultar_dashboard_entregas",
    "Consultar Entregas (indicadores)"
  ],
  [
    "consultar_dashboard_conciliacao",
    "Consultar Conciliação e pós-venda"
  ],
  [
    "consultar_dashboard_composicoes",
    "Consultar Composições"
  ],
  [
    "consultar_dashboard_acompanhamento",
    "Consultar Acompanhamento"
  ],
  [
    "gerenciar_dashboard_grupos",
    "Gerenciar grupos de acompanhamento"
  ]
];
function portalGruposDashboard(base,ctx){
  return ctx?.dashboard_catalogo==='v1'?[...base,['Dashboard',portalCatalogoDashboard]]:base;
}
function portalDependenciasDashboard(prefix,admin,obter,conceder){
  const raiz=obter(prefix+'consultar_dashboard');if(!raiz)return;
  const acomp=obter(prefix+'consultar_dashboard_acompanhamento');
  const gestao=obter(prefix+'gerenciar_dashboard_grupos');
  const dep=(campo,codigo)=>campo?.checked||conceder(codigo);
  if(!admin){
    for(const [codigo] of portalCatalogoDashboard.slice(1)){
      const campo=obter(prefix+codigo);if(!campo)continue;
      if(!dep(raiz,'consultar_dashboard')||(codigo==='gerenciar_dashboard_grupos'&&!dep(acomp,'consultar_dashboard_acompanhamento'))){if(conceder(codigo))campo.checked=false;campo.disabled=true;}
    }
  }
  if(gestao?.checked&&acomp&&conceder('consultar_dashboard_acompanhamento'))acomp.checked=true;
  if(acomp)acomp.disabled=admin||!!gestao?.checked||!conceder('consultar_dashboard_acompanhamento')||!dep(raiz,'consultar_dashboard');
  const exigida=portalCatalogoDashboard.slice(1).some(([k])=>obter(prefix+k)?.checked);
  if(admin||exigida&&conceder('consultar_dashboard'))raiz.checked=true;
  raiz.disabled=admin||exigida||!conceder('consultar_dashboard');
}
