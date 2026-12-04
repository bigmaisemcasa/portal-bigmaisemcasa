function obterUsuarioConfig(usuarioId) {
  if (typeof USUARIOS_PREDEFINIDOS === "undefined") return null;
  return USUARIOS_PREDEFINIDOS.find((u) => u.id === usuarioId) || null;
}

function gerarSaltHex(tamanhoBytes = 16) {
  const bytes = new Uint8Array(tamanhoBytes);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function calcularHashSenha(senha, salt) {
  const encoder = new TextEncoder();
  const dados = encoder.encode(`${salt}:${senha}`);
  const digest = await crypto.subtle.digest("SHA-256", dados);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

async function listarUsuariosPlanilha() {
  return await portalApiGet(`acao=listarUsuarios`);
}

async function consultarStatusUsuarioPlanilha(usuarioId) {
  return await portalApiGet(`acao=consultarUsuario&usuarioId=${encodeURIComponent(usuarioId)}`);
}

async function cadastrarSenhaUsuarioPlanilha(usuarioConfig, senha) {
  const salt = gerarSaltHex(16);
  const senhaHash = await calcularHashSenha(senha, salt);
  const lojasStr = Array.isArray(usuarioConfig.lojas)
    ? usuarioConfig.lojas.join(", ")
    : String(usuarioConfig.lojas || "");

  return await portalApiPost({
      acao: "cadastrarSenha",
      usuarioId: usuarioConfig.id,
      nome: usuarioConfig.nome,
      cargo: usuarioConfig.cargo,
      lojas: lojasStr,
      salt,
      senhaHash,
    });
}

async function solicitarResetSenhaPlanilha(usuarioConfig) {
  const lojasStr = Array.isArray(usuarioConfig?.lojas)
    ? usuarioConfig.lojas.join(", ")
    : String(usuarioConfig?.lojas || "");

  return await portalApiPost({
      acao: "solicitarResetSenha",
      usuarioId: usuarioConfig.id,
      nome: usuarioConfig.nome || usuarioConfig.id,
      loja: lojasStr,
    });
}

async function cadastrarNovoUsuarioAdmin({
  usuarioId,
  nome,
  cargo,
  lojas = [],
  senhaInicial = "",
}) {
  const sessao = obterSessaoAtual();
  if (!sessao || !possuiPermissao("criarUsuarios", sessao)) {
    throw new Error("Apenas o perfil Admin pode criar novos usuários.");
  }

  const payload = {
    acao: "salvarUsuarioAdmin",
    solicitadoPor: sessao.nome,
    usuario: {
      usuarioId,
      nome,
      cargo,
      lojas: Array.isArray(lojas) ? lojas.join(", ") : String(lojas || ""),
      status: "Ativo",
      senha: senhaInicial || "",
    },
  };

  if (senhaInicial) {
    const salt = gerarSaltHex(16);
    payload.usuario.salt = salt;
    payload.usuario.senhaHash = await calcularHashSenha(senhaInicial, salt);
  }

  return await portalApiPost(payload);
}

async function autenticarUsuarioPlanilha(usuarioConfig, senha) {
  const consulta = await consultarStatusUsuarioPlanilha(usuarioConfig.id);
  if (!consulta.sucesso) {
    throw new Error(consulta.erro || "Erro ao consultar usuário na planilha.");
  }

  if (!consulta.cadastrado || !consulta.salt) {
    return {
      sucesso: false,
      naoCadastrado: true,
      erro: "Usuário ainda não possui senha cadastrada.",
    };
  }

  const senhaHash = await calcularHashSenha(senha, consulta.salt);

  return await portalApiPost({
      acao: "autenticarUsuario",
      usuarioId: usuarioConfig.id,
      senhaHash,
    });
}

function preencherDadosUsuarioLogado({
  seletoresSolicitante = ["#solicitante", "#est-solicitante"],
  seletoresLoja = ["#loja", "#est-loja"],
  somenteSeVazio = false,
} = {}) {
  const sessao = obterSessaoAtual();
  if (!sessao) return null;

  seletoresSolicitante.forEach((seletor) => {
    const el = document.querySelector(seletor);
    if (!el) return;
    if (somenteSeVazio && String(el.value || "").trim() !== "") return;
    el.value = sessao.nome;
  });

  if (Array.isArray(sessao.lojas) && sessao.lojas.length === 1) {
    const lojaUnica = sessao.lojas[0];
    seletoresLoja.forEach((seletor) => {
      const el = document.querySelector(seletor);
      if (!el || el.tagName !== "SELECT") return;
      if (somenteSeVazio && String(el.value || "").trim() !== "") return;
      const existeOpcao = Array.from(el.options).some(
        (opt) => opt.value === lojaUnica
      );
      if (existeOpcao) {
        el.value = lojaUnica;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
  }

  return sessao;
}
