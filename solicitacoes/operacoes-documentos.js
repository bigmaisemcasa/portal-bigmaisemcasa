'use strict';

// Operações de status e contratos de documentos.
// O servidor continua responsável pela autorização e pelas transições efetivas.

function portalAcoesDocumentoSolicitacao(r, podeLoja, add) {
  if (!podeLoja('consultar', r.loja)) return;
  const dev = ['DEV', 'TRC'].includes(r.tipo);
  if (
    dev &&
    (r.tipo !== 'DEV' || r.dev_vinculada === false) &&
    r.status === 'Em andamento' &&
    podeLoja('concluir_dev_trc', r.loja)
  ) {
    add('Concluir', 'Concluída');
  }
  if (
    (r.tipo !== 'DEV' || r.dev_vinculada === false) &&
    (r.status === 'Em andamento' ||
      (r.tipo === 'EST' &&
        r.status === 'Aguardando Financeiro' &&
        podeLoja('cancelar_estorno_financeiro', r.loja))) &&
    podeLoja('cancelar_solicitacoes', r.loja)
  ) {
    add('Cancelar', 'Cancelada');
  }
  if (
    (r.tipo !== 'DEV' || r.dev_vinculada === false) &&
    ((r.status === 'Cancelada' && !r.estorno_historico) || (dev && r.status === 'Concluída')) &&
    podeLoja('reabrir_solicitacoes', r.loja)
  ) {
    add('Reabrir', 'Em andamento');
  }
  if ((dev && ['Em andamento', 'Concluída'].includes(r.status)) || r.tipo === 'EST') {
    add(dev ? 'Canhoto' : 'Registro de estorno', 'documento');
  }
}

function portalValidarDocumentoSolicitacao(r, d) {
  if (
    !d ||
    d.protocolo !== r.protocolo ||
    d.tipo !== r.tipo ||
    d.loja !== r.loja ||
    d.status !== r.status ||
    !/^[a-f0-9]{32}$/.test(d.revisao || '')
  ) {
    throw Error('Registro alterado ou resposta inválida. Atualize a lista.');
  }
}

function portalValidarConferenciaSolicitacao(d) {
  if (
    !Array.isArray(d.produtos) ||
    d.produtos.length > 20 ||
    typeof d.compraInteira !== 'boolean' ||
    d.produtos.some((x) => !x || typeof x.sku !== 'string' || typeof x.quantidade !== 'string')
  ) {
    throw Error('Dados de conferência inválidos. Atualize a lista.');
  }
}

function portalParametrosAlterarStatus(ctx, obter, obterItens) {
  let itens = null,
    motivo = null;
  if (ctx.action === 'Cancelada') {
    motivo = obter('doc53Motivo').value.trim();
    if (!motivo) throw Error('Informe o motivo do cancelamento.');
  }
  if (ctx.action === 'Concluída') {
    itens = obterItens();
    if (itens.length > 20 || (!itens.length && !ctx.d.compraInteira)) {
      throw Error('Confira a quantidade de itens.');
    }
  }
  return {
    p_protocolo: ctx.r.protocolo,
    p_revisao: ctx.d.revisao,
    p_novo: ctx.action,
    p_motivo: motivo,
    p_itens: itens,
  };
}

function portalValidarResultadoStatus(data, action) {
  if (data?.sucesso !== true || data.status !== action) throw Error('Resultado não confirmado.');
}

function portalMensagemErroStatus(err) {
  return (
    {
      42501: 'Operação não autorizada.',
      23514: 'Transição bloqueada ou devolução vinculada a estorno.',
      23505: 'Já existe estorno ativo.',
      23503: 'Devolução vinculada inválida.',
      40001: 'Registro alterado por outra operação.',
      22023: 'Confira os dados informados.',
    }[err.code] || 'Resultado não confirmado. Feche e consulte antes de repetir.'
  );
}
