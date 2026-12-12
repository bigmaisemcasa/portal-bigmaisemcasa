'use strict';

// A visibilidade é apenas uma conveniência; o servidor valida sessão, ação e alvo.
function portalPodeAdministrarFuncionarioLocal(token, contexto) {
  return !!(
    token &&
    contexto &&
    contexto.perfil !== 'admin' &&
    !contexto.escopo_global &&
    ['atendimento', 'financeiro'].includes(contexto.perfil) &&
    contexto.acoes.includes('consultar_usuarios') &&
    contexto.acoes.includes('editar_usuarios') &&
    contexto.lojas.length
  );
}

function portalValidarFuncionariosLocais(dados, lojas) {
  const uuid = (v) =>
    typeof v === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
  if (
    !dados ||
    dados.limite !== 250 ||
    !Array.isArray(dados.pessoas) ||
    dados.pessoas.length > dados.limite ||
    !Array.isArray(dados.cargos) ||
    dados.cargos.some(
      (c) =>
        !c ||
        !uuid(c.id) ||
        typeof c.nome !== 'string' ||
        typeof c.descricao !== 'string' ||
        typeof c.ativo !== 'boolean'
    ) ||
    new Set(dados.cargos.map((c) => c.id)).size !== dados.cargos.length ||
    dados.pessoas.some(
      (p) =>
        !p ||
        typeof p.id !== 'string' ||
        typeof p.nome !== 'string' ||
        (p.chapa !== null && typeof p.chapa !== 'string') ||
        typeof p.telefone !== 'string' ||
        typeof p.cargo !== 'string' ||
        !['Ativo', 'Inativo'].includes(p.situacao) ||
        !/^[a-f0-9]{32}$/.test(p.revisao || '') ||
        !Array.isArray(p.lojas) ||
        !p.lojas.length ||
        p.lojas.some((l) => !lojas.some((x) => x.id === l)) ||
        (p.cargo_id !== null && !dados.cargos.some((c) => c.id === p.cargo_id)) ||
        Object.hasOwn(p, 'cpf') ||
        Object.hasOwn(p, 'auth_id')
    ) ||
    new Set(dados.pessoas.map((p) => p.id)).size !== dados.pessoas.length
  )
    throw Error('Resposta cadastral inválida ou fora das lojas habilitadas.');
  return dados;
}

