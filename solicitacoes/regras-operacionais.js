'use strict';

// Regras de operação e validação de solicitações.
// As permissões por loja são consultadas pela função fornecida pelo controlador.
// A autorização definitiva permanece no servidor.

function portalPodeEncaminharFinanceiro(r, podeLoja) {
  return (
    !!r &&
    r.tipo === 'EST' &&
    r.status === 'Em andamento' &&
    podeLoja('encaminhar_financeiro', r.loja)
  );
}

function portalPodeEditarFiscal(r, podeLoja) {
  return (
    !!r &&
    r.tipo === 'DEV' &&
    r.dev_vinculada === false &&
    r.status === 'Em andamento' &&
    podeLoja('editar_dev_trc', r.loja)
  );
}

function portalPodeEditarDevolucaoTroca(r, podeLoja) {
  return (
    !!r &&
    r.status === 'Em andamento' &&
    ['DEV', 'TRC'].includes(r.tipo) &&
    (r.tipo !== 'DEV' || r.dev_vinculada === false) &&
    podeLoja('editar_dev_trc', r.loja)
  );
}

function portalPodeSolicitarEstorno(r, podeLoja) {
  return (
    !!r &&
    r.tipo === 'DEV' &&
    r.status === 'Concluída' &&
    r.estorno_ativo === false &&
    podeLoja('criar_estorno', r.loja)
  );
}

function portalPodeEditarEstorno(r, podeLoja) {
  return (
    !!r &&
    r.tipo === 'EST' &&
    ['Em andamento', 'Aguardando Financeiro'].includes(r.status) &&
    podeLoja('consultar', r.loja) &&
    podeLoja('editar_dev_trc', r.loja) &&
    podeLoja('criar_estorno', r.loja)
  );
}

function portalPodeConcluirEstorno(r, podeLoja) {
  return (
    !!r &&
    r.tipo === 'EST' &&
    r.status === 'Aguardando Financeiro' &&
    podeLoja('concluir_estorno', r.loja)
  );
}

function portalPodeBaixarComprovante(r, podeLoja) {
  return (
    !!r &&
    r.tipo === 'EST' &&
    r.status === 'Concluída' &&
    r.comprovante_disponivel === true &&
    podeLoja('consultar', r.loja)
  );
}

function portalLojasCriacaoSolicitacoes(temAcao, permissions) {
  return temAcao('criar_dev_trc') ? permissions.lojas.map((l) => l.rotulo) : [];
}

function portalValidarDadosFiscais(d, p) {
  return (
    d &&
    d.protocolo === p &&
    portalValidarNumeroFiscal(d.nfPedido) &&
    portalValidarNumeroFiscal(d.sequenciaCliente) &&
    typeof d.revisao === 'string' &&
    /^[a-f0-9]{32}$/.test(d.revisao)
  );
}

function portalDadosEstorno(selecionado, obter) {
  if (!selecionado) throw Error('Reabra a solicitação de estorno.');
  const { r, d } = selecionado;
  const nf = obter('estNF').value;
  const seq = obter('estSEQ').value;
  const nfDev = obter('estNFDev').value;
  const unpaid = obter('estNaoPago').checked;
  const motivo = obter('estMotivo').value.trim();
  const obs = obter('estObs').value;
  if (![nf, seq, nfDev].every((v) => /^[0-9]{1,12}$/.test(v))) {
    throw Error('NF do pedido, NF da devolução e SEQ são obrigatórias (até 12 dígitos).');
  }
  if (/^0+$/.test(nf) || /^0+$/.test(nfDev)) {
    throw Error('NF do pedido e da devolução devem ser diferentes de zero.');
  }
  if ((!d.nfPendente && nf !== d.nfPedido) || (!d.seqPendente && seq !== d.sequenciaCliente)) {
    throw Error('Os dados herdados não podem ser alterados.');
  }
  if (!motivo || motivo.length > 500 || obs.length > 2000) {
    throw Error('Confira motivo e observações.');
  }
  let pag = 'Não pago (Compra cancelada)',
    vp = 'R$ 0,00 (Não pago)',
    vd = vp;
  if (!unpaid) {
    pag = obter('estPagamento').value;
    if (!['Crédito', 'PIX', 'PicPay', 'POS (Alimentação/Refeição)'].includes(pag)) {
      throw Error('Selecione a forma de pagamento.');
    }
    const a = portalInterpretarValorEstorno(obter('estValorPedido').value);
    const b = portalInterpretarValorEstorno(obter('estValorDevolvido').value);
    if (b.cents > a.cents) throw Error('O valor do estorno não pode superar o valor do pedido.');
    vp = a.text;
    vd = b.text;
  }
  return {
    p_protocolo: r.protocolo,
    p_revisao: d.revisao,
    p_dados: {
      nfPedido: nf,
      sequenciaCliente: seq,
      nfDevolucao: nfDev,
      pedidoNaoPago: unpaid,
      formaPagamento: pag,
      valorPedido: vp,
      valorDevolvido: vd,
      motivo,
      observacao: obs,
    },
  };
}
