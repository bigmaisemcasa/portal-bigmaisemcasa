const CHAVE_PERFIS_PORTAL = "bigmais-dev:bigmais_perfis_sistema_v1";
const CHAVE_PERFIS_EXCLUIDOS_PORTAL = "bigmais-dev:bigmais_perfis_excluidos_v1";

/**
 * LISTA CENTRAL DE MÓDULOS DO PORTAL
 * Para adicionar uma nova aba no futuro, basta incluir um novo objeto aqui:
 * - permissao: chave booleana nos perfis (ou null se for acesso livre para todos)
 * - href: caminho relativo a partir da raiz (home.html)
 */
const MODULOS_PORTAL = [
  {
    id: "solicitacoes",
    permissao: "solicitacoes",
    titulo: "DEV / TRC / EST",
    etiquetaAdmin: "DEV / TRC / EST",
    descricaoAdmin: "Devoluções, Trocas e Estornos (DEV / TRC / EST)",
    descHome: "Devoluções, Trocas e Estornos",
    href: "./solicitacoes/index.html",
  },
  {
    id: "entregas",
    permissao: "entregas",
    titulo: "Entregas",
    etiquetaAdmin: "Entregas",
    descricaoAdmin: "Controle de Entregas",
    descHome: "Lançamento e acompanhamento de entregas",
    href: "./entregas/index.html",
  },
  {
    id: "producao",
    permissao: "producao",
    titulo: "Atividades operacionais",
    etiquetaAdmin: "Atividades operacionais",
    descricaoAdmin: "Solicitações operacionais",
    descHome: "Controle e acompanhamento de atividades operacionais",
    href: "./producao/index.html",
  },
  {
    id: "horas",
    permissao: null, // Acesso livre para todos os colaboradores
    titulo: "Cálculo de Horas",
    etiquetaAdmin: "Cálculo de Horas",
    descricaoAdmin: "Cálculo de Horas",
    descHome: "Simulação de saída, jornada 07h20 e hora extra",
    href: "./horas/index.html",
  },
  {
    id: "criarUsuarios",
    permissao: "criarUsuarios",
    titulo: "Usuários (Admin)",
    etiquetaAdmin: "Usuários",
    descricaoAdmin: "Administração (Usuários e Perfis)",
    descHome: "Cadastro e gerenciamento de acessos",
    href: "./admin/usuarios.html",
  },
];

function obterModulosControlados() {
  return MODULOS_PORTAL.filter((m) => Boolean(m.permissao));
}

const PERFIS_PADRAO_SISTEMA = [
  {
    id: "admin",
    nome: "Admin",
    nivel: 6,
    protegido: true,
    solicitacoes: true,
    entregas: true,
    producao: true,
    criarUsuarios: true,
  },
  {
    id: "gerente",
    nome: "Gerente",
    nivel: 5,
    protegido: false,
    solicitacoes: true,
    entregas: true,
    producao: true,
    criarUsuarios: false,
  },
  {
    id: "encarregado",
    nome: "Encarregado",
    nivel: 4,
    protegido: false,
    solicitacoes: true,
    entregas: true,
    producao: true,
    criarUsuarios: false,
  },
  {
    id: "orientador-tecnico",
    nome: "Orientador Técnico",
    nivel: 4,
    protegido: false,
    solicitacoes: true,
    entregas: false,
    producao: true,
    criarUsuarios: false,
  },
  {
    id: "assistente-de-atendimento",
    nome: "Assistente de Atendimento",
    nivel: 3,
    protegido: false,
    solicitacoes: true,
    entregas: false,
    producao: false,
    criarUsuarios: false,
  },
  {
    id: "assistente-de-e-commerce",
    nome: "Assistente de E-commerce",
    nivel: 3,
    protegido: false,
    solicitacoes: true,
    entregas: true,
    producao: true,
    criarUsuarios: false,
  },
  {
    id: "motorista",
    nome: "Motorista",
    nivel: 2,
    protegido: false,
    solicitacoes: false,
    entregas: true,
    producao: false,
    criarUsuarios: false,
  },
  {
    id: "ajudante",
    nome: "Ajudante",
    nivel: 1,
    protegido: false,
    solicitacoes: false,
    entregas: false,
    producao: true,
    criarUsuarios: false,
  },
  {
    id: "auxiliar-de-e-commerce",
    nome: "Auxiliar de E-commerce",
    nivel: 1,
    protegido: false,
    solicitacoes: true,
    entregas: true,
    producao: true,
    criarUsuarios: false,
  },
  {
    id: "auxiliar-de-separacao-de-pereciveis",
    nome: "Auxiliar de Separação de Perecíveis",
    nivel: 1,
    protegido: false,
    solicitacoes: false,
    entregas: false,
    producao: true,
    criarUsuarios: false,
  },
];

