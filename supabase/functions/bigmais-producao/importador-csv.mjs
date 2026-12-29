// Módulo Produção — normalizador e prévia sem gravação. Não incluir no site antes da revisão de permissões.
function prepararImportacao(completo, rotas, lojasAutorizadas, incluirCliente, pedidoAlvo, filtrarEscopo, statusElegiveis) {
  'use strict';
  // O mapa legado mantém o contrato com o servidor de homologação implantado.
  // Na prévia local, o catálogo autorizado substitui o mapa por completo.
  let LOJAS = { 1: 'loja-1-1088', 8: 'loja-8-3408', 9: 'loja-9-5181' };
  if (lojasAutorizadas !== undefined) {
    if (!Array.isArray(lojasAutorizadas) || !lojasAutorizadas.length)
      throw Error('Catálogo de lojas autorizadas indisponível.');
    LOJAS = Object.create(null);
    const ids = new Set();
    for (const l of lojasAutorizadas) {
      if (
        typeof l?.numero !== 'string' ||
        !/^\d{1,12}$/.test(l.numero) ||
        typeof l.id !== 'string' ||
        !l.id.trim() ||
        Object.hasOwn(LOJAS, l.numero) ||
        ids.has(l.id)
      )
        throw Error('Catálogo de lojas autorizadas inválido ou ambíguo.');
      LOJAS[l.numero] = l.id;
      ids.add(l.id);
    }
  }
  const STATUS = new Set([
    'ENTREGUE',
    'CANCELADO',
    'PAGAMENTO AUTORIZADO',
    'PAGAMENTO PENDENTE',
    'PRONTO PARA ENTREGA',
    'EM SEPARACAO',
    'EM FATURAMENTO',
    'DISPONIVEL PARA RETIRADA',
    'AGUARDANDO LIBERACAO',
    'EM ANALISE',
  ]);
  const ATIVOS = new Set((statusElegiveis || ['PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO']).filter(s=>STATUS.has(s)&&!['ENTREGUE','CANCELADO','PAGAMENTO PENDENTE','EM ANALISE'].includes(s)));
  const falha = (arq, linha, msg) => {
    throw new Error(arq + ' — linha ' + linha + ': ' + msg);
  };
  function csv(s, nome, obrigatorios) {
    if (typeof s !== 'string' || s.length === 0 || s.length > 25000000)
      throw Error(nome + ': arquivo vazio ou maior que o limite de validação.');
    if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
    const rows = [];
    let row = [],
      v = '',
      estado = 0,
      linha = 1,
      inicio = 1;
    const campo = () => {
      row.push(v);
      v = '';
      estado = 0;
    };
    const registro = () => {
      campo();
      if (row.length !== 1 || row[0] !== '') rows.push({ linha: inicio, v: row });
      row = [];
    };
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\0') falha(nome, linha, 'Caractere inválido.');
      if (estado === 1) {
        if (c === '"') {
          if (s[i + 1] === '"') {
            v += '"';
            i++;
          } else estado = 2;
        } else {
          v += c;
          if (c === '\n') linha++;
        }
      } else if (c === ';') {
        campo();
      } else if (c === '\r' || c === '\n') {
        registro();
        if (c === '\r' && s[i + 1] === '\n') i++;
        linha++;
        inicio = linha;
      } else if (estado === 2) {
        falha(nome, linha, 'Texto após fechamento de aspas.');
      } else if (c === '"') {
        if (v !== '') falha(nome, linha, 'Aspas fora de campo delimitado.');
        estado = 1;
      } else v += c;
    }
    if (estado === 1) falha(nome, linha, 'Campo entre aspas não finalizado.');
    if (row.length || v || estado === 2) registro();
    if (rows.length < 2) throw Error(nome + ': sem registros.');
    const h = rows.shift().v.map((x) => x.trim());
    if (h.some((x) => !x) || new Set(h).size !== h.length)
      throw Error(nome + ': cabeçalho vazio ou duplicado.');
    const aus = obrigatorios.filter((x) => !h.includes(x));
    if (aus.length) throw Error(nome + ': colunas obrigatórias ausentes: ' + aus.join(', '));
    return rows.map((r) => {
      if (r.v.length !== h.length) falha(nome, r.linha, 'Número de colunas divergente.');
      const d = Object.create(null);
      for (let i = 0; i < h.length; i++) d[h[i]] = r.v[i].trim();
      return { d, linha: r.linha, nome };
    });
  }
  const chC =
    'NUMERO_LOJA DATA_PEDIDO PEDIDO_ID PEDIDO_ERP DATA_ENTREGA_RETIRADA RETIRADA_ENTREGA STATUS_PEDIDO SKU EAN DESCRICAO QTD UN PRECO_VENDA VALOR DESCONTO OBSERVACAO QTD_ORIGINAL VALOR_ORIGINAL ITEM_INCLUIDO ITEM_CORTADO MOTIVO_CORTE ITEM_AJUSTADO MOTIVO_AJUSTE PROMOCAO CATEGORIAS MARCA PROMOCAO_VINCULADA MEIO_PAGAMENTO STATUS_PAGAMENTO DATA_NOTA_FISCAL NUMERO_NOTA_FISCAL SERIE_NOTA_FISCAL'.split(
      ' '
    );
  const chR = [
    'LOJA',
    'PEDIDO',
    'PEDIDO_ERP',
    'DATA_PEDIDO',
    'VALOR ORIGINAL',
    'VALOR',
    'TAXA',
    'TIPO',
    'PREVISAO_ENTREGA',
    'HORA_PREVISAO_INICIO',
    'HORA_PREVISAO_FIM',
    'STATUS_PEDIDO',
    'FORMA_PAGAMENTO',
    'ROTA_ENTREGA',
    'TURNO_ENTREGA_RETIRADA',
    'OPCAO_TROCA_PRODUTO',
    'NOTA_FISCAL',
    'DATA_NOTA_FISCAL',
    'MOTIVO_CANCELAMENTO',
    'DESCONTO_PROMOCAO',
    'DESCONTO_CUPOM',
    'DESCONTO_TOTAL_PRODUTOS',
    'DESCONTO_FRETE',
    'CASHBACK',
  ];
  let C = csv(completo, 'Completo', chC),
    R = csv(rotas, 'Rotas', chR);
  let ignorados = 0;
  if (filtrarEscopo === true) {
    if (R.length > 2000 || C.length > 50000) throw Error('Limites da importação excedidos.');
    const total = R.length;
    R = R.filter(r => Object.hasOwn(LOJAS, r.d.LOJA));
    C = C.filter(r => Object.hasOwn(LOJAS, r.d.NUMERO_LOJA));
    ignorados = total - R.length;
    if (!R.length) throw Error('Nenhum pedido das lojas autorizadas.');
  }
  // Compatibilidade do parser com o modo individual legado.
  // Nenhuma linha dos outros pedidos é enviada ao banco.
  if (pedidoAlvo !== undefined) {
    if (typeof pedidoAlvo !== 'string' || !/^\d{1,20}$/.test(pedidoAlvo)) throw Error('Pedido inválido.');
    if (R.length > 2000 || C.length > 50000) throw Error('Limites da importação excedidos.');
    R = R.filter(r => Object.hasOwn(LOJAS,r.d.LOJA) && (r.d.PEDIDO === pedidoAlvo || r.d.PEDIDO_ERP === pedidoAlvo));
    if (R.length !== 1) throw Error(R.length ? 'Mais de um pedido correspondente.' : 'Pedido não localizado nas lojas autorizadas.');
    const alvo = R[0].d;
    C = C.filter(r => r.d.NUMERO_LOJA === alvo.LOJA && r.d.PEDIDO_ID === alvo.PEDIDO);
    if (C.length < 1 || C.length > 1000) throw Error('Quantidade de itens do pedido inválida.');
  }
  const err = (r, msg) => falha(r.nome, r.linha, msg);
  function data(r, k, opcional = false) {
    const s = r.d[k];
    if (!s && opcional) return null;
    let iso = s;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(s))
      iso = s.slice(6) + '-' + s.slice(3, 5) + '-' + s.slice(0, 2);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) err(r, k + ': data inválida.');
    const d = new Date(iso + 'T00:00:00Z');
    if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== iso)
      err(r, k + ': data inválida.');
    return iso;
  }
  function decimal(r, k, sep, casas, opcional = false) {
    const s = r.d[k];
    if (!s && opcional) return null;
    if (
      !new RegExp('^\\d{1,12}(?:' + (sep === '.' ? '\\.' : ',') + '\\d{1,' + casas + '})?$').test(s)
    )
      err(r, k + ': decimal inválido.');
    return s.replace(',', '.');
  }
  function hora(r, k) {
    const s = r.d[k];
    if (!s) return null;
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(s)) err(r, k + ': horário inválido.');
    return s.length === 5 ? s + ':00' : s;
  }
  function flag(r, k) {
    const s = r.d[k];
    if (s === 'S') return true;
    if (s === 'N') return false;
    if (!s) return null;
    err(r, k + ': use S ou N.');
  }
  function chave(r, lk, pk) {
    const l = r.d[lk],
      p = r.d[pk];
    if (!Object.prototype.hasOwnProperty.call(LOJAS, l)) err(r, 'Loja não reconhecida.');
    if (!/^\d{1,24}$/.test(p)) err(r, 'Identificador de pedido inválido.');
    return l + ':' + p;
  }
  function tipo(r, k) {
    const t = r.d[k];
    if (t !== 'ENTREGA' && t !== 'RETIRADA') err(r, 'Modalidade desconhecida.');
    return t;
  }
  function status(r) {
    const s = r.d.STATUS_PEDIDO;
    if (!STATUS.has(s)) err(r, 'Status desconhecido.');
    return s;
  }
  // Cadastro somente no servidor real; nunca no resumo ou na prévia local.
  const textoCliente = (v, max) => {
    const s = String(v ?? '').trim();
    return s.length <= max ? s : '';
  };
  const digitos = v => /^[\d.\-/()\s]+$/.test(String(v ?? '')) ? String(v).replace(/\D/g, '') : '';
  const nomeComparavel = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toUpperCase();
  function documentoValido(s) {
    if (!/^(?:\d{11}|\d{14})$/.test(s) || /^(\d)\1+$/.test(s)) return false;
    if (s.length === 11) {
      const dv = n => {
        let soma = 0;
        for (let i = 0; i < n; i++) soma += Number(s[i]) * (n + 1 - i);
        const r = (soma * 10) % 11;
        return r === 10 ? 0 : r;
      };
      return dv(9) === Number(s[9]) && dv(10) === Number(s[10]);
    }
    const dv = pesos => {
      const r = pesos.reduce((acc, w, i) => acc + Number(s[i]) * w, 0) % 11;
      return r < 2 ? 0 : 11 - r;
    };
    return dv([5,4,3,2,9,8,7,6,5,4,3,2]) === Number(s[12]) &&
      dv([6,5,4,3,2,9,8,7,6,5,4,3,2]) === Number(s[13]);
  }
  function normalizarDocumento(v) {
    const d = digitos(v);
    if (documentoValido(d)) return {cpf:d};
    if (d.length < 8 || d.length >= 14) return {cpf:''};
    const candidatos = [11, 14].filter(n => d.length < n).map(n => d.padStart(n, '0')).filter(documentoValido);
    if (d.length >= 9 && candidatos.length === 1) return {cpf:candidatos[0]};
    // Documentos ambíguos ou com apenas 8 dígitos exigem conferência na origem.
    return {cpf:'', ...Object.fromEntries(candidatos.map(c=>[c.length===11?'cpf_sugerido':'cnpj_sugerido',c]))};
  }
  function cadastroCliente(d) {
    const telefone = digitos(d.TELEFONE), cep = digitos(d.CEP);
    return {
      nome: textoCliente(d.NOME_CLIENTE, 160), ...normalizarDocumento(d.CPF),
      telefone: /^(?:[1-9]\d{9}|[1-9]\d9\d{8})$/.test(telefone) ? telefone : '',
      rua: textoCliente(d.ENDERECO, 180), numero: textoCliente(d.NUMERO, 180),
      bairro: textoCliente(d.BAIRRO, 180), cidade: textoCliente(d.CIDADE, 180),
      estado: /^[A-Z]{2}$/.test(String(d.UF ?? '').trim().toUpperCase()) ? d.UF.trim().toUpperCase() : '',
      cep: /^\d{8}$/.test(cep) ? cep : '', complemento: textoCliente(d.COMPLEMENTO, 500)
    };
  }
  const porPedido = new Map(),
    porStatus = Object.create(null),
    porLoja = Object.create(null);
  for (const r of R) {
    const d = r.d,
      key = chave(r, 'LOJA', 'PEDIDO');
    if (porPedido.has(key)) err(r, 'Pedido repetido no arquivo Rotas.');
    if (d.SEPARADORES && (d.SEPARADORES.length > 500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(d.SEPARADORES))) err(r, 'SEPARADORES: conteúdo inválido.');
    const header = {
      loja_id: LOJAS[d.LOJA],
      pedido_id: d.PEDIDO,
      pedido_erp: d.PEDIDO_ERP || null,
      data_pedido: data(r, 'DATA_PEDIDO'),
      data_prevista: data(r, 'PREVISAO_ENTREGA'),
      status_origem: status(r),
      modalidade: tipo(r, 'TIPO'),
      rota: d.ROTA_ENTREGA || null,
      turno: d.TURNO_ENTREGA_RETIRADA || null,
      hora_prevista_inicio: hora(r, 'HORA_PREVISAO_INICIO'),
      hora_prevista_fim: hora(r, 'HORA_PREVISAO_FIM'),
      opcao_troca: d.OPCAO_TROCA_PRODUTO || null,
      // Preserva o valor bruto para o hash do lote legado; o servidor normaliza zeros após o hash.
      nota_fiscal: d.NOTA_FISCAL || null,
      data_nota_fiscal: data(r, 'DATA_NOTA_FISCAL', true),
      valor_original: decimal(r, 'VALOR ORIGINAL', ',', 2),
      valor_origem: decimal(r, 'VALOR', ',', 2),
      taxa_origem: decimal(r, 'TAXA', ',', 2),
      desconto_promocao: decimal(r, 'DESCONTO_PROMOCAO', '.', 2, true),
      desconto_cupom: decimal(r, 'DESCONTO_CUPOM', '.', 2, true),
      desconto_total_produtos: decimal(r, 'DESCONTO_TOTAL_PRODUTOS', '.', 2, true),
      desconto_frete: decimal(r, 'DESCONTO_FRETE', '.', 2, true),
      cashback: decimal(r, 'CASHBACK', '.', 2, true),
    };
    porPedido.set(key, {
      pedido: header,
      detalhes: {
        forma_pagamento: d.FORMA_PAGAMENTO || null,
        status_pagamento: null,
        motivo_cancelamento: d.MOTIVO_CANCELAMENTO || null,
        ...(Object.hasOwn(d,'SEPARADORES') ? {separadores: d.SEPARADORES || null} : {}),
      },
      itens: [],
      sku: new Set(),
      linha: r.linha,
      ...(incluirCliente && d.NOME_CLIENTE && d.CPF ? { cliente: cadastroCliente(d), cpfReferencia: digitos(d.CPF).replace(/^0+/, ''), nomeReferencia: nomeComparavel(d.NOME_CLIENTE) } : {}),
    });
    porStatus[header.status_origem] = (porStatus[header.status_origem] || 0) + 1;
    porLoja[d.LOJA] = (porLoja[d.LOJA] || 0) + 1;
  }
  let ajustesUnRegularizados = 0;
  for (const r of C) {
    const d = r.d,
      key = chave(r, 'NUMERO_LOJA', 'PEDIDO_ID'),
      p = porPedido.get(key);
    if (!p) err(r, 'Pedido sem correspondência em Rotas.');
    const h = p.pedido;
    if (p.cliente && ((d.CPF_CLIENTE && digitos(d.CPF_CLIENTE).replace(/^0+/, '') !== p.cpfReferencia) || (d.NOME_CLIENTE && nomeComparavel(d.NOME_CLIENTE) !== p.nomeReferencia))) p.cliente = null;
    if (
      data(r, 'DATA_PEDIDO') !== h.data_pedido ||
      data(r, 'DATA_ENTREGA_RETIRADA') !== h.data_prevista ||
      status(r) !== h.status_origem ||
      tipo(r, 'RETIRADA_ENTREGA') !== h.modalidade ||
      (d.PEDIDO_ERP || null) !== h.pedido_erp
    )
      err(r, 'Dados de cabeçalho divergentes entre arquivos.');
    if (!/^\d{1,32}$/.test(d.SKU) || !d.DESCRICAO) err(r, 'SKU ou descrição inválido.');
    if (p.sku.has(d.SKU))
      err(r, 'SKU repetido no mesmo pedido: exige reconciliação de linhas antes de importar.');
    p.sku.add(d.SKU);
    if (!['UN', 'KG'].includes(d.UN)) err(r, 'Unidade não reconhecida.');
    const qtd = decimal(r, 'QTD', ',', 3),
      original = decimal(r, 'QTD_ORIGINAL', ',', 3, true);
    if (d.UN === 'UN') {
      // QTD final inteira prevalece somente com ajuste confirmado pelo CRM.
      // QTD_ORIGINAL é preservada para auditoria; KG não muda.
      if (!Number.isInteger(Number(qtd)))
        err(r, 'Quantidade fracionária em unidade UN.');
      if (original !== null && !Number.isInteger(Number(original))) {
        if (d.ITEM_AJUSTADO !== 'S')
          err(r, 'Quantidade fracionária em unidade UN.');
        ajustesUnRegularizados++;
      }
    }
    if (p.itens.length && p.detalhes.status_pagamento !== (d.STATUS_PAGAMENTO || null))
      err(r, 'Status de pagamento divergente no pedido.');
    p.detalhes.status_pagamento = d.STATUS_PAGAMENTO || null;
    p.itens.push({
      chave_item: 'sku:' + d.SKU,
      sku: d.SKU,
      ean: d.EAN || null,
      descricao: d.DESCRICAO,
      unidade: d.UN,
      qtd_original: original,
      qtd_origem: qtd,
      preco_venda: decimal(r, 'PRECO_VENDA', ',', 4, true),
      valor_original: decimal(r, 'VALOR_ORIGINAL', ',', 2, true),
      valor_origem: decimal(r, 'VALOR', ',', 2, true),
      desconto: decimal(r, 'DESCONTO', ',', 2, true),
      observacao: d.OBSERVACAO || null,
      item_incluido: flag(r, 'ITEM_INCLUIDO'),
      item_cortado: flag(r, 'ITEM_CORTADO'),
      motivo_corte: d.MOTIVO_CORTE || null,
      item_ajustado: flag(r, 'ITEM_AJUSTADO'),
      motivo_ajuste: d.MOTIVO_AJUSTE || null,
      promocao: d.PROMOCAO || null,
      categorias: d.CATEGORIAS || null,
      marca: d.MARCA || null,
      promocao_vinculada: d.PROMOCAO_VINCULADA || null,
    });
  }
  const pedidos = [];
  let elegiveis = 0,
    itensElegiveis = 0,
    entregas = 0,
    retiradas = 0;
  for (const p of porPedido.values()) {
    if (!p.itens.length) falha('Rotas', p.linha, 'Pedido sem linhas no arquivo Completo.');
    if (ATIVOS.has(p.pedido.status_origem)) {
      elegiveis++;
      itensElegiveis += p.itens.length;
    }
    if (p.pedido.modalidade === 'ENTREGA') entregas++;
    else retiradas++;
    pedidos.push({ pedido: p.pedido, detalhes: p.detalhes, itens: p.itens, ...(p.cliente ? { cliente_posvenda: p.cliente } : {}) });
  }
  return {
    resumo: {
      pedidos: pedidos.length,
      itens: C.length,
      ...(ignorados ? { ignorados } : {}),
      porLoja,
      porStatus,
      entregas,
      retiradas,
      elegiveisProducao: elegiveis,
      itensElegiveis,
      ...(ajustesUnRegularizados ? { ajustesUnRegularizados } : {}),
    },
    pedidos,
  };
}
// Mesmos limites quantitativos da Edge Function experimental; não concede autorização.
function validarLimitesImportacao(norm) {
  if (
    !norm?.resumo ||
    !Array.isArray(norm.pedidos) ||
    norm.pedidos.length < 1 ||
    norm.pedidos.length > 2000 ||
    norm.resumo.itens > 50000 ||
    norm.pedidos.some((p) => !Array.isArray(p.itens) || p.itens.length < 1 || p.itens.length > 1000)
  )
    throw Error(
      'Limites da importação excedidos (2.000 pedidos, 50.000 itens, 1.000 itens por pedido).'
    );
  return norm;
}

export { prepararImportacao, validarLimitesImportacao };
