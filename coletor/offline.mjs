// Fila persistente por usuário autenticado; sem armazenamento de credenciais.
import { localizarBipe, estadoFisico, assinaturaFisica } from '../producao/coletor-ui.mjs?v=v740-pendencias-20270101';
function cacheProduto(catalogo, loja, codigo, produto) {
  const n = { ...catalogo, [loja + '|sku|' + produto.sku]: produto, [loja + '|' + codigo]: produto, [loja + '|' + produto.sku]: produto };
  if (produto.ean) n[loja + '|' + produto.ean] = produto;
  return n;
}
export function sugestaoLocal(catalogo, loja, codigo) {
  const lista = [
    ...new Map(
      Object.entries(catalogo)
        .filter(([k]) => k.startsWith(loja + '|'))
        .map(([, p]) => [p.sku, p])
    ).values(),
  ];
  const gs = lista.map((p) => [{ ...p, loja_id: loja, unidade_designada: p.unidade, piloto_real: true }]);
  const l = localizarBipe(gs, codigo);
  return l.grupos.length === 1 ? lista.find((p) => p.sku === l.grupos[0][0].sku) : null;
}
const feito = (i) => ['SEPARADO', 'DIVERGENCIA'].includes(estadoFisico(i));
const grupo = (rs, d) => rs.filter((i) => i.designacao_id === d.designacao_id);
const item = (rs, d) => grupo(rs, d).find((i) => i.item_id === d.item_id);
const num = (v) => (v == null ? null : Number(v));
const sig = (i) => JSON.stringify(assinaturaFisica(i));
const sigs = (g) => g.map(sig).sort().join('\n');
export function aplicar(rs, e) {
  const d = e.dados,
    g = grupo(rs, d),
    i = item(rs, d);
  if (e.op === 'coletor_finalizar') {
    if (!g.length || !g.every(feito)) throw Error('Há itens pendentes.');
    return rs.map((x) =>
      x.designacao_id === d.designacao_id ? { ...x, finalizacao_pendente: true } : x
    );
  }
  if (!i) throw Error('Item não encontrado.');
  const mudou =
    num(i.quantidade_separada) !== num(d.quantidade) ||
    (i.motivo_divergencia || '') !== (d.motivo || '') ||
    (i.sugestao_sku || '') !== (d.sugestao || '');
  const n = {
    ...i,
    situacao_separacao:
      Number(d.quantidade) >= Number(i.quantidade_designada) ? 'SEPARADO' : 'DIVERGENCIA',
    quantidade_separada: d.quantidade,
    motivo_divergencia: d.motivo || null,
    sugestao_sku: d.sugestao || null,
    sugestao_ean: e.produto?.ean || null,
    sugestao_descricao: e.produto?.descricao || null,
    concluido_pelo_separador: true,
    revisao_execucao:
      Number(i.revisao_execucao || 0) + (e.op === 'coletor_corrigir' && mudou ? 1 : 0),
    sincronizacao_pendente: true,
  };
  if (i.situacao_separacao === 'REVISAR') {
    n.estado_fisico_local = n.situacao_separacao;
    n.situacao_separacao = 'REVISAR';
  }
  return rs.map((x) => (x.designacao_id === d.designacao_id && x.item_id === d.item_id ? n : x));
}
// Uma alteração de origem pode tornar um registro posterior incompatível com a base nova.
// Projete somente o prefixo verificável; nunca descarte nem sobreponha a divergência.
export function projetarFila(s) {
  let itens = s.base;
  for (const e of s.fila) {
    const estado = reconciliar(itens, e);
    if (estado === 'conflito') return { itens, conflito: e };
    if (estado !== 'aplicado') itens = aplicar(itens, e);
  }
  return { itens, conflito: null };
}
export const projetar = (s) => projetarFila(s).itens;
const mensagemConflito = (e) =>
  'Conflito na designação #' +
  e.dados.designacao_id +
  '. Registros locais preservados; novas baixas bloqueadas até revisão. Não limpe os dados do coletor.';
