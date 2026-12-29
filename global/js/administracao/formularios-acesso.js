'use strict';

// Regras dos controles administrativos. Os três formulários mantêm suas
// diferenças de precedência, permissões herdadas e campos obrigatórios.

function portalPermissoesSelecionadas(prefix, obter, chaves) {
  return chaves.filter((k) => obter(prefix + k)?.checked);
}

function portalRegrasFormularioContaExistente(
  obter,
  admin,
  edit,
  chaves,
  protegidas,
  entregas,
  adminKeys,
  conceder
) {
  const prefix = 'acP_';
  for (const k of chaves) {
    const el = obter(prefix + k);
    if (admin) el.checked = true;
    else if (protegidas.includes(k)) el.checked = false;
    el.disabled = admin || protegidas.includes(k) || !edit || !conceder(k);
  }
  portalDependenciasSolicitacoes(prefix, admin, obter);
  portalDependenciasCadastros(prefix, admin, obter);
  if (!admin && entregas.some((k) => obter(prefix + k).checked)) {
    obter(prefix + 'consultar_entregas').checked = true;
  }
  obter(prefix + 'consultar_entregas').disabled =
    admin || entregas.some((k) => obter(prefix + k).checked);
  portalDependenciasAdministrativas(prefix, admin, obter, adminKeys, conceder);
  portalDependenciasProducao(prefix, admin, obter, conceder);
  portalDependenciasColaboradores(prefix, admin, obter, conceder);
  portalDependenciasDashboard(prefix, admin, obter, conceder);
  for (const k of chaves) {
    if (!edit || !conceder(k)) obter(prefix + k).disabled = true;
  }
}

function portalRegrasFormularioPerfil(obter, chaves, entregas, adminKeys, conceder) {
  const prefix = 'modP_';
  portalDependenciasCadastros(prefix, false, obter);
  portalDependenciasSolicitacoes(prefix, false, obter);
  const dependent = entregas.some((k) => obter(prefix + k)?.checked);
  const ent = obter(prefix + 'consultar_entregas');
  if (ent) {
    if (dependent) ent.checked = true;
    ent.disabled = dependent;
  }
  portalDependenciasAdministrativas(prefix, false, obter, adminKeys, conceder);
  portalDependenciasProducao(prefix, false, obter, conceder);
  for (const [, acoes] of portalCatalogoColaboradores) {
    for (const [codigo] of acoes) {
      const campo = obter(prefix + codigo);
      if (campo) campo.disabled = !conceder(codigo);
    }
  }
  portalDependenciasColaboradores(prefix, false, obter, conceder);
  portalDependenciasDashboard(prefix, false, obter, conceder);
  for (const k of chaves) {
    const e = obter(prefix + k);
    if (e && !conceder(k)) e.disabled = true;
  }
}

function portalRegrasFormularioNovaConta(
  obter,
  modelo,
  chaves,
  protegidas,
  entregas,
  adminKeys,
  conceder
) {
  const prefix = 'novoP7_';
  for (const k of chaves) {
    const cb = obter(prefix + k);
    if (!cb) continue;
    cb.disabled = protegidas.includes(k) || !conceder(k) || !!modelo?.acoes.includes(k);
    if (modelo?.acoes.includes(k)) cb.checked = true;
    cb.closest('label').classList.toggle('permissao-base-dev7', !!modelo?.acoes.includes(k));
  }
  portalDependenciasSolicitacoes(prefix, false, obter);
  portalDependenciasCadastros(prefix, false, obter);
  portalDependenciasAdministrativas(prefix, false, obter, adminKeys, conceder);
  if (entregas.some((k) => obter(prefix + k)?.checked)) {
    const cb = obter(prefix + 'consultar_entregas');
    if (cb) {
      cb.checked = true;
      cb.disabled = true;
    }
  }
  portalDependenciasProducao(prefix, false, obter, conceder);
  portalDependenciasColaboradores(prefix, false, obter, conceder);
  portalDependenciasDashboard(prefix, false, obter, conceder);
  // As dependências não podem desbloquear permissões herdadas do perfil.
  for (const k of chaves) {
    const cb = obter(prefix + k);
    if (cb && (protegidas.includes(k) || !conceder(k) || modelo?.acoes.includes(k)))
      cb.disabled = true;
  }
}

