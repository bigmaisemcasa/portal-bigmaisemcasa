-- Consulta exclusiva do titular: nenhuma identificação de terceiro é recebida.
CREATE OR REPLACE FUNCTION public.bigmais_exp_meu_perfil_v1()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
 uid uuid:=auth.uid(); sid uuid;
 a bigmais_exp.acessos_auth_exp%ROWTYPE;
 v bigmais_exp.acessos_entregador_exp%ROWTYPE;
 e bigmais_exp.entregadores%ROWTYPE;
 u bigmais_exp.usuarios%ROWTYPE;
 interno boolean; login_nome text; lojas jsonb; modelo text;
BEGIN
 sid:=nullif(auth.jwt()->>'session_id','')::uuid;
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM auth.sessions s JOIN auth.users x ON x.id=s.user_id WHERE s.id=sid AND s.user_id=uid AND (s.not_after IS NULL OR s.not_after>now()) AND x.email_confirmed_at IS NOT NULL AND (x.banned_until IS NULL OR x.banned_until<=now()))
 OR EXISTS(SELECT 1 FROM bigmais_exp.ativacoes_funcionario50 x WHERE x.auth_id=uid AND x.usado_em IS NULL) THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Sessão indisponível';
 END IF;
 SELECT * INTO a FROM bigmais_exp.acessos_auth_exp WHERE auth_id=uid;
 SELECT * INTO v FROM bigmais_exp.acessos_entregador_exp WHERE auth_id=uid;
 SELECT * INTO e FROM bigmais_exp.entregadores WHERE id=v.entregador_id;
 interno:=coalesce(a.ativo AND a.tipo_acesso IN ('operacional','admin'),false);
 IF (v.auth_id IS NOT NULL AND e.status IS DISTINCT FROM 'Ativo') OR NOT (interno OR coalesce(v.ativo AND e.status='Ativo' AND (a.auth_id IS NULL OR a.tipo_acesso='individual'),false)) THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso indisponível';
 END IF;
 SELECT * INTO u FROM bigmais_exp.usuarios WHERE usuario_id=a.usuario_id;
 SELECT coalesce((SELECT l.login FROM bigmais_exp.logins_exp l WHERE l.auth_id=uid ORDER BY (l.login=x.raw_app_meta_data->>'bigmais_exp_login') DESC NULLS LAST,(l.login=a.usuario_id) DESC,l.login LIMIT 1),split_part(x.email,'@',1)) INTO login_nome FROM auth.users x WHERE x.id=uid;
 SELECT m.nome INTO modelo FROM bigmais_exp.perfil_aplicado_dev7 p JOIN bigmais_exp.modelos_perfil_exp m ON m.id=p.modelo_id WHERE p.auth_id=uid;
 SELECT coalesce(jsonb_agg('Loja '||l.numero||' - '||l.nome ORDER BY l.numero,l.id),'[]'::jsonb) INTO lojas FROM bigmais_exp.lojas l
 WHERE CASE WHEN interno THEN bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome) ELSE l.id=ANY(e.lojas_funcionais) END;
 RETURN jsonb_build_object(
 'nome',coalesce(e.nome,u.nome),'nome_exibicao',u.nome,'chapa',e.chapa,
 'cargo',coalesce(e.cargo_profissional,e.funcao,u.cargo),
 'cpf',CASE WHEN length(e.cpf)=11 THEN '***.***.*'||substring(e.cpf from 8 for 2)||'-'||right(e.cpf,2) ELSE NULL END,
 'telefone',e.telefone,'login',login_nome,'situacao',coalesce(e.status,'Ativo'),
 'tipo_acesso',CASE WHEN interno THEN a.tipo_acesso ELSE 'individual' END,
 'perfil',CASE WHEN interno AND a.tipo_acesso='admin' THEN 'Administrador' WHEN interno THEN coalesce(modelo,'Permissões personalizadas') ELSE NULL END,
 'lojas',lojas,
 'separador',EXISTS(SELECT 1 FROM bigmais_exp.producao_identidades_separacao_v1 p WHERE p.auth_id=uid AND p.ativo),
 'motorista',coalesce(e.atua_motorista,false),'ajudante',coalesce(e.atua_ajudante,false));
END
$function$;
REVOKE ALL ON FUNCTION public.bigmais_exp_meu_perfil_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_meu_perfil_v1() TO authenticated;
