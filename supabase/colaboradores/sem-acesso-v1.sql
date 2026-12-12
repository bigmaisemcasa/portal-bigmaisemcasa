-- Quatro modalidades de acesso. Sem acesso mantém identidade histórica bloqueada.
CREATE OR REPLACE FUNCTION public.bigmais_exp_salvar_tipo_acesso_dev20(p_auth_id uuid, p_revisao text, p_nome text, p_perfil text, p_loja_id text, p_acoes text[], p_ativo boolean, p_modelo_id uuid, p_revisao_modelo uuid, p_tipo_acesso text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE res jsonb; atual text; a bigmais_exp.acessos_auth_exp%ROWTYPE; v bigmais_exp.acessos_entregador_exp%ROWTYPE; e bigmais_exp.entregadores%ROWTYPE; tipo_base text; bloqueado boolean; ator text; sess uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso negado';END IF;
 PERFORM pg_advisory_xact_lock(902038,1);
 SELECT * INTO a FROM bigmais_exp.acessos_auth_exp WHERE auth_id=p_auth_id FOR UPDATE;
 IF p_tipo_acesso IS NULL OR p_tipo_acesso NOT IN ('nenhum','individual','operacional','admin') OR p_acoes IS NULL OR p_ativo IS NULL THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Tipo inválido';END IF;
 SELECT * INTO v FROM bigmais_exp.acessos_entregador_exp WHERE auth_id=p_auth_id FOR UPDATE;
 bloqueado:=v.auth_id IS NOT NULL AND NOT v.ativo AND a.tipo_acesso='individual';
 tipo_base:=CASE WHEN p_tipo_acesso='nenhum' THEN 'individual' ELSE p_tipo_acesso END;
 IF p_tipo_acesso='nenhum' OR bloqueado THEN
  IF NOT bigmais_exp.raiz54(auth.uid()) OR p_auth_id=auth.uid() OR v.auth_id IS NULL OR a.auth_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação restrita à administração global e ao cadastro funcional vinculado';END IF;
  sess:=nullif(auth.jwt()->>'session_id','')::uuid;
  IF NOT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=sess AND s.user_id=auth.uid() AND (s.not_after IS NULL OR s.not_after>clock_timestamp())) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Sessão inválida';END IF;
  ator:=bigmais_exp.ator54('editar_usuarios');PERFORM bigmais_exp.ator54('inativar_usuarios');
  SELECT * INTO STRICT e FROM bigmais_exp.entregadores WHERE id=v.entregador_id FOR UPDATE;
  IF p_tipo_acesso<>'nenhum' AND e.status IS DISTINCT FROM 'Ativo' THEN RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Reative o cadastro funcional primeiro';END IF;
 END IF;
 IF p_tipo_acesso IS DISTINCT FROM a.tipo_acesso AND NOT bigmais_exp.raiz54(auth.uid()) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Alteração de tipo restrita à administração global';END IF;
 IF tipo_base='individual' AND (p_perfil='admin' OR cardinality(p_acoes)<>0 OR p_ativo OR p_modelo_id IS NOT NULL OR p_revisao_modelo IS NOT NULL) OR p_tipo_acesso='operacional' AND (p_perfil='admin' OR cardinality(p_acoes)=0) OR p_tipo_acesso='admin' AND (p_perfil<>'admin' OR p_modelo_id IS NOT NULL) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Tipo incompatível com as permissões';END IF;
 res:=public.bigmais_exp_admin_salvar_acesso_dev7(p_auth_id,p_revisao,p_nome,p_perfil,p_loja_id,p_acoes,p_ativo,p_modelo_id,p_revisao_modelo);
 SELECT tipo_acesso INTO atual FROM bigmais_exp.acessos_auth_exp WHERE auth_id=p_auth_id;
 IF atual IS DISTINCT FROM tipo_base THEN RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Classificação divergente';END IF;
 IF p_tipo_acesso='nenhum' THEN
  PERFORM pg_advisory_xact_lock(6192026,2);
  UPDATE bigmais_exp.producao_habilitacoes_separador_v1 SET habilitado=false,alterado_por=auth.uid(),alterado_em=clock_timestamp(),historico=historico||jsonb_build_array(jsonb_build_object('por',auth.uid(),'em',clock_timestamp(),'habilitado',false)) WHERE auth_id=p_auth_id AND habilitado;
  UPDATE bigmais_exp.acessos_entregador_exp SET ativo=false WHERE auth_id=p_auth_id AND ativo;
  DELETE FROM auth.sessions WHERE user_id=p_auth_id;
  INSERT INTO bigmais_exp.auditoria(id,data_hora,usuario_id,acao,referencia,resultado) VALUES('exp-rpc-'||gen_random_uuid()::text,clock_timestamp(),ator,'removerTodosAcessosV1',a.usuario_id,'sucesso');
  atual:='nenhum';
 ELSIF bloqueado THEN
  UPDATE bigmais_exp.acessos_entregador_exp SET ativo=true WHERE auth_id=p_auth_id;
  INSERT INTO bigmais_exp.auditoria(id,data_hora,usuario_id,acao,referencia,resultado) VALUES('exp-rpc-'||gen_random_uuid()::text,clock_timestamp(),ator,'restabelecerAcessoV1',a.usuario_id,p_tipo_acesso);
 END IF;
 RETURN res||jsonb_build_object('tipo_acesso',atual);
