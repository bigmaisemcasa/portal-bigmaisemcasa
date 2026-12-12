'use strict';

// Contratos e cálculos de entregas. A autorização, a gravação e o estado
// dos formulários permanecem sob responsabilidade dos fluxos existentes.

function portalLerFiltrosEntregas(obter) {
  const inicio = obter('entInicio').value,
    fim = obter('entFim').value;
  const loja = obter('entLoja').value || null,
    id = obter('entId').value.trim() || null;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(inicio) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(fim) ||
    inicio < '2000-01-01' ||
    fim > '2100-12-31' ||
    fim < inicio ||
    (Date.parse(fim) - Date.parse(inicio)) / 86400000 > 365
  ) {
    throw new Error('Informe um período válido de até 366 dias.');
  }
  return { p_inicio: inicio, p_fim: fim, p_loja: loja, p_entregador_id: id, p_limite: 10 };
}

function portalValidarConsultaEntregas(d) {
  if (
    !d ||
    !Array.isArray(d.registros) ||
    d.registros.length > 10 ||
    !Array.isArray(d.lojas) ||
    !d.lojas.every((x) => typeof x === 'string') ||
    !portalValidarNumeroEntrega(d.totalLancamentos, true) ||
    !portalValidarNumeroEntrega(d.totalEntregas, true) ||
    !portalValidarNumeroEntrega(d.totalMotoristas, true) ||
    !portalValidarNumeroEntrega(d.totalComissao) ||
    !(
      d.proximoCursor === null ||
      (typeof d.proximoCursor?.id === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(d.proximoCursor?.data || ''))
    ) ||
    d.registros.some(
      (r) =>
        !r ||
        typeof r.id !== 'string' ||
        typeof r.entregador_id !== 'string' ||
        typeof r.loja !== 'string' ||
        !d.lojas.includes(r.loja) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(r.data || '') ||
        !portalValidarNumeroEntrega(r.quantidade, true) ||
        !portalValidarNumeroEntrega(r.tarifa_unitaria) ||
        !portalValidarNumeroEntrega(r.valor_comissao)
    )
  ) {
    throw new Error('Resposta de entregas inválida. Confira o SQL 26.');
  }
}

function portalResumoEntregas(d, f, pessoas) {
  const individual = !!f.p_entregador_id;
  return {
    quantidade: Number(individual ? d.totalEntregas : d.totalMotoristas),
    rotulo: individual ? 'Entregas do entregador' : 'Quantidade de entregas',
    descricao: individual
      ? 'Soma das quantidades lançadas para o entregador selecionado.'
      : 'Soma das entregas dos motoristas, sem duplicar a participação dos ajudantes',
    escopo:
      'Totais de ' +
      f.p_inicio.split('-').reverse().join('/') +
      ' a ' +
      f.p_fim.split('-').reverse().join('/') +
      ' · ' +
      (f.p_loja || 'Todas as lojas autorizadas') +
      (individual ? ' · ' + (pessoas.get(f.p_entregador_id) || f.p_entregador_id) : ''),
  };
}

function portalFiltroIncluiEntrega(f, p, loja) {
  return (
    p.p_data >= f.p_inicio &&
    p.p_data <= f.p_fim &&
    (!f.p_loja || f.p_loja === loja) &&
    (!f.p_entregador_id || f.p_entregador_id === p.p_entregador_id)
  );
}

function portalDadosLancamentoEntrega(ctx, obter, catalogo, lojas) {
  const data = obter('entEdData').value,
    loja = obter('entEdLoja').value;
  const choice = catalogo.find((x) => portalChaveEntregador(x) === obter('entEdPessoa').value);
  const id = choice?.id,
    q = Number(obter('entEdQtd').value),
    obs = obter('entEdObs').value;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(data) ||
    data < '2000-01-01' ||
    data > '2100-12-31' ||
    !lojas.includes(loja) ||
    !catalogo.some((x) => x.id === id) ||
    !Number.isInteger(q) ||
    q < 1 ||
    q > 10000 ||
    obs.length > 1000 ||
    /[\x00-\x1f\x7f<>]/.test(obs) ||
    /^[=+@-]/.test(obs.trim())
  ) {
    throw Error(
      'Confira os dados. Quantidade inteira de 1 a 10.000; observação sem fórmulas, controles ou HTML.'
    );
  }
  const p = {
    p_data: data,
    p_entregador_id: id,
    p_quantidade: q,
    p_observacao: obs,
    p_atuacao: choice.funcao,
  };
  if (ctx.original) {
    if (loja !== ctx.original.loja) throw Error('A loja não pode ser alterada.');
    return { ...p, p_id: ctx.original.id, p_revisao: ctx.original.revisao };
  }
  return { ...p, p_chave: ctx.key, p_loja: loja };
}

