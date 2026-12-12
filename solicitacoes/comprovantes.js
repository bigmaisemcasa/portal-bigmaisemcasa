'use strict';

// Contratos de comprovantes financeiros e documentos usados nas comunicações.
// A autorização, gravação, leitura de arquivo e ciclo de vida de URLs continuam
// sob responsabilidade dos fluxos existentes e do servidor.

function portalValidarPreparacaoComprovante(r, data) {
  if (
    data?.protocolo !== r.protocolo ||
    data.status !== 'Aguardando Financeiro' ||
    !/^[a-f0-9]{32}$/.test(data.revisao || '')
  ) {
    throw new Error('Estorno indisponível.');
  }
}

function portalDecodificarComprovante(r, data, decodificar) {
  if (!data?.ok) throw new Error(data?.mensagem || 'Acesso não confirmado.');
  if (
    data.protocolo !== r.protocolo ||
    data.nome !== r.protocolo + '.pdf' ||
    typeof data.pdf !== 'string' ||
    data.pdf.length > 13981016 ||
    !Number.isSafeInteger(data.bytes) ||
    data.bytes < 16 ||
    data.bytes > 10485760
  ) {
    throw new Error('Resposta inválida.');
  }
  const raw = decodificar(data.pdf);
  if (raw.length !== data.bytes) throw new Error('Tamanho inválido.');
  return raw;
}

function portalValidarMensagemComprovante(r, o) {
  if (
    o?.protocolo !== r.protocolo ||
    o.tipo !== 'EST' ||
    o.status !== 'Concluída' ||
    o.loja !== r.loja ||
    !portalValidarCodigoHexadecimal(o.revisao)
  ) {
    throw Error('Dados da mensagem não confirmados.');
  }
}

function portalValidarDocumentoComunicacao(r, o) {
  if (
    !o ||
    o.protocolo !== r.protocolo ||
    o.tipo !== r.tipo ||
    o.loja !== r.loja ||
    o.status !== r.status ||
    !portalValidarCodigoHexadecimal(o.revisao)
  ) {
    throw Error('Registro alterado. Atualize a consulta.');
  }
}

function portalArquivoComprovanteValido(file, aceite) {
  return !(
    !file ||
    !/\.pdf$/i.test(file.name) ||
    file.size < 16 ||
    file.size > 10485760 ||
    !aceite()
  );
}

function portalValidarConclusaoComprovante(r, data) {
  if (!data?.ok || data.protocolo !== r.protocolo) {
    throw new Error(data?.mensagem || 'Conclusão não confirmada.');
  }
}

// Preparação dos dados dos canhotos e detalhes; impressão permanece no controlador.

