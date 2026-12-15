-- Histórico do açougue: fonte congelada para designações encerradas.
-- Não modifica registros operacionais nem permissões. Mantém validações de sessão e loja.
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
DO $guard$
BEGIN
 IF pg_get_functiondef('bigmais_exp.acougue_historico_v1(uuid,uuid,jsonb)'::regprocedure) IS DISTINCT FROM $oldh$CREATE OR REPLACE FUNCTION bigmais_exp.acougue_historico_v1(p_auth_id uuid, p_session_id uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE dia date; inicio timestamptz; fim timestamptz; lojas text[]; r jsonb;
BEGIN
 IF NOT bigmais_exp.producao_piloto_real_ativo() OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR (p_dados-ARRAY['data'])<>'{}' OR coalesce(p_dados->>'data','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Data inválida';END IF;
 SELECT u.lojas_adicionais INTO lojas FROM bigmais_exp.producao_identidades_separacao_v1 u JOIN auth.sessions s ON s.user_id=u.auth_id WHERE u.auth_id=p_auth_id AND u.ativo AND u.habilitado AND s.id=p_session_id AND (s.not_after IS NULL OR s.not_after>clock_timestamp());
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso não autorizado';END IF;
 dia:=(p_dados->>'data')::date;inicio:=dia::timestamp AT TIME ZONE 'America/Sao_Paulo';fim:=(dia+1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
 WITH eventos AS (
 SELECT 'original:'||d.id||':'||di.item_id chave,'ORIGINAL' origem,p.pedido_id,p.loja_id,pi.descricao,pi.sku,pi.ean,di.unidade,di.quantidade solicitada,di.quantidade_separada quantidade,pi.observacao,di.concluido_em momento,
 CASE WHEN coalesce(di.quantidade_separada,0)>=di.quantidade THEN 'PREPARADO' WHEN coalesce(di.quantidade_separada,0)>0 THEN 'PARCIAL' ELSE 'INDISPONIVEL' END situacao,d.id::text designacao_id,NULL::text decisao_cliente
 FROM bigmais_exp.producao_designacoes d JOIN bigmais_exp.producao_designacao_itens di ON di.designacao_id=d.id JOIN bigmais_exp.pedidos_itens pi ON pi.id=di.item_id JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk
 WHERE d.canal_inicio='ACOUGUE' AND d.separador_auth_id=p_auth_id AND d.loja_id=ANY(lojas) AND d.loja_id=p.loja_id AND bigmais_exp.producao_designacao_piloto_v1(d.id) AND di.concluido_em>=inicio AND di.concluido_em<fim
 UNION ALL
 SELECT 'sugestao:'||s.id,'SUGESTAO',p.pedido_id,p.loja_id,s.descricao,s.sku,s.ean,s.unidade,s.quantidade_autorizada,CASE WHEN s.situacao='PREPARADO' THEN coalesce(s.quantidade_autorizada,s.quantidade) ELSE 0 END,s.observacao_autorizada,s.concluido_em,
 CASE WHEN s.decisao_cliente='RECUSADA' THEN 'RECUSADA' ELSE s.situacao END,d.id::text,s.decisao_cliente
 FROM bigmais_exp.producao_acougue_sugestoes s JOIN bigmais_exp.producao_designacoes d ON d.id=s.designacao_id JOIN bigmais_exp.pedidos_itens pi ON pi.id=s.item_id JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk
 WHERE d.canal_inicio='ACOUGUE' AND d.separador_auth_id=p_auth_id AND d.loja_id=ANY(lojas) AND d.loja_id=p.loja_id AND bigmais_exp.producao_designacao_piloto_v1(d.id) AND s.concluido_em>=inicio AND s.concluido_em<fim
 UNION ALL
 SELECT 'avulsa:'||v.id,'AVULSA',v.pedido_id,v.loja_id,v.descricao,v.sku,v.ean,v.unidade,v.quantidade,CASE WHEN v.situacao='PREPARADO' THEN v.quantidade ELSE 0 END,v.observacao,v.concluido_em,v.situacao,NULL::text,CASE WHEN v.cliente_confirmado_em IS NOT NULL THEN 'APROVADA' ELSE NULL END
 FROM bigmais_exp.producao_acougue_avulsas v WHERE v.separador_auth_id=p_auth_id AND v.loja_id=ANY(lojas) AND v.concluido_em>=inicio AND v.concluido_em<fim
 ) SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY momento DESC,chave),'[]') INTO r FROM eventos e;
 RETURN jsonb_build_object('modo','HISTORICO_ACOUGUE','homologacao',true,'data',dia,'eventos',r);
END $function$
$oldh$ OR pg_get_functiondef('public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'::regprocedure) IS DISTINCT FROM $oldm$CREATE OR REPLACE FUNCTION public.bigmais_exp_acougue_v1(p_auth_id uuid, p_session_id uuid, p_operacao text, p_dados jsonb, p_canal text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
DECLARE r jsonb; ctx jsonb; a bigmais_exp.acessos_auth_exp%ROWTYPE; d bigmais_exp.producao_designacoes%ROWTYPE; i bigmais_exp.producao_designacao_itens%ROWTYPE; item jsonb; prod jsonb; produtos jsonb; sug bigmais_exp.producao_acougue_sugestoes%ROWTYPE; did bigint; iid bigint; sid bigint; codigo text; obs text; qtd numeric; op text; payload jsonb; gestor boolean; carne boolean;
BEGIN
 IF coalesce(p_canal,'') NOT IN ('COLETOR','ACOUGUE','GESTAO') OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR octet_length(p_dados::text)>60000 THEN RAISE EXCEPTION 'Requisição inválida'; END IF;
 IF NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION 'Operação oficial indisponível'; END IF;
 gestor:=p_canal='GESTAO';
 -- Controle privado; mesmo após uma eventual desativação, nunca devolver designação do açougue ao coletor.
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_config_v1 c WHERE c.id AND c.ativo) THEN
  IF p_canal<>'COLETOR' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Açougue oficial ainda não habilitado';END IF;
  IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes d WHERE d.canal_inicio='ACOUGUE') THEN
   RETURN public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,p_operacao,p_dados);
  END IF;
 END IF;
 IF p_operacao='historico' AND p_canal='ACOUGUE' THEN RETURN bigmais_exp.acougue_historico_v1(p_auth_id,p_session_id,p_dados);END IF;
 IF p_operacao IN ('avulsas','enviar_avulsa','resolver_avulsa','consultar_avulsa') THEN RETURN bigmais_exp.acougue_avulsas_v1(p_auth_id,p_session_id,p_operacao,p_dados,p_canal);END IF;
 IF gestor THEN
  ctx:=public.bigmais_exp_producao_contexto_v2(p_auth_id,p_session_id,'designacoes');
  IF ctx->>'piloto_real'<>'true' THEN RAISE EXCEPTION 'Operação indisponível';END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_identidades_separacao_v1 x JOIN auth.sessions s ON s.user_id=x.auth_id WHERE x.auth_id=p_auth_id AND x.ativo AND (p_canal='COLETOR' OR x.habilitado) AND s.id=p_session_id AND (s.not_after IS NULL OR s.not_after>clock_timestamp())) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso não autorizado';END IF;
 END IF;
 IF p_operacao='listar' AND gestor THEN
  IF (p_dados-ARRAY['pedido'])<>'{}' OR coalesce(p_dados->>'pedido','') !~ '^[0-9]{0,24}$' THEN RAISE EXCEPTION 'Pedido inválido';END IF;
  r:=public.bigmais_exp_producao_consulta_v2(p_auth_id,p_session_id,'designacoes');
  SELECT coalesce(jsonb_agg(jsonb_build_object('designacao_id',d.id::text,'item_id',di.item_id::text,'canal_inicio',d.canal_inicio,'pedido_id',p.pedido_id,'data_prevista',p.data_prevista,'loja',l.numero||' - '||l.nome,'rota',p.rota,'separador',u.nome,'descricao',pi.descricao,'sku',pi.sku,'ean',pi.ean,'quantidade_designada',di.quantidade,'unidade_designada',di.unidade,'observacao',pi.observacao,'iniciado_coletor_em',d.iniciado_coletor_em,'finalizado_em',d.finalizado_em,'situacao_separacao',CASE WHEN d.situacao='CANCELADA' THEN 'CANCELADA' WHEN d.finalizado_em IS NOT NULL THEN coalesce(di.registro_encerramento->>'situacao_separacao',CASE WHEN di.concluido_em IS NULL THEN 'NAO_ELEGIVEL' WHEN di.quantidade_separada>=di.quantidade THEN 'SEPARADO' ELSE 'DIVERGENCIA' END) ELSE coalesce((SELECT x->>'situacao_separacao' FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=d.id::text AND x->>'item_id'=di.item_id::text LIMIT 1),'REVISAR') END,'concluido_em',di.concluido_em,'quantidade_separada',di.quantidade_separada,'motivo_divergencia',di.motivo_divergencia,'sugestoes',coalesce((SELECT jsonb_agg(to_jsonb(s)-ARRAY['criado_por','concluido_por','decisao_por'] ORDER BY s.id) FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=d.id AND s.item_id=di.item_id),'[]')) ORDER BY p.pedido_id,pi.descricao,di.item_id),'[]') INTO r
  FROM bigmais_exp.producao_designacoes d JOIN bigmais_exp.producao_designacao_itens di ON di.designacao_id=d.id JOIN bigmais_exp.pedidos_itens pi ON pi.id=di.item_id JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk JOIN bigmais_exp.lojas l ON l.id=p.loja_id LEFT JOIN bigmais_exp.producao_identidades_separacao_v1 u ON u.auth_id=d.separador_auth_id
  WHERE bigmais_exp.producao_painel_preparo_v1(d.id) AND (d.modo_separacao='PEDIDO' OR pi.departamento=d.departamento) AND d.loja_id=p.loja_id AND EXISTS(SELECT 1 FROM jsonb_array_elements(ctx->'lojas') x WHERE x->>'id'=p.loja_id) AND bigmais_exp.producao_designacao_piloto_v1(d.id) AND (d.canal_inicio='ACOUGUE' OR (d.canal_inicio IS NULL AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND d.situacao='RASCUNHO')) AND (coalesce(p_dados->>'pedido','')='' AND (d.finalizado_em IS NULL OR d.finalizado_em >= date_trunc('day',now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo') OR p.pedido_id=p_dados->>'pedido');
  RETURN jsonb_build_object('modo','GESTAO_ACOUGUE','homologacao',true,'itens',r,'pode_enviar',ctx->>'administrador'='true' OR (ctx->'acoes') ?& ARRAY['consultar_separacao_producao','consultar_designacoes_producao','gerenciar_designacoes_producao']);
 END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 IF p_operacao='listar' AND NOT gestor THEN
  r:=public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,'listar',p_dados);
  SELECT coalesce(jsonb_agg(x||jsonb_build_object('canal_inicio',de.canal_inicio,'designacao_enviada_em',de.criado_em,'painel_preparo',bigmais_exp.producao_painel_preparo_v1(de.id),'aguardando_cliente',EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.situacao='PENDENTE' AND (s.decisao_cliente='AGUARDANDO' OR (s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NULL))),'sugestoes',CASE WHEN p_canal='ACOUGUE' THEN coalesce((SELECT jsonb_agg(to_jsonb(s)-ARRAY['criado_por','concluido_por','decisao_por'] ORDER BY s.id) FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NOT NULL),'[]') ELSE '[]'::jsonb END) ORDER BY ord),'[]') INTO produtos
  FROM jsonb_array_elements(r->'itens') WITH ORDINALITY t(x,ord) JOIN bigmais_exp.producao_designacoes de ON de.id=(x->>'designacao_id')::bigint
  WHERE (p_canal='COLETOR' AND de.canal_inicio IS DISTINCT FROM 'ACOUGUE') OR (p_canal='ACOUGUE' AND bigmais_exp.producao_painel_preparo_v1(de.id) AND (de.canal_inicio='ACOUGUE' OR (de.canal_inicio IS NULL AND de.iniciado_coletor_em IS NULL AND de.finalizado_em IS NULL AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z WHERE z.designacao_id=de.id AND z.iniciado_em IS NOT NULL))));
  RETURN jsonb_set(r,'{itens}',produtos);
 END IF;
 payload:=CASE WHEN p_operacao='conciliar' THEN p_dados->'registro' ELSE p_dados END;
 IF coalesce(payload->>'designacao_id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Designação inválida';END IF;
 did:=(payload->>'designacao_id')::bigint;
 SELECT * INTO d FROM bigmais_exp.producao_designacoes WHERE id=did FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Designação indisponível';END IF;
 IF gestor THEN
  a:=bigmais_exp.producao_autorizar_escrita_v2(p_auth_id,p_session_id,'designar');
  PERFORM bigmais_exp.producao_exigir_designacao_v2(a,did,NULL);
  IF d.canal_inicio IS DISTINCT FROM 'ACOUGUE' THEN RAISE EXCEPTION 'Inicie a designação no painel do açougue';END IF;
 ELSE
  IF d.separador_auth_id<>p_auth_id OR (d.canal_inicio IS NOT NULL AND d.canal_inicio<>p_canal) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Designação de outra interface ou separador';END IF;
  IF p_canal='ACOUGUE' AND (NOT bigmais_exp.producao_painel_preparo_v1(d.id) OR EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z JOIN bigmais_exp.pedidos_itens pi ON pi.id=z.item_id WHERE z.designacao_id=did AND z.ativo AND pi.departamento IS DISTINCT FROM CASE WHEN d.modo_separacao='PEDIDO' THEN z.departamento_origem ELSE d.departamento END) OR (d.canal_inicio IS NULL AND (d.iniciado_coletor_em IS NOT NULL OR EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z WHERE z.designacao_id=did AND z.iniciado_em IS NOT NULL)))) THEN RAISE EXCEPTION 'Designação não elegível ao açougue';END IF;
  IF p_canal='ACOUGUE' AND p_operacao='abrir' AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z JOIN bigmais_exp.pedidos_itens pi ON pi.id=z.item_id JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk WHERE z.designacao_id=did AND z.ativo AND p.data_prevista=(now() AT TIME ZONE 'America/Sao_Paulo')::date) THEN RAISE EXCEPTION 'Designação fora do dia vigente';END IF;
  IF p_operacao='abrir' THEN
   r:=public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,'abrir',p_dados);
   UPDATE bigmais_exp.producao_designacoes SET canal_inicio=coalesce(canal_inicio,p_canal) WHERE id=did;
   RETURN r;
  END IF;
  IF p_canal='COLETOR' THEN
   IF p_operacao IN ('iniciar','concluir','baixar','corrigir','conciliar','finalizar','finalizar_revisao') THEN
    r:=public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,p_operacao,p_dados);
    UPDATE bigmais_exp.producao_designacoes SET canal_inicio=coalesce(canal_inicio,'COLETOR') WHERE id=did AND iniciado_coletor_em IS NOT NULL;
    RETURN r;
   END IF;
   RETURN public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,p_operacao,p_dados);
  END IF;
  IF d.canal_inicio IS DISTINCT FROM 'ACOUGUE' THEN RAISE EXCEPTION 'Abra a designação antes de operar';END IF;
 END IF;
 IF d.situacao<>'RASCUNHO' OR d.finalizado_em IS NOT NULL THEN RAISE EXCEPTION 'Designação encerrada';END IF;
 IF NOT gestor AND p_operacao='finalizar' THEN
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=did AND s.situacao='PENDENTE') THEN RAISE EXCEPTION 'Existem sugestões pendentes';END IF;
  RETURN public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,'finalizar',p_dados);
 END IF;
 IF coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Item inválido';END IF;
 iid:=(p_dados->>'item_id')::bigint;
 SELECT * INTO i FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=did AND item_id=iid AND ativo AND NOT origem_superada FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Item indisponível';END IF;
 IF gestor THEN PERFORM bigmais_exp.producao_exigir_designacao_v2(a,did,iid); END IF;
 -- Revalida origem do pedido e loja antes de aceitar qualquer sugestão ou baixa.
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.pedidos_itens pi JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk WHERE pi.id=iid AND p.loja_id=d.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND pi.departamento=CASE WHEN d.modo_separacao='PEDIDO' THEN i.departamento_origem ELSE d.departamento END AND (d.modo_separacao IS DISTINCT FROM 'PEDIDO' OR i.rota_origem IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END) AND bigmais_exp.producao_painel_preparo_v1(d.id) AND pi.item_cortado IS NOT TRUE AND pi.qtd_origem>0 AND (gestor OR p.data_prevista=(now() AT TIME ZONE 'America/Sao_Paulo')::date) AND i.revisao_origem=md5((to_jsonb(pi)-'atualizado_em')::text)) THEN RAISE EXCEPTION 'Origem alterada; consulte a gestão';END IF;
 IF gestor THEN
  r:=public.bigmais_exp_producao_consulta_v2(p_auth_id,p_session_id,'designacoes');
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'=iid::text AND x->>'situacao_separacao' IN ('DESIGNADO','EM_SEPARACAO','DIVERGENCIA')) THEN RAISE EXCEPTION 'Item indisponível ou em revisão';END IF;
 ELSE
  r:=public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,'listar','{}');
  SELECT x INTO item FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'=iid::text AND x->>'situacao_separacao' IN ('DESIGNADO','EM_SEPARACAO','DIVERGENCIA','SEPARADO');
  IF item IS NULL THEN RAISE EXCEPTION 'Item indisponível';END IF;
 END IF;

 IF gestor AND p_operacao='decidir_sugestao' THEN
  IF (p_dados-ARRAY['designacao_id','item_id','sugestao_id','decisao','quantidade_autorizada','observacao_autorizada'])<>'{}' OR coalesce(p_dados->>'sugestao_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'decisao','') NOT IN ('APROVADA','RECUSADA') THEN RAISE EXCEPTION 'Decisão inválida';END IF;
  sid:=(p_dados->>'sugestao_id')::bigint;
  SELECT * INTO sug FROM bigmais_exp.producao_acougue_sugestoes WHERE id=sid AND designacao_id=did AND item_id=iid FOR UPDATE;
  
  IF NOT FOUND OR sug.situacao<>'PENDENTE' OR NOT (sug.decisao_cliente='AGUARDANDO' OR (sug.decisao_cliente='APROVADA' AND sug.quantidade_autorizada IS NULL AND p_dados->>'decisao'='APROVADA')) THEN RAISE EXCEPTION 'Sugestão já decidida ou indisponível';END IF;
  IF p_dados->>'decisao'='APROVADA' THEN
   IF coalesce(p_dados->>'quantidade_autorizada','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?$' OR jsonb_typeof(p_dados->'observacao_autorizada') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Informe quantidade e instruções de preparo autorizadas';END IF;
   qtd:=(p_dados->>'quantidade_autorizada')::numeric; obs:=btrim(p_dados->>'observacao_autorizada');
   IF qtd<=0 OR (sug.unidade='UN' AND qtd<>trunc(qtd)) OR length(obs)>300 THEN RAISE EXCEPTION 'Quantidade ou instruções inválidas';END IF;
  ELSE qtd:=NULL;obs:=NULL;END IF;

  UPDATE bigmais_exp.producao_acougue_sugestoes SET decisao_cliente=p_dados->>'decisao',decisao_em=clock_timestamp(),decisao_por=p_auth_id,quantidade_autorizada=qtd,observacao_autorizada=obs,
   situacao=CASE WHEN p_dados->>'decisao'='RECUSADA' THEN 'INDISPONIVEL' ELSE 'PENDENTE' END,
   concluido_em=CASE WHEN p_dados->>'decisao'='RECUSADA' THEN clock_timestamp() ELSE NULL END,
   concluido_por=CASE WHEN p_dados->>'decisao'='RECUSADA' THEN p_auth_id ELSE NULL END WHERE id=sid;
  RETURN jsonb_build_object('modo','DECISAO_CLIENTE','homologacao',true,'sugestao_id',sid::text);
 END IF;
 IF p_operacao='buscar' THEN
  codigo:=btrim(coalesce(p_dados->>'codigo',''));
  IF length(codigo) NOT BETWEEN 2 AND 100 OR (p_dados-ARRAY['designacao_id','item_id','codigo'])<>'{}' THEN RAISE EXCEPTION 'Pesquisa inválida';END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.prioridade,c.descricao,c.sku),'[]') INTO produtos FROM (SELECT DISTINCT pr.sku,pr.ean,pr.descricao,CASE pr.unidade WHEN 'PESO' THEN 'KG' ELSE 'UN' END unidade, CASE WHEN pr.sku=codigo OR pr.ean=codigo THEN 0 WHEN pr.unidade='PESO' AND pr.ean ~ '^[0-9]{2,32}$' AND codigo ~ '^[0-9]+$' AND (left(pr.ean,-1)=codigo OR (ltrim(left(pr.ean,-1),'0')<>'' AND ltrim(left(pr.ean,-1),'0')=ltrim(codigo,'0'))) THEN 1 ELSE 2 END prioridade FROM bigmais_exp.produtos pr WHERE pr.unidade IN ('PESO','UNIDADE') AND pr.sku~'^[0-9]{1,32}$' AND coalesce(pr.ean,'')<>'' AND NOT (pr.sku BETWEEN '990001' AND '990035' AND length(pr.sku)=6) AND pr.sku<>(SELECT pi.sku FROM bigmais_exp.pedidos_itens pi WHERE pi.id=iid) AND (pr.sku=codigo OR pr.ean=codigo OR (pr.unidade='PESO' AND pr.ean ~ '^[0-9]{2,32}$' AND codigo ~ '^[0-9]+$' AND (left(pr.ean,-1)=codigo OR (ltrim(left(pr.ean,-1),'0')<>'' AND ltrim(left(pr.ean,-1),'0')=ltrim(codigo,'0')))) OR position(lower(codigo) in lower(pr.descricao))>0) ORDER BY prioridade,pr.descricao,pr.sku LIMIT 30) c;
  RETURN jsonb_build_object('modo','CATALOGO_ACOUGUE','homologacao',true,'produtos',produtos);
 END IF;
 IF p_operacao IN ('enviar','baixar') THEN
  IF (p_operacao='enviar' AND NOT gestor) OR (p_operacao='baixar' AND gestor) THEN RAISE EXCEPTION 'Operação inválida';END IF;
  IF gestor AND (i.concluido_em IS NULL OR coalesce(i.quantidade_separada,0)>=i.quantidade) THEN RAISE EXCEPTION 'Registre a falta do original antes de sugerir';END IF;
  IF i.concluido_em IS NOT NULL AND (p_operacao='baixar' OR i.quantidade_separada>=i.quantidade) THEN RAISE EXCEPTION 'Item já registrado';END IF;
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=did AND s.item_id=iid AND s.situacao IN ('PENDENTE','PREPARADO')) THEN RAISE EXCEPTION 'Já existe alternativa pendente ou preparada';END IF;
  codigo:=btrim(coalesce(p_dados->>'sugestao',''));
  obs:=btrim(coalesce(p_dados->>'motivo',''));
  IF length(obs)>300 OR length(coalesce(p_dados->>'observacao_sugestao',''))>300 THEN RAISE EXCEPTION 'Observação inválida';END IF;
  IF codigo<>'' THEN
   SELECT jsonb_agg(to_jsonb(c)) INTO produtos FROM (SELECT DISTINCT pr.sku,pr.ean,pr.descricao,CASE pr.unidade WHEN 'PESO' THEN 'KG' ELSE 'UN' END unidade FROM bigmais_exp.produtos pr WHERE pr.sku=codigo AND pr.unidade IN ('PESO','UNIDADE') AND coalesce(pr.ean,'')<>'' AND NOT (pr.sku BETWEEN '990001' AND '990035' AND length(pr.sku)=6) AND pr.sku<>(SELECT pi.sku FROM bigmais_exp.pedidos_itens pi WHERE pi.id=iid)) c;
   IF coalesce(jsonb_array_length(produtos),0)<>1 THEN RAISE EXCEPTION 'Sugestão inválida ou ambígua';END IF;
   prod:=produtos->0;
   IF coalesce(p_dados->>'quantidade_sugestao','') ~ '^[0-9]{1,11}([.][0-9]{1,3})?$' THEN qtd:=(p_dados->>'quantidade_sugestao')::numeric;
   ELSIF NOT gestor AND coalesce(p_dados->>'quantidade_sugestao','')='' THEN qtd:=NULL; ELSIF prod->>'unidade'=i.unidade THEN qtd:=i.quantidade-coalesce(i.quantidade_separada,0); ELSE RAISE EXCEPTION 'Informe quantidade da alternativa';END IF;
   IF qtd<=0 OR (prod->>'unidade'='UN' AND qtd<>trunc(qtd)) THEN RAISE EXCEPTION 'Quantidade inválida';END IF;
  ELSIF gestor THEN RAISE EXCEPTION 'Informe um produto';END IF;
  IF NOT gestor THEN
   IF coalesce(p_dados->>'quantidade','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?$' THEN RAISE EXCEPTION 'Quantidade inválida';END IF;
   IF p_dados->>'quantidade' NOT IN ('0',i.quantidade::text) AND (p_dados->>'quantidade')::numeric IS DISTINCT FROM i.quantidade THEN RAISE EXCEPTION 'Quantidade inválida';END IF;
   IF codigo<>'' AND (p_dados->>'quantidade')::numeric<>0 THEN RAISE EXCEPTION 'Alternativa somente para falta';END IF;
   r:=public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,'baixar',jsonb_build_object('designacao_id',did::text,'item_id',iid::text,'quantidade',p_dados->>'quantidade','motivo',obs,'sugestao',''));
  ELSE r:=jsonb_build_object('modo','SUGESTAO_ENVIADA','homologacao',true); END IF;
  IF codigo<>'' THEN
   INSERT INTO bigmais_exp.producao_acougue_sugestoes(designacao_id,item_id,sku,ean,descricao,unidade,quantidade,observacao,origem,criado_por) VALUES(did,iid,prod->>'sku',prod->>'ean',prod->>'descricao',prod->>'unidade',qtd,btrim(coalesce(p_dados->>'observacao_sugestao','')),p_canal,p_auth_id) RETURNING id INTO sid;
   r:=r||jsonb_build_object('sugestao_id',sid::text);
  END IF;
  RETURN r;
 END IF;
 IF NOT gestor AND p_operacao='resolver' THEN
  IF coalesce(p_dados->>'sugestao_id','') !~ '^[1-9][0-9]{0,17}$' OR p_dados->>'situacao' NOT IN ('PREPARADO','INDISPONIVEL') THEN RAISE EXCEPTION 'Sugestão inválida';END IF;
  sid:=(p_dados->>'sugestao_id')::bigint;
  SELECT * INTO sug FROM bigmais_exp.producao_acougue_sugestoes WHERE id=sid AND designacao_id=did AND item_id=iid FOR UPDATE;
  
  IF NOT FOUND OR sug.situacao<>'PENDENTE' OR sug.decisao_cliente<>'APROVADA' OR sug.quantidade_autorizada IS NULL THEN RAISE EXCEPTION 'Sugestão ainda não liberada ou já resolvida';END IF;
  IF p_dados->>'decisao_em' IS NULL OR (p_dados->>'decisao_em')::timestamptz IS DISTINCT FROM sug.decisao_em THEN RAISE EXCEPTION 'Instruções alteradas. Atualize o painel antes de registrar';END IF;

  IF i.concluido_em IS NULL OR i.quantidade_separada>=i.quantidade THEN RAISE EXCEPTION 'Registre a falta do original antes da alternativa';END IF;
  UPDATE bigmais_exp.producao_acougue_sugestoes SET situacao=p_dados->>'situacao',concluido_em=clock_timestamp(),concluido_por=p_auth_id WHERE id=sid;
  RETURN jsonb_build_object('modo','SUGESTAO_RESOLVIDA','homologacao',true,'sugestao_id',sid::text);
 END IF;
 RAISE EXCEPTION 'Operação inválida';
