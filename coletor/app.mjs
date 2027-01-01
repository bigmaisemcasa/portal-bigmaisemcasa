import { bloquearVertical, ativarVertical } from './orientacao.mjs?v=v7.2.5';
import { abrirAcougue } from '../producao/acougue-ui.mjs?v=v740-consumo-20270101';
import { abrirColetor } from '../producao/coletor-ui.mjs?v=v740-pendencias-20270101';
import { criarOffline, permiteRetomadaOffline, falhaComunicacaoRetomavel, navegadorListaInicialValida } from './offline.mjs?v=v740-egress-hotfix-20261230';
const BASE = 'https://vhjmucuhtgljqskxuhim.supabase.co',
  KEY = 'sb_publishable_VrgM4wlYYBrB48E6fAnHjw_8Qlgmc6d',
  $ = (id) => document.getElementById(id);
const paginaAcougue = location.pathname.endsWith('/acougue.html');
const modoAcougue = paginaAcougue || new URLSearchParams(location.search).get('modo') === 'acougue';
if(modoAcougue&&!paginaAcougue)location.replace(new URL('./acougue.html?modo=acougue',location.href).href);
if(modoAcougue){
  document.body.classList.add('modo-acougue');
  document.title='Bigmais Açougue';
  document.querySelector('link[rel="manifest"]').href='./manifest-acougue.json';
  $('instalar').textContent='Instalar açougue';
  document.querySelector('#atualizacaoColetor strong').textContent='Atualização do açougue';
  document.querySelector('header strong').textContent='Preparo de carnes';
  document.querySelector('header small').textContent='Produção · Açougue';
  document.querySelector('#acesso h1').textContent='Entrar no preparo de carnes';
}
const TTL = 12 * 60 * 60 * 1000,
  INATIVO = 60 * 60 * 1000;
let offline = null;
let sessao = null,
  fechar = null,
  geracao = 0,
  ocupado = false,
  renovando = null,
  install = null,
  timer = null;
const msg = (t) => {
  $('status').textContent = t;
};
const jwt = (t) =>
  typeof t === 'string' &&
  t.length <= 12000 &&
  /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(t);
