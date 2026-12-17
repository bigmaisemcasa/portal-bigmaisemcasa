'use strict';

// Montagem e validação dos formulários de devolução e troca.
// A interface, os catálogos e a autorização por loja continuam sob controle
// do controlador; os contratos RPC e a ordem das validações são preservados.

function portalLerSolicitacao(
  prefix,
  obter,
  addressKeys,
  validarCatalogo,
  validarCepDev8,
  podeLoja,
  validarClienteDev8
) {
  const el = (id) => obter(prefix + id);
  const val = (id) => el(id).value.trim();
  const tipo = val('novaTipo');
  const loja = val('novaLoja');
  const compraInteira = el('compraInteira').checked;
  const entregueEmLoja = el('entregueLoja').checked;
  const produtos = [];
  if (!compraInteira) {
    validarCatalogo();
    const lines = val('itensTexto')
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (lines.length < 1 || lines.length > 20) throw Error('Informe de 1 a 20 itens.');
    for (const line of lines) {
      const parts = line.split(';').map((x) => x.trim());
      if (
        parts.length !== 2 ||
        !parts[0] ||
        parts[0].length > 80 ||
        !/^\d{1,6}(,\d{3})?$/.test(parts[1]) ||
        Number(parts[1].replace(',', '.')) <= 0 ||
        produtos.some((x) => x.sku === parts[0])
      )
        throw Error('Confira SKU e quantidade. Não repita um SKU.');
      produtos.push({ sku: parts[0], quantidade: parts[1] });
    }
  }

  if (!entregueEmLoja) validarCepDev8(prefix);
  const endereco = {};
  if (!entregueEmLoja) {
    for (const k of addressKeys) {
      endereco[k] = val('end_' + k);
      if (k === 'cep' && !/^\d{5}-?\d{3}$/.test(endereco[k]))
        throw Error('Informe um CEP com 8 dígitos.');
      if (k !== 'complemento' && !endereco[k]) throw Error('Preencha o endereço.');
    }
  }

  const d = {
    tipo,
    loja,
    numeroPedido: val('novoPedido'),
    cliente: {
      nome: val('novoCliente'),
      cpf: val('novoCpf').replace(/\D/g, ''),
      telefone: val('novoTelefone').replace(/\D/g, ''),
    },
    motivo: val('novoMotivo'),
    observacao: val('novaObs'),
    compraInteira,
    entregueEmLoja,
    endereco,
    produtos,
  };
  if (
    !podeLoja(prefix === 'ed_' ? 'editar_dev_trc' : 'criar_dev_trc', loja) ||
    !['DEV', 'TRC'].includes(tipo) ||
    !/^\d{1,20}$/.test(d.numeroPedido) ||
    !d.cliente.nome ||
    !/^\d{11}$|^\d{14}$/.test(d.cliente.cpf) ||
    !/^\d{10,11}$/.test(d.cliente.telefone) ||
    !d.motivo
  )
    throw Error('Confira os campos obrigatórios.');

  validarClienteDev8(d, prefix);
  if (tipo === 'DEV') {
    d.nfPedido = val('novoNF').replace(/^0+$/, '');
    d.sequenciaCliente = val('novoSEQ');
    if (!portalValidarNumeroFiscal(d.nfPedido) || !portalValidarNumeroFiscal(d.sequenciaCliente)) {
      throw Error('NF e SEQ devem ter até 12 dígitos.');
    }
  }
  return d;
}

function portalDadosEdicaoSolicitacao(d, selecionado) {
  if (!selecionado || d.loja !== selecionado.r.loja) {
    throw Error('Identidade da solicitação divergente. Reabra a edição.');
  }
  const tipo = d.tipo;
  delete d.loja;
  delete d.tipo;
  return {
    p_protocolo: selecionado.r.protocolo,
    p_revisao: selecionado.revisao,
    p_tipo: tipo,
    p_dados: d,
  };
}

