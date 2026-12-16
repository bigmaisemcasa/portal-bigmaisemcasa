-- Fase 3D: operações online do tablet sobre o envio selado.
-- Núcleo privado; não substituir RPCs públicos até validar a integração completa.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION bigmais_exp.producao_acougue_envio_elegivel_v740(p_designacao bigint,p_ator uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
 SELECT EXISTS(
  SELECT 1 FROM bigmais_exp.producao_designacoes d
  JOIN bigmais_exp.producao_identidades_separacao_v1 a ON a.auth_id=d.separador_auth_id
  JOIN bigmais_exp.lojas l ON l.id=d.loja_id
  WHERE d.id=p_designacao AND d.separador_auth_id=p_ator AND a.ativo AND a.habilitado
   AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)
   AND (d.canal_inicio='ACOUGUE' OR (d.canal_inicio IS NULL AND d.iniciado_coletor_em IS NULL
    AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z WHERE z.designacao_id=d.id AND z.iniciado_em IS NOT NULL)))
   AND EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=d.id)
   AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di
    LEFT JOIN bigmais_exp.producao_designacao_snapshot_v1 s USING(designacao_id,item_id)
    WHERE di.designacao_id=d.id AND (s.item_id IS NULL OR s.loja_id IS DISTINCT FROM d.loja_id OR NOT coalesce(
      s.origem->>'departamento'='ACOUGUE' OR
      (s.origem->>'departamento'='PERECIVEIS' AND translate(upper(btrim(s.origem->'grupo_origem'->>'nome')),'ÍÃ','IA')='PERECIVEIS DE BALCAO'),false)))
 )