END $function$
$oldm$ THEN RAISE EXCEPTION 'Contrato do açougue alterado'; END IF;
END $guard$;
CREATE OR REPLACE FUNCTION bigmais_exp.acougue_historico_v1(p_auth_id uuid, p_session_id uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE dia date; inicio timestamptz; fim timestamptz; lojas text[]; r jsonb;
BEGIN
 IF NOT bigmais_exp.producao_piloto_real_ativo() OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR (p_dados-ARRAY['data'])<>'{}' OR coalesce(p_dados->>'data','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Data inválida';END IF;
 SELECT u.lojas_adicionais INTO lojas FROM bigmais_exp.producao_identidades_separacao_v1 u JOIN auth.sessions s ON s.user_id=u.auth_id WHERE u.auth_id=p_auth_id AND u.ativo AND u.habilitado AND s.id=p_session_id AND (s.not_after IS NULL OR s.not_after>clock_timestamp());
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso não autorizado';END IF;
 dia:=(p_dados->>'data')::date;inicio:=dia::timestamp AT TIME ZONE 'America/Sao_Paulo';fim:=(dia+1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
 WITH eventos AS (
 SELECT 'original:'||d.id||':'||di.item_id chave,'ORIGINAL' origem,(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'pedido_id') ELSE p.pedido_id END) pedido_id,d.loja_id,(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'descricao') ELSE pi.descricao END) descricao,(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'sku') ELSE pi.sku END) sku,(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'ean') ELSE pi.ean END) ean,(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'unidade_designada') ELSE di.unidade END) unidade,(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'quantidade_designada')::numeric ELSE di.quantidade END) solicitada,(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'quantidade_separada')::numeric ELSE di.quantidade_separada END) quantidade,(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'observacao') ELSE pi.observacao END) observacao,(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'concluido_em')::timestamptz ELSE di.concluido_em END) momento,
 CASE WHEN coalesce((CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'quantidade_separada')::numeric ELSE di.quantidade_separada END),0)>=(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'quantidade_designada')::numeric ELSE di.quantidade END) THEN 'PREPARADO' WHEN coalesce((CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'quantidade_separada')::numeric ELSE di.quantidade_separada END),0)>0 THEN 'PARCIAL' ELSE 'INDISPONIVEL' END situacao,d.id::text designacao_id,NULL::text decisao_cliente
 FROM bigmais_exp.producao_designacoes d JOIN bigmais_exp.producao_designacao_itens di ON di.designacao_id=d.id LEFT JOIN bigmais_exp.pedidos_itens pi ON pi.id=di.item_id LEFT JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk CROSS JOIN LATERAL (SELECT CASE WHEN d.finalizado_em IS NOT NULL AND jsonb_typeof(di.registro_encerramento)='object' AND di.registro_encerramento->>'loja_id'=d.loja_id THEN di.registro_encerramento END j) snap
 WHERE d.canal_inicio='ACOUGUE' AND d.separador_auth_id=p_auth_id AND d.loja_id=ANY(lojas) AND (snap.j IS NOT NULL OR (d.loja_id=p.loja_id AND bigmais_exp.producao_designacao_piloto_v1(d.id))) AND (CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'concluido_em')::timestamptz ELSE di.concluido_em END)>=inicio AND (CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'concluido_em')::timestamptz ELSE di.concluido_em END)<fim
 UNION ALL
 SELECT 'sugestao:'||s.id,'SUGESTAO',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'pedido_id') ELSE p.pedido_id END),d.loja_id,s.descricao,s.sku,s.ean,s.unidade,s.quantidade_autorizada,CASE WHEN s.situacao='PREPARADO' THEN coalesce(s.quantidade_autorizada,s.quantidade) ELSE 0 END,s.observacao_autorizada,s.concluido_em,
 CASE WHEN s.decisao_cliente='RECUSADA' THEN 'RECUSADA' ELSE s.situacao END,d.id::text,s.decisao_cliente
 FROM bigmais_exp.producao_acougue_sugestoes s JOIN bigmais_exp.producao_designacoes d ON d.id=s.designacao_id JOIN bigmais_exp.producao_designacao_itens di ON di.designacao_id=s.designacao_id AND di.item_id=s.item_id LEFT JOIN bigmais_exp.pedidos_itens pi ON pi.id=s.item_id LEFT JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk CROSS JOIN LATERAL (SELECT CASE WHEN d.finalizado_em IS NOT NULL AND jsonb_typeof(di.registro_encerramento)='object' AND di.registro_encerramento->>'loja_id'=d.loja_id THEN di.registro_encerramento END j) snap
 WHERE d.canal_inicio='ACOUGUE' AND d.separador_auth_id=p_auth_id AND d.loja_id=ANY(lojas) AND (snap.j IS NOT NULL OR (d.loja_id=p.loja_id AND bigmais_exp.producao_designacao_piloto_v1(d.id))) AND s.concluido_em>=inicio AND s.concluido_em<fim
 UNION ALL
 SELECT 'avulsa:'||v.id,'AVULSA',v.pedido_id,v.loja_id,v.descricao,v.sku,v.ean,v.unidade,v.quantidade,CASE WHEN v.situacao='PREPARADO' THEN v.quantidade ELSE 0 END,v.observacao,v.concluido_em,v.situacao,NULL::text,CASE WHEN v.cliente_confirmado_em IS NOT NULL THEN 'APROVADA' ELSE NULL END
 FROM bigmais_exp.producao_acougue_avulsas v WHERE v.separador_auth_id=p_auth_id AND v.loja_id=ANY(lojas) AND v.concluido_em>=inicio AND v.concluido_em<fim
 ) SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY momento DESC,chave),'[]') INTO r FROM eventos e;
 RETURN jsonb_build_object('modo','HISTORICO_ACOUGUE','homologacao',true,'data',dia,'eventos',r);
