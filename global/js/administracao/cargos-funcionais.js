// Catálogo funcional: separado dos perfis e permissões de acesso.
// Um cargo inativo só pode permanecer na ficha que já o utiliza.
function portalCargosSelecionaveis(cargos, atual = '') {
  return cargos.filter((c) => c.ativo === true || (atual && c.nome === atual));
}
// Conta pessoas do cadastro funcional, sem duplicar contas ou atuações.
function portalContarVinculosCargo(pessoas, cargo) {
  return new Set(
    pessoas
      .filter(
        (p) => p.entregador_id && (p.cargo_id ? p.cargo_id === cargo.id : p.cargo === cargo.nome)
      )
      .map((p) => p.entregador_id)
  ).size;
}
function portalCriarGestaoCargos({ post, sessao, podeEditar, atualizarFuncionarios }) {
  let cargos = [];
  let pessoas = null;
  let operando = false;
  const $ = (id) => document.getElementById(id);
  const dlg = $('cargosFuncionaisDialog');
  const select = $('cargoCatalogoSelecionado');
  const nome = $('cargoCatalogoNome');
  const descricao = $('cargoCatalogoDescricao');
  const mensagem = $('cargoCatalogoMsg');
  const salvar = $('cargoCatalogoSalvar');
  const filtro = $('cargoCatalogoFiltro');
  const situacao = $('cargoCatalogoSituacao');
  const historico = $('cargoCatalogoHistorico');
  const vinculos = $('cargoCatalogoVinculos');

  async function carregarVinculos() {
    const t = sessao();
    pessoas = null;
    if (!t || !podeEditar()) throw Error('Consulta não autorizada.');
    const { data } = await post('/rest/v1/rpc/bigmais_exp_funcionarios50', {}, true);
    if (t !== sessao() || !podeEditar()) throw Error('Sessão ou autorização alterada.');
    portalValidarListaFuncionarios(data);
    pessoas = data;
  }

  function validar(lista) {
    if (
      !Array.isArray(lista) ||
      lista.some(
        (c) =>
          !c ||
          typeof c.id !== 'string' ||
          typeof c.nome !== 'string' ||
          !c.nome.trim() ||
          typeof c.descricao !== 'string' ||
          typeof c.revisao !== 'string' ||
          typeof c.ativo !== 'boolean' ||
          !Array.isArray(c.historico) ||
          c.historico.length > 30 ||
          c.historico.some(
            (h) =>
              !h ||
              !['base', 'criacao', 'edicao', 'inativacao', 'reativacao'].includes(h.acao) ||
              typeof h.nome !== 'string' ||
              typeof h.descricao !== 'string' ||
              typeof h.ativo !== 'boolean' ||
              !Number.isFinite(Date.parse(h.data_hora))
          )
      ) ||
      new Set(lista.map((c) => c.id)).size !== lista.length
    ) {
      throw Error('Catálogo de cargos inválido.');
    }
    return lista;
  }

  async function carregar() {
    const t = sessao();
    if (!t) throw Error('Sessão indisponível.');
    const { data } = await post('/rest/v1/rpc/bigmais_exp_listar_cargos_funcionais_v1', {}, true);
    if (t !== sessao()) throw Error('Sessão alterada.');
    cargos = validar(data);
    return cargos;
  }

  function limpar() {
    cargos = [];
    pessoas = null;
    vinculos.textContent = '';
    if (dlg.open) dlg.close();
    select.replaceChildren(new Option('Novo cargo', ''));
    nome.value = '';
    descricao.value = '';
    mensagem.textContent = '';
    filtro.value = 'ativos';
    situacao.hidden = true;
    historico.replaceChildren();
  }

  function descrever(campo, id) {
    const c = cargos.find((c) => c.nome === campo.value);
    $(id).textContent = c
      ? (c.ativo ? '' : 'Cargo inativo — somente manutenção do vínculo existente. ') +
        (c.descricao || 'Descrição ainda não cadastrada.')
      : campo.value
        ? 'Cargo anterior — confira a padronização.'
        : 'Selecione um cargo cadastrado.';
  }

  function preencher(id, valor = '') {
    const campo = $(id);
    campo.replaceChildren(new Option('Selecione o cargo', ''));
    for (const c of portalCargosSelecionaveis(cargos, valor))
      campo.add(new Option(c.nome + (c.ativo ? '' : ' (inativo)'), c.nome));
    if (valor && !cargos.some((c) => c.nome === valor)) campo.add(new Option(valor, valor));
    campo.value = valor;
    descrever(campo, id + 'Descricao');
  }

  for (const id of ['conta48Cargo', 'func48Cargo']) {
    $(id).addEventListener('change', () => descrever($(id), id + 'Descricao'));
  }

  function montar(valor = '') {
    select.replaceChildren(new Option('Novo cargo', ''));
    for (const c of cargos.filter(
      (c) => filtro.value === 'todos' || (filtro.value === 'ativos' ? c.ativo : !c.ativo)
    ))
      select.add(new Option(c.nome + (c.ativo ? '' : ' (inativo)'), c.id));
    select.value = valor;
    if (select.selectedIndex < 0) select.value = '';
    const atual = cargos.find((c) => c.id === select.value);
    nome.value = atual?.nome || '';
    descricao.value = atual?.descricao || '';
    situacao.hidden = !atual;
    situacao.textContent = atual?.ativo ? 'Inativar cargo' : 'Reativar cargo';
    historico.replaceChildren();
    vinculos.textContent = atual
      ? pessoas === null
        ? 'Quantidade de vínculos indisponível.'
        : portalContarVinculosCargo(pessoas, atual) +
          ' funcionário(s) vinculado(s), incluindo inativos.'
      : '';
    if (atual) {
      const titulo = document.createElement('strong');
      titulo.textContent = 'Histórico do cargo (até 30 versões recentes)';
      historico.append(titulo);
      const nomes = {
        base: 'Registro inicial do histórico',
        criacao: 'Criação',
        edicao: 'Edição',
        inativacao: 'Inativação',
        reativacao: 'Reativação',
      };
      for (const h of atual.historico) {
        const bloco = document.createElement('details'),
          resumo = document.createElement('summary'),
          p = document.createElement('p');
        resumo.textContent =
          nomes[h.acao] +
          ' · ' +
          new Date(h.data_hora).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
        p.textContent =
          h.nome +
          ' · ' +
          (h.ativo ? 'Ativo' : 'Inativo') +
          (h.descricao ? ' — ' + h.descricao : '');
        bloco.append(resumo, p);
        historico.append(bloco);
      }
    }
  }

  function estado(v) {
    operando = v;
    select.disabled = v;
    filtro.disabled = v;
    situacao.disabled = v;
    nome.disabled = v;
    descricao.disabled = v;
    salvar.disabled = v;
    $('cargoCatalogoFechar').disabled = v;
  }

  $('cargoCatalogoFechar').onclick = () => {
    if (!operando) dlg.close();
  };
  dlg.addEventListener('cancel', (e) => {
    if (operando) e.preventDefault();
  });
  select.onchange = () => {
    mensagem.textContent = '';
    montar(select.value);
  };
  filtro.onchange = () => {
    mensagem.textContent = '';
    montar();
  };

  $('cargosFuncionaisAbrir').onclick = async () => {
    if (!podeEditar() || operando) return;
    const t = sessao();
    mensagem.textContent = 'Consultando catálogo...';
    dlg.showModal();
    estado(true);
    try {
      const [catalogo, vinculados] = await Promise.allSettled([carregar(), carregarVinculos()]);
      if (t !== sessao() || !podeEditar()) return;
      if (catalogo.status === 'rejected') throw catalogo.reason;
      if (vinculados.status === 'rejected') pessoas = null;
      filtro.value = 'ativos';
      montar();
      mensagem.textContent = '';
    } catch (err) {
      mensagem.textContent = err.message;
      montar();
    } finally {
      estado(false);
    }
  };

  $('cargoCatalogoForm').onsubmit = async (e) => {
    e.preventDefault();
    if (!podeEditar() || operando) return;
    const t = sessao();
    const atual = cargos.find((c) => c.id === select.value);
    if (
      atual &&
      atual.nome !== nome.value.trim() &&
      !confirm('Alterar o nome em todos os cadastros funcionais vinculados?')
    )
      return;
    estado(true);
    mensagem.textContent = 'Salvando...';
    try {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_salvar_cargo_funcional_v1',
        {
          p_id: atual?.id || null,
          p_revisao: atual?.revisao || null,
          p_nome: nome.value.trim(),
          p_descricao: descricao.value.trim(),
        },
        true
      );
      if (t !== sessao()) return;
      await carregar();
      try {
        await carregarVinculos();
      } catch {
        pessoas = null;
      }
      filtro.value = 'todos';
      montar(data.id);
      mensagem.textContent = 'Cargo salvo. Atualizando cadastros vinculados...';
      const atualizado = await atualizarFuncionarios();
      if (t === sessao())
        mensagem.textContent = atualizado
          ? 'Cargo salvo e cadastros atualizados.'
          : 'Cargo salvo. Atualize a lista de funcionários para consultar as alterações.';
    } catch (err) {
      if (t === sessao()) mensagem.textContent = err.message;
    } finally {
      estado(false);
    }
  };

  situacao.onclick = async () => {
    if (!podeEditar() || operando) return;
    const atual = cargos.find((c) => c.id === select.value);
    if (!atual) return;
    const ativo = !atual.ativo;
    const t = sessao();
    estado(true);
    mensagem.textContent = 'Conferindo vínculos...';
    try {
      await carregarVinculos();
      if (t !== sessao() || !podeEditar()) return;
      montar(atual.id);
      const total = portalContarVinculosCargo(pessoas, atual);
      const aviso = ativo
        ? 'Reativar o cargo ' + atual.nome + '? Voltará a ficar disponível para novas atribuições.'
        : 'Inativar o cargo ' +
          atual.nome +
          '?\n\nFuncionários vinculados: ' +
          total +
          '. Os vínculos existentes, permissões e acessos serão preservados. O cargo ficará indisponível para novas atribuições.';
      if (!confirm(aviso)) {
        mensagem.textContent = '';
        return;
      }
      mensagem.textContent = 'Atualizando situação...';
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_cargo_situacao_v1',
        { p_id: atual.id, p_revisao: atual.revisao, p_ativo: ativo },
        true
      );
      if (t !== sessao() || !podeEditar()) return;
      if (data?.id !== atual.id || data.ativo !== ativo) throw Error('Alteração não confirmada.');
      await carregar();
      if (t !== sessao() || !podeEditar()) return;
      try {
        await carregarVinculos();
      } catch {
        pessoas = null;
      }
      filtro.value = 'todos';
      montar(atual.id);
      mensagem.textContent = ativo
        ? 'Cargo reativado.'
        : 'Cargo inativado. Vínculos existentes preservados.';
      await atualizarFuncionarios();
    } catch (err) {
      if (t === sessao())
        mensagem.textContent = err.message + ' Reabra o catálogo antes de tentar novamente.';
    } finally {
      estado(false);
    }
  };
  return { carregar, limpar, preencher, listar: () => cargos.map((c) => ({ ...c })) };
}
