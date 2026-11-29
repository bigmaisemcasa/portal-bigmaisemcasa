const CHAVE_SESSAO_PORTAL = "bigmais_sessao_usuario_v1";

function obterUsuarioConfig(usuarioId) {
  if (typeof USUARIOS_PREDEFINIDOS === "undefined") return null;
  return USUARIOS_PREDEFINIDOS.find((u) => u.id === usuarioId) || null;
}

function obterSessaoAtual() {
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

async function consultarStatusUsuarioPlanilha(usuarioId) {
  const separador = URL_API_PLANILHA.includes("?") ? "&" : "?";
  const url = `${URL_API_PLANILHA}${separador}acao=consultarUsuario&usuarioId=${encodeURIComponent(usuarioId)}&t=${Date.now()}`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return await resp.json();
}

async function cadastrarSenhaUsuarioPlanilha(usuarioConfig, senha) {
  const salt = gerarSaltHex(16);
  const senhaHash = await calcularHashSenha(senha, salt);

  const resp = await fetch(URL_API_PLANILHA, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      acao: "cadastrarSenha",
      usuarioId: usuarioConfig.id,
      nome: usuarioConfig.nome,
      cargo: usuarioConfig.cargo,
      lojas: usuarioConfig.lojas.join(", "),
      salt,
      senhaHash,
    }),
  });

  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return await resp.json();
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

  const resp = await fetch(URL_API_PLANILHA, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      acao: "autenticarUsuario",
      usuarioId: usuarioConfig.id,
      senhaHash,
    }),
  });

  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return await resp.json();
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

function iniciarDetectorAtualizacaoPWA() {
  if (!("serviceWorker" in navigator)) return;

  const path = window.location.pathname;
  let swUrl = "./sw.js";
  if (
    path.includes("/solicitacoes/devolucao/") ||
    path.includes("/solicitacoes/estorno/")
  ) {
    swUrl = "../../sw.js";
  } else if (
    path.includes("/solicitacoes/") ||
    path.includes("/entregas/") ||
    path.includes("/producao/")
  ) {
    swUrl = "../sw.js";
  }

  let recarregandoPorAtualizacao = false;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (recarregandoPorAtualizacao) return;
    recarregandoPorAtualizacao = true;
    window.location.reload();
  });

  navigator.serviceWorker
    .register(swUrl)
    .then((reg) => {
      if (reg.waiting) {
        mostrarBannerAtualizacao(reg.waiting);
      }

      reg.addEventListener("updatefound", () => {
        const novoWorker = reg.installing;
        if (!novoWorker) return;

        novoWorker.addEventListener("statechange", () => {
          if (
            novoWorker.state === "installed" &&
            navigator.serviceWorker.controller
          ) {
            mostrarBannerAtualizacao(novoWorker);
          }
        });
      });

      setInterval(() => reg.update(), 5 * 60 * 1000);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") reg.update();
      });
    })
    .catch(() => {});
}

function mostrarBannerAtualizacao(worker) {
  if (document.getElementById("banner-atualizacao-portal")) return;

  const banner = document.createElement("div");
  banner.id = "banner-atualizacao-portal";
  banner.style.cssText = [
    "position: fixed",
    "bottom: 18px",
    "right: 18px",
    "z-index: 99999",
    "background: #1e293b",
    "color: #ffffff",
    "padding: 12px 16px",
    "border-radius: 10px",
    "box-shadow: 0 10px 25px rgba(0,0,0,0.28)",
    "display: flex",
    "align-items: center",
    "gap: 12px",
    "font-family: inherit",
    "font-size: 14px",
  ].join(";");

  banner.innerHTML =
    "<span>Nova versão do portal disponível!</span>" +
    '<button type="button" id="btn-aplicar-atualizacao" style="background:#d32f2f;color:#fff;border:none;padding:7px 13px;border-radius:6px;font-weight:600;cursor:pointer;">Atualizar</button>';

  document.body.appendChild(banner);

  document
    .getElementById("btn-aplicar-atualizacao")
    .addEventListener("click", (e) => {
      e.currentTarget.disabled = true;
      e.currentTarget.textContent = "Atualizando...";
      worker.postMessage({ tipo: "ATIVAR_NOVA_VERSAO" });
    });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciarDetectorAtualizacaoPWA);
} else {
  iniciarDetectorAtualizacaoPWA();
}