function portalValidarRespostaEdicao(r, data) {
  if (
    !data ||
    data.protocolo !== r.protocolo ||
    data.tipo !== r.tipo ||
    data.loja !== r.loja ||
    !/^[a-f0-9]{32}$/.test(data.revisao ?? '') ||
    !data.dados ||
    typeof data.dados !== 'object'
  )
    throw Error('Resposta de edição inesperada. Confira o SQL 16.');
  const d = data.dados;
  if (
    !d.cliente ||
    !Array.isArray(d.produtos) ||
    typeof d.compraInteira !== 'boolean' ||
    typeof d.entregueEmLoja !== 'boolean' ||
    !d.endereco ||
    [
      d.numeroPedido,
      d.cliente.nome,
      d.cliente.cpf,
      d.cliente.telefone,
      d.motivo,
      d.observacao,
    ].some((x) => typeof x !== 'string') ||
    d.produtos.some((x) => typeof x?.sku !== 'string' || typeof x?.quantidade !== 'string') ||
    (r.tipo === 'DEV' &&
      (!portalValidarNumeroFiscal(d.nfPedido) || !portalValidarNumeroFiscal(d.sequenciaCliente)))
  )
    throw Error('Registro incompleto ou incompatível. Nenhum dado foi alterado.');
  return d;
}

// Confere a edição pela releitura autorizada, sem depender apenas do retorno do UPDATE.
// A confirmação da modalidade de recebimento e do endereço é indispensável para DEV/TRC.
function portalConfirmarPersistenciaEdicao(payload, gravacao, leitura) {
  if (
    !payload || !gravacao || !leitura ||
    leitura.protocolo !== gravacao.protocolo ||
    leitura.tipo !== payload.p_tipo ||
    leitura.revisao !== gravacao.revisao ||
    !leitura.dados || typeof leitura.dados !== 'object'
  ) return false;
  const esperado = payload.p_dados;
  const atual = leitura.dados;
  if (
    typeof esperado?.entregueEmLoja !== 'boolean' ||
    atual.entregueEmLoja !== esperado.entregueEmLoja ||
    atual.numeroPedido !== esperado.numeroPedido
  ) return false;
  if (esperado.entregueEmLoja) {
    return atual.endereco?.rua === 'ENTREGUE EM LOJA';
  }
  return ['rua', 'cep', 'numero', 'bairro', 'cidade', 'estado', 'complemento']
    .every((campo) => atual.endereco?.[campo] === esperado.endereco?.[campo]);
}

// Mensagens controladas da RPC, sem reproduzir texto arbitrário retornado por uma API.
function portalMensagemErroEdicao(erro) {
  if (erro?.code === '40001') {
    return 'A solicitação foi alterada por outra pessoa. Confira os dados e reabra a edição antes de tentar novamente.';
  }
  if (erro?.code === '42501') {
    return 'Edição não autorizada ou indisponível. Verifique o status da solicitação e a permissão da loja.';
  }
  if (erro?.code === '23514') {
    return 'A edição está bloqueada por uma regra operacional ou por um estorno vinculado.';
  }
  if (erro?.code === '22023') {
    const detalhes = {
      'Endereco invalido': 'Confira o endereço de coleta e preencha os campos solicitados.',
      'Endereco incompleto': 'Endereço incompleto. Preencha CEP, rua, número, bairro, cidade e UF.',
      'Campos de solicitacao invalidos': 'Confira os dados do cliente, do pedido e os campos fiscais.',
      'Dados de edicao invalidos': 'Os campos enviados não correspondem à edição permitida. Reabra o registro.',
      'Produtos invalidos': 'Confira a lista de produtos.',
      'Quantidade de itens invalida': 'Confira a quantidade de itens ou a opção de compra inteira.',
      'Item invalido': 'Confira o SKU e a quantidade de cada produto.',
      'SKU inexistente, ambiguo ou repetido': 'Há um SKU inexistente, repetido ou ambíguo. Confira os itens.',
      'Quantidade invalida para a unidade': 'A quantidade informada não corresponde à unidade do produto.',
    };
    return Object.hasOwn(detalhes, erro.serverMessage) ? detalhes[erro.serverMessage] :
      'Os dados foram rejeitados. Confira endereço, cliente, campos fiscais, SKU e quantidades.';
  }
  return 'Não foi possível confirmar a gravação. Reabra a solicitação e confira os dados antes de tentar novamente.';
}
