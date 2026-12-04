const CHAVE_SESSAO_PORTAL = "bigmais-dev:bigmais_sessao_usuario_v1";

function obterSessaoAtual() {
  if (typeof API_DEV_LIBERADA === "undefined" || !API_DEV_LIBERADA) return null;
  try {
    const raw =
      sessionStorage.getItem(CHAVE_SESSAO_PORTAL) ||
      localStorage.getItem(CHAVE_SESSAO_PORTAL);
    if (!raw) return null;
    const sessao = JSON.parse(raw);
    if (!sessao || !sessao.id || !sessao.nome) return null;
    return sessao;
  } catch (e) {
    return null;
  }
}

function salvarSessaoAtual(usuario, lembrarDispositivo = true) {
  if (typeof API_DEV_LIBERADA === "undefined" || !API_DEV_LIBERADA) {
    throw new Error("Sessão indisponível. Entre pela página de login atual.");
  }
  const payload = JSON.stringify({
    id: usuario.id,
    nome: usuario.nome,
    cargo: usuario.cargo,
    lojas: Array.isArray(usuario.lojas) ? usuario.lojas : [],
    loginEm: new Date().toISOString(),
  });

  sessionStorage.setItem(CHAVE_SESSAO_PORTAL, payload);
  if (lembrarDispositivo) {
    localStorage.setItem(CHAVE_SESSAO_PORTAL, payload);
  } else {
    localStorage.removeItem(CHAVE_SESSAO_PORTAL);
  }
}

function encerrarSessao(caminhoLogin = "index.html") {
  sessionStorage.removeItem(CHAVE_SESSAO_PORTAL);
  localStorage.removeItem(CHAVE_SESSAO_PORTAL);
  window.location.href = caminhoLogin;
}

function exigirAutenticacao(caminhoLogin = "../index.html") {
  const sessao = obterSessaoAtual();
  if (!sessao) {
    window.location.replace(caminhoLogin);
    return null;
  }
  return sessao;
}
