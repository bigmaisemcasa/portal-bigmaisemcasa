'use strict';

// Competências e relatórios: validações e preparação de dados.
// A autorização definitiva, o arquivamento e o fechamento permanecem no servidor.

function portalPodeFecharCompetencia(permissions, temAcao) {
  return (
    (permissions?.perfil === 'admin' || permissions?.escopo_global === true) &&
    temAcao('fechar_competencias') &&
    temAcao('consultar_entregas')
  );
}

function portalMensagemErroCompetencia(e) {
  return e.code === '42501'
    ? 'Operação não autorizada ou registro indisponível.'
    : e.code === '40001'
      ? 'Os dados mudaram. Consulte novamente antes de confirmar.'
      : e.code === '23514'
        ? 'Competência fechada, vazia ou inconsistente. Operação bloqueada.'
        : e.message || 'Falha na comunicação.';
}

function portalValidarExclusaoEntrega(row, d) {
  if (
    !d ||
    d.id !== row.id ||
    d.loja !== row.loja ||
    !/^\d{4}-\d{2}-\d{2}$/.test(d.data ?? '') ||
    !/^[a-f0-9]{32}$/.test(d.revisao ?? '') ||
    typeof d.competenciaFechada !== 'boolean' ||
    !portalValidarNumeroEntrega(d.quantidade, true) ||
    !portalValidarNumeroEntrega(d.comissao)
  )
    throw Error('Resposta de exclusão inválida.');
}

function portalValidarResultadoExclusaoEntrega(ctx, d) {
  if (d?.sucesso !== true || d.arquivado !== true || d.id !== ctx.id) {
    throw Error('Resposta de exclusão não confirmada.');
  }
}

function portalValidarResultadoFechamento(d) {
  if (d?.sucesso !== true || d.fechada !== true) throw Error('Fechamento não confirmado.');
}

function portalValidarCompetencia(d, mes, admin) {
  if (!d || d.mes !== mes || typeof d.fechada !== 'boolean')
    throw Error('Resposta de competência inválida.');
  if (
    admin &&
    (!portalValidarNumeroEntrega(d.totalLancamentos, true) ||
      !portalValidarNumeroEntrega(d.totalEntregas, true) ||
      !portalValidarNumeroEntrega(d.totalMotoristas, true) ||
      !portalValidarNumeroEntrega(d.totalComissao) ||
      typeof d.integra !== 'boolean' ||
      !(d.revisao === null || /^[a-f0-9]{32}$/.test(d.revisao ?? '')))
  ) {
    throw Error('Resumo de competência inválido.');
  }
}

function portalCompetenciaPronta(d, admin) {
  return (
    admin &&
    !d.fechada &&
    d.integra &&
    Number(d.totalLancamentos) > 0 &&
    Number(d.totalComissao) > 0 &&
    typeof d.revisao === 'string'
  );
}

function portalFiltroRhEntregas(obter) {
  const m = obter('rh-mes').value;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw Error('Informe o mês de referência.');
  const [y, n] = m.split('-').map(Number);
  return {
    p_inicio: m + '-01',
    p_fim: m + '-' + String(new Date(Date.UTC(y, n, 0)).getUTCDate()).padStart(2, '0'),
    p_loja: obter('rh-loja').value || null,
    p_entregador_id: null,
  };
}

function portalFiltroPdfEntregas(obter) {
  return {
    p_inicio: obter('pdf-inicio').value,
    p_fim: obter('pdf-fim').value,
    p_loja: obter('pdf-loja').value || null,
    p_entregador_id: obter('pdf-entregador').value || null,
  };
}

function portalNormalizarRegistroRelatorio(r, f, podeLoja, erro) {
  if (
    !r ||
    r.data < f.p_inicio ||
    r.data > f.p_fim ||
    !podeLoja('emitir_relatorios', r.loja) ||
    !podeLoja('consultar_entregas', r.loja) ||
    (f.p_loja && f.p_loja !== r.loja) ||
    (f.p_entregador_id && f.p_entregador_id !== r.entregador_id) ||
    !['quantidade', 'tarifa_unitaria', 'valor_comissao'].every((k) =>
      portalValidarNumeroEntrega(r[k])
    )
  ) {
    throw Error(erro);
  }
  return {
    id: r.id,
    data: r.data,
    loja: r.loja,
    entregadorId: r.entregador_id,
    chapa: String(r.entregador_chapa ?? ''),
    nome: r.entregador_nome,
    funcao: r.funcao,
    quantidade: Number(r.quantidade),
    tarifa: Number(r.tarifa_unitaria),
    comissao: Number(r.valor_comissao),
    lancadoPor: String(r.lancado_por ?? ''),
    observacao: String(r.observacao ?? ''),
  };
}

