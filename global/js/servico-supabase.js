'use strict';

// Transporte HTTP do portal. O controlador fornece as credenciais atuais em
// cada chamada; este serviço não armazena tokens, não repete gravações e não
// decide permissões. A autorização é responsabilidade do servidor.
const PORTAL_MENSAGENS_API = Object.freeze({
  'Chapa ou CPF ja cadastrado':
    'Chapa ou CPF já cadastrado em outro funcionário. Confira os dados.',
  'Chapa ja usada como login':
    'Esta chapa já está vinculada a um login. Confira o cadastro existente.',
  'Usuario ja utilizado': 'Este usuário já está em uso. Confira a conta existente.',
  'Funcionario indisponivel ou cadastro alterado':
    'Funcionário já vinculado ou alterado. Atualize a lista.',
  'Devolucao vinculada a estorno: edicao e reabertura bloqueadas':
    'DEV vinculada a EST: edição e reabertura bloqueadas.',
  'Nome completo diverge do cadastro importado':
    'O nome completo não corresponde ao nome do cadastro importado. Confira a identidade.',
  'Cargo diverge do cadastro importado': 'O cargo precisa corresponder ao cadastro importado.',
  'Lojas divergem do cadastro importado': 'Selecione as lojas originais do cadastro importado.',
  'Selecione permissoes para o usuario importado':
    'Selecione o perfil e as permissões do usuário importado.',
  'Vinculo importado nao autorizado':
    'A ativação deste cadastro importado exige autorização administrativa e ausência de vínculo anterior.',
  'Cadastro de origem divergente':
    'O cadastro antigo contém divergências. Confira o vínculo antes de ativar.',
  'Nome de exibicao alterado. Atualize a lista':
    'O nome de exibição foi alterado por outro usuário. Atualize a lista.',
  'Nome de exibicao exige acesso operacional':
    'O nome de exibição é utilizado apenas nas contas operacionais.',
  'Texto de cadastro invalido': 'Confira os nomes e demais textos obrigatórios do cadastro.',
});

async function portalEnviarRest({ base, chave, token, path, body, auth = false }) {
  const headers = { apikey: chave, 'Content-Type': 'application/json' };
  if (auth) headers.Authorization = 'Bearer ' + token;
  if (path.startsWith('/rest/')) {
    headers['Content-Profile'] = 'public';
    headers['Accept-Profile'] = 'public';
  }
  const start = performance.now();
  let response;
  try {
    response = await fetch(base + path, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new Error('Não foi possível comunicar com o Supabase. Confira a rede e tente novamente.');
  }
  let data = null;
  try {
    data = await response.json();
  } catch {}
  if (!response.ok) {
    const e = new Error(
      'API retornou HTTP ' + response.status + '. Confira a configuração ou suas permissões.'
    );
    e.status = response.status;
    e.code = typeof data?.code === 'string' ? data.code : null;
    // O texto bruto só é usado para correspondências explícitas com mensagens seguras.
    e.serverMessage = typeof data?.message === 'string' ? data.message : null;
    if (Object.hasOwn(PORTAL_MENSAGENS_API, data?.message))
      e.message = PORTAL_MENSAGENS_API[data.message];
    if (response.status === 429)
      e.message = 'Limite temporário de requisições. Tente novamente mais tarde.';
    throw e;
  }
  return { data, ms: Math.round(performance.now() - start) };
}

const PORTAL_ENDPOINTS_EDGE = Object.freeze({
  entrarUsuarioExperimental: 'bigmais-autenticacao',
  concluirPortalExperimental: 'bigmais-portal',
  baixarPortalExperimental: 'bigmais-portal',
  criarUsuarioExperimental: 'bigmais-primeiro-acesso',
  ativarFuncionarioExperimental: 'bigmais-primeiro-acesso',
  reemitirAtivacaoExperimental: 'bigmais-primeiro-acesso',
});

async function portalEnviarEdge({ base, chave, op, payload }) {
  const { token: jwt, ...dados } = payload;
  const headers = { apikey: chave, 'Content-Type': 'application/json' };
  if (jwt) headers.Authorization = 'Bearer ' + jwt;
  const endpoint = Object.hasOwn(PORTAL_ENDPOINTS_EDGE, op) ? PORTAL_ENDPOINTS_EDGE[op] : null;
  if (!endpoint) throw Error('Operação de conta ainda não liberada nesta preparação.');
  let resp;
  try {
    resp = await fetch(base + '/functions/v1/' + endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ op, dados }),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(90000),
    });
  } catch {
    throw Error(
      'Não foi possível comunicar com o Supabase. Confira a conexão. Não repita gravações sem verificar o resultado.'
    );
  }
  const r = await resp.json().catch(() => null);
  if (op === 'entrarUsuarioExperimental' && resp.status === 401) {
    throw Error(
      'Usuário ou senha inválidos. Confira os dados e se o navegador está usando uma senha antiga. Se necessário, solicite recuperação.'
    );
  }
  if (op === 'entrarUsuarioExperimental' && resp.status === 429) {
    throw Error('Muitas tentativas. Aguarde um momento antes de tentar novamente.');
  }
  // Mensagens controladas da função de comprovantes; não exponha respostas arbitrárias.
  if (
    (op === 'concluirPortalExperimental' || op === 'baixarPortalExperimental') &&
    !resp.ok &&
    r?.ok === false
  ) {
    const mensagens = {
      400: ['Dados inválidos.', 'Confira a revisão e a confirmação de produção.', 'PDF inválido.'],
      401: ['Sessão inválida.', 'Sessão inválida ou indisponível.'],
      403: ['Operação não autorizada ou estorno indisponível.'],
      413: ['Requisição muito grande.'],
      502: [
        'Arquivo não confirmado no Drive. Confira antes de repetir.',
        'Conclusão não confirmada. Consulte o status antes de repetir.',
        'Operação não confirmada.',
      ],
    };
    if (mensagens[resp.status]?.includes(r.mensagem)) throw Error(r.mensagem);
  }
  if (!resp.ok || !r || typeof r.ok !== 'boolean') {
    throw Error('Resposta do servidor não confirmada (HTTP ' + resp.status + ').');
  }
  return r;
}