function portalMontarDadosCanhoto(o, documentosLiberados) {
  if (
    !o ||
    !['DEV', 'TRC'].includes(o.tipo) ||
    !['Em andamento', 'Concluída'].includes(o.status) ||
    !(o.canhotoLiberado === true || (o.canhotoLiberado === undefined && documentosLiberados(o))) ||
    !/^\d{1,20}$/.test(o.numeroPedido || '') ||
    typeof o.entregueEmLoja !== 'boolean' ||
    !o.cliente?.nome
  )
    return null;
  if (
    !Array.isArray(o.produtos) ||
    typeof o.compraInteira !== 'boolean' ||
    (!o.compraInteira && !o.produtos.length) ||
    o.produtos.length > 20
  )
    return null;
  const normalizados = o.produtos.map((p) => {
    if (
      !p ||
      !['string', 'number'].includes(typeof p.sku) ||
      !String(p.sku).trim() ||
      typeof p.descricao !== 'string' ||
      !p.descricao.trim()
    )
      return null;
    const u = String(p.unidade).trim().toLowerCase(),
      unidade = u === 'kg' ? 'Kg' : u === 'un' ? 'Un' : null;
    const q = String(p.quantidade ?? '').trim();
    if (!unidade || !/^\d{1,6}(?:[,.]\d{1,3})?$/.test(q)) return null;
    const n = Number(q.replace(',', '.'));
    if (n <= 0 || (unidade === 'Un' && !Number.isInteger(n))) return null;
    return {
      ...p,
      sku: String(p.sku),
      unidade,
      quantidade: unidade === 'Kg' ? n.toFixed(3).replace('.', ',') : String(n),
    };
  });
  if (normalizados.some((p) => !p)) return null;
  o = { ...o, produtos: normalizados };
  const loja = o.entregueEmLoja === true,
    troca = o.tipo === 'TRC',
    acao = troca ? 'troca' : 'devolução',
    texto = (v) =>
      String(v ?? '')
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .trim() || '—';
  const produtos = o.produtos.map((p) => ({
    sku: texto(p.sku),
    ean: texto(p.ean),
    descricao: texto(p.descricao),
    quantidade: texto(p.quantidade) + ' ' + p.unidade,
  }));
  const dados = [
    ['Protocolo', texto(o.protocolo)],
    ['Pedido', texto(o.numeroPedido)],
    ['Loja', texto(o.loja) + (o.lojaCnpj ? ' · CNPJ ' + portalFormatarDocumento(o.lojaCnpj) : '')],
    ['Data da solicitação', texto(o.dataSolicitacao)],
    ['Status', o.status],
    ['Atendente', texto(o.solicitante)],
    ...(o.tipo === 'DEV' && o.nfPedido ? [['NF do pedido', texto(o.nfPedido)]] : []),
    ...(o.tipo === 'DEV' && o.sequenciaCliente
      ? [['SEQ do cliente', texto(o.sequenciaCliente)]]
      : []),
  ];
  const cliente =
    texto(o.cliente.nome) +
    ' | ' +
    portalTipoDocumento(o.cliente.cpf) +
    ': ' +
    texto(portalFormatarDocumento(o.cliente.cpf)) +
    ' | Telefone: ' +
    texto(portalFormatarTelefone(o.cliente.telefone));
  const endereco = loja
    ? 'ENTREGUE EM LOJA'
    : ['rua', 'numero', 'bairro', 'cidade', 'estado', 'cep', 'complemento']
        .map((k) => texto(o.endereco?.[k]))
        .join(' — ');
  const observacao = texto(o.observacao);
  const titulo = troca
    ? 'CANHOTO DE TROCA'
    : loja
      ? 'COMPROVANTE DE DEVOLUÇÃO EM LOJA'
      : 'CANHOTO DE RECOLHIMENTO';
  return {
    dados,
    cliente,
    endereco,
    loja,
    motivo: texto(o.motivo),
    observacao,
    produtos,
    compraInteira: o.compraInteira,
    concluida: o.status === 'Concluída',
    acao,
    dataOperacao: loja
      ? troca
        ? 'Data/Hora da Troca'
        : 'Data/Hora da Entrega'
      : 'Data/Hora da Coleta',
    assinaturas: [
      'Assinatura do Cliente / Responsável',
      'Nome Legível / Doc. (RG ou CPF)',
      loja ? 'Assinatura do Atendente / Loja' : 'Assinatura do Motorista',
    ],
    vias: [
      {
        rotulo: loja ? '1ª VIA — EMPRESA / LOJA' : '1ª VIA — EMPRESA / MOTORISTA',
        titulo,
        termo: loja
          ? `Declaração de ${acao} presencial dos itens na unidade Bigmais em Casa.`
          : `Declaração de ${troca ? 'troca/recolhimento' : 'recolhimento para devolução'} pelo motorista do Bigmais em Casa.`,
      },
      {
        rotulo: `2ª VIA — CLIENTE (COMPROVANTE DE ${acao.toUpperCase()})`,
        titulo: troca
          ? 'COMPROVANTE DE TROCA'
          : loja
            ? 'COMPROVANTE DE DEVOLUÇÃO'
            : 'COMPROVANTE DE RECOLHIMENTO',
        termo: `Comprovante do cliente referente aos itens ${troca ? 'trocados' : loja ? 'entregues para devolução' : 'recolhidos para devolução'} ao Bigmais em Casa.`,
      },
    ],
  };
}