function claims(t) {
  try {
    const p = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(p + '='.repeat((4 - (p.length % 4)) % 4)));
  } catch {
    return null;
  }
}
function authDados(d, login, anterior = null) {
  const c = claims(d?.access_token);
  if (
    d?.ok !== true ||
    d.login !== login ||
    !['interno', 'entregador'].includes(d.tipo) ||
    !jwt(d.access_token) ||
    c?.role !== 'authenticated' ||
    !c.sub ||
    !c.session_id ||
    !Number.isFinite(c.exp) ||
    !Number.isFinite(d.expires_in) ||
    d.expires_in <= 0 ||
    typeof d.refresh_token !== 'string' ||
    d.refresh_token.length < 8 ||
    d.refresh_token.length > 2048 ||
    /\s/.test(d.refresh_token)
  )
    throw Error('Identidade não confirmada.');
  if (
    anterior &&
    (anterior.tipo !== d.tipo ||
      claims(anterior.token)?.sub !== c.sub ||
      claims(anterior.token)?.session_id !== c.session_id)
  )
    throw Error('Identidade da sessão divergente.');
  const expira = Math.min(c.exp * 1000, Date.now() + d.expires_in * 1000) - 10000;
  if (expira <= Date.now()) throw Error('Sessão indisponível.');
  return { token: d.access_token, refresh: d.refresh_token, expira, login, tipo: d.tipo };
}
async function api(path, body, token, signal) {
  const headers = { apikey: KEY, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + path, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: signal || AbortSignal.timeout(30000),
  });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d || d.ok !== true) {
    const e = Error(
      r.status === 429
        ? 'Muitas tentativas. Tente novamente mais tarde.'
        : d?.mensagem || 'Operação não confirmada.'
    );
    e.status = r.status;
    throw e;
  }
  return d;
}
function prazo(s) {
  return Math.min(s.inicio + TTL, s.atividade + INATIVO, s.retomadaOffline ? s.expira : Infinity);
}
// Sessão restrita à aba, separada da sessão do portal. Nunca guarda senha.
const CHAVE_SESSAO = 'bigmais:coletor:dev:session:v1'+(modoAcougue?':acougue':'');
function validarSessaoGuardada(raw, now = Date.now()) {
  const v = JSON.parse(raw);
  if (!v || !jwt(v.token) || !/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(v.login || '') ||
      !['interno', 'entregador'].includes(v.tipo) ||
      typeof v.refresh !== 'string' || v.refresh.length < 8 || v.refresh.length > 2048 || /\s/.test(v.refresh) ||
      ![v.inicio, v.atividade, v.expira].every(Number.isSafeInteger) ||
      v.inicio > v.atividade || v.atividade > now || prazo(v) <= now) return null;
  const c = claims(v.token);
  if (c?.role !== 'authenticated' || !c.sub || !c.session_id || !Number.isFinite(c.exp) ||
      v.expira > c.exp * 1000 || v.expira > now + TTL) return null;
  return {token:v.token,refresh:v.refresh,login:v.login,tipo:v.tipo,expira:v.expira,
    inicio:v.inicio,atividade:v.atividade,
    confirmado: v.confirmado?.uid === c.sub && v.confirmado?.sid === c.session_id && Number.isSafeInteger(v.confirmado?.em) && v.confirmado.em >= v.inicio && v.confirmado.em <= now ? v.confirmado : null,
    designacao: typeof v.designacao === 'string' && /^[1-9][0-9]{0,17}$/.test(v.designacao) ? v.designacao : ''};
}
function salvarSessao(s = sessao) {
  if (s) try { sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(s)); } catch {}
}
function limparSessaoGuardada() {
  try { sessionStorage.removeItem(CHAVE_SESSAO); } catch {}
}
function lerSessaoGuardada() {
  try {
    const v = validarSessaoGuardada(sessionStorage.getItem(CHAVE_SESSAO));
    if (v) return v;
  } catch {}
  limparSessaoGuardada();
  return null;
}
function encerrar(texto = 'Sessão encerrada.', revogar = true, preservar = false) {
  const anterior = sessao;
  geracao++;
  sessao = null;
  renovando = null;
  if (!preservar) limparSessaoGuardada();
  $('retomarSessao').hidden = !preservar;
  clearTimeout(timer);
  fechar?.();
  fechar = null;
  offline?.fechar();
  offline = null;
  $('conexao').hidden = true;
  $('tarefas').replaceChildren();
  $('tarefas').hidden = true;
  $('sair').hidden = true;
  $('acesso').hidden = false;
  $('senha').value = '';
  msg(texto);
  mostrarAtualizacao();
  if (revogar && anterior?.token)
    fetch(BASE + '/auth/v1/logout?scope=local', {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + anterior.token },
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    }).catch(() => {});
}
function agendar() {
  clearTimeout(timer);
  if (sessao)
    timer = setTimeout(
      () => {
        if (sessao && Date.now() >= prazo(sessao))
          encerrar('Sessão encerrada por segurança. Entre novamente.');
        else agendar();
      },
      Math.max(1000, prazo(sessao) - Date.now())
    );
}
async function tokenAtual(s, g) {
  if (sessao !== s || g !== geracao || Date.now() >= prazo(s)) {
    if (sessao === s) encerrar('Sessão expirada. Entre novamente.');
    throw Error('Sessão indisponível.');
  }
  if (s.expira > Date.now() + 60000) return s.token;
  if (!renovando) {
    const tarefa = (async () => {
      try {
        const d = await api('/functions/v1/bigmais-autenticacao', {
          op: 'renovarSessaoPortal',
          dados: { login: s.login, tipo: s.tipo, refresh_token: s.refresh },
        });
        if (sessao !== s || g !== geracao) throw Error('Sessão encerrada.');
        Object.assign(s, authDados(d, s.login, s));
        salvarSessao(s);
        return s.token;
      } catch (e) {
        if (sessao === s && ([400, 401, 403].includes(e.status) || /Identidade/.test(e.message || '')))
          encerrar('Sessão indisponível. Entre novamente.');
        throw e;
      }
    })();
    renovando = tarefa;
    tarefa
      .finally(() => {
        if (renovando === tarefa) renovando = null;
      })
      .catch(() => {});
  }
  return renovando;
}
// Código de ativação e senha nunca são persistidos.
const marcarRetornoColetor = () => {
  try {
    sessionStorage.setItem('bigmais:retorno-coletor', String(Date.now()));
  } catch {}
};
function mostrarAtivacaoColetor(abrir) {
  $('login').hidden = abrir;
  $('primeiroAcesso').hidden = abrir;
  $('ativacao').hidden = !abrir;
  $('ativacaoCodigo').value = '';
  if (abrir) {
    $('ativacaoUsuario').value = $('usuario').value;
    $('senha').value = '';
    ($('ativacaoUsuario').value ? $('ativacaoCodigo') : $('ativacaoUsuario')).focus();
  } else {
    $('usuario').value = $('ativacaoUsuario').value;
    $('ativacaoUsuario').value = '';
    $('usuario').focus();
  }
}
$('primeiroAcesso').addEventListener('click', () => {
  if (!ocupado && !sessao) {
    msg('');
    mostrarAtivacaoColetor(true);
  }
});
$('ativacaoVoltar').addEventListener('click', () => {
  if (!ocupado) {
    msg('');
    mostrarAtivacaoColetor(false);
  }
});
$('recuperarColetor').addEventListener('click', marcarRetornoColetor);
$('ativacao').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (ocupado || sessao) return;
  const login = $('ativacaoUsuario').value.trim().toLowerCase();
  const codigo = $('ativacaoCodigo').value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(login) || !/^[a-f0-9]{32}$/.test(codigo)) {
    msg('Confira o usuário e bipe novamente o código completo.');
    return;
  }
  const callback = new URL('../recuperar-senha.html', location.href);
  if (
    !['https://portalbigmaisemcasa.com.br/recuperar-senha.html','https://bigmaisemcasa.github.io/portal-bigmaisemcasa/recuperar-senha.html'].includes(callback.href)
  ) {
    msg('Primeiro acesso disponível no coletor publicado no endereço autorizado.');
    return;
  }
  ocupado = true;
  $('ativacaoContinuar').disabled = true;
  $('ativacaoCodigo').value = '';
  msg('Validando autorização…');
  try {
    const d = await api('/functions/v1/bigmais-primeiro-acesso', {
      op: 'ativarFuncionarioExperimental',
      dados: { login, codigo },
    });
    const link = new URL(d.link);
    const hash = link.searchParams.get('token') || '';
    if (
      link.origin !== BASE ||
      link.pathname !== '/auth/v1/verify' ||
      link.searchParams.get('type') !== 'recovery' ||
      link.searchParams.get('redirect_to') !== callback.href ||
      !/^[A-Za-z0-9_-]{16,512}$/.test(hash) ||
      link.username ||
      link.password ||
      link.hash
    )
      throw Error('Autorização não confirmada. Solicite outro código ao responsável.');
    marcarRetornoColetor();
    callback.hash = 'bigmais_recovery=' + encodeURIComponent(hash);
    location.replace(callback.href);
  } catch (e) {
    msg(e.message || 'Ativação não confirmada.');
    $('ativacaoCodigo').focus();
  } finally {
    ocupado = false;
    $('ativacaoContinuar').disabled = false;
  }
});
// Identificador aleatório de instalação, sem nome, IP, chapa, token ou dados de pedidos.
function equipamentoMonitor() {
  try {
    const k = 'bigmais:coletor:dev:equipamento:v1';
    const anterior = localStorage.getItem(k);
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(anterior || '')) return anterior;
    const id = crypto.randomUUID();
    localStorage.setItem(k,id);
    return id;
  } catch { return null; }
}
async function abrirSessao(s, retomarLocal = false, permitirFallback = false) {
  const restaurando = permitirFallback;
  // A fila do açougue é online; nunca gravar alternativas na fila offline convencional.
  if(modoAcougue){
    if(!navigator.onLine)throw Error('O preparo precisa de conexão para receber autorizações.');
    retomarLocal=false;permitirFallback=false;
  }
  const identidade = claims(s.token);
  if (retomarLocal && (!navigator.locks || !globalThis.indexedDB ||
      !permiteRetomadaOffline(s, identidade))) throw Error('Conecte à internet para validar sua sessão.');
  s.retomadaOffline = retomarLocal;
  sessao = s;
  const g = ++geracao;
  salvarSessao(s);
  mostrarAtualizacao();
  $('retomarSessao').hidden = true;
  $('acesso').hidden = true;
  $('tarefas').hidden = false;
  $('sair').hidden = false;
  msg('');
  agendar();
  const atual = () => sessao === s && g === geracao && Date.now() < prazo(s);
  const navegar = { designacaoInicial: s.designacao, aoMudarDesignacao: (id) => {
    if (atual()) { s.designacao = id; salvarSessao(s); mostrarAtualizacao(); }
  }};
  const equipamento = equipamentoMonitor();
  let ultimaMedicao = 0, pendentesMedidos = null, falhasMedidas = 0, falhasEnviadas = 0;
  const remoto = async (op, dados, signal) => {
    const t = await tokenAtual(s, g);
    if (!atual()) throw Error('Sessão indisponível.');
    let r;
    const medir = equipamento && op === 'coletor_listar' && Date.now()-ultimaMedicao >= 30000;
    const falhasSnapshot = falhasMedidas;
    const enviado = medir ? {monitor:{equipamento,revisao:42,pendentes:pendentesMedidos,falha:falhasSnapshot>falhasEnviadas}} : dados;
    try {
      r = await api('/functions/v1/bigmais-producao', { op, dados:enviado }, t, signal);
    } catch (e) {
      if (atual() && ['coletor_listar','acougue_listar'].includes(op) && [401, 403].includes(e.status)) {
        const m =
          (modoAcougue ? 'Acesso ao açougue não autorizado.' : 'Acesso ao coletor não autorizado.') + ' Solicite a habilitação à gestão. Registros locais preservados.';
        encerrar(m);
        throw Error(m);
      }
      throw e;
    }
    if (!atual() || r.homologacao !== true) throw Error('Operação não confirmada.');
    if (medir && r.modo==='DEPARTAMENTOS' && Array.isArray(r.itens)) { ultimaMedicao=Date.now(); falhasEnviadas=falhasSnapshot; }
    if (['coletor_listar','acougue_listar'].includes(op) && r.modo === 'DEPARTAMENTOS' && Array.isArray(r.itens)) {
      const c = claims(s.token);
      s.confirmado = {uid:c.sub,sid:c.session_id,em:Date.now()};
      s.retomadaOffline = false;
      salvarSessao(s);
      agendar();
      msg('');
    }
    return r;
  };
  let listaInicialAcougue = null;
  const remotoAcougue=async(op,dados,signal)=>{
    if(!navigator.onLine)throw Error('Conecte à internet para preparar.');
    const pendentes=offline?.designacoesPendentes()||[];
    if(dados.designacao_id&&pendentes.includes(String(dados.designacao_id)))throw Error('Designação com registros locais aguardando conciliação.');
    const nome=op.replace(/^coletor_/,'acougue_');
    const inicial = nome==='acougue_listar' ? listaInicialAcougue : null;
    if(nome==='acougue_listar')listaInicialAcougue=null;
    const r=nome==='acougue_listar' && Object.keys(dados).length===0 && atual() && navegadorListaInicialValida(inicial)
      ? inicial.resposta : await remoto(nome,dados,signal);
    return nome==='acougue_listar'?{...r,itens:r.itens.filter(i=>!pendentes.includes(String(i.designacao_id))),bloqueadas:pendentes}:r;
  };
  let listaInicial = null;
  if (!retomarLocal) {
    try {
      const acesso = await (modoAcougue?remotoAcougue:remoto)('coletor_listar', {}, AbortSignal.timeout(10000));
      if (acesso.modo !== 'DEPARTAMENTOS' || !Array.isArray(acesso.itens))
        throw Error('Acesso ao coletor não confirmado.');
      if(modoAcougue)listaInicialAcougue = {resposta:acesso, em:Date.now()};
      else listaInicial = {resposta:acesso, em:Date.now()};
    } catch (e) {
      // Apenas restauração da mesma aba; falhas de autenticação nunca autorizam contingência.
      if (!permitirFallback || !atual() || !falhaComunicacaoRetomavel(e) ||
          !navigator.locks || !globalThis.indexedDB || !permiteRetomadaOffline(s, claims(s.token)))
        throw e;
      retomarLocal = true;
      s.retomadaOffline = true;
      salvarSessao(s);
      agendar();
    }
  }
  if (retomarLocal)
    msg('Retomada local: designação já iniciada. Aguardando revalidação na internet.');
  let atualizarLocal = null;
  if (!navigator.locks || !globalThis.indexedDB) {
    const c = $('conexao');
    c.hidden = false;
    c.classList.add('pendente');
    c.textContent =
      'Este navegador não suporta armazenamento offline seguro. Separação disponível somente com internet.';
    const requestInicial = (op,dados,signal) => {
      const inicial=listaInicial;
      listaInicial=null;
      if(op==='coletor_listar' && atual() && navegadorListaInicialValida(inicial)) return Promise.resolve(inicial.resposta);
      return remoto(op,dados,signal);
    };
    fechar = modoAcougue?abrirAcougue({host:$('tarefas'),atual,request:remotoAcougue,...navegar}):abrirColetor({ host: $('tarefas'), atual, request: requestInicial, ...navegar });
    return;
  }
  offline = await criarOffline({
    uid: identidade.sub,
    designacaoRetomada: retomarLocal ? s.designacao : '',
    listaInicial,
    restaurando,
    somentePendencias: modoAcougue,
    remoto,
    atual,
    notificar: (e) => {
      if (!atual()) return;
      pendentesMedidos = Number.isInteger(e.pendentes) && e.pendentes>=0 && e.pendentes<=2000 ? e.pendentes : null;
      if (e.erro || !e.rede) falhasMedidas++;
      const c = $('conexao');
      c.hidden = false;
      c.textContent =
        (e.erro || (!e.rede ? 'Sem conexão' : e.sync ? 'Sincronizando…' : 'Conectado')) +
        ' · ' +
        e.pendentes +
        ' registro(s) aguardando envio';
      c.classList.toggle('pendente', !e.rede || !!e.pendentes || !!e.erro);
      if (e.itens) atualizarLocal?.(e.itens);
      mostrarAtualizacao();
    },
  });
  if (!atual()) {
    offline.fechar();
    offline = null;
    return;
  }
  if(modoAcougue){
    // A fila convencional continua protegida e sincronizada por suas próprias operações.
    // Não redirecionar registros físicos antigos para o açougue.
    fechar=abrirAcougue({host:$('tarefas'),atual,request:remotoAcougue,...navegar});
    return;
  }
  fechar = abrirColetor({
    host: $('tarefas'),
    atual,
    request: offline.request,
    ...navegar,
    receberAtualizacao: (f) => (atualizarLocal = f),
    modoOffline: true,
  });
}
async function restaurarSessao() {
  if (ocupado || sessao) return;
  const s = lerSessaoGuardada();
  if (!s) { $('retomarSessao').hidden = true; return; }
  ocupado = true;
  $('entrar').disabled = true;
  $('retomarSessao').disabled = true;
  msg('Restaurando sessão…');
  try {
    if (!navigator.onLine && !permiteRetomadaOffline(s, claims(s.token))) {
      $('retomarSessao').hidden = false;
      msg('Sem internet. Conecte para validar a sessão. Registros locais preservados.');
      return;
    }
    await abrirSessao(s, !navigator.onLine, true);
  } catch (e) {
    if (sessao === s) {
      // A renovação e a consulta de acesso já invalidam sessões rejeitadas.
      // Uma falha na lista ou na abertura do armazenamento não equivale a logout.
      const definitivo = [401,403].includes(e.status) || /Identidade/.test(e.message || '');
      if (!definitivo) salvarSessao(s);
      const detalhe = /outra janela|Armazenamento ocupado/.test(e.message || '')
        ? 'A janela anterior ainda está liberando o coletor. Feche outra janela, se houver, e toque em Retomar sessão.'
        : 'Não foi possível restaurar agora. Toque em Retomar sessão. Registros locais preservados.';
      encerrar(definitivo ? 'Sessão indisponível. Entre novamente.' : detalhe, false, !definitivo);
    } else if (!sessao && lerSessaoGuardada()) {
      $('retomarSessao').hidden = false;
      msg('Retomada local indisponível. Conecte à internet. Registros preservados.');
    }
  } finally {
    ocupado = false;
    $('entrar').disabled = false;
    $('retomarSessao').disabled = false;
  }
}
$('retomarSessao').addEventListener('click', restaurarSessao);
window.addEventListener('online', restaurarSessao);
$('login').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (ocupado || sessao) return;
  const login = $('usuario').value.trim().toLowerCase();
  let senha = $('senha').value;
  $('senha').value = '';
  if (!/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(login)) {
    msg('Informe um usuário válido.');
    return;
  }
  limparSessaoGuardada();
  $('retomarSessao').hidden = true;
  ocupado = true;
  $('entrar').disabled = true;
  msg('Autenticando…');
  try {
    const d = await api('/functions/v1/bigmais-autenticacao', {
      op: 'entrarUsuarioExperimental',
      dados: { login, senha, renovacao: true },
    });
    senha = '';
    const now = Date.now(),
      s = { ...authDados(d, login), inicio: now, atividade: now };
    await abrirSessao(s);
  } catch (e) {
    const mensagem = falhaComunicacaoRetomavel(e)
      ? (sessao ? 'Login confirmado, mas não foi possível consultar as tarefas. Verifique a conexão e tente novamente. Registros locais preservados.' : 'Não foi possível confirmar o login pela internet. Verifique a conexão e tente novamente.')
      : e.message || 'Não foi possível entrar.';
    if (sessao && falhaComunicacaoRetomavel(e)) {
      // Credenciais já confirmadas: manter a sessão da aba para uma nova consulta.
      salvarSessao(sessao);
      encerrar('Login confirmado. Toque em Retomar sessão quando houver conexão. Registros locais preservados.',false,true);
    } else encerrar(mensagem, !!sessao);
  } finally {
    senha = '';
    ocupado = false;
    $('entrar').disabled = false;
  }
});
$('sair').addEventListener('click', () => {
  if (
    offline?.pendentes() &&
    !window.confirm(
      'Há registros aguardando envio. Eles ficam no equipamento; entre novamente com o mesmo usuário e internet para sincronizar. Sair?'
    )
  )
    return;
  encerrar();
});
for (const tipo of ['pointerdown', 'keydown', 'input'])
  document.addEventListener(
    tipo,
    (e) => {
      if (e.isTrusted && sessao) {
        if (Date.now() >= prazo(sessao)) {
          encerrar('Sessão expirada. Entre novamente.');
          return;
        }
        sessao.atividade = Date.now();
        salvarSessao();
        agendar();
      }
    },
    { passive: true }
  );
