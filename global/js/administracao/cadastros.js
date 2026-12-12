'use strict';

// Regras de cadastro e vínculo, independentes da interface e do transporte.

function portalConflitoFuncionario(funcionarios, cpfInformado, chapaInformada) {
  const cpf = cpfInformado.replace(/\D/g, '');
  const chapa = chapaInformada.trim().toUpperCase();
  const rows = funcionarios.filter((x) => x.entregador_id);
  const cp =
    cpf.length === 11 ? rows.filter((x) => String(x.cpf || '').replace(/\D/g, '') === cpf) : [];
  const ch = chapa
    ? rows.filter(
        (x) =>
          String(x.chapa || '')
            .trim()
            .toUpperCase() === chapa
      )
    : [];
  if (cp.length === 1 && ch.every((x) => x.entregador_id === cp[0].entregador_id)) {
    return { row: cp[0], cpfConfirmado: true };
  }
  if (cp.length || ch.length) return { row: null, cpfConfirmado: false };
  return null;
}

function portalPodeReconhecerFuncionario(c, ctx, chapaInformada) {
  const a = c?.row;
  return !!(
    ctx?.importado?.conta_existente &&
    c?.cpfConfirmado &&
    a?.auth_id &&
    a.chapa &&
    String(a.chapa).trim().toUpperCase() === chapaInformada.trim().toUpperCase()
  );
}

function portalNomeExibicaoFuncionario(nome) {
  const n = nome.trim().split(/\s+/).filter(Boolean);
  return n.length > 1 ? n[0] + ' ' + n[n.length - 1] : n[0] || '';
}

function portalResumoLojasFuncionario(r, dadosAcesso) {
  if (!r) return 'Sem acesso operacional vinculado.';
  if (r.perfil === 'admin') return 'Acesso global de administrador (todas as lojas).';
  const ids = [...new Set([r.loja_id, ...r.lojas_adicionais].filter(Boolean))];
  const total = dadosAcesso?.lojas.length || 0;
  const nomes = ids.map(
    (id) => dadosAcesso?.lojas.find((l) => l.id === id)?.rotulo || 'Loja indisponível'
  );
  return (
    (r.ativo ? 'Lojas autorizadas' : 'Lojas configuradas (conta inativa)') +
    ': ' +
    ids.length +
    ' de ' +
    total +
    (nomes.length ? ' — ' + nomes.join(' · ') : '') +
    '.'
  );
}

function portalValidarCadastros(rows, tipo) {
  if (
    !Array.isArray(rows) ||
    rows.some(
      (r) =>
        !r ||
        typeof r.id !== 'string' ||
        typeof r.nome !== 'string' ||
        !/^[a-f0-9]{32}$/.test(r.revisao || '') ||
        (tipo === 'lojas'
          ? typeof r.numero !== 'string'
          : r.chapa !== null && typeof r.chapa !== 'string')
    ) ||
    new Set(rows.map((r) => r.id)).size !== rows.length
  ) {
    throw Error('Resposta de cadastros inválida. Confira o SQL 36.');
  }
  return rows;
}

// Montagem de dados, detecção de alterações e mensagens de cadastro.
function portalDadosCadastro(ctx, campos, obter, tarifa) {
  const p = { p_chave: ctx.key, p_id: ctx.row?.id ?? null, p_revisao: ctx.row?.revisao ?? null };
  for (const [k] of campos[ctx.tipo])
    p['p_' + k] =
      ctx.somenteSituacao && k !== 'status'
        ? String(ctx.row[k] ?? '')
        : ['cnpj', 'cpf', 'telefone'].includes(k)
          ? obter('cadF_' + k).value.replace(/\D/g, '')
          : k === 'tarifa'
            ? tarifa(obter('cadF_' + k).value)
            : obter('cadF_' + k).value.trim();
  if (ctx.tipo === 'lojas') {
    if (
      !/^\d{1,6}$/.test(p.p_numero) ||
      Number(p.p_numero) === 0 ||
      !/^([0-9]{14})?$/.test(p.p_cnpj)
    )
      throw Error('Informe um número de loja válido e CNPJ com 14 dígitos, ou vazio.');
  } else {
    p.p_chapa = p.p_chapa.toUpperCase();
    p.p_tarifa = p.p_tarifa.replace(',', '.');
    if (
      !/^[A-Z0-9]{1,40}$/.test(p.p_chapa) ||
      !/^\d{1,5}(\.\d{1,2})?$/.test(p.p_tarifa) ||
      Number(p.p_tarifa) <= 0 ||
      Number(p.p_tarifa) > 10000 ||
      !/^([0-9]{11})?$/.test(p.p_cpf) ||
      !/^([0-9]{10,11})?$/.test(p.p_telefone)
    )
      throw Error('Confira chapa, tarifa, CPF e telefone.');
  }
  return p;
}

