'use strict';

// Seleção e apresentação de registros administrativos, sem DOM, sessão ou rede.
// Depende exclusivamente dos utilitários compartilhados e dos dados recebidos.

function portalFiltrarFuncionarios(rows, situacao, funcao, busca, cargo = '') {
  const q = portalNormalizarBusca(busca);
  return rows.filter(
    (x) =>
      (!situacao || x.situacao === situacao) &&
      (!cargo || portalChaveCargo(x.cargo) === cargo) &&
      (!funcao ||
        (funcao === 'Motorista' && Number(x.motorista) > 0) ||
        (funcao === 'Ajudante' && Number(x.ajudante) > 0) ||
        (funcao === 'Nenhuma' && !(Number(x.motorista) > 0) && !(Number(x.ajudante) > 0))) &&
      [x.nome, x.chapa, x.login, x.cargo].some((v) => portalNormalizarBusca(v).includes(q))
  );
}

function portalContaIndividualLegada(conta, funcionarios) {
  return (
    conta.tipo_acesso === 'individual' &&
    funcionarios.some((f) => f.auth_id === conta.auth_id && f.entregador_id)
  );
}

function portalNomePerfil(conta) {
  if (conta.perfil === 'admin') return 'Administrador';
  if (!conta.modelo_nome) return 'Sem perfil vinculado';
  const extras = conta.acoes_extras?.length ? ' + ' + conta.acoes_extras.length + ' extra(s)' : '';
  const atualizacao = conta.modelo_atualizado ? ' (atualização disponível)' : '';
  return conta.modelo_nome + extras + atualizacao;
}

function portalFiltrarContas(contas, funcionarios, busca, situacao, loja, cargo = '') {
  const q = portalNormalizarBusca(busca);
  return contas.filter(
    (r) =>
      !portalContaIndividualLegada(r, funcionarios) &&
      (!situacao || String(r.ativo) === situacao) &&
      (!cargo ||
        portalChaveCargo(funcionarios.find((x) => x.auth_id === r.auth_id)?.cargo) === cargo) &&
      (!loja || r.perfil === 'admin' || [r.loja_id, ...r.lojas_adicionais].includes(loja)) &&
      [
        r.nome,
        r.login || portalRotuloLogin(r.email),
        portalNomePerfil(r),
        funcionarios.find((x) => x.auth_id === r.auth_id)?.nome,
        funcionarios.find((x) => x.auth_id === r.auth_id)?.chapa,
        funcionarios.find((x) => x.auth_id === r.auth_id)?.cargo,
      ].some((x) => portalNormalizarBusca(x).includes(q))
  );
}

function portalFiltrarPerfis(modelos, situacao, busca) {
  const q = portalNormalizarBusca(busca);
  return modelos.filter(
    (r) =>
      (situacao === '' || String(r.ativo) === situacao) &&
      (!q || portalNormalizarBusca(r.nome).includes(q))
  );
}

// Cargos vinculados, inclusive os inativos; não depende do estado do catálogo.
function portalChaveCargo(cargo) {
  return String(cargo || '').trim();
}

function portalCargosParaFiltro(funcionarios) {
  return [...new Set(funcionarios.map((x) => portalChaveCargo(x.cargo)).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, 'pt-BR')
  );
}
