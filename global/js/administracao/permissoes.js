'use strict';

// Regras de visibilidade e ações da interface administrativa.
// Não substituem as verificações de autorização do servidor.
// O contexto é consultado a cada ação, inclusive após mudanças de sessão.
function portalCriarPoliticaAdministrativa(ctx) {
  function temAcao(acao) {
    return !!ctx.permissions && ctx.permissions.acoes.includes(acao);
  }

  function podeLoja(acao, loja) {
    return temAcao(acao) && ctx.permissions.lojas.some((l) => l.rotulo === loja);
  }

  function administradorPrincipal() {
    return !!ctx.token && ctx.permissions?.perfil === 'admin' &&
      ctx.permissions.acoes.includes('gerenciar_usuarios');
  }

  function podeAdministrarAcessos() {
    return !!ctx.token &&
      (administradorPrincipal() || (ctx.permissions?.escopo_global === true && temAcao('consultar_usuarios'))) &&
      (!ctx.minMode || ctx.minDisponivel48);
  }

  function podeExecutarAcaoAdministrativa(acao) {
    return podeAdministrarAcessos() && (administradorPrincipal() || temAcao(acao));
  }

  function podeConcederPermissao(k) {
    return administradorPrincipal() ||
      (!ctx.adminKeys54.includes(k) && !ctx.acPriv.includes(k) && temAcao(k));
  }

  function podeAdministrarConta(r) {
    return !!r && !r.propria &&
      (administradorPrincipal() || (r.perfil !== 'admin' && r.acoes.every(podeConcederPermissao)));
  }

  function podeAdministrarFuncionario(a) {
    const r = ctx.acData?.contas.find((x) => x.auth_id === a.auth_id);
    return administradorPrincipal() || (!a.auth_id || !r || podeAdministrarConta(r));
  }

  function temEscopoGlobal() {
    return ctx.permissions?.perfil === 'admin' || ctx.permissions?.escopo_global === true;
  }

  function podeConsultarCadastro(t) {
    return t === 'lojas' ? temAcao('consultar_lojas') : temEscopoGlobal() && temAcao('consultar_entregadores');
  }

  function podeCriarCadastro(t) {
    return podeConsultarCadastro(t) && temEscopoGlobal() &&
      temAcao(t === 'lojas' ? 'cadastrar_lojas' : 'cadastrar_entregadores');
  }

  function podeEditarCadastro(t) {
    return podeConsultarCadastro(t) &&
      (t === 'lojas' ? temAcao('editar_lojas') :
        ['editar_entregadores', 'alterar_tarifas', 'inativar_entregadores'].some(temAcao));
  }

  function podeEditarCampoCadastro(t, k) {
    return t === 'lojas' ? temAcao('editar_lojas') :
      temAcao(k === 'tarifa' ? 'alterar_tarifas' : k === 'status' ? 'inativar_entregadores' : 'editar_entregadores');
  }

  function podeAdministrarCadastros() {
    return !!ctx.token && (!ctx.minMode || ctx.minDisponivel48) &&
      (podeConsultarCadastro('lojas') || podeConsultarCadastro('entregadores'));
  }

  function cadastroVisivel(t) {
    return podeAdministrarCadastros() && podeConsultarCadastro(t) &&
      (t === 'lojas' || !administradorPrincipal());
  }

  return Object.freeze({
    temAcao,
    podeLoja,
    administradorPrincipal,
    podeAdministrarAcessos,
    podeExecutarAcaoAdministrativa,
    podeConcederPermissao,
    podeAdministrarConta,
    podeAdministrarFuncionario,
    temEscopoGlobal,
    podeConsultarCadastro,
    podeCriarCadastro,
    podeEditarCadastro,
    podeEditarCampoCadastro,
    podeAdministrarCadastros,
    cadastroVisivel,
  });
}