function normalizarCargo(cargo) {
  return String(cargo || "")
    .replace(/^\[inativo\]\s*/i, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function slugificarPerfil(nome) {
  return normalizarCargo(nome)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function limitarNivelPerfil(nivel, padrao = 1) {
  const n = parseInt(nivel, 10);
  if (isNaN(n)) return padrao;
  return Math.min(6, Math.max(1, n));
}

function ehPerfilAdmin(nomeOuId) {
  const chave = normalizarCargo(nomeOuId);
  return chave === "admin" || chave === "administrador";
}

function obterPerfisExcluidos() {
  try {
    const raw = JSON.parse(
      localStorage.getItem(CHAVE_PERFIS_EXCLUIDOS_PORTAL) || "[]"
    );
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => slugificarPerfil(item))
      .filter((id) => id && !ehPerfilAdmin(id));
  } catch (e) {
    return [];
  }
}

function salvarPerfisExcluidos(listaIds) {
  const unicos = Array.from(
    new Set(
      (Array.isArray(listaIds) ? listaIds : [])
        .map((id) => slugificarPerfil(id))
        .filter((id) => id && !ehPerfilAdmin(id))
    )
  );
  localStorage.setItem(CHAVE_PERFIS_EXCLUIDOS_PORTAL, JSON.stringify(unicos));
  return unicos;
}

function removerDosPerfisExcluidos(idOuNome) {
  const alvo = slugificarPerfil(idOuNome);
  if (!alvo) return;
  const atual = obterPerfisExcluidos().filter((id) => id !== alvo);
  salvarPerfisExcluidos(atual);
}

function registrarPerfilExcluido(idOuNome) {
  const alvo = slugificarPerfil(idOuNome);
  if (!alvo || ehPerfilAdmin(alvo)) return;
  const atual = obterPerfisExcluidos();
  if (!atual.includes(alvo)) {
    atual.push(alvo);
    salvarPerfisExcluidos(atual);
  }
}

function normalizarRegistroPerfil(item) {
  const nomeBruto = String(
    item?.nome || item?.cargo || item?.perfil || ""
  ).trim();
  const ehAdmin = ehPerfilAdmin(item?.id) || ehPerfilAdmin(nomeBruto);
  const nomeFinal = ehAdmin ? "Admin" : nomeBruto || "Perfil";
  const idFinal = ehAdmin
    ? "admin"
    : slugificarPerfil(item?.id || nomeFinal) || `perfil-${Date.now()}`;
  const nivelFinal = ehAdmin ? 6 : limitarNivelPerfil(item?.nivel, 1);

  const registro = {
    id: idFinal,
    nome: nomeFinal,
    nivel: nivelFinal,
    protegido: ehAdmin ? true : Boolean(item?.protegido),
  };

  obterModulosControlados().forEach((mod) => {
    registro[mod.permissao] = ehAdmin ? true : Boolean(item?.[mod.permissao]);
  });

  return registro;
}

function obterPerfisSistema() {
  const excluidos = new Set(obterPerfisExcluidos());
  const mapa = new Map();

  PERFIS_PADRAO_SISTEMA.forEach((p) => {
    const norm = normalizarRegistroPerfil(p);
    if (norm.id === "admin" || ehPerfilAdmin(norm.nome)) return;
    if (!norm.protegido && excluidos.has(norm.id)) return;
    mapa.set(norm.id, norm);
  });

  if (typeof PERMISSOES_POR_CARGO !== "undefined" && PERMISSOES_POR_CARGO) {
    Object.entries(PERMISSOES_POR_CARGO).forEach(([chave, cfg]) => {
      if (ehPerfilAdmin(chave) || ehPerfilAdmin(cfg?.nome)) return;

      const id = slugificarPerfil(cfg?.nome || chave);
      if (!id || id === "admin" || excluidos.has(id)) return;

      const base = mapa.get(id) || {
        id,
        nome: cfg?.nome || chave,
        nivel: cfg?.nivel || 1,
        protegido: false,
      };
      mapa.set(
        id,
        normalizarRegistroPerfil({
          ...base,
          ...cfg,
          id: base.id,
          nome: cfg?.nome || base.nome,
        })
      );
    });
  }

  try {
    const raw = JSON.parse(localStorage.getItem(CHAVE_PERFIS_PORTAL) || "[]");
    if (Array.isArray(raw)) {
      raw.forEach((p) => {
        if (ehPerfilAdmin(p?.id) || ehPerfilAdmin(p?.nome)) return;
        const norm = normalizarRegistroPerfil(p);
        if (norm.id === "admin" || ehPerfilAdmin(norm.nome)) return;
        if (!norm.protegido && excluidos.has(norm.id)) return;
        mapa.set(norm.id, norm);
      });
    }
  } catch (e) {
    // Ignora erro de leitura do localStorage
  }

  // Garante sempre um único registro Admin oficial com todas as permissões ativas
  mapa.set(
    "admin",
    normalizarRegistroPerfil({
      id: "admin",
      nome: "Admin",
      nivel: 6,
      protegido: true,
    })
  );

  return Array.from(mapa.values()).sort((a, b) => {
    if (a.id === "admin") return -1;
    if (b.id === "admin") return 1;
    if (b.nivel !== a.nivel) return b.nivel - a.nivel;
    return a.nome.localeCompare(b.nome, "pt-BR");
  });
}

function salvarPerfisSistema(listaPerfis) {
  const excluidos = new Set(obterPerfisExcluidos());
  const mapa = new Map();

  (Array.isArray(listaPerfis) ? listaPerfis : []).forEach((p) => {
    if (ehPerfilAdmin(p?.id) || ehPerfilAdmin(p?.nome)) return;
    const norm = normalizarRegistroPerfil(p);
    if (norm.id === "admin" || ehPerfilAdmin(norm.nome)) return;
    if (!norm.protegido && excluidos.has(norm.id)) return;
    mapa.set(norm.id, norm);
  });

  mapa.set(
    "admin",
    normalizarRegistroPerfil({
      id: "admin",
      nome: "Admin",
      nivel: 6,
      protegido: true,
    })
  );

  const listaFinal = Array.from(mapa.values());
  localStorage.setItem(CHAVE_PERFIS_PORTAL, JSON.stringify(listaFinal));
  return listaFinal;
}

function excluirPerfilSistema(idPerfil) {
  const perfil = obterPerfilPorNomeOuId(idPerfil);
  if (!perfil) {
    return { ok: false, motivo: "Perfil não encontrado." };
  }

  if (
    perfil.protegido ||
    ehPerfilAdmin(perfil.id) ||
    ehPerfilAdmin(perfil.nome)
  ) {
    return {
      ok: false,
      motivo: "O perfil Admin é protegido e não pode ser excluído.",
    };
  }

  registrarPerfilExcluido(perfil.id);
  const restantes = obterPerfisSistema().filter(
    (p) =>
      p.id !== perfil.id &&
      normalizarCargo(p.nome) !== normalizarCargo(perfil.nome)
  );
  salvarPerfisSistema(restantes);

  return { ok: true, perfilExcluido: perfil, perfis: obterPerfisSistema() };
}

function aplicarDadosPerfisPlanilha(dados) {
  if (!dados) return obterPerfisSistema();

  if (Array.isArray(dados.perfisExcluidos)) {
    salvarPerfisExcluidos(dados.perfisExcluidos);
  }

  if (Array.isArray(dados.perfis) && dados.perfis.length > 0) {
    const excluidosSet = new Set(obterPerfisExcluidos());
    const ativos = dados.perfis.filter((p) => {
      const id = slugificarPerfil(p?.id || p?.nome);
      return id && (ehPerfilAdmin(id) || !excluidosSet.has(id));
    });
    salvarPerfisSistema(ativos);
  }

  return obterPerfisSistema();
}

async function sincronizarPerfisPlanilha(forcar = false) {
  if (typeof URL_API_PLANILHA === "undefined" || !URL_API_PLANILHA) {
    return obterPerfisSistema();
  }

  try {
    const dados = await portalApiGet(`acao=listarPerfis`);

    if (dados && dados.sucesso) {
      aplicarDadosPerfisPlanilha(dados);
      if (forcar) {
        salvarPerfisSistema(obterPerfisSistema());
      }
    }
  } catch (e) {
    // Mantém os perfis do cache local/padrão em caso de falha de rede
  }

  return obterPerfisSistema();
}

async function salvarPerfilPlanilha(perfil) {
  const normalizado = normalizarRegistroPerfil(perfil);
  removerDosPerfisExcluidos(normalizado.id);

  const listaAtual = obterPerfisSistema().filter((p) => p.id !== normalizado.id);
  listaAtual.push(normalizado);
  salvarPerfisSistema(listaAtual);

  if (typeof URL_API_PLANILHA === "undefined" || !URL_API_PLANILHA) {
    return { ok: true, local: true, perfis: obterPerfisSistema() };
  }

  const resultado = await portalApiPost({
      acao: "salvarPerfil",
      perfil: normalizado,
    });

  if (resultado && resultado.sucesso) {
    aplicarDadosPerfisPlanilha(resultado);
    return { ok: true, perfis: obterPerfisSistema() };
  }

  throw new Error(
    (resultado && resultado.erro) || "Falha ao salvar perfil na planilha."
  );
}

async function excluirPerfilPlanilha(idPerfil) {
  const resultadoLocal = excluirPerfilSistema(idPerfil);
  if (!resultadoLocal.ok) {
    return resultadoLocal;
  }

  if (typeof URL_API_PLANILHA === "undefined" || !URL_API_PLANILHA) {
    return { ok: true, local: true, perfis: obterPerfisSistema() };
  }

  const resultado = await portalApiPost({
      acao: "excluirPerfil",
      id: resultadoLocal.perfilExcluido.id,
    });

  if (resultado && resultado.sucesso) {
    aplicarDadosPerfisPlanilha(resultado);
    return { ok: true, perfis: obterPerfisSistema() };
  }

  throw new Error(
    (resultado && resultado.erro) || "Falha ao excluir perfil na planilha."
  );
}

function obterPerfilPorNomeOuId(cargoOuId) {
  const chave = normalizarCargo(cargoOuId);
  if (!chave) return null;
  const perfis = obterPerfisSistema();
  return (
    perfis.find(
      (p) => p.id === chave || normalizarCargo(p.nome) === chave
    ) || null
  );
}

function obterPermissoesSessao(sessao = obterSessaoAtual()) {
  const resultado = { nivel: 0 };
  const controlados = obterModulosControlados();

  if (!sessao) {
    controlados.forEach((m) => {
      resultado[m.permissao] = false;
    });
    return resultado;
  }

  if (ehPerfilAdmin(sessao.cargo)) {
    resultado.nivel = 6;
    controlados.forEach((m) => {
      resultado[m.permissao] = true;
    });
    return resultado;
  }

  const perfilEncontrado = obterPerfilPorNomeOuId(sessao.cargo);
  if (perfilEncontrado) {
    resultado.nivel = limitarNivelPerfil(perfilEncontrado.nivel, 1);
    controlados.forEach((m) => {
      resultado[m.permissao] = Boolean(perfilEncontrado[m.permissao]);
    });
    return resultado;
  }

  const mapa =
    typeof PERMISSOES_POR_CARGO !== "undefined" ? PERMISSOES_POR_CARGO : {};
  const chave = normalizarCargo(sessao.cargo);

  if (mapa[chave]) {
    resultado.nivel = limitarNivelPerfil(mapa[chave].nivel, 1);
    controlados.forEach((m) => {
      resultado[m.permissao] = Boolean(mapa[chave][m.permissao]);
    });
    return resultado;
  }

  controlados.forEach((m) => {
    resultado[m.permissao] = false;
  });
  return resultado;
}

function possuiPermissao(chavePermissao, sessao = obterSessaoAtual()) {
  if (!chavePermissao) return true;
  const perms = obterPermissoesSessao(sessao);
  return Boolean(perms[chavePermissao]);
}

function exigirPermissao(chavePermissao, redirecionarPara = "../home.html") {
  const sessao = obterSessaoAtual();
  if (!sessao) return null;

  if (!possuiPermissao(chavePermissao, sessao)) {
    alert("Você não tem permissão para acessar esta funcionalidade.");
    window.location.replace(redirecionarPara);
    return null;
  }

  return sessao;
}
