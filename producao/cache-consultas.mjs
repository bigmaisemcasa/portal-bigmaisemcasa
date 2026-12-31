// Respostas JSON em memória, sem armazenamento persistente ou chamadas de rede.
export function diaOperacionalProducao(agora = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(agora).map(p => [p.type, p.value]));
  return p.year + '-' + p.month + '-' + p.day;
}
const copiar = r => JSON.parse(JSON.stringify(r));
export function criarMemoriaConsultasProducao({ limite = 8, agora = Date.now } = {}) {
  const entradas = new Map(), contextos = new Map();
  let sessao = null, escopo = '', dia = '', epoca = 0, revisao = null;
  function invalidar() {
    entradas.clear();
    epoca++;
  }
  function sincronizar(novaSessao, novoEscopo, novoDia) {
    if (sessao !== novaSessao || escopo !== novoEscopo || dia !== novoDia) {
      invalidar();
      contextos.clear();
      revisao = null;
      sessao = novaSessao;
      escopo = novoEscopo;
      dia = novoDia;
    }
  }
  function contexto(area, c) {
    if (!c || typeof c.revisao !== 'string' || !Array.isArray(c.lojas) || !c.lojas.length) {
      invalidar();
      return null;
    }
    const chave = JSON.stringify(c);
    if ((revisao !== null && revisao !== c.revisao) ||
        (contextos.has(area) && contextos.get(area) !== chave)) invalidar();
    revisao = c.revisao;
    contextos.set(area, chave);
    return chave;
  }
  function obter(chave) {
    if (!sessao || !chave || !entradas.has(chave)) return null;
    const entrada = entradas.get(chave);
    entradas.delete(chave);
    entradas.set(chave, entrada);
    return { ...entrada, resposta: copiar(entrada.resposta) };
  }
  function guardar(chave, resposta, rota, versao) {
    if (!sessao || !chave || versao !== epoca) return null;
    const em = agora();
    entradas.delete(chave);
    entradas.set(chave, { resposta: copiar(resposta), rota, em });
    while (entradas.size > limite) entradas.delete(entradas.keys().next().value);
    return em;
  }
  function limpar() {
    invalidar();
    contextos.clear();
    sessao = null;
    escopo = dia = '';
    revisao = null;
  }
  return { sincronizar, contexto, obter, guardar, invalidar, limpar, versao: () => epoca };
}
export function leituraCacheavelProducao(area, body) {
  return (['departamentos','mapas','designacoes','relatorio'].includes(area) && body.op === 'departamentos') ||
    (area === 'painel' && ['painel','detalhe'].includes(body.op));
}
export function respostaCacheavelProducao(body, r) {
  if (r?.ok !== true || r.homologacao !== true) return false;
  if (body.op === 'departamentos')
    return r.modo === 'DEPARTAMENTOS' && typeof r.revisao === 'string' &&
      ['itens','colaboradores','designacoes','status_elegiveis'].every(k => Array.isArray(r[k]));
  if (body.op === 'painel') return r.modo === 'PAINEL' && Array.isArray(r.pedidos);
  if (body.op === 'detalhe') return r.modo === 'DETALHE' &&
    r.pedido?.id === body.pedido_pk && Array.isArray(r.itens);
  return false;
}
