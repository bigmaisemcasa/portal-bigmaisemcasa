// Contrato candidato de permissões da Central de Produção (DEV).
// Não conectado ao portal publicado nem ao banco. O servidor deverá impor
// as mesmas regras sobre identidade, sessão, registros e lojas efetivos.
export const ACOES_PRODUCAO = Object.freeze({
  consultar_separacao_producao: 'Consultar separação',
  consultar_designacoes_producao: 'Consultar designações',
  gerenciar_designacoes_producao: 'Gerenciar designações',
  emitir_mapas_producao: 'Emitir mapas de produção',
  consultar_relatorios_producao: 'Consultar relatórios',
  consultar_pedidos_producao: 'Consultar pedidos',
  importar_pedidos_producao: 'Atualizar base de pedidos',
  conferir_retiradas_producao: 'Conferir retiradas',
});

const ABAS = Object.freeze({
  departamentos: 'consultar_separacao_producao',
  designacoes: 'consultar_designacoes_producao',
  mapas: 'emitir_mapas_producao',
  relatorio: 'consultar_relatorios_producao',
  painel: 'consultar_pedidos_producao',
  importacao: 'importar_pedidos_producao',
});

const DEPENDENCIAS = Object.freeze({
  gerenciar_designacoes_producao: [
    'consultar_separacao_producao',
    'consultar_designacoes_producao',
  ],
  conferir_retiradas_producao: ['consultar_designacoes_producao'],
});

const OPERACOES = Object.freeze({
  consultar_separacao: 'consultar_separacao_producao',
  consultar_designacoes: 'consultar_designacoes_producao',
  designar: 'gerenciar_designacoes_producao',
  cancelar_designacao: 'gerenciar_designacoes_producao',
  complementar_designacao: 'gerenciar_designacoes_producao',
  gerar_mapas: 'emitir_mapas_producao',
  consultar_relatorio: 'consultar_relatorios_producao',
  painel: 'consultar_pedidos_producao',
  detalhe: 'consultar_pedidos_producao',
  previa: 'importar_pedidos_producao',
  confirmar: 'importar_pedidos_producao',
  historico: 'importar_pedidos_producao',
  conferir_retirada: 'conferir_retiradas_producao',
});

export function dependenciasProducaoValidas(acoes) {
  if (
    !Array.isArray(acoes) ||
    acoes.some((a) => typeof a !== 'string') ||
    new Set(acoes).size !== acoes.length
  )
    return false;
  const lista = new Set(acoes);
  return Object.entries(DEPENDENCIAS).every(
    ([acao, deps]) => !lista.has(acao) || deps.every((dep) => lista.has(dep))
  );
}

// Contexto interno normalizado a partir de sessão e vínculo verificados.
// Nunca utilizar esta função para confiar em dados de autorização enviados pelo cliente.
export function criarPoliticaProducao(ctx) {
  const acoes = Array.isArray(ctx?.acoes) ? new Set(ctx.acoes) : new Set();
  const ids = Array.isArray(ctx?.lojas) ? ctx.lojas.map((l) => l?.id) : [];
  const lojasValidas =
    ids.length > 0 &&
    ids.every((id) => typeof id === 'string' && id.trim() === id && id.length > 0) &&
    new Set(ids).size === ids.length;
  const base =
    ctx?.ativo === true &&
    ctx?.sessaoValida === true &&
    lojasValidas &&
    dependenciasProducaoValidas(ctx.acoes);
  const raiz =
    base &&
    ctx.tipo_acesso === 'admin' &&
    ctx.perfil === 'admin' &&
    ctx.escopo_global === true &&
    acoes.has('gerenciar_usuarios');
  const operacional =
    base &&
    ctx.tipo_acesso === 'operacional' &&
    ['atendimento', 'financeiro'].includes(ctx.perfil) &&
    !acoes.has('gerenciar_usuarios');
  const lojas = new Set(raiz || operacional ? ids : []);
  const temAcao = (acao) =>
    Object.hasOwn(ACOES_PRODUCAO, acao) &&
    (raiz ||
      (operacional &&
        acoes.has(acao) &&
        (DEPENDENCIAS[acao] || []).every((dep) => acoes.has(dep))));
  const podeAbrirAba = (aba) => Object.hasOwn(ABAS, aba) && temAcao(ABAS[aba]);
  const lojasNoEscopo = (alvos) =>
    Array.isArray(alvos) &&
    alvos.length > 0 &&
    alvos.every((id) => typeof id === 'string' && lojas.has(id));
  const podeExecutar = (operacao, lojasDosRegistros) => {
    if (!lojasNoEscopo(lojasDosRegistros)) return false;
    if (operacao === 'habilitar_separador') return raiz;
    return Object.hasOwn(OPERACOES, operacao) && temAcao(OPERACOES[operacao]);
  };
  return Object.freeze({
    temAcao,
    podeAbrirAba,
    abasVisiveis: () => Object.keys(ABAS).filter(podeAbrirAba),
    lojasAutorizadas: () => [...lojas],
    podeExecutar,
  });
}