function portalMontarRelatorioEntregas(d, p, podeLoja, devRelatorios) {
  if (
    !d ||
    !Array.isArray(d.registros) ||
    d.registros.length > 15000 ||
    Number(d.lancamentos) !== d.registros.length
  )
    throw Error('Resposta de relatório inválida.');
  const rows = d.registros.map((r) =>
    portalNormalizarRegistroRelatorio(r, p, podeLoja, 'Registro inválido ou fora do escopo.')
  );
  devRelatorios.conferirHistorico(rows, true);
  const sum = devRelatorios.resumir(rows, true, true);
  if (
    sum.registros !== Number(d.lancamentos) ||
    sum.centavos !== Math.round(Number(d.comissao) * 100) ||
    sum.motoristas + sum.ajudantes !== Number(d.entregas)
  )
    throw Error('Totais divergentes. Atualize e confira os dados.');
  return { d, rows, sum };
}

function portalMontarRelatorioRh(d, f, preview, podeLoja, devRH) {
  if (
    !d ||
    !Array.isArray(d.registros) ||
    d.registros.length > 15000 ||
    Number(d.lancamentos) !== d.registros.length
  )
    throw Error('Resposta de exportação inválida.');
  const mes = f.p_inicio.slice(0, 7);
  if (mes !== f.p_fim.slice(0, 7))
    throw Error('Para o Excel do RH, selecione datas de uma única competência.');
  const rows = d.registros.map((r) =>
    portalNormalizarRegistroRelatorio(r, f, podeLoja, 'Registro de exportação inválido.')
  );
  const res = devRH.consolidar(rows, mes, f.p_loja || '', true);
  if (
    res.registros !== rows.length ||
    res.total !== Math.round(Number(d.comissao) * 100) ||
    res.motoristas + res.ajudantes !== Number(d.entregas)
  )
    throw Error('Totais de exportação divergentes.');
  return preview ? res : devRH.excel(res);
}

// Renderização do relatório de conferência; o controlador gerencia a janela.
function portalRenderizarLinhasRelatorio(id, rows, obter, doc) {
  const frag = doc.createDocumentFragment();
  for (const row of rows) {
    const tr = doc.createElement('tr');
    for (const v of row) {
      const td = doc.createElement('td');
      td.textContent = v ?? '—';
      tr.append(td);
    }
    frag.append(tr);
  }
  obter(id).replaceChildren(frag);
}

function portalRenderizarRelatorioEntregas(
  f,
  rows,
  sum,
  obter,
  doc,
  devRelatorios,
  histPeopleDev2,
  entMoney
) {
  obter('relatorio-filtros').textContent =
    devRelatorios.dataBR(f.p_inicio) +
    ' a ' +
    devRelatorios.dataBR(f.p_fim) +
    ' · ' +
    (f.p_loja || 'Todas as lojas autorizadas') +
    ' · ' +
    (f.p_entregador_id
      ? histPeopleDev2.get(f.p_entregador_id) || 'Entregador selecionado'
      : 'Todos os entregadores');
  obter('relatorio-data').textContent =
    'Emitido em ' + new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const frag = doc.createDocumentFragment();
  for (const [k, v] of [
    ['Lançamentos', sum.registros],
    ['Qtd. motoristas', sum.motoristas],
    ['Qtd. ajudantes', sum.ajudantes],
    ['Comissão total', entMoney.format(sum.centavos / 100)],
  ]) {
    const d = doc.createElement('div'),
      sp = doc.createElement('span'),
      st = doc.createElement('strong');
    sp.textContent = k;
    st.textContent = v;
    d.append(sp, st);
    frag.append(d);
  }
  obter('relatorio-kpis').replaceChildren(frag);
  portalRenderizarLinhasRelatorio(
    'relatorio-resumo',
    sum.grupos.map((g) => [
      g.chapa,
      g.nome,
      g.funcao,
      g.dias,
      g.quantidade,
      entMoney.format(g.centavos / 100),
    ]),
    obter,
    doc
  );
  portalRenderizarLinhasRelatorio(
    'relatorio-itens',
    rows.map((r) => [
      devRelatorios.dataBR(r.data),
      r.loja,
      r.chapa,
      r.nome,
      r.funcao,
      entMoney.format(r.tarifa),
      r.quantidade,
      entMoney.format(r.comissao),
      r.lancadoPor,
      r.observacao || 'Não disponível',
    ]),
    obter,
    doc
  );
  obter('relatorio').hidden = true;
}

