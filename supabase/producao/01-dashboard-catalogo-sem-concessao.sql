-- CANDIDATA: não executar antes de atualizar o cliente oficial e validar contratos.
-- Não concede ações novas a usuários existentes.
-- DEV: permissões explícitas. Aplicar junto das três funções Dashboard atualizadas.
INSERT INTO bigmais_exp.catalogo_permissoes_exp(codigo,modulo,descricao,escopo,estado,dependencias,sensivel) VALUES
('consultar_dashboard','Dashboard','Consultar Dashboard (visão geral)','loja','existente',ARRAY[]::text[],false),
('consultar_dashboard_comercial','Dashboard','Consultar Comercial','loja','existente',ARRAY['consultar_dashboard']::text[],true),
('consultar_dashboard_produtos','Dashboard','Consultar Produtos (indicadores)','loja','existente',ARRAY['consultar_dashboard']::text[],false),
('consultar_dashboard_produtividade','Dashboard','Consultar Produtividade','loja','existente',ARRAY['consultar_dashboard']::text[],false),
('consultar_dashboard_entregas','Dashboard','Consultar Entregas (indicadores)','loja','existente',ARRAY['consultar_dashboard']::text[],false),
('consultar_dashboard_conciliacao','Dashboard','Consultar Conciliação e pós-venda','loja','existente',ARRAY['consultar_dashboard']::text[],true),
('consultar_dashboard_composicoes','Dashboard','Consultar Composições','loja','existente',ARRAY['consultar_dashboard']::text[],false),
('consultar_dashboard_acompanhamento','Dashboard','Consultar Acompanhamento','loja','existente',ARRAY['consultar_dashboard']::text[],false),
('gerenciar_dashboard_grupos','Dashboard','Gerenciar grupos de acompanhamento','global','existente',ARRAY['consultar_dashboard','consultar_dashboard_acompanhamento']::text[],true)
ON CONFLICT(codigo) DO NOTHING;
CREATE OR REPLACE FUNCTION bigmais_exp.acoes_perfil_base_exp(p_perfil text)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 SELECT CASE p_perfil
 WHEN 'admin' THEN ARRAY['consultar_produtos','cadastrar_produtos','editar_produtos','excluir_produtos','gerenciar_departamentos','gerenciar_cestas','imprimir_cestas']::text[] || ARRAY['consultar','criar_dev_trc','editar_dev_trc','criar_estorno','encaminhar_financeiro','concluir_estorno','consultar_entregas','criar_entregas','editar_entregas','excluir_entregas','fechar_competencias','gerenciar_usuarios']::text[] || ARRAY['consultar_lojas','cadastrar_lojas','editar_lojas','consultar_entregadores','cadastrar_entregadores','editar_entregadores','inativar_entregadores','alterar_tarifas']::text[] || ARRAY['concluir_dev_trc','cancelar_solicitacoes','reabrir_solicitacoes','cancelar_estorno_financeiro','emitir_relatorios']::text[] || ARRAY['consultar_usuarios','cadastrar_usuarios','editar_usuarios','inativar_usuarios','redefinir_senhas','gerenciar_perfis']::text[] || ARRAY['consultar_separacao_producao','consultar_designacoes_producao','emitir_mapas_producao','consultar_relatorios_producao','consultar_pedidos_producao','gerenciar_designacoes_producao','conferir_retiradas_producao','importar_pedidos_producao']::text[]
 || ARRAY['cadastrar_colaboradores','consultar_advertencias','consultar_agenda','consultar_atestados','consultar_auditoria_colaboradores','consultar_colaboradores','consultar_ferias_folgas','consultar_jornadas','consultar_registros_funcionais','editar_colaboradores','gerenciar_eventos','gerenciar_ferias_folgas','gerenciar_jornadas','gerenciar_registros_funcionais','inativar_vinculo_colaborador','registrar_advertencias','registrar_atestados','vincular_colaboradores']::text[]
 || ARRAY['consultar_dashboard','consultar_dashboard_comercial','consultar_dashboard_produtos','consultar_dashboard_produtividade','consultar_dashboard_entregas','consultar_dashboard_conciliacao','consultar_dashboard_composicoes','consultar_dashboard_acompanhamento','gerenciar_dashboard_grupos']::text[]
 WHEN 'atendimento' THEN ARRAY['consultar_produtos','imprimir_cestas']::text[] || ARRAY['consultar','criar_dev_trc','editar_dev_trc','criar_estorno','consultar_entregas','criar_entregas','editar_entregas','excluir_entregas']::text[]
 WHEN 'financeiro' THEN ARRAY['consultar','encaminhar_financeiro','concluir_estorno']::text[]
 ELSE NULL::text[] END;
$function$;
CREATE OR REPLACE FUNCTION public.bigmais_exp_contexto_acesso()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_acesso bigmais_exp.acessos_auth_exp%ROWTYPE;
BEGIN
 SELECT a.* INTO v_acesso FROM bigmais_exp.acessos_auth_exp a WHERE a.auth_id=auth.uid() AND a.ativo AND a.tipo_acesso IN ('operacional','admin');
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso administrativo indisponivel'; END IF;
 RETURN jsonb_build_object('dashboard_catalogo','v1','producao_catalogo','completo-v2','colaboradores_catalogo','unificado-v1','nome',(select u.nome from bigmais_exp.usuarios u where u.usuario_id=v_acesso.usuario_id),'perfil',v_acesso.perfil,'acoes',v_acesso.acoes,'escopo_global',NOT EXISTS(SELECT 1 FROM bigmais_exp.lojas l WHERE NOT bigmais_exp.loja_no_escopo_exp(v_acesso.perfil,v_acesso.loja_id,v_acesso.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)),'lojas',
 (SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'rotulo','Loja '||l.numero||' - '||l.nome) ORDER BY l.numero,l.id),'[]'::jsonb) FROM bigmais_exp.lojas l WHERE bigmais_exp.loja_no_escopo_exp(v_acesso.perfil,v_acesso.loja_id,v_acesso.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)));
END $function$;
