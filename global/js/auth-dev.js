// Transporte exclusivo da autenticação DEV. Não habilita o transporte legado.
const DEV_AUTH_URL = URL_API_PLANILHA;
const DEV_AUTH_STORAGE = "bigmais-desenvolvimento-v5:auth-token-v1";
const DEV_AUTH_ROTAS = Object.freeze(["login", "definirSenha", "sessaoAtual", "logout", "listarUsuarios", "emitirCodigoAcesso", "salvarUsuarioAdmin", "salvarPerfil", "excluirPerfil", "salvarLoja", "excluirLoja", "listarSolicitacoes", "buscarProduto", "criar", "editar", "atualizarStatus", "criarEstorno", "editarEstorno", "statusEstorno", "listarEntregadoresDev", "salvarEntregadorDev", "listarLancamentosDev", "salvarLancamentoDev", "editarLancamentoDev", "excluirLancamentoDev", "emitirCodigoMotoristaDev", "revogarMotoristaDev", "definirSenhaMotoristaDev", "loginMotoristaDev", "consultarMotoristaDev", "logoutMotoristaDev", "solicitarRedefinicaoDev", "listarRedefinicoesDev", "encerrarRedefinicaoDev", "confirmarComunicacaoTeste", "fecharCompetenciaDev", "listarNomesMotoristasTesteDev", "consultarEntregasSimuladasDev", "listarNomesEntregadoresV5", "consultarComissoesV5"]);
const devAuthTokenValido = v => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const devAuthSenhaValida = v => typeof v === "string" && Array.from(v).length >= 6 && new TextEncoder().encode(v).length <= 256;
// Consultas não alteram registros; escritas conservam o limite anterior e nunca são repetidas.
const DEV_AUTH_CONSULTAS = Object.freeze(["sessaoAtual", "listarUsuarios", "listarSolicitacoes", "buscarProduto", "listarEntregadoresDev", "listarLancamentosDev", "listarRedefinicoesDev", "consultarMotoristaDev", "listarNomesMotoristasTesteDev", "consultarEntregasSimuladasDev", "listarNomesEntregadoresV5", "consultarComissoesV5"]);
async function devAuthPost(payload, aoDemorar) {
  if (!payload || !DEV_AUTH_ROTAS.includes(payload.acao)) throw Error("Operação indisponível nesta etapa.");
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(DEV_AUTH_URL)) throw Error("API ainda não configurada para publicação.");
  const consulta = DEV_AUTH_CONSULTAS.includes(payload.acao);
  const controller = new AbortController();
  let timer, aviso;
  try {
    // O limite abrange a resposta inteira, inclusive a leitura do JSON.
    const limite = new Promise((_, reject) => {
      timer = setTimeout(() => { reject(Error("Tempo de espera excedido")); controller.abort(); }, consulta ? 20000 : 45000);
    });
    if (consulta && typeof aoDemorar === "function") aviso = setTimeout(() => { try { aoDemorar(); } catch (_) {} }, 5000);
    const requisicao = (async () => {
      const r = await fetch(DEV_AUTH_URL, {method:"POST", headers:{"Content-Type":"text/plain;charset=utf-8"}, body:JSON.stringify(payload), mode:"cors", credentials:"omit", redirect:"follow", cache:"no-store", referrerPolicy:"no-referrer", signal:controller.signal});
      if (!r.ok || !/^application\/json\b/i.test(r.headers.get("Content-Type") || "")) throw Error("Resposta indisponível");
      const d = await r.json();
      if (!d || typeof d.sucesso !== "boolean") throw Error("Resposta inválida");
      return d;
    })();
    return await Promise.race([requisicao, limite]);
  } catch (_) {
    throw Error(consulta ? "Consulta indisponível ou tempo de espera excedido. Atualize para tentar novamente." : "Não foi possível comunicar com a API. Confira a implantação e a conexão. Não repita automaticamente a operação.");
  } finally { clearTimeout(timer); if (aviso !== undefined) clearTimeout(aviso); }
}
function devAuthLimpar() {
  try { sessionStorage.removeItem(DEV_AUTH_STORAGE); } catch (_) {}
}
function devAuthLer() {
  try {
    const d = JSON.parse(sessionStorage.getItem(DEV_AUTH_STORAGE) || "null");
    if (d && devAuthTokenValido(d.token) && Date.parse(d.expiraEm) > Date.now()) return d;
  } catch (_) {}
  devAuthLimpar(); return null;
}
function devAuthGuardar(d) {
  if (!d || !devAuthTokenValido(d.token) || !(Date.parse(d.expiraEm) > Date.now())) throw Error("Sessão inválida ou relógio do dispositivo incorreto.");
  sessionStorage.setItem(DEV_AUTH_STORAGE, JSON.stringify({token:d.token, expiraEm:d.expiraEm}));
}
async function devAuthConsultar() {
  const s = devAuthLer(); if (!s) return null;
  const d = await devAuthPost({acao:"sessaoAtual", token:s.token});
  if (devAuthLer()?.token !== s.token) return null;
  if (!d.sucesso || !d.usuario || !d.permissoes || !Array.isArray(d.lojasAutorizadas)) {devAuthLimpar();return null;}
  return d;
}
async function devAuthSair() {
  const s = devAuthLer(); devAuthLimpar();
  if (!s) return false;
  try {return (await devAuthPost({acao:"logout",token:s.token})).sucesso === true;} catch (_) {return false;}
}

// A tela não persiste registros. O host mantém módulos abertos apenas em RAM.
function devAuthRetemTela() {
  try { return !!devAuthLer() && (window.parent===window || window.parent.devPortalRetencao(window)===true); }
  catch (_) {return false;}
}

function devAuthModuloVisivel() {
  if(document.hidden)return false;
  try {return window.parent===window||window.parent.devPortalVisivel(window)===true;}catch(_){return false;}
}