// Exibição do estado da competência e resumo administrativo.
function portalExibirCompetencia(d, mes, admin, obter, entInt, entMoney, mensagem) {
  portalValidarCompetencia(d, mes, admin);
  obter('entCompEstado').hidden = false;
  obter('entCompEstado').textContent =
    mes.slice(0, 7).split('-').reverse().join('/') + ' · ' + (d.fechada ? 'Fechada' : 'Aberta');
  obter('entCompResumo').hidden = !admin;
  if (admin) {
    obter('entCompTotal').textContent = entInt.format(Number(d.totalLancamentos));
    obter('entCompQtd').textContent = entInt.format(Number(d.totalMotoristas));
    obter('entCompValor').textContent = entMoney.format(Number(d.totalComissao));
  }
  mensagem(
    'entCompMsg',
    d.fechada
      ? admin && !d.integra
        ? 'Competência fechada com divergência. Solicite conferência administrativa.'
        : 'Competência fechada. Alterações bloqueadas.'
      : admin && !d.integra
        ? 'Competência vazia ou inconsistente. Fechamento indisponível.'
        : admin
          ? 'Confira os totais globais antes de fechar.'
          : 'Competência aberta.',
    admin && !d.integra
  );
  return portalCompetenciaPronta(d, admin);
}


// Contrato v2: o servidor autoriza cada abrangência e informa as inconsistências.
function portalValidarFechamentoMensal(d, mes, loja) {
  if (!d || d.mes !== mes || d.loja !== loja ||
      !['fechada','global','parcial','podeFechar','podeReabrir'].every(k=>typeof d[k]==='boolean') ||
      !['totalLancamentos','totalMotoristas','totalComissao','totalInconsistencias'].every(k=>portalValidarNumeroEntrega(d[k],k!=='totalComissao')) ||
      !Array.isArray(d.inconsistencias) || !Array.isArray(d.historico) ||
      d.inconsistencias.length>100 || d.historico.length>100 ||
      d.inconsistencias.length>Number(d.totalInconsistencias) ||
      (d.podeFechar && (d.fechada || d.parcial || d.integra!==true || Number(d.totalInconsistencias)>0 || !/^[a-f0-9]{32}$/.test(d.revisao??''))) ||
      (d.podeReabrir && (!d.fechada || (loja!==null && d.global) || !/^[a-f0-9]{32}$/.test(d.revisaoFechamento??''))) ||
      d.inconsistencias.some(x=>!x || typeof x.id!=='string' || typeof x.loja!=='string' || (loja!==null && x.loja!==loja) || !/^\d{4}-\d{2}-\d{2}$/.test(x.data??'') || !x.data.startsWith(mes.slice(0,7)) || !Array.isArray(x.motivos) || !x.motivos.length || x.motivos.some(m=>typeof m!=='string')) ||
      d.historico.some(x=>!x || !['fechar','reabrir'].includes(x.acao) || (loja!==null && x.loja!==null && x.loja!==loja) || !Number.isFinite(Date.parse(x.ocorrido_em)) || typeof x.ator!=='string')) throw Error('Resposta de fechamento inválida.');
  return d;
}
function portalSituacaoRelatorioMensal(d, mes, loja) {
  if (!d || d.mes!==mes || d.loja!==loja || !['Aberta','Fechada','Parcialmente fechada'].includes(d.situacao) ||
      !Number.isInteger(d.lojas) || !Number.isInteger(d.fechadas) || d.lojas<1 || d.fechadas<0 || d.fechadas>d.lojas ||
      d.situacao!==(d.fechadas===0?'Aberta':d.fechadas===d.lojas?'Fechada':'Parcialmente fechada') ||
      !Number.isFinite(Date.parse(d.consultadoEm))) throw Error('Situação do fechamento não confirmada.');
  return d.situacao+' · '+d.fechadas+'/'+d.lojas+' lojas fechadas · consultado em '+new Date(d.consultadoEm).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'});
}
function portalIdentificarRelatorioMensal(res, situacao) {
  return {...res, assunto:res.assunto+' — '+situacao.split(' · ')[0],corpo:res.corpo.replace('Olá,','Olá,\n\nSituação da competência: '+situacao+'\nRelatório para conferência; não representa pagamento.'),resumo:[...res.resumo,['SITUAÇÃO DA COMPETÊNCIA',situacao]]};
}