function portalAssinaturaCadastroFuncionario(campos, tarifa) {
  const normalizar = (el) => {
    if (el.type === 'checkbox') return el.checked;
    const v = el.value;
    if (['func50Cpf', 'func50Tel'].includes(el.id)) return v.replace(/\D/g, '');
    if (['func48Motorista', 'func48Ajudante'].includes(el.id)) {
      const t = tarifa(v);
      return /^\d+(?:\.\d{1,2})?$/.test(t) ? Number(t).toFixed(2) : t;
    }
    return v;
  };
  return JSON.stringify([...campos].map((el) => [el.id || el.value, normalizar(el)]));
}

function portalMensagemErroCadastro(e) {
  return (
    {
      42501: 'Operação não autorizada.',
      40001: 'Cadastro alterado por outro usuário. Feche e atualize a lista.',
      23505: 'Número de loja, chapa ou CPF já cadastrado.',
      23514: 'Alteração bloqueada para preservar o histórico.',
      22023: 'Dados inválidos. Confira os campos.',
    }[e.code] ||
    e.message ||
    'Não foi possível concluir a operação.'
  );
}

function portalPodeAlterarSituacaoFuncionario(a, podeEditar, temAcao) {
  return (
    !!a.entregador_id &&
    podeEditar('entregadores') &&
    temAcao('inativar_entregadores') &&
    !!(a.motorista || a.ajudante)
  );
}

// Contratos de consulta, atuação e situação dos funcionários.

function portalValidarListaFuncionarios(data) {
  if (
    !Array.isArray(data) ||
    data.some(
      (x) =>
        !x ||
        typeof x.nome !== 'string' ||
        (x.entregador_id !== null &&
          (typeof x.entregador_id !== 'string' ||
            (x.chapa !== null && typeof x.chapa !== 'string') ||
            !/^[a-f0-9]{32}$/.test(x.revisao || '')))
    )
  )
    throw Error('Lista funcional inválida. Confira SQL 48.');
}

function portalAssinaturaAtuacoesFuncionario(obter, tarifa) {
  return JSON.stringify(
    ['func48Motorista', 'func48Ajudante'].map((id, i) => {
      const x = tarifa(obter(id).value);
      return [
        obter(i ? 'func17Ajudante' : 'func17Motorista').checked,
        /^\d+(?:\.\d{1,2})?$/.test(x) ? Number(x).toFixed(2) : x,
      ];
    })
  );
}

function portalAcoesFuncionario(a, pode, funcionario, podeSituacao, adicionar) {
  const editar = pode('editar_usuarios') && funcionario(a);
  if (editar) adicionar('editar');
  if (
    !editar &&
    pode('cadastrar_usuarios') &&
    pode('editar_usuarios') &&
    a.entregador_id &&
    !a.auth_id &&
    a.situacao === 'Ativo'
  )
    adicionar('habilitar');
  if (a.ativacao_pendente && pode('redefinir_senhas') && funcionario(a)) adicionar('codigo');
  if (!editar && podeSituacao(a)) adicionar('situacao');
}

function portalProximaSituacaoFuncionario(a) {
  return a.situacao === 'Ativo' ? 'Inativo' : 'Ativo';
}

function portalDadosSituacaoFuncionario(a, status) {
  return { p_entregador_id: a.entregador_id, p_revisao: a.revisao, p_status: status };
}

function portalValidarResultadoSituacaoFuncionario(data, status) {
  if (data?.sucesso !== true || data.status !== status) throw Error('Situação não confirmada.');
}
