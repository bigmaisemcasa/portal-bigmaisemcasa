-- Desabilita o módulo sem excluir histórico, contatos ou chave.
REVOKE EXECUTE ON FUNCTION public.bigmais_pendencias_staff_v1(text,bigint,jsonb),public.bigmais_pendencias_central_v1(text,jsonb),public.bigmais_pendencias_conferencia_v1(text,jsonb) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.bigmais_pendencias_cliente_v1(text,text,jsonb) FROM anon,authenticated;
REVOKE EXECUTE ON FUNCTION public.bigmais_consultar_pendencias_v1(text,text) FROM service_role;
UPDATE bigmais_exp.acessos_auth_exp SET acoes=array_remove(acoes,'gerenciar_pendencias_producao') WHERE 'gerenciar_pendencias_producao'=ANY(acoes);
DELETE FROM bigmais_exp.catalogo_permissoes_exp WHERE codigo='gerenciar_pendencias_producao';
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
$function$
;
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
 RETURN jsonb_build_object('dashboard_catalogo','v1','producao_catalogo','completo-v2','colaboradores_catalogo','unificado-v1','nome',(select u.nome from bigmais_exp.usuarios u where u.usuario_id=v_acesso.usuario_id),'perfil',v_acesso.perfil,'acoes',CASE WHEN v_acesso.perfil='admin' AND v_acesso.tipo_acesso='admin' THEN ARRAY(SELECT DISTINCT x FROM unnest(coalesce(v_acesso.acoes,ARRAY[]::text[]) || ARRAY(SELECT codigo FROM bigmais_exp.catalogo_permissoes_exp WHERE modulo='Dashboard' AND estado='existente')) x ORDER BY x) ELSE v_acesso.acoes END,'escopo_global',NOT EXISTS(SELECT 1 FROM bigmais_exp.lojas l WHERE NOT bigmais_exp.loja_no_escopo_exp(v_acesso.perfil,v_acesso.loja_id,v_acesso.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)),'lojas',
 (SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'rotulo','Loja '||l.numero||' - '||l.nome) ORDER BY l.numero,l.id),'[]'::jsonb) FROM bigmais_exp.lojas l WHERE bigmais_exp.loja_no_escopo_exp(v_acesso.perfil,v_acesso.loja_id,v_acesso.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)));
END $function$
;