// Contrato de gravação e mensagens do formulário de acesso existente.
function portalDadosContaAcesso(ctx, obter, selecionar) {
  const tipo = obter('acTipo18').value,
    perfil = obter('acPerfil').value,
    acoes = ['nenhum', 'individual'].includes(tipo) ? [] : selecionar(),
    loja = perfil === 'admin' ? null : obter('acLoja').value,
    nome = obter('acNome').value.trim();
  if (!nome || (!loja && perfil !== 'admin'))
    throw Error('Informe nome, perfil e loja autorizada.');
  if (tipo === 'operacional' && !acoes.length)
    throw Error('Selecione pelo menos uma permissão operacional.');
  if (['nenhum', 'individual'].includes(tipo) && perfil === 'admin')
    throw Error('Altere primeiro o perfil administrativo protegido.');
  return {
    p_auth_id: obter('acConta').value,
    p_revisao: ctx.row?.revisao ?? null,
    p_nome: ctx.row?.nome ?? nome,
    p_perfil: perfil,
    p_loja_id: loja,
    p_acoes: acoes,
    p_ativo: !['nenhum', 'individual'].includes(tipo) && obter('acAtivo').value === 'true',
    p_modelo_id: tipo !== 'operacional' ? null : (ctx.modelo?.id ?? null),
    p_revisao_modelo: tipo !== 'operacional' ? null : (ctx.modelo?.revisao ?? null),
    p_tipo_acesso: tipo,
  };
}

function portalMensagemErroAcesso(e) {
  return (
    {
      42501: 'Operação não autorizada.',
      22023: 'Dados ou dependências de permissões inválidos.',
      40001: 'Acesso alterado. Feche e atualize a lista.',
      23514: 'Alteração bloqueada para proteger o administrador.',
    }[e.code] ||
    e.message ||
    'Não foi possível confirmar a operação.'
  );
}

// Prévia das alterações de permissões antes de aplicar um perfil.
function portalPreviaPermissoesPerfil(m, target, grupos) {
  return [
    ['Adicionar', m.acoes.filter((x) => !target.acoes.includes(x))],
    ['Remover', target.acoes.filter((x) => !m.acoes.includes(x))],
  ].map(
    ([label, arr]) =>
      label +
      ': ' +
      (arr.map((k) => grupos.flatMap((g) => g[1]).find((x) => x[0] === k)?.[1] || k).join(', ') ||
        'nenhuma')
  );
}

// Preparação de contas e confirmação de alterações de perfis vinculados.

function portalPrepararNovaConta(
  ctx,
  active,
  habilitarSeparador,
  obter,
  obterLojas,
  obterAcoes,
  tarifa
) {
  const tipo =
      obter('conta50Tipo').value === 'individual' && !habilitarSeparador
        ? 'nenhum'
        : obter('conta50Tipo').value,
    login = obter('conta46Login').value.trim().toLowerCase(),
    cpf = obter('conta50Cpf').value.replace(/\D/g, ''),
    lojas = obterLojas(),
    acoes = tipo === 'operacional' ? obterAcoes() : [];
  if (tipo === 'admin' || (ctx.existente && tipo === 'nenhum')) {
    return {
      erro: 'Para vincular uma conta, escolha Operacional ou habilite a separação no acesso Individual.',
      aba: 'ac',
    };
  }
  if (tipo === 'operacional' && !acoes.length) {
    return { erro: 'Selecione um perfil ou pelo menos uma permissão do portal.', aba: 'ac' };
  }
  if (habilitarSeparador && tipo === 'nenhum') {
    return { erro: 'Selecione uma conta individual ou operacional para o separador.', aba: 'ac' };
  }
  if (
    cpf.length !== 11 ||
    !lojas.length ||
    !Array.isArray(acoes) ||
    (tipo === 'operacional' && !/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(login))
  ) {
    return { erro: 'Confira CPF, lojas, usuário e perfil.' };
  }
  const payload = {
    token: active,
    tipo,
    login,
    nome: obter('conta46Nome').value.trim(),
    nome_exibicao: tipo === 'operacional' ? obter('conta46Exibicao').value.trim() : '',
    chapa: obter('conta48Chapa').value.trim().toUpperCase(),
    cpf,
    telefone: obter('conta50Tel').value.replace(/\D/g, ''),
    cargo: obter('conta48Cargo').value.trim(),
    lojas,
    acoes,
    motorista: obter('conta50M').checked ? tarifa(obter('conta48Motorista').value) : '',
    ajudante: obter('conta50A').checked ? tarifa(obter('conta48Ajudante').value) : '',
    existente: ctx.existente?.entregador_id || null,
    revisao: ctx.existente?.revisao || null,
  };
  if (
    ctx.origemEntrega &&
    (!['Motorista', 'Ajudante', 'Motorista e ajudante'].includes(payload.cargo) ||
      (!payload.motorista && !payload.ajudante))
  ) {
    return { erro: 'Selecione motorista e/ou ajudante e informe a tarifa correspondente.' };
  }
  if (
    (obter('conta50M').checked && !payload.motorista) ||
    (obter('conta50A').checked && !payload.ajudante)
  ) {
    return { erro: 'Informe a tarifa da atuação habilitada.' };
  }
  if (payload.tipo === 'nenhum' && !payload.motorista && !payload.ajudante) {
    return {
      erro: 'Selecione pelo menos uma finalidade: acesso ao portal, separação, motorista ou ajudante.',
      aba: 'ac',
    };
  }
  return { payload };
}

