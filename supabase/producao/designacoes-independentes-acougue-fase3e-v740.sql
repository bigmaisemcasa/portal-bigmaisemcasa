-- Fase 3E: sugestões vinculadas ao envio imutável.
-- Somente candidata. Não expõe RPC novo, nem altera a interface oficial.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE FUNCTION bigmais_exp.producao_acougue_sugestoes_operar_v740(
 p_ator uuid,p_sessao uuid,p_operacao text,p_dados jsonb,p_canal text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE gestor boolean; a bigmais_exp.acessos_auth_exp%ROWTYPE;
 d bigmais_exp.producao_designacoes%ROWTYPE; i bigmais_exp.producao_designacao_itens%ROWTYPE;
 s bigmais_exp.producao_designacao_snapshot_v1%ROWTYPE; sug bigmais_exp.producao_acougue_sugestoes%ROWTYPE;
 did bigint; iid bigint; sid bigint; codigo text; obs text; motivo text; qtd numeric;
 produtos jsonb; prod jsonb; r jsonb; momento timestamptz;
BEGIN
 IF coalesce(p_canal,'') NOT IN ('ACOUGUE','GESTAO') OR coalesce(p_operacao,'') NOT IN ('buscar','enviar','baixar','decidir_sugestao') OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR octet_length(p_dados::text)>60000 THEN RAISE EXCEPTION 'Requisição inválida';END IF;
 gestor:=p_canal='GESTAO';
 IF (gestor AND p_operacao='baixar') OR (NOT gestor AND p_operacao IN ('enviar','decidir_sugestao')) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação não autorizada';END IF;
 IF NOT bigmais_exp.producao_piloto_real_ativo() OR NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_config_v1 c WHERE c.id AND c.ativo) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Açougue oficial não habilitado';END IF;
 IF gestor THEN
  a:=bigmais_exp.producao_autorizar_escrita_v2(p_ator,p_sessao,'designar');
  IF p_ator IS NULL OR a.auth_id IS DISTINCT FROM p_ator THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação não autorizada';END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_identidades_separacao_v1 x JOIN auth.sessions se ON se.user_id=x.auth_id WHERE x.auth_id=p_ator AND x.ativo AND x.habilitado AND se.id=p_sessao AND (se.not_after IS NULL OR se.not_after>clock_timestamp())) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso não autorizado';END IF;
 END IF;
 IF coalesce(p_dados->>'designacao_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Item inválido';END IF;
 did:=(p_dados->>'designacao_id')::bigint;iid:=(p_dados->>'item_id')::bigint;
 PERFORM pg_advisory_xact_lock(6192026,2);
 SELECT * INTO d FROM bigmais_exp.producao_designacoes WHERE id=did FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Designação indisponível';END IF;
 IF gestor THEN
  PERFORM bigmais_exp.producao_exigir_lojas_v2(a,ARRAY[d.loja_id]);
 ELSE
  IF d.separador_auth_id IS DISTINCT FROM p_ator THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Designação de outro separador';END IF;
 END IF;
 IF d.canal_inicio IS DISTINCT FROM 'ACOUGUE' OR d.iniciado_coletor_em IS NULL OR d.situacao<>'RASCUNHO' OR d.finalizado_em IS NOT NULL OR NOT bigmais_exp.producao_acougue_envio_elegivel_v740(did,d.separador_auth_id) THEN RAISE EXCEPTION 'Designação indisponível para sugestões';END IF;
 SELECT * INTO i FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=did AND item_id=iid FOR UPDATE;
 IF NOT FOUND OR NOT i.ativo OR i.origem_superada OR bigmais_exp.producao_pedido_retirado_v740(did,iid) THEN RAISE EXCEPTION 'Item indisponível ou pedido retirado';END IF;
 SELECT * INTO STRICT s FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=did AND item_id=iid;
 IF NOT gestor AND (s.origem->>'data_prevista')::date IS DISTINCT FROM (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN RAISE EXCEPTION 'Preparo fora do dia vigente';END IF;
 -- Catálogo atual é permitido para ALTERNATIVAS, mas o SKU original vem do envio.
 IF p_operacao='buscar' THEN
  codigo:=btrim(coalesce(p_dados->>'codigo',''));
  IF length(codigo) NOT BETWEEN 2 AND 100 OR (p_dados-ARRAY['designacao_id','item_id','codigo'])<>'{}' THEN RAISE EXCEPTION 'Pesquisa inválida';END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.prioridade,c.descricao,c.sku),'[]') INTO produtos FROM (
   SELECT DISTINCT pr.sku,pr.ean,pr.descricao,CASE pr.unidade WHEN 'PESO' THEN 'KG' ELSE 'UN' END unidade,
    CASE WHEN pr.sku=codigo OR pr.ean=codigo THEN 0
    WHEN pr.unidade='PESO' AND pr.ean ~ '^[0-9]{2,32}$' AND codigo ~ '^[0-9]+$' AND (left(pr.ean,-1)=codigo OR (ltrim(left(pr.ean,-1),'0')<>'' AND ltrim(left(pr.ean,-1),'0')=ltrim(codigo,'0'))) THEN 1 ELSE 2 END prioridade
   FROM bigmais_exp.produtos pr WHERE pr.unidade IN ('PESO','UNIDADE') AND pr.sku~'^[0-9]{1,32}$' AND coalesce(pr.ean,'')<>'' AND NOT (pr.sku BETWEEN '990001' AND '990035' AND length(pr.sku)=6) AND pr.sku<>s.origem->>'sku'
    AND (pr.sku=codigo OR pr.ean=codigo OR (pr.unidade='PESO' AND pr.ean ~ '^[0-9]{2,32}$' AND codigo ~ '^[0-9]+$' AND (left(pr.ean,-1)=codigo OR (ltrim(left(pr.ean,-1),'0')<>'' AND ltrim(left(pr.ean,-1),'0')=ltrim(codigo,'0')))) OR position(lower(codigo) in lower(pr.descricao))>0)
   ORDER BY prioridade,pr.descricao,pr.sku LIMIT 30) c;
  RETURN jsonb_build_object('modo','CATALOGO_ACOUGUE','homologacao',true,'produtos',produtos);
 END IF;
 IF p_operacao='decidir_sugestao' THEN
  IF (p_dados-ARRAY['designacao_id','item_id','sugestao_id','decisao','quantidade_autorizada','observacao_autorizada'])<>'{}' OR coalesce(p_dados->>'sugestao_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'decisao','') NOT IN ('APROVADA','RECUSADA') THEN RAISE EXCEPTION 'Decisão inválida';END IF;
  sid:=(p_dados->>'sugestao_id')::bigint;
  SELECT * INTO sug FROM bigmais_exp.producao_acougue_sugestoes WHERE id=sid AND designacao_id=did AND item_id=iid FOR UPDATE;
  IF NOT FOUND OR i.concluido_em IS NULL OR i.quantidade_separada>=s.quantidade THEN RAISE EXCEPTION 'Sugestão indisponível';END IF;
  IF p_dados->>'decisao'='APROVADA' THEN
   IF coalesce(p_dados->>'quantidade_autorizada','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?$' OR jsonb_typeof(p_dados->'observacao_autorizada') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Informe quantidade e instruções de preparo autorizadas';END IF;
   qtd:=(p_dados->>'quantidade_autorizada')::numeric;obs:=btrim(p_dados->>'observacao_autorizada');
   IF qtd<=0 OR (sug.unidade='UN' AND qtd<>trunc(qtd)) OR length(obs)>300 THEN RAISE EXCEPTION 'Quantidade ou instruções inválidas';END IF;
  ELSE qtd:=NULL;obs:=NULL;END IF;
  IF sug.decisao_cliente=p_dados->>'decisao' AND sug.quantidade_autorizada IS NOT DISTINCT FROM qtd AND sug.observacao_autorizada IS NOT DISTINCT FROM obs THEN
   RETURN jsonb_build_object('modo','DECISAO_CLIENTE','homologacao',true,'sugestao_id',sid::text,'reenvio',true);
  END IF;
  IF sug.situacao<>'PENDENTE' OR NOT (sug.decisao_cliente='AGUARDANDO' OR (sug.decisao_cliente='APROVADA' AND sug.quantidade_autorizada IS NULL AND p_dados->>'decisao'='APROVADA')) THEN RAISE EXCEPTION 'Sugestão já decidida ou indisponível';END IF;
  momento:=clock_timestamp();
  UPDATE bigmais_exp.producao_acougue_sugestoes SET decisao_cliente=p_dados->>'decisao',decisao_em=momento,decisao_por=p_ator,quantidade_autorizada=qtd,observacao_autorizada=obs,
   situacao=CASE WHEN p_dados->>'decisao'='RECUSADA' THEN 'INDISPONIVEL' ELSE 'PENDENTE' END,
   concluido_em=CASE WHEN p_dados->>'decisao'='RECUSADA' THEN momento ELSE NULL END,
   concluido_por=CASE WHEN p_dados->>'decisao'='RECUSADA' THEN p_ator ELSE NULL END WHERE id=sid;
  RETURN jsonb_build_object('modo','DECISAO_CLIENTE','homologacao',true,'sugestao_id',sid::text);
 END IF;
 IF (p_dados-ARRAY['designacao_id','item_id','quantidade','motivo','sugestao','quantidade_sugestao','observacao_sugestao'])<>'{}' OR (gestor AND (p_dados ? 'quantidade' OR p_dados ? 'motivo')) THEN RAISE EXCEPTION 'Campos inesperados';END IF;
 codigo:=btrim(coalesce(p_dados->>'sugestao',''));motivo:=btrim(coalesce(p_dados->>'motivo',''));obs:=btrim(coalesce(p_dados->>'observacao_sugestao',''));
 IF length(motivo)>300 OR length(obs)>300 THEN RAISE EXCEPTION 'Observação inválida';END IF;
 IF codigo='' THEN
  IF gestor THEN RAISE EXCEPTION 'Informe um produto';END IF;
  RETURN bigmais_exp.producao_acougue_operar_v740(p_ator,p_sessao,'baixar',p_dados-ARRAY['sugestao','quantidade_sugestao','observacao_sugestao']);
 END IF;
 IF gestor THEN
  IF i.concluido_em IS NULL OR coalesce(i.quantidade_separada,0)>=s.quantidade THEN RAISE EXCEPTION 'Registre a falta do original antes de sugerir';END IF;
 ELSE
  IF coalesce(p_dados->>'quantidade','') !~ '^0([.]0{1,3})?$' OR motivo='' THEN RAISE EXCEPTION 'Alternativa somente para falta';END IF;
 END IF;
 -- Reenvio idêntico: não criar outra sugestão nem recalcular a quantidade.
 SELECT * INTO sug FROM bigmais_exp.producao_acougue_sugestoes WHERE designacao_id=did AND item_id=iid AND situacao IN ('PENDENTE','PREPARADO') ORDER BY id DESC LIMIT 1 FOR UPDATE;
 IF FOUND THEN
  IF sug.sku=codigo AND sug.observacao=obs AND sug.origem=p_canal AND sug.criado_por=p_ator
   AND (CASE WHEN coalesce(p_dados->>'quantidade_sugestao','')='' THEN (NOT gestor AND sug.quantidade IS NULL) OR (gestor AND sug.quantidade=s.quantidade-coalesce(i.quantidade_separada,0)) WHEN p_dados->>'quantidade_sugestao'~'^[0-9]{1,11}([.][0-9]{1,3})?$' THEN sug.quantidade=(p_dados->>'quantidade_sugestao')::numeric ELSE false END)
   AND (gestor OR (i.quantidade_separada=0 AND i.motivo_divergencia=motivo)) THEN
    RETURN jsonb_build_object('modo',CASE WHEN gestor THEN 'SUGESTAO_ENVIADA' ELSE 'EXECUCAO' END,'homologacao',true,'designacao_id',did::text,'item_id',iid::text,'sugestao_id',sug.id::text,'reenvio',true);
  END IF;
  RAISE EXCEPTION 'Já existe alternativa pendente ou preparada';
 END IF;
 SELECT jsonb_agg(to_jsonb(c)) INTO produtos FROM (
  SELECT DISTINCT pr.sku,pr.ean,pr.descricao,CASE pr.unidade WHEN 'PESO' THEN 'KG' ELSE 'UN' END unidade
  FROM bigmais_exp.produtos pr WHERE pr.sku=codigo AND pr.sku~'^[0-9]{1,32}$' AND pr.unidade IN ('PESO','UNIDADE') AND coalesce(pr.ean,'')<>'' AND NOT (pr.sku BETWEEN '990001' AND '990035' AND length(pr.sku)=6) AND pr.sku<>s.origem->>'sku') c;
 IF coalesce(jsonb_array_length(produtos),0)<>1 THEN RAISE EXCEPTION 'Sugestão inválida ou ambígua';END IF;
 prod:=produtos->0;
 IF coalesce(p_dados->>'quantidade_sugestao','') ~ '^[0-9]{1,11}([.][0-9]{1,3})?$' THEN qtd:=(p_dados->>'quantidade_sugestao')::numeric;
 ELSIF coalesce(p_dados->>'quantidade_sugestao','')<>'' THEN RAISE EXCEPTION 'Quantidade inválida';
 ELSIF NOT gestor THEN qtd:=NULL;
 ELSIF prod->>'unidade'=s.unidade THEN qtd:=s.quantidade-coalesce(i.quantidade_separada,0);
 ELSE RAISE EXCEPTION 'Informe quantidade da alternativa';END IF;
 IF qtd<=0 OR (prod->>'unidade'='UN' AND qtd<>trunc(qtd)) THEN RAISE EXCEPTION 'Quantidade inválida';END IF;
 IF NOT gestor THEN
  IF i.concluido_em IS NOT NULL THEN RAISE EXCEPTION 'Item já registrado';END IF;
  r:=bigmais_exp.producao_acougue_operar_v740(p_ator,p_sessao,'baixar',jsonb_build_object('designacao_id',did::text,'item_id',iid::text,'quantidade','0','motivo',motivo));
 ELSE r:=jsonb_build_object('modo','SUGESTAO_ENVIADA','homologacao',true);END IF;
 -- Baixa e sugestão são gravadas atomicamente; falha na inclusão reverte a baixa.
 INSERT INTO bigmais_exp.producao_acougue_sugestoes(designacao_id,item_id,sku,ean,descricao,unidade,quantidade,observacao,origem,criado_por)
 VALUES(did,iid,prod->>'sku',prod->>'ean',prod->>'descricao',prod->>'unidade',qtd,obs,p_canal,p_ator) RETURNING id INTO sid;
 RETURN r||jsonb_build_object('sugestao_id',sid::text);
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_acougue_sugestoes_operar_v740(uuid,uuid,text,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