END $function$;
CREATE OR REPLACE FUNCTION public.bigmais_exp_acougue_v1(p_auth_id uuid, p_session_id uuid, p_operacao text, p_dados jsonb, p_canal text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
DECLARE r jsonb; ctx jsonb; a bigmais_exp.acessos_auth_exp%ROWTYPE; d bigmais_exp.producao_designacoes%ROWTYPE; i bigmais_exp.producao_designacao_itens%ROWTYPE; item jsonb; prod jsonb; produtos jsonb; sug bigmais_exp.producao_acougue_sugestoes%ROWTYPE; did bigint; iid bigint; sid bigint; codigo text; obs text; qtd numeric; op text; payload jsonb; gestor boolean; carne boolean;
BEGIN
 IF coalesce(p_canal,'') NOT IN ('COLETOR','ACOUGUE','GESTAO') OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR octet_length(p_dados::text)>60000 THEN RAISE EXCEPTION 'Requisição inválida'; END IF;
 IF NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION 'Operação oficial indisponível'; END IF;
 gestor:=p_canal='GESTAO';
 -- Controle privado; mesmo após uma eventual desativação, nunca devolver designação do açougue ao coletor.
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_config_v1 c WHERE c.id AND c.ativo) THEN
  IF p_canal<>'COLETOR' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Açougue oficial ainda não habilitado';END IF;
  IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes d WHERE d.canal_inicio='ACOUGUE') THEN
   RETURN public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,p_operacao,p_dados);
  END IF;
 END IF;
 IF p_operacao='historico' AND p_canal='ACOUGUE' THEN RETURN bigmais_exp.acougue_historico_v1(p_auth_id,p_session_id,p_dados);END IF;
 IF p_operacao IN ('avulsas','enviar_avulsa','resolver_avulsa','consultar_avulsa') THEN RETURN bigmais_exp.acougue_avulsas_v1(p_auth_id,p_session_id,p_operacao,p_dados,p_canal);END IF;
 IF gestor THEN
  ctx:=public.bigmais_exp_producao_contexto_v2(p_auth_id,p_session_id,'designacoes');
  IF ctx->>'piloto_real'<>'true' THEN RAISE EXCEPTION 'Operação indisponível';END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_identidades_separacao_v1 x JOIN auth.sessions s ON s.user_id=x.auth_id WHERE x.auth_id=p_auth_id AND x.ativo AND (p_canal='COLETOR' OR x.habilitado) AND s.id=p_session_id AND (s.not_after IS NULL OR s.not_after>clock_timestamp())) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso não autorizado';END IF;
 END IF;
 IF p_operacao='listar' AND gestor THEN
  IF (p_dados-ARRAY['pedido'])<>'{}' OR coalesce(p_dados->>'pedido','') !~ '^[0-9]{0,24}$' THEN RAISE EXCEPTION 'Pedido inválido';END IF;
  r:=public.bigmais_exp_producao_consulta_v2(p_auth_id,p_session_id,'designacoes');
  SELECT coalesce(jsonb_agg(jsonb_build_object('designacao_id',d.id::text,'item_id',di.item_id::text,'canal_inicio',d.canal_inicio,'pedido_id',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'pedido_id') ELSE p.pedido_id END),'data_prevista',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'data_prevista')::date ELSE p.data_prevista END),'loja',CASE WHEN snap.j IS NOT NULL THEN regexp_replace(snap.j->>'loja','^Loja ','') ELSE l.numero||' - '||l.nome END,'rota',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'rota') ELSE p.rota END),'separador',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'separador') ELSE u.nome END),'descricao',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'descricao') ELSE pi.descricao END),'sku',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'sku') ELSE pi.sku END),'ean',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'ean') ELSE pi.ean END),'quantidade_designada',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'quantidade_designada')::numeric ELSE di.quantidade END),'unidade_designada',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'unidade_designada') ELSE di.unidade END),'observacao',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'observacao') ELSE pi.observacao END),'iniciado_coletor_em',d.iniciado_coletor_em,'finalizado_em',d.finalizado_em,'situacao_separacao',CASE WHEN d.situacao='CANCELADA' THEN 'CANCELADA' WHEN d.finalizado_em IS NOT NULL THEN coalesce(di.registro_encerramento->>'situacao_separacao',CASE WHEN di.concluido_em IS NULL THEN 'NAO_ELEGIVEL' WHEN di.quantidade_separada>=di.quantidade THEN 'SEPARADO' ELSE 'DIVERGENCIA' END) ELSE coalesce((SELECT x->>'situacao_separacao' FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=d.id::text AND x->>'item_id'=di.item_id::text LIMIT 1),'REVISAR') END,'concluido_em',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'concluido_em')::timestamptz ELSE di.concluido_em END),'quantidade_separada',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'quantidade_separada')::numeric ELSE di.quantidade_separada END),'motivo_divergencia',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'motivo_divergencia') ELSE di.motivo_divergencia END),'sugestoes',coalesce((SELECT jsonb_agg(to_jsonb(s)-ARRAY['criado_por','concluido_por','decisao_por'] ORDER BY s.id) FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=d.id AND s.item_id=di.item_id),'[]')) ORDER BY (CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'pedido_id') ELSE p.pedido_id END),(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'descricao') ELSE pi.descricao END),di.item_id),'[]') INTO r
  FROM bigmais_exp.producao_designacoes d JOIN bigmais_exp.producao_designacao_itens di ON di.designacao_id=d.id LEFT JOIN bigmais_exp.pedidos_itens pi ON pi.id=di.item_id LEFT JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk JOIN bigmais_exp.lojas l ON l.id=d.loja_id LEFT JOIN bigmais_exp.producao_identidades_separacao_v1 u ON u.auth_id=d.separador_auth_id CROSS JOIN LATERAL (SELECT CASE WHEN d.finalizado_em IS NOT NULL AND jsonb_typeof(di.registro_encerramento)='object' AND di.registro_encerramento->>'loja_id'=d.loja_id THEN di.registro_encerramento END j) snap
  WHERE (snap.j IS NOT NULL AND d.canal_inicio='ACOUGUE' OR (bigmais_exp.producao_painel_preparo_v1(d.id) AND (d.modo_separacao='PEDIDO' OR pi.departamento=d.departamento) AND d.loja_id=p.loja_id AND bigmais_exp.producao_designacao_piloto_v1(d.id))) AND EXISTS(SELECT 1 FROM jsonb_array_elements(ctx->'lojas') x WHERE x->>'id'=d.loja_id) AND (d.canal_inicio='ACOUGUE' OR (d.canal_inicio IS NULL AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND d.situacao='RASCUNHO')) AND (coalesce(p_dados->>'pedido','')='' AND (d.finalizado_em IS NULL OR d.finalizado_em >= date_trunc('day',now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo') OR (CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'pedido_id') ELSE p.pedido_id END)=p_dados->>'pedido');
  RETURN jsonb_build_object('modo','GESTAO_ACOUGUE','homologacao',true,'itens',r,'pode_enviar',ctx->>'administrador'='true' OR (ctx->'acoes') ?& ARRAY['consultar_separacao_producao','consultar_designacoes_producao','gerenciar_designacoes_producao']);
 END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 IF p_operacao='listar' AND NOT gestor THEN
  r:=public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,'listar',p_dados);
  SELECT coalesce(jsonb_agg(x||jsonb_build_object('canal_inicio',de.canal_inicio,'designacao_enviada_em',de.criado_em,'painel_preparo',bigmais_exp.producao_painel_preparo_v1(de.id),'aguardando_cliente',EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.situacao='PENDENTE' AND (s.decisao_cliente='AGUARDANDO' OR (s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NULL))),'sugestoes',CASE WHEN p_canal='ACOUGUE' THEN coalesce((SELECT jsonb_agg(to_jsonb(s)-ARRAY['criado_por','concluido_por','decisao_por'] ORDER BY s.id) FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NOT NULL),'[]') ELSE '[]'::jsonb END) ORDER BY ord),'[]') INTO produtos
  FROM jsonb_array_elements(r->'itens') WITH ORDINALITY t(x,ord) JOIN bigmais_exp.producao_designacoes de ON de.id=(x->>'designacao_id')::bigint
  WHERE (p_canal='COLETOR' AND de.canal_inicio IS DISTINCT FROM 'ACOUGUE') OR (p_canal='ACOUGUE' AND bigmais_exp.producao_painel_preparo_v1(de.id) AND (de.canal_inicio='ACOUGUE' OR (de.canal_inicio IS NULL AND de.iniciado_coletor_em IS NULL AND de.finalizado_em IS NULL AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z WHERE z.designacao_id=de.id AND z.iniciado_em IS NOT NULL))));
  RETURN jsonb_set(r,'{itens}',produtos);
 END IF;
 payload:=CASE WHEN p_operacao='conciliar' THEN p_dados->'registro' ELSE p_dados END;
 IF coalesce(payload->>'designacao_id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Designação inválida';END IF;
 did:=(payload->>'designacao_id')::bigint;
 SELECT * INTO d FROM bigmais_exp.producao_designacoes WHERE id=did FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Designação indisponível';END IF;
 IF gestor THEN
  a:=bigmais_exp.producao_autorizar_escrita_v2(p_auth_id,p_session_id,'designar');
  PERFORM bigmais_exp.producao_exigir_designacao_v2(a,did,NULL);
  IF d.canal_inicio IS DISTINCT FROM 'ACOUGUE' THEN RAISE EXCEPTION 'Inicie a designação no painel do açougue';END IF;
 ELSE
  IF d.separador_auth_id<>p_auth_id OR (d.canal_inicio IS NOT NULL AND d.canal_inicio<>p_canal) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Designação de outra interface ou separador';END IF;
  IF p_canal='ACOUGUE' AND (NOT bigmais_exp.producao_painel_preparo_v1(d.id) OR EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z JOIN bigmais_exp.pedidos_itens pi ON pi.id=z.item_id WHERE z.designacao_id=did AND z.ativo AND pi.departamento IS DISTINCT FROM CASE WHEN d.modo_separacao='PEDIDO' THEN z.departamento_origem ELSE d.departamento END) OR (d.canal_inicio IS NULL AND (d.iniciado_coletor_em IS NOT NULL OR EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z WHERE z.designacao_id=did AND z.iniciado_em IS NOT NULL)))) THEN RAISE EXCEPTION 'Designação não elegível ao açougue';END IF;
  IF p_canal='ACOUGUE' AND p_operacao='abrir' AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z JOIN bigmais_exp.pedidos_itens pi ON pi.id=z.item_id JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk WHERE z.designacao_id=did AND z.ativo AND p.data_prevista=(now() AT TIME ZONE 'America/Sao_Paulo')::date) THEN RAISE EXCEPTION 'Designação fora do dia vigente';END IF;
  IF p_operacao='abrir' THEN
   r:=public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,'abrir',p_dados);
   UPDATE bigmais_exp.producao_designacoes SET canal_inicio=coalesce(canal_inicio,p_canal) WHERE id=did;
   RETURN r;
  END IF;
  IF p_canal='COLETOR' THEN
   IF p_operacao IN ('iniciar','concluir','baixar','corrigir','conciliar','finalizar','finalizar_revisao') THEN
    r:=public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,p_operacao,p_dados);
    UPDATE bigmais_exp.producao_designacoes SET canal_inicio=coalesce(canal_inicio,'COLETOR') WHERE id=did AND iniciado_coletor_em IS NOT NULL;
    RETURN r;
   END IF;
   RETURN public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,p_operacao,p_dados);
  END IF;
  IF d.canal_inicio IS DISTINCT FROM 'ACOUGUE' THEN RAISE EXCEPTION 'Abra a designação antes de operar';END IF;
 END IF;
 IF d.situacao<>'RASCUNHO' OR d.finalizado_em IS NOT NULL THEN RAISE EXCEPTION 'Designação encerrada';END IF;
 IF NOT gestor AND p_operacao='finalizar' THEN
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=did AND s.situacao='PENDENTE') THEN RAISE EXCEPTION 'Existem sugestões pendentes';END IF;
  RETURN public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,'finalizar',p_dados);
 END IF;
 IF coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Item inválido';END IF;
 iid:=(p_dados->>'item_id')::bigint;
 SELECT * INTO i FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=did AND item_id=iid AND ativo AND NOT origem_superada FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Item indisponível';END IF;
 IF gestor THEN PERFORM bigmais_exp.producao_exigir_designacao_v2(a,did,iid); END IF;
 -- Revalida origem do pedido e loja antes de aceitar qualquer sugestão ou baixa.
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.pedidos_itens pi JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk WHERE pi.id=iid AND p.loja_id=d.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND pi.departamento=CASE WHEN d.modo_separacao='PEDIDO' THEN i.departamento_origem ELSE d.departamento END AND (d.modo_separacao IS DISTINCT FROM 'PEDIDO' OR i.rota_origem IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END) AND bigmais_exp.producao_painel_preparo_v1(d.id) AND pi.item_cortado IS NOT TRUE AND pi.qtd_origem>0 AND (gestor OR p.data_prevista=(now() AT TIME ZONE 'America/Sao_Paulo')::date) AND i.revisao_origem=md5((to_jsonb(pi)-'atualizado_em')::text)) THEN RAISE EXCEPTION 'Origem alterada; consulte a gestão';END IF;
 IF gestor THEN
  r:=public.bigmais_exp_producao_consulta_v2(p_auth_id,p_session_id,'designacoes');
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'=iid::text AND x->>'situacao_separacao' IN ('DESIGNADO','EM_SEPARACAO','DIVERGENCIA')) THEN RAISE EXCEPTION 'Item indisponível ou em revisão';END IF;
 ELSE
  r:=public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,'listar','{}');
  SELECT x INTO item FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'=iid::text AND x->>'situacao_separacao' IN ('DESIGNADO','EM_SEPARACAO','DIVERGENCIA','SEPARADO');
  IF item IS NULL THEN RAISE EXCEPTION 'Item indisponível';END IF;
 END IF;

 IF gestor AND p_operacao='decidir_sugestao' THEN
  IF (p_dados-ARRAY['designacao_id','item_id','sugestao_id','decisao','quantidade_autorizada','observacao_autorizada'])<>'{}' OR coalesce(p_dados->>'sugestao_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'decisao','') NOT IN ('APROVADA','RECUSADA') THEN RAISE EXCEPTION 'Decisão inválida';END IF;
  sid:=(p_dados->>'sugestao_id')::bigint;
  SELECT * INTO sug FROM bigmais_exp.producao_acougue_sugestoes WHERE id=sid AND designacao_id=did AND item_id=iid FOR UPDATE;
  
  IF NOT FOUND OR sug.situacao<>'PENDENTE' OR NOT (sug.decisao_cliente='AGUARDANDO' OR (sug.decisao_cliente='APROVADA' AND sug.quantidade_autorizada IS NULL AND p_dados->>'decisao'='APROVADA')) THEN RAISE EXCEPTION 'Sugestão já decidida ou indisponível';END IF;
  IF p_dados->>'decisao'='APROVADA' THEN
   IF coalesce(p_dados->>'quantidade_autorizada','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?$' OR jsonb_typeof(p_dados->'observacao_autorizada') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Informe quantidade e instruções de preparo autorizadas';END IF;
   qtd:=(p_dados->>'quantidade_autorizada')::numeric; obs:=btrim(p_dados->>'observacao_autorizada');
   IF qtd<=0 OR (sug.unidade='UN' AND qtd<>trunc(qtd)) OR length(obs)>300 THEN RAISE EXCEPTION 'Quantidade ou instruções inválidas';END IF;
  ELSE qtd:=NULL;obs:=NULL;END IF;

  UPDATE bigmais_exp.producao_acougue_sugestoes SET decisao_cliente=p_dados->>'decisao',decisao_em=clock_timestamp(),decisao_por=p_auth_id,quantidade_autorizada=qtd,observacao_autorizada=obs,
   situacao=CASE WHEN p_dados->>'decisao'='RECUSADA' THEN 'INDISPONIVEL' ELSE 'PENDENTE' END,
   concluido_em=CASE WHEN p_dados->>'decisao'='RECUSADA' THEN clock_timestamp() ELSE NULL END,
   concluido_por=CASE WHEN p_dados->>'decisao'='RECUSADA' THEN p_auth_id ELSE NULL END WHERE id=sid;
  RETURN jsonb_build_object('modo','DECISAO_CLIENTE','homologacao',true,'sugestao_id',sid::text);
 END IF;
 IF p_operacao='buscar' THEN
  codigo:=btrim(coalesce(p_dados->>'codigo',''));
  IF length(codigo) NOT BETWEEN 2 AND 100 OR (p_dados-ARRAY['designacao_id','item_id','codigo'])<>'{}' THEN RAISE EXCEPTION 'Pesquisa inválida';END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.prioridade,c.descricao,c.sku),'[]') INTO produtos FROM (SELECT DISTINCT pr.sku,pr.ean,pr.descricao,CASE pr.unidade WHEN 'PESO' THEN 'KG' ELSE 'UN' END unidade, CASE WHEN pr.sku=codigo OR pr.ean=codigo THEN 0 WHEN pr.unidade='PESO' AND pr.ean ~ '^[0-9]{2,32}$' AND codigo ~ '^[0-9]+$' AND (left(pr.ean,-1)=codigo OR (ltrim(left(pr.ean,-1),'0')<>'' AND ltrim(left(pr.ean,-1),'0')=ltrim(codigo,'0'))) THEN 1 ELSE 2 END prioridade FROM bigmais_exp.produtos pr WHERE pr.unidade IN ('PESO','UNIDADE') AND pr.sku~'^[0-9]{1,32}$' AND coalesce(pr.ean,'')<>'' AND NOT (pr.sku BETWEEN '990001' AND '990035' AND length(pr.sku)=6) AND pr.sku<>(SELECT pi.sku FROM bigmais_exp.pedidos_itens pi WHERE pi.id=iid) AND (pr.sku=codigo OR pr.ean=codigo OR (pr.unidade='PESO' AND pr.ean ~ '^[0-9]{2,32}$' AND codigo ~ '^[0-9]+$' AND (left(pr.ean,-1)=codigo OR (ltrim(left(pr.ean,-1),'0')<>'' AND ltrim(left(pr.ean,-1),'0')=ltrim(codigo,'0')))) OR position(lower(codigo) in lower(pr.descricao))>0) ORDER BY prioridade,pr.descricao,pr.sku LIMIT 30) c;
  RETURN jsonb_build_object('modo','CATALOGO_ACOUGUE','homologacao',true,'produtos',produtos);
 END IF;
 IF p_operacao IN ('enviar','baixar') THEN
  IF (p_operacao='enviar' AND NOT gestor) OR (p_operacao='baixar' AND gestor) THEN RAISE EXCEPTION 'Operação inválida';END IF;
  IF gestor AND (i.concluido_em IS NULL OR coalesce(i.quantidade_separada,0)>=i.quantidade) THEN RAISE EXCEPTION 'Registre a falta do original antes de sugerir';END IF;
  IF i.concluido_em IS NOT NULL AND (p_operacao='baixar' OR i.quantidade_separada>=i.quantidade) THEN RAISE EXCEPTION 'Item já registrado';END IF;
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=did AND s.item_id=iid AND s.situacao IN ('PENDENTE','PREPARADO')) THEN RAISE EXCEPTION 'Já existe alternativa pendente ou preparada';END IF;
  codigo:=btrim(coalesce(p_dados->>'sugestao',''));
  obs:=btrim(coalesce(p_dados->>'motivo',''));
  IF length(obs)>300 OR length(coalesce(p_dados->>'observacao_sugestao',''))>300 THEN RAISE EXCEPTION 'Observação inválida';END IF;
  IF codigo<>'' THEN
   SELECT jsonb_agg(to_jsonb(c)) INTO produtos FROM (SELECT DISTINCT pr.sku,pr.ean,pr.descricao,CASE pr.unidade WHEN 'PESO' THEN 'KG' ELSE 'UN' END unidade FROM bigmais_exp.produtos pr WHERE pr.sku=codigo AND pr.unidade IN ('PESO','UNIDADE') AND coalesce(pr.ean,'')<>'' AND NOT (pr.sku BETWEEN '990001' AND '990035' AND length(pr.sku)=6) AND pr.sku<>(SELECT pi.sku FROM bigmais_exp.pedidos_itens pi WHERE pi.id=iid)) c;
   IF coalesce(jsonb_array_length(produtos),0)<>1 THEN RAISE EXCEPTION 'Sugestão inválida ou ambígua';END IF;
   prod:=produtos->0;
   IF coalesce(p_dados->>'quantidade_sugestao','') ~ '^[0-9]{1,11}([.][0-9]{1,3})?$' THEN qtd:=(p_dados->>'quantidade_sugestao')::numeric;
   ELSIF NOT gestor AND coalesce(p_dados->>'quantidade_sugestao','')='' THEN qtd:=NULL; ELSIF prod->>'unidade'=i.unidade THEN qtd:=i.quantidade-coalesce(i.quantidade_separada,0); ELSE RAISE EXCEPTION 'Informe quantidade da alternativa';END IF;
   IF qtd<=0 OR (prod->>'unidade'='UN' AND qtd<>trunc(qtd)) THEN RAISE EXCEPTION 'Quantidade inválida';END IF;
  ELSIF gestor THEN RAISE EXCEPTION 'Informe um produto';END IF;
  IF NOT gestor THEN
   IF coalesce(p_dados->>'quantidade','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?$' THEN RAISE EXCEPTION 'Quantidade inválida';END IF;
   IF p_dados->>'quantidade' NOT IN ('0',i.quantidade::text) AND (p_dados->>'quantidade')::numeric IS DISTINCT FROM i.quantidade THEN RAISE EXCEPTION 'Quantidade inválida';END IF;
   IF codigo<>'' AND (p_dados->>'quantidade')::numeric<>0 THEN RAISE EXCEPTION 'Alternativa somente para falta';END IF;
   r:=public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,'baixar',jsonb_build_object('designacao_id',did::text,'item_id',iid::text,'quantidade',p_dados->>'quantidade','motivo',obs,'sugestao',''));
  ELSE r:=jsonb_build_object('modo','SUGESTAO_ENVIADA','homologacao',true); END IF;
  IF codigo<>'' THEN
   INSERT INTO bigmais_exp.producao_acougue_sugestoes(designacao_id,item_id,sku,ean,descricao,unidade,quantidade,observacao,origem,criado_por) VALUES(did,iid,prod->>'sku',prod->>'ean',prod->>'descricao',prod->>'unidade',qtd,btrim(coalesce(p_dados->>'observacao_sugestao','')),p_canal,p_auth_id) RETURNING id INTO sid;
   r:=r||jsonb_build_object('sugestao_id',sid::text);
  END IF;
  RETURN r;
 END IF;
 IF NOT gestor AND p_operacao='resolver' THEN
  IF coalesce(p_dados->>'sugestao_id','') !~ '^[1-9][0-9]{0,17}$' OR p_dados->>'situacao' NOT IN ('PREPARADO','INDISPONIVEL') THEN RAISE EXCEPTION 'Sugestão inválida';END IF;
  sid:=(p_dados->>'sugestao_id')::bigint;
  SELECT * INTO sug FROM bigmais_exp.producao_acougue_sugestoes WHERE id=sid AND designacao_id=did AND item_id=iid FOR UPDATE;
  
  IF NOT FOUND OR sug.situacao<>'PENDENTE' OR sug.decisao_cliente<>'APROVADA' OR sug.quantidade_autorizada IS NULL THEN RAISE EXCEPTION 'Sugestão ainda não liberada ou já resolvida';END IF;
  IF p_dados->>'decisao_em' IS NULL OR (p_dados->>'decisao_em')::timestamptz IS DISTINCT FROM sug.decisao_em THEN RAISE EXCEPTION 'Instruções alteradas. Atualize o painel antes de registrar';END IF;

  IF i.concluido_em IS NULL OR i.quantidade_separada>=i.quantidade THEN RAISE EXCEPTION 'Registre a falta do original antes da alternativa';END IF;
  UPDATE bigmais_exp.producao_acougue_sugestoes SET situacao=p_dados->>'situacao',concluido_em=clock_timestamp(),concluido_por=p_auth_id WHERE id=sid;
  RETURN jsonb_build_object('modo','SUGESTAO_RESOLVIDA','homologacao',true,'sugestao_id',sid::text);
 END IF;
 RAISE EXCEPTION 'Operação inválida';