function portalCriarFuncionariosLocais({
  post,
  sessao,
  lojas,
  podeAcessar,
  ocupado,
  definirOcupado,
}) {
  const $ = (id) => document.getElementById(id);
  const dlg = $('funcLocalEditor');
  const lista = $('funcLocalLista');
  const busca = $('funcLocalBusca');
  const info = $('funcLocalMsg');
  const cargo = $('funcLocalCargo');
  const telefone = $('funcLocalTelefone');
  let dados = null,
    alvo = null,
    emCurso = false,
    geracao = 0,
    pagina = 0;

  function limpar() {
    geracao++;
    dados = null;
    alvo = null;
    pagina = 0;
    lista.replaceChildren();
    busca.value = '';
    info.textContent = '';
    $('funcLocalNome').textContent = '';
    $('funcLocalDescricao').textContent = '';
    $('funcLocalEditMsg').textContent = '';
    cargo.replaceChildren();
    telefone.value = '';
    if (dlg.open) dlg.close();
  }

  function sync() {
    const habilitado = podeAcessar();
    $('funcLocalPainel').hidden = !habilitado;
    for (const id of [
      'funcLocalAtualizar',
      'funcLocalBusca',
      'funcLocalSalvar',
      'funcLocalFechar',
      'funcLocalAnterior',
      'funcLocalProxima',
    ])
      $(id).disabled = !habilitado || ocupado() || emCurso;
    for (const b of lista.querySelectorAll('button'))
      b.disabled = !habilitado || ocupado() || emCurso;
    cargo.disabled = telefone.disabled = !habilitado || ocupado() || emCurso;
    if (!habilitado && dados) limpar();
    if (habilitado && !ocupado() && !emCurso) {
      $('funcLocalAnterior').disabled = pagina === 0;
      $('funcLocalProxima').disabled = (pagina + 1) * 10 >= filtradas().length;
    }
  }

  function filtradas() {
    const q = busca.value.trim().toLocaleLowerCase('pt-BR');
    return (dados?.pessoas || []).filter((p) =>
      [p.nome, p.chapa || '', p.cargo].some((v) => v.toLocaleLowerCase('pt-BR').includes(q))
    );
  }

  function render() {
    lista.replaceChildren();
    const pessoas = filtradas();
    pagina = Math.min(pagina, Math.max(0, Math.ceil(pessoas.length / 10) - 1));
    const table = document.createElement('table');
    const head = table.createTHead().insertRow();
    for (const label of ['Nome', 'Chapa', 'Cargo', 'Lojas', 'Situação', 'Ações']) {
      const th = document.createElement('th');
      th.textContent = label;
      head.append(th);
    }
    const body = table.createTBody();
    for (const p of pessoas.slice(pagina * 10, (pagina + 1) * 10)) {
      const tr = body.insertRow();
      for (const v of [
        p.nome,
        p.chapa || '—',
        p.cargo,
        p.lojas.map((id) => lojas().find((l) => l.id === id)?.rotulo || id).join(' · '),
        p.situacao,
      ])
        tr.insertCell().textContent = v;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sec';
      b.textContent = 'Editar';
      b.onclick = () => editar(p);
      tr.insertCell().append(b);
    }
    lista.append(table);
    $('funcLocalPagina').textContent =
      'Página ' + (pagina + 1) + ' de ' + Math.max(1, Math.ceil(pessoas.length / 10));
    info.textContent =
      pessoas.length +
      ' funcionário(s) editável(is)' +
      (dados?.pessoas.length === 250 ? ' · limite de 250 registros.' : '');
    sync();
  }

  async function carregar() {
    if (!podeAcessar() || ocupado() || emCurso) return false;
    const token = sessao(),
      g = ++geracao;
    dados = null;
    lista.replaceChildren();
    emCurso = true;
    definirOcupado(true);
    info.textContent = 'Consultando funcionários autorizados...';
    try {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_funcionarios_local_listar_v1',
        {},
        true
      );
      if (token !== sessao() || g !== geracao || !podeAcessar()) return false;
      dados = portalValidarFuncionariosLocais(data, lojas());
      render();
      return true;
    } catch (err) {
      if (token === sessao() && g === geracao)
        info.textContent = err.message || 'Consulta indisponível.';
      return false;
    } finally {
      emCurso = false;
      definirOcupado(false);
      sync();
    }
  }

  function descrever() {
    $('funcLocalDescricao').textContent =
      dados?.cargos.find((c) => c.id === cargo.value)?.descricao || '';
  }

  function editar(p) {
    if (!podeAcessar() || ocupado() || emCurso || !dados?.pessoas.includes(p)) return;
    alvo = p;
    $('funcLocalNome').textContent =
      p.nome + (p.chapa ? ' · Chapa ' + p.chapa : ' · Chapa não informada');
    cargo.replaceChildren(new Option('Selecione um cargo', ''));
    for (const c of dados.cargos.filter((c) => c.ativo || c.id === p.cargo_id))
      cargo.add(new Option(c.nome + (c.ativo ? '' : ' (inativo)'), c.id));
    cargo.value = p.cargo_id || '';
    telefone.value = p.telefone;
    portalMascaraTelefone(telefone);
    descrever();
    $('funcLocalEditMsg').textContent = '';
    dlg.showModal();
  }

  cargo.onchange = descrever;
  telefone.addEventListener('input', () => portalMascaraTelefone(telefone));
  busca.addEventListener('input', () => {
    if (dados) {
      pagina = 0;
      render();
    }
  });
  $('funcLocalAtualizar').onclick = () => carregar();
  $('funcLocalAnterior').onclick = () => {
    if (pagina > 0) {
      pagina--;
      render();
    }
  };
  $('funcLocalProxima').onclick = () => {
    if ((pagina + 1) * 10 < filtradas().length) {
      pagina++;
      render();
    }
  };
  $('funcLocalFechar').onclick = () => {
    if (!emCurso) dlg.close();
  };
  dlg.addEventListener('cancel', (e) => {
    if (emCurso) e.preventDefault();
  });
  dlg.addEventListener('close', () => {
    alvo = null;
  });
  $('funcLocalForm').onsubmit = async (e) => {
    e.preventDefault();
    if (
      !alvo ||
      !podeAcessar() ||
      ocupado() ||
      emCurso ||
      !dados?.cargos.some((c) => c.id === cargo.value && (c.ativo || c.id === alvo.cargo_id))
    )
      return;
    const tel = telefone.value.replace(/\D/g, '');
    if (!/^([0-9]{10,11})?$/.test(tel)) {
      $('funcLocalEditMsg').textContent = 'Confira o telefone.';
      return;
    }
    const token = sessao(),
      g = geracao,
      pessoa = alvo;
    emCurso = true;
    definirOcupado(true);
    $('funcLocalEditMsg').textContent = 'Salvando...';
    let atualizar = false;
    try {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_funcionario_local_salvar_v1',
        {
          p_pessoa: pessoa.id,
          p_revisao: pessoa.revisao,
          p_cargo: cargo.value,
          p_telefone: tel,
        },
        true
      );
      if (token !== sessao() || g !== geracao || !podeAcessar()) return;
      if (data?.id !== pessoa.id || !/^[a-f0-9]{32}$/.test(data.revisao || ''))
        throw Error('Gravação não confirmada.');
      dlg.close();
      atualizar = true;
    } catch (err) {
      if (token === sessao() && g === geracao) {
        dlg.close();
        dados = null;
        lista.replaceChildren();
        info.textContent =
          (err.message || 'Não foi possível confirmar a gravação.') +
          ' Atualize a lista antes de tentar novamente.';
      }
    } finally {
      emCurso = false;
      definirOcupado(false);
      sync();
    }
    if (atualizar && token === sessao() && g === geracao && podeAcessar()) await carregar();
  };
  return { carregar, limpar, sync };
}