$$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_acougue_envio_elegivel_v740(bigint,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION bigmais_exp.producao_acougue_operar_v740(p_ator uuid,p_sessao uuid,p_operacao text,p_dados jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE did bigint; iid bigint; sid bigint; d bigmais_exp.producao_designacoes%ROWTYPE;
 i bigmais_exp.producao_designacao_itens%ROWTYPE; s bigmais_exp.producao_designacao_snapshot_v1%ROWTYPE;
 sug bigmais_exp.producao_acougue_sugestoes%ROWTYPE; q numeric; motivo text; momento timestamptz; linhas jsonb;
 dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
 IF p_operacao IS NULL OR p_operacao NOT IN ('listar','abrir','baixar','resolver','finalizar') OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR octet_length(p_dados::text)>60000 THEN RAISE EXCEPTION 'Requisição inválida';END IF;
 IF NOT bigmais_exp.producao_piloto_real_ativo() OR NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_config_v1 c WHERE c.id AND c.ativo) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Açougue oficial não habilitado';END IF;
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_identidades_separacao_v1 a JOIN auth.sessions se ON se.user_id=a.auth_id WHERE a.auth_id=p_ator AND a.ativo AND a.habilitado AND se.id=p_sessao AND (se.not_after IS NULL OR se.not_after>clock_timestamp())) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso não autorizado';END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 IF p_operacao='listar' THEN
  IF p_dados<>'{}'::jsonb THEN RAISE EXCEPTION 'Campos inesperados';END IF;
  SELECT coalesce(jsonb_agg(j.estado||jsonb_build_object('painel_preparo',true) ORDER BY dd.criado_em,dd.id,ss.item_id),'[]'::jsonb) INTO linhas
  FROM bigmais_exp.producao_designacoes dd JOIN bigmais_exp.producao_designacao_snapshot_v1 ss ON ss.designacao_id=dd.id
  CROSS JOIN LATERAL (SELECT bigmais_exp.producao_acougue_estado_efetivo_v740(dd.id,ss.item_id) estado) j
  WHERE dd.separador_auth_id=p_ator AND dd.situacao='RASCUNHO' AND (ss.origem->>'data_prevista')::date=dia
   AND bigmais_exp.producao_acougue_envio_elegivel_v740(dd.id,p_ator);
  RETURN jsonb_build_object('modo','ACOUGUE_INDEPENDENTE','itens',linhas);
 END IF;
 IF coalesce(p_dados->>'designacao_id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Designação inválida';END IF;
 did:=(p_dados->>'designacao_id')::bigint;
 SELECT * INTO d FROM bigmais_exp.producao_designacoes WHERE id=did FOR UPDATE;
 IF NOT FOUND OR NOT bigmais_exp.producao_acougue_envio_elegivel_v740(did,p_ator) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Designação indisponível para este separador';END IF;
 IF d.situacao<>'RASCUNHO' THEN RAISE EXCEPTION 'Designação encerrada';END IF;
 IF p_operacao IN ('abrir','finalizar') AND (p_dados-ARRAY['designacao_id'])<>'{}' THEN RAISE EXCEPTION 'Campos inesperados';END IF;
 IF p_operacao='finalizar' AND d.finalizado_em IS NOT NULL AND d.canal_inicio='ACOUGUE' THEN RETURN jsonb_build_object('modo','FINALIZACAO','homologacao',true,'designacao_id',did::text,'finalizado_em',d.finalizado_em);END IF;
 IF d.finalizado_em IS NOT NULL THEN RAISE EXCEPTION 'Designação encerrada';END IF;
 IF p_operacao='abrir' THEN
  IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 ss JOIN bigmais_exp.producao_designacao_itens di USING(designacao_id,item_id) WHERE ss.designacao_id=did AND di.ativo AND NOT di.origem_superada AND (ss.origem->>'data_prevista')::date=dia AND NOT bigmais_exp.producao_pedido_retirado_v740(did,ss.item_id)) THEN RAISE EXCEPTION 'Nenhum item vigente para abrir';END IF;
  UPDATE bigmais_exp.producao_designacoes SET canal_inicio='ACOUGUE',iniciado_coletor_em=coalesce(iniciado_coletor_em,clock_timestamp()) WHERE id=did;
  RETURN jsonb_build_object('modo','ABERTURA','homologacao',true,'designacao_id',did::text);
 END IF;
 IF d.canal_inicio IS DISTINCT FROM 'ACOUGUE' OR d.iniciado_coletor_em IS NULL THEN RAISE EXCEPTION 'Abra a designação antes de operar';END IF;
 IF p_operacao='finalizar' THEN
  IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.designacao_id=did AND di.ativo AND NOT di.origem_superada AND NOT bigmais_exp.producao_pedido_retirado_v740(did,di.item_id)) THEN RAISE EXCEPTION 'Sem pedidos restantes; consulte a gestão';END IF;
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.designacao_id=did AND NOT bigmais_exp.producao_pedido_retirado_v740(did,di.item_id) AND (NOT di.ativo OR di.origem_superada OR di.concluido_em IS NULL OR di.quantidade_separada IS NULL))
   OR EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes z WHERE z.designacao_id=did AND z.situacao='PENDENTE' AND NOT bigmais_exp.producao_pedido_retirado_v740(did,z.item_id)) THEN RAISE EXCEPTION 'Existem itens ou sugestões pendentes';END IF;
  -- Fixar evidência do envio e resultado ANTES do trigger legado de encerramento.
  -- Não copiar os valores comerciais atuais para o histórico.
  UPDATE bigmais_exp.producao_designacao_itens di SET registro_encerramento=
   (bigmais_exp.producao_acougue_estado_efetivo_v740(did,di.item_id)-ARRAY['alertas_origem','bloqueio_origem','sugestoes']) ||
   jsonb_build_object('reconstituido',false,'capturado_em',clock_timestamp(),'separador',ss.origem->>'separador',
    'separador_id',d.separador_auth_id::text,'status_origem',ss.origem->>'status_origem_no_envio',
    'historico_retiradas',di.historico_retiradas,'conciliacoes_fisicas',jsonb_array_length(di.historico_conciliacoes))
  FROM bigmais_exp.producao_designacao_snapshot_v1 ss WHERE di.designacao_id=did AND ss.designacao_id=did AND ss.item_id=di.item_id AND di.registro_encerramento IS NULL;
  UPDATE bigmais_exp.producao_designacoes SET finalizado_em=clock_timestamp(),finalizado_por=p_ator WHERE id=did RETURNING finalizado_em INTO momento;
  RETURN jsonb_build_object('modo','FINALIZACAO','homologacao',true,'designacao_id',did::text,'finalizado_em',momento);
 END IF;
 IF coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Item inválido';END IF;
 iid:=(p_dados->>'item_id')::bigint;
 SELECT * INTO i FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=did AND item_id=iid FOR UPDATE;
 IF NOT FOUND OR NOT i.ativo OR i.origem_superada OR bigmais_exp.producao_pedido_retirado_v740(did,iid) THEN RAISE EXCEPTION 'Item indisponível ou pedido retirado';END IF;
 SELECT * INTO STRICT s FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=did AND item_id=iid;
 IF (s.origem->>'data_prevista')::date IS DISTINCT FROM dia THEN RAISE EXCEPTION 'Preparo fora do dia vigente';END IF;
 IF p_operacao='baixar' THEN
  IF (p_dados-ARRAY['designacao_id','item_id','quantidade','motivo'])<>'{}' OR coalesce(p_dados->>'quantidade','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?$' THEN RAISE EXCEPTION 'Quantidade inválida';END IF;
  q:=(p_dados->>'quantidade')::numeric;motivo:=nullif(btrim(coalesce(p_dados->>'motivo','')),'');
  IF q NOT IN (0,s.quantidade) OR length(coalesce(motivo,''))>300 OR (q=0 AND motivo IS NULL) OR (q>0 AND motivo IS NOT NULL) THEN RAISE EXCEPTION 'Baixa inválida';END IF;
  IF i.concluido_em IS NOT NULL THEN
   IF i.quantidade_separada IS DISTINCT FROM q OR i.motivo_divergencia IS DISTINCT FROM motivo THEN RAISE EXCEPTION 'Item já registrado com outro resultado';END IF;
  ELSE
   IF EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes z WHERE z.designacao_id=did AND z.item_id=iid AND z.situacao IN ('PENDENTE','PREPARADO')) THEN RAISE EXCEPTION 'Já existe alternativa';END IF;
   momento:=clock_timestamp();
   UPDATE bigmais_exp.producao_designacao_itens SET iniciado_em=coalesce(iniciado_em,momento),iniciado_por=coalesce(iniciado_por,p_ator),concluido_em=momento,concluido_por=p_ator,quantidade_separada=q,motivo_divergencia=motivo WHERE designacao_id=did AND item_id=iid;
  END IF;
  RETURN jsonb_build_object('modo','EXECUCAO','homologacao',true,'designacao_id',did::text,'item_id',iid::text);
 END IF;
 IF (p_dados-ARRAY['designacao_id','item_id','sugestao_id','situacao','decisao_em'])<>'{}' OR coalesce(p_dados->>'sugestao_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'situacao','') NOT IN ('PREPARADO','INDISPONIVEL') THEN RAISE EXCEPTION 'Sugestão inválida';END IF;
 sid:=(p_dados->>'sugestao_id')::bigint;
 SELECT * INTO sug FROM bigmais_exp.producao_acougue_sugestoes WHERE id=sid AND designacao_id=did AND item_id=iid FOR UPDATE;
 IF NOT FOUND OR sug.decisao_cliente<>'APROVADA' OR sug.quantidade_autorizada IS NULL OR sug.quantidade_autorizada<=0 OR i.concluido_em IS NULL OR i.quantidade_separada>=s.quantidade THEN RAISE EXCEPTION 'Sugestão não autorizada';END IF;
 IF p_dados->>'decisao_em' IS NULL OR (p_dados->>'decisao_em')::timestamptz IS DISTINCT FROM sug.decisao_em THEN RAISE EXCEPTION 'Instruções alteradas; atualize o painel';END IF;
 IF sug.situacao='PENDENTE' THEN
  UPDATE bigmais_exp.producao_acougue_sugestoes SET situacao=p_dados->>'situacao',concluido_em=clock_timestamp(),concluido_por=p_ator WHERE id=sid;
 ELSIF sug.situacao IS DISTINCT FROM p_dados->>'situacao' THEN RAISE EXCEPTION 'Sugestão já registrada com outro resultado';END IF;
 RETURN jsonb_build_object('modo','SUGESTAO_RESOLVIDA','homologacao',true,'sugestao_id',sid::text);
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_acougue_operar_v740(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