function portalTarifaLancamentoEntrega(obter, catalogo, editor) {
  const selected = catalogo.find((x) => portalChaveEntregador(x) === obter('entEdPessoa').value);
  const original = editor?.original;
  if (!selected) return null;
  const tarifa = Number(
    original && original.entregador_id === selected.id && original.funcao === selected.funcao
      ? original.tarifa_unitaria
      : selected.tarifa
  );
  return Number.isFinite(tarifa) && tarifa > 0 && tarifa <= 10000 ? tarifa : null;
}

function portalValidarConsultaIndividual(d, f) {
  const date = (v) =>
    typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= f.p_inicio && v <= f.p_fim;
  const id = (v) => typeof v === 'string' && v.length > 0 && v.length <= 120;
  const e = d?.entregador;
  if (
    !e ||
    typeof e.nome !== 'string' ||
    typeof e.chapa !== 'string' ||
    typeof e.funcao !== 'string' ||
    !Array.isArray(d.registros) ||
    d.registros.length > 10 ||
    !portalValidarNumeroEntrega(d.totalLancamentos, true) ||
    !portalValidarNumeroEntrega(d.totalEntregas, true) ||
    !portalValidarNumeroEntrega(d.totalComissao) ||
    !(d.proximoCursor === null || (date(d.proximoCursor?.data) && id(d.proximoCursor?.id))) ||
    d.registros.some(
      (r) =>
        !r ||
        !id(r.id) ||
        !date(r.data) ||
        typeof r.loja !== 'string' ||
        typeof r.funcao !== 'string' ||
        typeof r.competencia_fechada !== 'boolean' ||
        !portalValidarNumeroEntrega(r.tarifa_unitaria) ||
        !portalValidarNumeroEntrega(r.quantidade, true) ||
        !portalValidarNumeroEntrega(r.valor_comissao)
    )
  ) {
    throw Error('Resposta individual inválida. Confira o SQL 32.');
  }
}

function portalValidarFiltroRelatorioEntregas(f) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(f.p_inicio) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(f.p_fim) ||
    f.p_inicio < '2000-01-01' ||
    f.p_fim > '2100-12-31' ||
    f.p_fim < f.p_inicio ||
    (Date.parse(f.p_fim) - Date.parse(f.p_inicio)) / 86400000 > 365
  ) {
    throw Error('Informe um período válido de até 366 dias.');
  }
  return {
    p_inicio: f.p_inicio,
    p_fim: f.p_fim,
    p_loja: f.p_loja || null,
    p_entregador_id: f.p_entregador_id || null,
  };
}

// Consulta individual e prévia de comissão.

function portalLerFiltrosEntregaIndividual(obter) {
  const a = obter('minInicio').value,
    b = obter('minFim').value;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(a) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(b) ||
    a < '2000-01-01' ||
    b > '2100-12-31' ||
    b < a ||
    (Date.parse(b) - Date.parse(a)) / 86400000 > 365
  )
    throw Error('Informe um período válido de até 366 dias.');
  return { p_inicio: a, p_fim: b, p_limite: 10 };
}

function portalPeriodoAtualEntregaIndividual(d = new Date()) {
  const ini = new Date(d.getFullYear(), d.getMonth(), 1),
    fim = new Date(d.getFullYear(), d.getMonth() + 1, 0),
    iso = (x) =>
      `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  return { p_inicio: iso(ini), p_fim: iso(fim), p_limite: 10 };
}

function portalPreviaComissaoEntrega(obter, obterTarifa, entMoney) {
  const t = obterTarifa(),
    q = Number(obter('entEdQtd').value);
  obter('entEdTarifa').textContent = t === null ? '—' : entMoney.format(t);
  obter('entEdComissao').textContent =
    t === null || !Number.isInteger(q) || q < 1 || q > 10000
      ? '—'
      : entMoney.format((Math.round(t * 100) * q) / 100);
  obter('entEdComissaoVisDev2').value =
    obter('entEdComissao').textContent === '—' ? 'R$ 0,00' : obter('entEdComissao').textContent;
}