function portalConfirmacaoSenhaValida(senha, confirmacao) {
  return !(
    senha !== confirmacao ||
    senha.length < 6 ||
    new TextEncoder().encode(senha).length > 72
  );
}

function portalResumoImpactoPerfil(impacto, grupos) {
  if (
    !impacto ||
    !Array.isArray(impacto.contas) ||
    impacto.total !== impacto.contas.length ||
    !/^[a-f0-9]{32}$/.test(impacto.assinatura || '')
  )
    throw Error('Prévia de impacto não confirmada.');
  const rotulo = (k) => grupos.flatMap((g) => g[1]).find((x) => x[0] === k)?.[1] || k;
  const resumo = impacto.contas
    .map(
      (c) =>
        c.nome +
        ' (' +
        (c.ativo ? 'ativo' : 'inativo') +
        ')\nAdicionar: ' +
        (c.adicionar.map(rotulo).join(', ') || 'nenhuma') +
        '\nRemover: ' +
        (c.remover.map(rotulo).join(', ') || 'nenhuma') +
        '\nExtras atuais preservadas: ' +
        (c.extras.map(rotulo).join(', ') || 'nenhuma')
    )
    .join('\n\n');
  return resumo;
}

function portalValidarGravacaoPerfil(data, params, validarUuid) {
  if (
    !validarUuid(data?.id) ||
    !validarUuid(data?.revisao) ||
    data.nome !== params.p_nome ||
    data.base !== params.p_base ||
    data.ativo !== params.p_ativo ||
    JSON.stringify(data.acoes?.slice().sort()) !== JSON.stringify(params.p_acoes.slice().sort())
  )
    throw Error('Gravação não confirmada. Atualize os perfis antes de repetir.');
}

// Code 128, conjunto B: codifica a autorização existente, sem reduzir sua entropia.
// Padrões de módulos da simbologia; start B=104, stop=106, checksum módulo 103.
const portalCode128Padroes = Object.freeze(
  '212222,222122,222221,121223,121322,131222,122213,122312,132212,221213,221312,231212,112232,122132,122231,113222,123122,123221,223211,221132,221231,213212,223112,312131,311222,321122,321221,312212,322112,322211,212123,212321,232121,111323,131123,131321,112313,132113,132311,211313,231113,231311,112133,112331,132131,113123,113321,133121,313121,211331,231131,213113,213311,213131,311123,311321,331121,312113,312311,332111,314111,221411,431111,111224,111422,121124,121421,141122,141221,112214,112412,122114,122411,142112,142211,241211,221114,413111,241112,134111,111242,121142,121241,114212,124112,124211,411212,421112,421211,212141,214121,412121,111143,111341,131141,114113,114311,411113,411311,113141,114131,311141,411131,211412,211214,211232,2331112'.split(
    ','
  )
);
function portalCodigo128Ativacao(codigo) {
  if (typeof codigo !== 'string' || !/^[a-f0-9]{32}$/.test(codigo)) return null;
  const dados = Array.from(codigo, (x) => x.charCodeAt(0) - 32);
  const soma = dados.reduce((total, x, i) => total + x * (i + 1), 104);
  const simbolos = [104, ...dados, soma % 103, 106];
  let x = 10;
  const barras = [];
  for (const simbolo of simbolos) {
    for (const [i, w] of Array.from(portalCode128Padroes[simbolo], Number).entries()) {
      if (i % 2 === 0) barras.push([x, w]);
      x += w;
    }
  }
  return { simbolos, barras, largura: x + 10 };
}
function portalDesenharCodigoAtivacao(svg, codigo, doc = document) {
  svg.replaceChildren();
  svg.setAttribute('hidden', '');
  const d = portalCodigo128Ativacao(codigo);
  if (!d) return false;
  const rect = (x, w, fill, y = 0, h = 100) => {
    const r = doc.createElementNS('http://www.w3.org/2000/svg', 'rect');
    for (const [k, v] of Object.entries({ x, y, width: w, height: h, fill }))
      r.setAttribute(k, String(v));
    return r;
  };
  svg.setAttribute('viewBox', '0 0 ' + d.largura + ' 100');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.append(rect(0, d.largura, 'white'), ...d.barras.map(([x, w]) => rect(x, w, 'black', 8, 84)));
  svg.removeAttribute('hidden');
  return true;
}