document.addEventListener('visibilitychange', () => {
  if (sessao && Date.now() >= prazo(sessao)) encerrar('Sessão expirada. Entre novamente.');
});
// F5 não é logout. Preservar a sessão desta aba e liberar a trava da fila
// quando o documento for descartado, sem limpar IndexedDB ou revogar o token.
window.addEventListener('pagehide', e=>{
  if(sessao) salvarSessao(sessao);
  if(!e.persisted) offline?.fechar();
});
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  install = e;
  $('instalar').hidden = false;
});
$('instalar').addEventListener('click', async () => {
  if (!install) return;
  const p = install;
  install = null;
  $('instalar').hidden = true;
  try {
    await p.prompt();
  } catch {}
});
window.addEventListener('appinstalled', () => {
  $('instalar').hidden = true;
  install = null;
});
// Uma versão nova fica em espera enquanto houver uma janela da versão anterior.
// Nunca dispara reload, skipWaiting, logout ou limpeza de IndexedDB.
let registroAtualizacao = null;
function mostrarAtualizacao() {
  const painel = $('atualizacaoColetor');
  const esperando = Boolean(registroAtualizacao?.waiting && navigator.serviceWorker.controller);
  painel.hidden = !esperando;
  if (!esperando) return;
  const n = offline?.pendentes();
  const texto = !navigator.onLine
    ? 'Nova versão disponível. Continue a separação e reconecte antes de atualizar.'
    : sessao?.designacao
      ? 'Nova versão disponível. Termine a separação antes de fechar o coletor.'
      : n > 0
        ? 'Nova versão disponível. Aguarde o envio dos registros pendentes.'
        : sessao || ocupado
          ? 'Nova versão disponível. Finalize as atividades, confira a fila e saia normalmente.'
          : 'Nova versão disponível. Depois de confirmar que não há registros pendentes, feche todas as janelas do coletor e abra novamente com internet.';
  $('atualizacaoMensagem').textContent = texto;
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).then(reg => {
    registroAtualizacao = reg;
    const observar = worker => worker?.addEventListener('statechange', mostrarAtualizacao);
    observar(reg.installing);
    reg.addEventListener('updatefound', () => observar(reg.installing));
    mostrarAtualizacao();
    navigator.serviceWorker.addEventListener('controllerchange', mostrarAtualizacao);
    let ultimaBuscaAtualizacao = 0;
    function verificarAtualizacao() {
      if (reg.waiting || Date.now() - ultimaBuscaAtualizacao < 60000) return;
      ultimaBuscaAtualizacao = Date.now();
      reg.update().catch(() => {});
    }
    window.addEventListener('online', () => { verificarAtualizacao(); mostrarAtualizacao(); });
    window.addEventListener('offline', mostrarAtualizacao);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        verificarAtualizacao();
        mostrarAtualizacao();
      }
    });
  }).catch(() => {
    $('atualizacaoColetor').hidden = false;
    $('atualizacaoMensagem').textContent = 'Não foi possível verificar a instalação do coletor. Não limpe os dados do navegador; confira a conexão.';
  });
}