// Requisições específicas de sessão: mantém os contratos, prazos e erros
// existentes. Credenciais são fornecidas somente no momento da chamada.
function portalEncerrarSessaoRemota(base, chave, token) {
  return fetch(base + '/auth/v1/logout?scope=local', {
    method: 'POST',
    headers: { apikey: chave, Authorization: 'Bearer ' + token },
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  }).catch(() => {});
}

async function portalSolicitarRenovacao(base, chave, s) {
  const r = await fetch(base + '/functions/v1/bigmais-autenticacao', {
    method: 'POST',
    headers: { apikey: chave, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      op: 'renovarSessaoPortal',
      dados: { login: s.login, tipo: s.tipo, refresh_token: s.refresh },
    }),
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  if (r.status === 400 || r.status === 401 || r.status === 403) {
    const e = Error('Acesso ou sessão não está mais disponível. Entre novamente.');
    e.definitivo = true;
    throw e;
  }
  if (!r.ok) throw Error('Não foi possível renovar a autenticação.');
  const d = await r.json();
  return d;
}

async function portalConsultarAcessoRenovado(base, chave, token) {
  const r = await fetch(base + '/rest/v1/rpc/bigmais_exp_contexto_acesso', {
    method: 'POST',
    headers: {
      apikey: chave,
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      'Content-Profile': 'public',
      'Accept-Profile': 'public',
    },
    body: '{}',
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (r.status === 401 || r.status === 403) {
    const e = Error('Acesso revogado. Entre novamente.');
    e.definitivo = true;
    throw e;
  }
  if (!r.ok) throw Error('Não foi possível conferir as permissões.');
  return r;
}

async function portalEnviarRecuperacao(base, chave, op, dados, jwt = '') {
  const headers = { apikey: chave, 'Content-Type': 'application/json' };
  if (jwt) headers.Authorization = 'Bearer ' + jwt;
  const nomes = {
    emitir: 'emitirLinkRecuperacaoNativo819',
    solicitar: 'solicitarRedefinicaoDev819',
    listar: 'listarRedefinicoesDev819',
    encerrar: 'encerrarRedefinicaoDev819',
  };
  if (!Object.hasOwn(nomes, op)) throw Error('Operação inválida.');
  let resp;
  try {
    resp = await fetch(base + '/functions/v1/bigmais-recuperacao', {
      method: 'POST',
      headers,
      body: JSON.stringify({ op: nomes[op], dados }),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(60000),
    });
  } catch {
    throw Error('Não foi possível comunicar com o servidor. Confira o resultado antes de repetir.');
  }
  const r = await resp.json().catch(() => null);
  if (!resp.ok || !r || typeof r.ok !== 'boolean')
    throw Error(
      r?.mensagem ||
        'Recuperação indisponível ou não confirmada. Procure o responsável pelo cadastro.'
    );
  if (!r.ok) throw Error(r.mensagem || 'Operação não confirmada.');
  return r;
}

// Transporte de produção e coletor. Mantém os contratos de resposta distintos,
// os sinais de cancelamento e a verificação de sessão antes e depois da rede.
function portalFetchProducao(base, chave, token, body, signal) {
  return fetch(base + '/functions/v1/bigmais-producao', {
    method: 'POST',
    headers: {
      apikey: chave,
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal,
  });
}

async function portalValidarProducao(base, chave, obterToken, atual, body, signal) {
  if (!atual()) throw Error('Sessão indisponível.');
  let r;
  try {
    r = await portalFetchProducao(base, chave, obterToken(), body, signal);
  } catch {
    throw Error('Não foi possível validar no servidor. Tente novamente.');
  }
  if (!atual()) throw Error('Sessão indisponível.');
  let data;
  try {
    data = await r.json();
  } catch {
    throw Error('Resposta de validação inválida.');
  }
  if (!r.ok || data?.ok !== true)
    throw Error(
      typeof data?.mensagem === 'string' ? data.mensagem : 'Validação do servidor não confirmada.'
    );
  return data;
}

async function portalSolicitarColetor(base, chave, obterToken, atual, op, dados, signal) {
  if (!atual()) throw Error('Sessão indisponível.');
  const r = await portalFetchProducao(base, chave, obterToken(), { op, dados }, signal);
  if (!atual()) throw Error('Sessão indisponível.');
  const x = await r.json();
  if (!r.ok || x?.ok !== true || x.homologacao !== true)
    throw Error(x?.mensagem || 'Operação não confirmada.');
  return x;
}