END $function$;

CREATE OR REPLACE FUNCTION public.bigmais_exp_admin_listar_acessos()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 PERFORM bigmais_exp.ator54('consultar_usuarios');
 RETURN jsonb_build_object(
 'contas',(SELECT coalesce(jsonb_agg(jsonb_build_object('auth_id',a.auth_id,'usuario_id',a.usuario_id,'email',CASE WHEN bigmais_exp.raiz54(auth.uid()) THEN u.email ELSE '' END,'login',coalesce((SELECT l.login FROM bigmais_exp.logins_exp l WHERE l.auth_id=a.auth_id ORDER BY (l.login=u.raw_app_meta_data->>'bigmais_exp_login') DESC NULLS LAST,(l.login=a.usuario_id) DESC,l.login LIMIT 1),split_part(u.email,'@',1)),'nome',v.nome,'perfil',a.perfil,'tipo_acesso',a.tipo_acesso,'sem_acesso',(a.tipo_acesso='individual' AND EXISTS(SELECT 1 FROM bigmais_exp.acessos_entregador_exp z WHERE z.auth_id=a.auth_id AND NOT z.ativo)),'loja_id',a.loja_id,'lojas_adicionais',a.lojas_adicionais,'ativo',a.ativo,'acoes',a.acoes,'revisao',md5(to_jsonb(a)::text),'propria',a.auth_id=auth.uid()) ORDER BY u.email),'[]'::jsonb) FROM bigmais_exp.acessos_auth_exp a JOIN auth.users u ON u.id=a.auth_id JOIN bigmais_exp.usuarios v ON v.usuario_id=a.usuario_id),
 'pendentes',(SELECT coalesce(jsonb_agg(jsonb_build_object('auth_id',u.id,'email',u.email) ORDER BY u.email),'[]'::jsonb) FROM auth.users u WHERE bigmais_exp.raiz54(auth.uid()) AND lower(u.email) LIKE '%@example.com' AND u.email_confirmed_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM bigmais_exp.acessos_auth_exp a WHERE a.auth_id=u.id) AND NOT EXISTS(SELECT 1 FROM bigmais_exp.acessos_entregador_exp e WHERE e.auth_id=u.id)),
 'lojas',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'rotulo','Loja '||l.numero||' - '||l.nome) ORDER BY l.numero,l.id),'[]'::jsonb) FROM bigmais_exp.lojas l),
 'perfis',(SELECT jsonb_agg(jsonb_build_object('id',x,'acoes',bigmais_exp.acoes_perfil_base_exp(x))) FROM unnest(ARRAY['admin','atendimento','financeiro']) x));
END $function$;

CREATE OR REPLACE FUNCTION public.bigmais_exp_funcionarios50()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 PERFORM bigmais_exp.ator54('consultar_usuarios');
 RETURN (SELECT coalesce(jsonb_agg(q.val||jsonb_build_object('tipo_acesso',coalesce((SELECT a.tipo_acesso FROM bigmais_exp.acessos_auth_exp a WHERE a.auth_id=(q.val->>'auth_id')::uuid),'individual'),'sem_acesso',((q.val->>'auth_id') IS NULL OR EXISTS(SELECT 1 FROM bigmais_exp.acessos_entregador_exp z JOIN bigmais_exp.acessos_auth_exp a ON a.auth_id=z.auth_id WHERE z.auth_id=(q.val->>'auth_id')::uuid AND NOT z.ativo AND a.tipo_acesso='individual')),'nome_exibicao',(SELECT u.nome FROM bigmais_exp.acessos_auth_exp a JOIN bigmais_exp.usuarios u ON u.usuario_id=a.usuario_id WHERE a.auth_id=(q.val->>'auth_id')::uuid),'separador_habilitado',coalesce((SELECT h.habilitado FROM bigmais_exp.producao_habilitacoes_separador_v1 h WHERE h.auth_id=(q.val->>'auth_id')::uuid),false),'separador_ativo',coalesce((SELECT h.ativo FROM bigmais_exp.producao_identidades_separacao_v1 h WHERE h.auth_id=(q.val->>'auth_id')::uuid),false),'cpf',e.cpf,'telefone',e.telefone,'lojas',e.lojas_funcionais,'ativacao_pendente',EXISTS(SELECT 1 FROM bigmais_exp.ativacoes_funcionario50 a WHERE a.auth_id=(q.val->>'auth_id')::uuid AND a.usado_em IS NULL)) ORDER BY q.ord),'[]'::jsonb)
 FROM jsonb_array_elements(public.bigmais_exp_funcionarios48()) WITH ORDINALITY q(val,ord) LEFT JOIN bigmais_exp.entregadores e ON e.id=q.val->>'entregador_id');
END $function$;