function portalCamposDetalhesSolicitacao(r, o) {
  return [
    ['Protocolo', o.protocolo],
    ['Data', o.dataSolicitacao],
    ['Tipo', o.tipo],
    ['Status', o.status],
    ['Loja', o.loja],
    ['CNPJ da loja', o.lojaCnpj ? portalFormatarDocumento(o.lojaCnpj) : null],
    ['Pedido', o.numeroPedido],
    ['Solicitante', o.solicitante],
    ['Cliente', o.cliente?.nome],
    ['CPF/CNPJ', portalFormatarDocumento(o.cliente?.cpf)],
    ['Telefone', o.cliente?.telefone],
    ['Recebimento', o.tipo === 'EST' ? 'Estorno' : o.entregueEmLoja ? 'Entrega em loja' : 'Coleta'],
    [
      'Endereço',
      o.tipo === 'EST'
        ? 'Vinculado à devolução'
        : o.entregueEmLoja
          ? 'Entregue em loja'
          : Object.values(o.endereco || {})
              .filter(Boolean)
              .join(', '),
    ],
    ['Compra inteira', o.tipo === 'EST' ? null : o.compraInteira ? 'Sim' : 'Não'],
    ['Devolução vinculada', o.protocoloDevolucao],
    ['NF do pedido', o.nfPedido],
    ['NF devolução', o.nfDevolucao],
    ['SEQ', o.sequenciaCliente],
    ['Forma de pagamento', o.formaPagamento],
    ['Valor do pedido', o.valorPedido],
    ['Valor devolvido', o.valorDevolvido],
    ['Valor estorno', o.valorEstorno],
    ['Motivo', o.motivo],
    [
      'Observação',
      [
        o.observacao,
        r.tipo === 'DEV' && r.dev_vinculada
          ? 'EST vinculado: ' + (r.estornos_vinculados || []).join(', ')
          : '',
      ]
        .filter(Boolean)
        .join(' • '),
    ],
    [
      'Proteção financeira',
      r.tipo === 'DEV' && r.dev_vinculada
        ? 'Devolução vinculada a estorno. Edição e reabertura bloqueadas.'
        : null,
    ],
    ['Motivo cancelamento', o.motivoCancelamento],
  ];
}

