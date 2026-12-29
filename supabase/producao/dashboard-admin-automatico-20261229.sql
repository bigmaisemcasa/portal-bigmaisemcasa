-- Conta administrativa protegida: ações Dashboard automáticas; não altera escopo nem perfis operacionais.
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
END $function$;
UPDATE bigmais_exp.acessos_auth_exp a
SET acoes=ARRAY(SELECT DISTINCT x FROM unnest(coalesce(a.acoes,ARRAY[]::text[]) || ARRAY(SELECT codigo FROM bigmais_exp.catalogo_permissoes_exp WHERE modulo='Dashboard' AND estado='existente')) x ORDER BY x)
WHERE a.ativo AND a.perfil='admin' AND a.tipo_acesso='admin'
AND NOT coalesce(a.acoes,ARRAY[]::text[]) @> ARRAY(SELECT codigo FROM bigmais_exp.catalogo_permissoes_exp WHERE modulo='Dashboard' AND estado='existente');
