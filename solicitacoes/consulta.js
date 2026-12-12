'use strict';

// Consulta de solicitações: contratos, filtros, paginação e apresentação de indicadores.
// A sessão, o transporte RPC e a renderização das ações permanecem no controlador.

function portalLerFiltrosSolicitacoes(obter) {
  return {
    p_loja: obter('loja').value || null,
    p_tipo: obter('tipo').value || null,
    p_status: obter('status').value || null,
    p_limite: 10,
    p_busca: obter('busca-sol').value.trim() || null,
  };
}

function portalNormalizarFiltrosSolicitacoes(filtros) {
  return { ...filtros, p_limite: 10, p_busca: filtros?.p_busca || null };
}

function portalParametrosConsultaSolicitacoes(filtros, cursores) {
  return { ...filtros, p_antes: cursores.at(-1) };
}

function portalAplicarFiltrosSolicitacoes(obter, filtros) {
  obter('loja').value = filtros.p_loja || '';
  obter('tipo').value = filtros.p_tipo || '';
  obter('status').value = filtros.p_status || '';
  obter('busca-sol').value = filtros.p_busca || '';
}

function portalFiltrosSolicitacoesPendentes(f, filtros) {
  return !!filtros && ['p_loja', 'p_tipo', 'p_status', 'p_busca'].some((k) => f[k] !== filtros[k]);
}

function portalSincronizarBuscaSolicitacoes(obter, pendente, busy, cursors, next) {
  obter('estado-edicao').textContent =
    pendente && !busy ? 'Pesquisa alterada. Pressione Enter ou clique em Buscar para aplicar.' : '';
  obter('anterior').disabled = busy || pendente || cursors.length < 2;
  obter('proxima').disabled = busy || pendente || !next;
}

function portalValidarHistoricoSolicitacoes(data) {
  if (
    !data ||
    !Array.isArray(data.registros) ||
    data.registros.length > 10 ||
    !(data.proximo_cursor === null || typeof data.proximo_cursor === 'string') ||
    !Number.isSafeInteger(data.total_filtrado) ||
    data.total_filtrado < 0 ||
    !data.indicadores ||
    !['total', 'andamento', 'concluidas', 'canceladas'].every(
      (k) => Number.isSafeInteger(data.indicadores[k]) && data.indicadores[k] >= 0
    )
  )
    throw Error('Formato inesperado da consulta. Confira a função de histórico 59.');
}

function portalValidarDevolucoesElegiveis(data, podeSolicitar) {
  if (
    !Array.isArray(data?.registros) ||
    !Number.isSafeInteger(data.total_filtrado) ||
    data.registros.some((r) => !podeSolicitar(r))
  ) {
    throw Error('Resposta de elegibilidade inválida.');
  }
}

function portalValorCelulaSolicitacao(r, field) {
  let val = r[field] == null ? '—' : String(r[field]);
  if (field === 'itens') {
    val =
      r.tipo === 'EST'
        ? r.valor_estorno || '—'
        : r.compra_inteira && !r.itens
          ? 'Compra inteira'
          : `${r.itens ?? 0} ${r.itens === 1 ? 'item' : 'itens'}`;
  }
  return val;
}

function portalRenderizarIndicadoresSolicitacoes(obter, data, ms, cursors) {
  obter('vazio').textContent = 'Nenhuma solicitação encontrada.';
  obter('vazio').hidden = data.registros.length !== 0;
  obter('pagina').textContent =
    `Página ${cursors.length} de ${Math.max(1, Math.ceil(data.total_filtrado / 10))}`;
  obter('solTotalFiltro59').textContent =
    `${data.total_filtrado.toLocaleString('pt-BR')} registro(s) no filtro`;
  obter('tempoConsulta').textContent = `Consulta: ${ms} ms`;
  for (const [id, k] of [
    ['total', 'total'],
    ['solAndamento59', 'andamento'],
    ['solConcluidas59', 'concluidas'],
    ['solCanceladas59', 'canceladas'],
  ]) {
    obter(id).textContent = data.indicadores[k].toLocaleString('pt-BR');
  }
}