// Orientação: tentativa silenciosa ao abrir e retornar ao aplicativo.
const controleVertical=$('fixarVertical');
const avisoVertical=$('avisoVertical');
const mobileVertical=()=> !modoAcougue && (/Android|Mobile/i.test(navigator.userAgent) ||
  window.matchMedia('(display-mode: standalone)').matches);
let travandoVertical=false;
async function tentarVertical() {
  if (!mobileVertical() || travandoVertical || document.visibilityState==='hidden') return;
  travandoVertical=true;
  try {
    const ok=await bloquearVertical();
    controleVertical.hidden=ok;
    if (ok) avisoVertical.hidden=true;
  } finally { travandoVertical=false; }
}
controleVertical.hidden=!mobileVertical();
controleVertical.addEventListener('click',async()=>{
  if(travandoVertical)return;
  travandoVertical=true;
  controleVertical.disabled=true;
  try {
    const ok=await ativarVertical();
    controleVertical.hidden=ok;
    avisoVertical.hidden=ok;
    avisoVertical.textContent=ok?'':'O equipamento não permitiu bloquear a tela pelo aplicativo. Desative Rotação automática nas configurações do Android e mantenha a posição vertical.';
  } finally {controleVertical.disabled=false;travandoVertical=false;}
});
document.addEventListener('visibilitychange',()=>{void tentarVertical();});
document.addEventListener('fullscreenchange',()=>{void tentarVertical();});
document.addEventListener('webkitfullscreenchange',()=>{void tentarVertical();});
window.addEventListener('orientationchange',()=>{void tentarVertical();});
void tentarVertical();
void restaurarSessao();