// Renderização de documentos operacionais, sem chamadas remotas.
function portalCriarRenderizadorDocumentos() {
  const PORTAL_ENSAIO = true;
  const portalDocumentosLiberados = () => true;
  // 10.14C2 — canhoto em duas vias, composição local e dados exclusivamente de teste.
  const devCanhotoAviso = 'PORTAL BIGMAIS EM CASA — CONFERIR NO RECEBIMENTO';
  const comprovanteEnsaio = () => portalComunicacaoEmEnsaio();
  const avisoEnsaioComprovante = 'VALIDAÇÃO — CÓPIA DE ENSAIO — SEM VALIDADE OPERACIONAL';
  function devCanhotoMontar(o) {
    return portalMontarDadosCanhoto(o, portalDocumentosLiberados);
  }
  function devCanhotoRenderizar(doc, m) {
    const el = (tag, txt, cls) => {
      const e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (txt !== undefined) e.textContent = txt;
      return e;
    };
    const grupos = [];
    for (let i = 0; i < Math.max(1, m.produtos.length); i += 5)
      grupos.push(m.produtos.slice(i, i + 5));
    return grupos.map((grupo, i) => {
      const folha = el('div', undefined, 'canhoto-folha-dev');
      for (const v of m.vias) {
        const via = el(
            'article',
            undefined,
            'canhoto-via-dev ' + (v === m.vias[0] ? 'canhoto-primeira-dev' : 'canhoto-segunda-dev')
          ),
          cab = el('div', undefined, 'canhoto-cab-dev');
        cab.append(
          el(
            'div',
            v.rotulo + (grupos.length > 1 ? ' — Folha ' + (i + 1) + ' de ' + grupos.length : ''),
            'canhoto-rotulo-dev'
          ),
          el('h3', 'BIGMAIS EM CASA — ' + v.titulo),
          el('p', devCanhotoAviso, 'canhoto-aviso-dev')
        );
        if (comprovanteEnsaio()) cab.append(el('p', avisoEnsaioComprovante, 'canhoto-ensaio-rc2'));
        via.append(cab);
        const dados = el('div', undefined, 'canhoto-dados-dev');
        for (const [k, x] of m.dados) dados.append(el('div', k + ': ' + x));
        via.append(dados);
        const bloco = (t, s) => {
          const b = el('div', undefined, 'canhoto-bloco-dev');
          b.append(el('h4', t), el('p', s));
          return b;
        };
        via.append(
          bloco('Dados do cliente', m.cliente),
          bloco(
            m.loja ? 'Modalidade de entrega e motivo' : 'Endereço de coleta e motivo',
            m.endereco + ' | Motivo: ' + m.motivo + ' | Obs.: ' + m.observacao
          )
        );
        if (m.compraInteira)
          via.append(
            bloco(
              m.acao.toUpperCase() + ' TOTAL — COMPRA INTEIRA',
              m.produtos.length
                ? 'Itens discriminados na conferência gravada.'
                : 'Conferir volumes e itens conforme cupom/nota do pedido.'
            )
          );
        if (grupo.length) {
          const table = el('table', undefined, 'canhoto-tabela-dev'),
            head = el('thead'),
            tr = el('tr');
          for (const t of [
            'OK',
            'SKU',
            'EAN',
            'Descrição do produto',
            m.concluida ? 'Qtd. gravada' : 'Qtd. solic.',
            'Qtd. conf.',
          ])
            tr.append(el('th', t));
          head.append(tr);
          table.append(head);
          const body = el('tbody');
          for (const p of grupo) {
            const r = el('tr');
            for (const t of ['☐', p.sku, p.ean, p.descricao, p.quantidade, ''])
              r.append(el('td', t));
            body.append(r);
          }
          table.append(body);
          via.append(table);
        }
        if (grupos.length > 1) via.className += ' canhoto-multiplo-dev';
        via.append(
          el(
            'p',
            v.termo +
              (comprovanteEnsaio()
                ? ' Apenas demonstração, sem confirmação real de recebimento.'
                : ''),
            'canhoto-termo-dev'
          ),
          el('p', m.dataOperacao + ': ____/____/20____ às ____:____.', 'canhoto-data-dev')
        );
        const ass = el('div', undefined, 'canhoto-assinaturas-dev');
        for (const t of m.assinaturas) ass.append(el('div', t));
        via.append(ass, el('p', 'Confira os dados antes de assinar', 'canhoto-aviso-dev'));
        folha.append(via);
      }
      return folha;
    });
  }

  // Comprovante documental, sem inferir que houve pagamento. Dados inseridos exclusivamente por textContent.
  function renderComprovanteEstorno(doc, o) {
    const el = (tag, t, cls) => {
      const e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (t !== undefined) e.textContent = t;
      return e;
    };
    const texto = (v) =>
      v === undefined || v === null || String(v).trim() === '' ? 'Não informado' : String(v);
    const folha = el('article', undefined, 'estorno-impresso-rc2');
    folha.append(
      el('p', 'BIGMAIS EM CASA', 'estorno-marca-rc2'),
      el('h3', 'COMPROVANTE DE ESTORNO'),
      el(
        'p',
        'Registro da solicitação — não comprova pagamento ou crédito bancário.',
        'estorno-nota-rc2'
      )
    );
    if (comprovanteEnsaio()) folha.append(el('p', avisoEnsaioComprovante, 'canhoto-ensaio-rc2'));
    const bloco = (titulo, campos) => {
      const b = el('section', undefined, 'estorno-bloco-rc2'),
        d = el('dl');
      b.append(el('h4', titulo));
      for (const [k, v] of campos) {
        const cel = el('div');
        cel.append(el('dt', k), el('dd', texto(v)));
        d.append(cel);
      }
      b.append(d);
      return b;
    };
    folha.append(
      bloco('Identificação', [
        ['Protocolo', o.protocolo],
        ['Status registrado', o.status],
        ['Data da solicitação', o.dataSolicitacao],
        ['Loja', o.loja],
        ...(o.lojaCnpj ? [['CNPJ da loja', portalFormatarDocumento(o.lojaCnpj)]] : []),
        ['Pedido', o.numeroPedido],
        ['Devolução vinculada', o.protocoloDevolucao],
        ['Solicitante', o.solicitante],
      ]),
      bloco('Cliente e dados fiscais', [
        ['Cliente', o.cliente?.nome],
        [portalTipoDocumento(o.cliente?.cpf), portalFormatarDocumento(o.cliente?.cpf)],
        ['Telefone', portalFormatarTelefone(o.cliente?.telefone)],
        ['NF pedido', o.nfPedido],
        ['NF devolução', o.nfDevolucao],
        ['Sequência cliente', o.sequenciaCliente],
      ]),
      bloco('Dados financeiros', [
        ['Forma de pagamento', o.formaPagamento],
        ['Valor do pedido', o.valorPedido],
        ['Valor devolvido', o.valorDevolvido],
        ['Valor do estorno', o.valorEstorno],
      ]),
      bloco('Motivo e observações', [
        ['Motivo', o.motivo],
        ['Observação', o.observacao],
        ...(o.motivoCancelamento ? [['Motivo do cancelamento', o.motivoCancelamento]] : []),
      ])
    );
    const ass = el('div', undefined, 'estorno-assinatura-rc2');
    ass.append(el('span', 'Responsável pela conferência'), el('span', 'Data: ____/____/________'));
    folha.append(ass);
    return folha;
  }

  return {
    canhoto: devCanhotoMontar,
    render: devCanhotoRenderizar,
    estorno: renderComprovanteEstorno,
  };
}