export function preparar(rs, op, dados, produto, id, manual = false) {
  const g = grupo(rs, dados),
    i = item(rs, dados);
  if (
    !g.length ||
    g.some((x) => x.finalizado_em || x.finalizacao_pendente) ||
    !g.every((x) => x.iniciado_coletor_em)
  )
    throw Error('Abra a designação com internet antes de separar.');
  const e = { id, op, dados: { ...dados }, produto: produto || null };
  if (op === 'coletor_finalizar') {
    if (!g.every(feito)) throw Error('Há itens pendentes.');
    e.antes = sigs(g);
  } else {
    if (!i || !['coletor_baixar', 'coletor_corrigir'].includes(op))
      throw Error('Operação inválida.');
    const v = String(dados.quantidade),
      n = Number(v);
    if (
      !/^\d{1,11}(\.\d{1,3})?$/.test(v) ||
      !Number.isFinite(n) ||
      n < 0 ||
      (i.unidade_designada !== 'KG' && n > Number(i.quantidade_designada)) ||
      (i.unidade_designada === 'UN' && !Number.isInteger(n))
    )
      throw Error('Quantidade inválida.');
    if (
      dados.sugestao &&
      (!produto || produto.sku !== dados.sugestao || n >= Number(i.quantidade_designada))
    )
      throw Error('Consulte a sugestão antes de salvar.');
    if (
      op === 'coletor_baixar' &&
      (!['DESIGNADO', 'EM_SEPARACAO'].includes(estadoFisico(i)) ||
        (i.situacao_separacao === 'REVISAR' && !manual))
    )
      throw Error('Item já registrado.');
    if (op === 'coletor_corrigir' && (!feito(i) || String(i.revisao_execucao) !== dados.revisao))
      throw Error('Registro alterado. Atualize.');
    e.antes = sig(i);
    e.depois = sig(item(aplicar(rs, e), dados));
  }
  return e;
}
export function reconciliar(rs, e) {
  const g = grupo(rs, e.dados),
    i = item(rs, e.dados);
  if (e.op === 'coletor_finalizar') {
    if (g.length && g.every((x) => x.finalizado_em))
      return sigs(g.map((x) => ({ ...x, finalizado_em: null }))) === e.antes
        ? 'aplicado'
        : 'conflito';
    return g.length && sigs(g) === e.antes
      ? g.some((x) => x.situacao_separacao === 'REVISAR')
        ? 'encerrar_revisao'
        : 'enviar'
      : 'conflito';
  }
  if (!i || i.finalizado_em) return 'conflito';
  return sig(i) === e.depois
    ? 'aplicado'
    : sig(i) === e.antes
      ? i.situacao_separacao === 'REVISAR'
        ? 'conciliar'
        : 'enviar'
      : 'conflito';
}
function abrirDB() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('bigmais-coletor-prod-offline', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('usuarios');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () => no(Error('Armazenamento ocupado.'));
  });
}
function lerDB(db, k) {
  return new Promise((ok, no) => {
    const r = db.transaction('usuarios', 'readonly').objectStore('usuarios').get(k);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
function salvarDB(db, k, s) {
  return new Promise((ok, no) => {
    const t = db.transaction('usuarios', 'readwrite');
    t.objectStore('usuarios').put(s, k);
    t.oncomplete = () => ok();
    t.onabort = t.onerror = () => no(t.error || Error('Não foi possível salvar no equipamento.'));
  });
}
// Retomada local não autentica no servidor: exige sessão da mesma aba já confirmada,
// token ainda válido e uma designação conhecida. A sincronização revalida no servidor.
export function permiteRetomadaOffline(s, identidade, now = Date.now()) {
  return Boolean(s && identidade?.sub && identidade?.session_id &&
    s.confirmado?.uid === identidade.sub && s.confirmado?.sid === identidade.session_id &&
    Number.isSafeInteger(s.confirmado.em) && s.confirmado.em >= s.inicio && s.confirmado.em <= now &&
    Number.isSafeInteger(s.expira) && s.expira > now &&
    Number.isSafeInteger(s.inicio) && Number.isSafeInteger(s.atividade) &&
    s.inicio <= s.atividade && s.atividade <= now &&
    now < s.inicio + 12*3600000 && now < s.atividade + 3600000 &&
    typeof s.designacao === 'string' && /^[1-9][0-9]{0,17}$/.test(s.designacao));
}
// navigator.onLine pode indicar Wi-Fi conectado mesmo sem acesso à API.
export function falhaComunicacaoRetomavel(e) {
  return ['TypeError','AbortError','TimeoutError'].includes(e?.name) ||
    [502,503,504].includes(e?.status);
}
export function itensRetomadaOffline(s, id) {
  if (!s?.carregado || !id) return [];
  const g = projetar(s).filter(i => i.designacao_id === id);
  return g.length && g.every(i => i.iniciado_coletor_em) ? g : [];
}
// Reutilização exclusiva da consulta autenticada da mesma abertura, por até 5 segundos.
export function navegadorListaInicialValida(inicial, agora=Date.now()) {
  return !!inicial && Number.isFinite(inicial.em) && agora>=inicial.em &&
    agora-inicial.em<=5000 && inicial.resposta?.modo==='DEPARTAMENTOS' &&
    inicial.resposta.homologacao===true && Array.isArray(inicial.resposta.itens);
}
// Durante F5, a página anterior pode ainda estar liberando sua trava exclusiva.
// Aguardar por prazo limitado não permite duas filas concorrentes.
export async function adquirirBloqueioColetor(locks, uid, restaurando = false) {
  const opcoes = restaurando ? {signal:AbortSignal.timeout(3000)} : {ifAvailable:true};
  const liberar = await new Promise(resolve=>{
    locks.request('bigmais-coletor-prod:' + uid, opcoes, async l=>{
      if (!l) {resolve(null);return;}
      await new Promise(r=>resolve(r));
    }).catch(()=>resolve(null));
  });
  if (!liberar) throw Error('Coletor já aberto em outra janela ou ainda encerrando a anterior.');
  return liberar;
}
export async function criarOffline({ uid, remoto, atual, notificar, designacaoRetomada = '', listaInicial = null, restaurando = false, somentePendencias = false }) {
  if (!navigator.locks || !globalThis.indexedDB)
    throw Error('Este navegador não suporta a fila offline segura.');
  const liberar = await adquirirBloqueioColetor(navigator.locks,uid,restaurando);
  if (!atual()) {liberar();throw Error('Sessão encerrada.');}
  // Melhor esforço contra descarte automático de armazenamento; não é garantia de persistência.
  try {
    navigator.storage?.persist?.().catch(() => {});
  } catch {}
  let db, s;
  try {
    db = await abrirDB();
    s = (await lerDB(db, uid)) || { base: [], fila: [], catalogo: {}, carregado: false };
    if (designacaoRetomada && !itensRetomadaOffline(s, designacaoRetomada).length)
      throw Error('Designação iniciada não disponível neste equipamento. Conecte à internet.');
  } catch (e) {
    db?.close();
    liberar();
    throw e;
  }
  let fechado = false,
    sync = false,
    rede = !designacaoRetomada && navigator.onLine,
    restricaoLocal = designacaoRetomada,
    erro = '',
    serie = Promise.resolve(),
    timer = null,
    ultimo = 0,
    falhasConsecutivas = 0;
  const vivo = () => !fechado && atual(),
    serial = (f) => {
      const p = serie.then(f);
      serie = p.catch(() => {});
      return p;
    };
  function aviso() {
    if (vivo())
      try {
        const p = projetarFila(s);
        notificar({
          pendentes: s.fila.length,
          rede,
          sync,
          erro: p.conflito ? mensagemConflito(p.conflito) : erro,
          itens: s.carregado ? (restricaoLocal ? p.itens.filter(i=>i.designacao_id===restricaoLocal) : p.itens) : null,
        });
      } catch {}
  }
  async function persistir(n) {
    if (!vivo()) throw Error('Sessão encerrada.');
    projetar(n);
    await salvarDB(db, uid, n);
    s = n;
    aviso();
  }
  async function chamar(op, dados) {
    if (!vivo()) throw Error('Sessão encerrada.');
    const r = await remoto(op, dados, AbortSignal.timeout(30000));
    if (!vivo()) throw Error('Sessão encerrada.');
    rede = true;
    return r;
  }
  async function listar() {
    const r = await chamar('coletor_listar', {});
    if (r.modo !== 'DEPARTAMENTOS' || !Array.isArray(r.itens)) throw Error('Lista inválida.');
    return r.itens;
  }
  // No tablet, a fila de preparo tem consulta própria. A fila convencional
  // permanece aberta e protegida apenas para conciliar registros locais antigos.
  function deveSincronizar() {
    return vivo() && (!somentePendencias || s.fila.length > 0);
  }
  function agendar(ms = 0) {
    if (!deveSincronizar()) return;
    if (timer !== null) {
      if (ms > 0) return;
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      return sincronizar();
    }, ms);
  }
  async function sincronizar() {
    if (!deveSincronizar() || sync) return;
    if (!navigator.onLine) {
      rede = false;
      aviso();
      agendar(10000);
      return;
    }
    sync = true;
    erro = '';
    let baseConfirmada = false;
    aviso();
    try {
      while (deveSincronizar()) {
        const anterior = s,
          e = s.fila[0],
          rs = await listar();
        if (!e) {
          await serial(async () => {
            if (s === anterior) {
              await persistir({ ...s, base: rs, carregado: true });
              baseConfirmada = true;
            }
          });
          break;
        }
        const estado = reconciliar(rs, e);
        if (estado === 'conflito') {
          erro = mensagemConflito(e);
          await serial(async () => {
            if (s.fila[0]?.id === e.id) {
              await persistir({ ...s, base: rs, carregado: true });
              baseConfirmada = true;
            }
          });
          break;
        }
        if (['enviar', 'conciliar', 'encerrar_revisao'].includes(estado)) {
          const op =
            estado === 'conciliar'
              ? 'coletor_conciliar'
              : estado === 'encerrar_revisao'
                ? 'coletor_finalizar_revisao'
                : e.op;
          const dados =
            estado === 'conciliar'
              ? {
                  acao: e.op === 'coletor_corrigir' ? 'corrigir' : 'baixar',
                  antes: JSON.parse(e.antes),
                  chave: e.id,
                  registro: e.dados,
                }
              : estado === 'encerrar_revisao'
                ? { ...e.dados, antes: e.antes.split('\n').map(JSON.parse) }
                : e.dados;
          const r = await chamar(op, dados);
          if (
            r.designacao_id !== e.dados.designacao_id ||
            (e.op === 'coletor_finalizar'
              ? r.modo !== 'FINALIZACAO' || !r.finalizado_em
              : r.modo !== 'EXECUCAO' || r.item_id !== e.dados.item_id)
          )
            throw Error('Registro não confirmado.');
        }
        // Se o servidor já confirmou o estado, não repetir a mesma leitura.
        const depois = estado === 'aplicado' ? rs : await listar();
        if (reconciliar(depois, e) !== 'aplicado') {
          erro =
            'Registro não conciliado na designação #' +
            e.dados.designacao_id +
            '. Solicite revisão.';
          break;
        }
        await serial(async () => {
          if (s.fila[0]?.id !== e.id) throw Error('Fila alterada.');
          await persistir({ ...s, base: depois, fila: s.fila.slice(1), carregado: true });
          baseConfirmada = true;
        });
        // A leitura de confirmação já é a base atual; não consultar novamente
        // apenas para descobrir que a fila ficou vazia.
        if (!s.fila.length) break;
      }
    } catch (e) {
      // Uma resposta HTTP comprova comunicação, mesmo quando a operação falha.
      const status = Number(e?.status);
      const respondeu = Number.isInteger(status) && status >= 100 && status <= 599;
      rede = navigator.onLine && (respondeu || !falhaComunicacaoRetomavel(e));
      erro = !navigator.onLine
        ? 'Sem internet. Registros locais preservados.'
        : respondeu
          ? 'Servidor não confirmou a sincronização (HTTP ' + status + '). Registros locais preservados.'
          : falhaComunicacaoRetomavel(e)
            ? 'Falha de comunicação com o servidor. Nova tentativa automática. Registros locais preservados.'
            : 'Sincronização não confirmada. Registros locais preservados.';
    } finally {
      if (baseConfirmada) restricaoLocal = '';
      sync = false;
      ultimo = Date.now();
      aviso();
      // Primeiro reenvio mantém 10s; erros consecutivos espaçam novas tentativas.
      falhasConsecutivas = erro && s.fila.length ? Math.min(falhasConsecutivas + 1, 4) : 0;
      const espera = s.fila.length
        ? Math.min(60000, 10000 * 2 ** Math.max(0, falhasConsecutivas - 1))
        : 60000;
      if (deveSincronizar()) agendar(espera);
    }
  }
  const online = () => {
      rede = true;
      erro = '';
      falhasConsecutivas = 0;
      clearTimeout(timer);
      timer = null;
      agendar();
      aviso();
    },
    offline = () => {
      rede = false;
      aviso();
    };
  window.addEventListener('online', online);
  window.addEventListener('offline', offline);
  async function request(op, dados) {
    if (!vivo()) throw Error('Sessão encerrada.');
    if (restricaoLocal && op !== 'coletor_listar' && (op === 'coletor_abrir' || (dados?.designacao_id ?? dados?.registro?.designacao_id) !== restricaoLocal))
      throw Error('Conecte à internet e valide a sessão para trocar de designação.');
    if (op === 'coletor_listar') {
      if (!s.carregado) {
        const rs = await listar();
        await serial(() => persistir({ ...s, base: rs, carregado: true }));
      }
      if (Date.now() - ultimo > 1500) agendar();
      return { modo: 'DEPARTAMENTOS', homologacao: true, itens: restricaoLocal ? itensRetomadaOffline(s, restricaoLocal) : projetar(s) };
    }
    if (op === 'coletor_abrir') {
      if (!navigator.onLine) throw Error('Conecte à internet para iniciar uma nova designação.');
      if (s.fila.length)
        throw Error('Sincronize as separações pendentes antes de iniciar outra designação.');
      return serial(async () => {
        if (s.fila.length)
          throw Error('Sincronize as separações pendentes antes de iniciar outra designação.');
        const r = await chamar(op, dados),
          rs = await listar();
        await persistir({ ...s, base: rs, carregado: true });
        return r;
      });
    }
    if (op === 'coletor_sugerir') {
      const i = item(projetar(s), dados);
      if (!i) throw Error('Item indisponível.');
      const k = i.loja_id + '|' + dados.codigo;
      if (navigator.onLine) {
        try {
          const r = await chamar(op, dados);
          if (r.produto?.sku)
            await serial(() =>
              persistir({
                ...s,
                catalogo: cacheProduto(s.catalogo, i.loja_id, dados.codigo, r.produto),
              })
            );
          return r;
        } catch (e) {
          if (!falhaComunicacaoRetomavel(e)) throw e;
          rede = false;
          aviso();
        }
      }
      const p = sugestaoLocal(s.catalogo, i.loja_id, dados.codigo);
      if (p && p.sku !== i.sku)
        return { modo: 'SUGESTAO', homologacao: true, produto: p, local: true };
      return { modo: 'SUGESTAO', homologacao: true, produto: null, motivo: 'OFFLINE_CATALOGO' };
    }
    return serial(async () => {
      const projecao = projetarFila(s);
      if (projecao.conflito) throw Error(mensagemConflito(projecao.conflito));
      const rs = projecao.itens;
      let manual = false,
        id = crypto.randomUUID();
      if (op === 'coletor_conciliar') {
        const original = dados;
        dados = original.registro;
        const i = item(rs, dados);
        if (
          !i ||
          i.situacao_separacao !== 'REVISAR' ||
          sig(i) !== JSON.stringify(original.antes) ||
          original.acao !== 'baixar'
        )
          throw Error('Registro físico alterado. Atualize.');
        manual = true;
        id = original.chave;
        op = 'coletor_baixar';
      } else if (op === 'coletor_finalizar_revisao') {
        if (
          sigs(grupo(rs, dados)) !==
          dados.antes
            .map((a) => JSON.stringify(a))
            .sort()
            .join('\n')
        )
          throw Error('Registros alterados. Atualize.');
        dados = { designacao_id: dados.designacao_id };
        op = 'coletor_finalizar';
      }
      const i = item(rs, dados);
      let p = dados.sugestao && (s.catalogo[i?.loja_id + '|sku|' + dados.sugestao] || s.catalogo[i?.loja_id + '|' + dados.sugestao]);
      if(p && p.sku!==dados.sugestao)p=null;
      if (!p && i?.sugestao_sku === dados.sugestao && dados.sugestao)
        p = { sku: i.sugestao_sku, ean: i.sugestao_ean, descricao: i.sugestao_descricao };
      const e = preparar(rs, op, dados, p, id, manual);
      if (s.fila.length >= 2000) throw Error('Fila local cheia. Sincronize antes de continuar.');
      await persistir({ ...s, fila: [...s.fila, e] });
      agendar();
      return {
        modo: op === 'coletor_finalizar' ? 'FINALIZACAO' : 'EXECUCAO',
        homologacao: true,
        designacao_id: dados.designacao_id,
        item_id: dados.item_id,
        local: true,
        ...(op === 'coletor_finalizar' ? { finalizado_em: new Date().toISOString() } : {}),
      };
    });
  }
  // Novo login online deve atualizar a lista; fila não enviada jamais é descartada.
  try {
    if (!somentePendencias && !restricaoLocal && !s.fila.length) {
      const rs = navegadorListaInicialValida(listaInicial) && vivo()
        ? listaInicial.resposta.itens : await listar();
      await persistir({ ...s, base: rs, carregado: true });
      ultimo=Date.now();
    }
  } catch (e) {
    window.removeEventListener('online', online);
    window.removeEventListener('offline', offline);
    db.close();
    liberar();
    throw e;
  }
  // Fila pendente exige sincronização imediata; uma lista recém-confirmada não.
  // No tablet sem pendências, apenas informa o estado local, sem consultar o coletor.
  if (somentePendencias) aviso();
  agendar(!restricaoLocal && !s.fila.length && ultimo ? 60000 : 0);
  return {
    request,
    pendentes: () => s.fila.length,
    designacoesPendentes:()=>[...new Set(s.fila.map(e=>String(e.dados?.designacao_id??'')).filter(Boolean))],
    fechar() {
      fechado = true;
      clearTimeout(timer);
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      serie.finally(() => {
        db.close();
        liberar();
      });
    },
  };
}