END $function$;
DO $check$
BEGIN
 IF has_function_privilege('anon','public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)','EXECUTE') THEN RAISE EXCEPTION 'Permissões inesperadas'; END IF;
END $check$;

-- Teste transacional, somente leitura, com sessões e snapshots existentes.
DO $test$
DECLARE a record; r jsonb; x record; j jsonb; total int:=0; gestor record;
BEGIN
 FOR a IN
  SELECT DISTINCT d.separador_auth_id uid, s.id sid, (di.concluido_em AT TIME ZONE 'America/Sao_Paulo')::date dia
  FROM bigmais_exp.producao_designacoes d
  JOIN bigmais_exp.producao_designacao_itens di ON di.designacao_id=d.id
  JOIN bigmais_exp.producao_identidades_separacao_v1 u ON u.auth_id=d.separador_auth_id AND u.ativo AND u.habilitado AND d.loja_id=ANY(u.lojas_adicionais)
  CROSS JOIN LATERAL (SELECT id FROM auth.sessions WHERE user_id=d.separador_auth_id AND (not_after IS NULL OR not_after>now()) LIMIT 1) s
  WHERE d.canal_inicio='ACOUGUE' AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL AND di.registro_encerramento->>'loja_id'=d.loja_id
 LOOP
  r:=bigmais_exp.acougue_historico_v1(a.uid,a.sid,jsonb_build_object('data',a.dia));
  FOR x IN SELECT d.id, di.item_id,di.registro_encerramento snap FROM bigmais_exp.producao_designacoes d JOIN bigmais_exp.producao_designacao_itens di ON di.designacao_id=d.id JOIN bigmais_exp.producao_identidades_separacao_v1 u ON u.auth_id=d.separador_auth_id AND d.loja_id=ANY(u.lojas_adicionais)
   WHERE d.canal_inicio='ACOUGUE' AND d.separador_auth_id=a.uid AND d.finalizado_em IS NOT NULL AND di.registro_encerramento->>'loja_id'=d.loja_id AND (di.concluido_em AT TIME ZONE 'America/Sao_Paulo')::date=a.dia
  LOOP
   SELECT e INTO j FROM jsonb_array_elements(r->'eventos') e WHERE e->>'chave'='original:'||x.id||':'||x.item_id;
   IF j IS NULL OR j->>'descricao' IS DISTINCT FROM x.snap->>'descricao' OR j->>'pedido_id' IS DISTINCT FROM x.snap->>'pedido_id' OR j->>'observacao' IS DISTINCT FROM x.snap->>'observacao' OR j->>'sku' IS DISTINCT FROM x.snap->>'sku' OR j->>'ean' IS DISTINCT FROM x.snap->>'ean' OR (j->>'quantidade')::numeric IS DISTINCT FROM (x.snap->>'quantidade_separada')::numeric THEN RAISE EXCEPTION 'Histórico diverge do encerramento'; END IF;
   total:=total+1;
  END LOOP;
 END LOOP;
 SELECT a.auth_id,s.id sid INTO gestor FROM bigmais_exp.acessos_auth_exp a CROSS JOIN LATERAL (SELECT id FROM auth.sessions WHERE user_id=a.auth_id AND (not_after IS NULL OR not_after>now()) LIMIT 1) s WHERE a.ativo AND a.tipo_acesso='admin' AND a.perfil='admin' AND 'gerenciar_usuarios'=ANY(a.acoes) LIMIT 1;
 IF FOUND THEN
  FOR x IN SELECT DISTINCT di.registro_encerramento->>'pedido_id' pedido FROM bigmais_exp.producao_designacao_itens di JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id WHERE d.canal_inicio='ACOUGUE' AND d.finalizado_em IS NOT NULL AND di.registro_encerramento->>'loja_id'=d.loja_id LOOP
   r:=public.bigmais_exp_acougue_v1(gestor.auth_id,gestor.sid,'listar',jsonb_build_object('pedido',x.pedido),'GESTAO');
   IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes d JOIN bigmais_exp.producao_designacao_itens di ON di.designacao_id=d.id WHERE d.canal_inicio='ACOUGUE' AND d.finalizado_em IS NOT NULL AND di.registro_encerramento->>'loja_id'=d.loja_id AND di.registro_encerramento->>'pedido_id'=x.pedido AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') e WHERE e->>'designacao_id'=d.id::text AND e->>'item_id'=di.item_id::text AND e->>'descricao' IS NOT DISTINCT FROM di.registro_encerramento->>'descricao' AND e->>'observacao' IS NOT DISTINCT FROM di.registro_encerramento->>'observacao' AND e->>'pedido_id'=x.pedido)) THEN RAISE EXCEPTION 'Gestão diverge do encerramento'; END IF;
  END LOOP;
 END IF;
 RAISE NOTICE 'Registros históricos comparados: %',total;
END $test$;
