\set ON_ERROR_STOP on
-- Fase 3F: RPC de produção obtido por consulta somente leitura, com dependências simuladas.
-- Banco descartável; sem acesso a dados ou credenciais reais.
CREATE FUNCTION public.bigmais_exp_producao_contexto_v2(uuid,uuid,text) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.user_id=$1 AND s.id=$2) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Fixture: sessão inválida';END IF;
 RETURN jsonb_build_object('piloto_real',true,'administrador',true,'lojas',jsonb_build_array(jsonb_build_object('id','9')));
END $$;
CREATE FUNCTION public.bigmais_exp_producao_consulta_v2(uuid,uuid,text) RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('itens','[]'::jsonb) $$;
CREATE FUNCTION bigmais_exp.producao_painel_preparo_v1(bigint) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION bigmais_exp.producao_designacao_piloto_v1(bigint) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION public.bigmais_exp_producao_coletor_v1(uuid,uuid,text,jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
 IF $3='listar' THEN
  RETURN jsonb_build_object('modo','DEPARTAMENTOS','homologacao',true,'itens',
   coalesce((SELECT jsonb_agg(jsonb_build_object('designacao_id',di.designacao_id::text,'item_id',di.item_id::text,'descricao','LEGADO','situacao_separacao','REVISAR')) FROM bigmais_exp.producao_designacao_itens di JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id WHERE d.separador_auth_id=$1),'[]'::jsonb));
 END IF;
 IF $3='abrir' THEN RETURN jsonb_build_object('modo','ABERTURA','homologacao',true,'designacao_id',$4->>'designacao_id','legado',true);END IF;
 RAISE EXCEPTION 'Fixture: operação legada inesperada';
END $$;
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
  IF (p_dados-ARRAY['pedido','data'])<>'{}' OR coalesce(p_dados->>'pedido','') !~ '^[0-9]{0,24}$' THEN RAISE EXCEPTION 'Pedido inválido';END IF;
  IF p_dados ? 'data' THEN
   IF coalesce(p_dados->>'data','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR coalesce(p_dados->>'pedido','')<>'' THEN RAISE EXCEPTION 'Data de relatório inválida';END IF;
   PERFORM (p_dados->>'data')::date;
  END IF;
  r:=public.bigmais_exp_producao_consulta_v2(p_auth_id,p_session_id,'designacoes');
  SELECT coalesce(jsonb_agg(jsonb_build_object('designacao_id',d.id::text,'item_id',di.item_id::text,'canal_inicio',d.canal_inicio,'pedido_id',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'pedido_id') ELSE p.pedido_id END),'data_prevista',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'data_prevista')::date ELSE p.data_prevista END),'loja',CASE WHEN snap.j IS NOT NULL THEN regexp_replace(snap.j->>'loja','^Loja ','') ELSE l.numero||' - '||l.nome END,'rota',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'rota') ELSE p.rota END),'separador',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'separador') ELSE u.nome END),'descricao',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'descricao') ELSE pi.descricao END),'sku',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'sku') ELSE pi.sku END),'ean',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'ean') ELSE pi.ean END),'quantidade_designada',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'quantidade_designada')::numeric ELSE di.quantidade END),'unidade_designada',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'unidade_designada') ELSE di.unidade END),'observacao',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'observacao') ELSE pi.observacao END),'iniciado_coletor_em',d.iniciado_coletor_em,'finalizado_em',d.finalizado_em,'situacao_separacao',CASE WHEN d.situacao='CANCELADA' THEN 'CANCELADA' WHEN d.finalizado_em IS NOT NULL THEN coalesce(di.registro_encerramento->>'situacao_separacao',CASE WHEN di.concluido_em IS NULL THEN 'NAO_ELEGIVEL' WHEN di.quantidade_separada>=di.quantidade THEN 'SEPARADO' ELSE 'DIVERGENCIA' END) ELSE coalesce((SELECT x->>'situacao_separacao' FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=d.id::text AND x->>'item_id'=di.item_id::text LIMIT 1),'REVISAR') END,'concluido_em',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'concluido_em')::timestamptz ELSE di.concluido_em END),'quantidade_separada',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'quantidade_separada')::numeric ELSE di.quantidade_separada END),'motivo_divergencia',(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'motivo_divergencia') ELSE di.motivo_divergencia END),'sugestoes',coalesce((SELECT jsonb_agg(to_jsonb(s)-ARRAY['criado_por','concluido_por','decisao_por'] ORDER BY s.id) FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=d.id AND s.item_id=di.item_id),'[]')) ORDER BY (CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'pedido_id') ELSE p.pedido_id END),(CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'descricao') ELSE pi.descricao END),di.item_id),'[]') INTO r
  FROM bigmais_exp.producao_designacoes d JOIN bigmais_exp.producao_designacao_itens di ON di.designacao_id=d.id LEFT JOIN bigmais_exp.pedidos_itens pi ON pi.id=di.item_id LEFT JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk JOIN bigmais_exp.lojas l ON l.id=d.loja_id LEFT JOIN bigmais_exp.producao_identidades_separacao_v1 u ON u.auth_id=d.separador_auth_id CROSS JOIN LATERAL (SELECT CASE WHEN d.finalizado_em IS NOT NULL AND jsonb_typeof(di.registro_encerramento)='object' AND di.registro_encerramento->>'loja_id'=d.loja_id THEN di.registro_encerramento END j) snap
  WHERE (snap.j IS NOT NULL AND d.canal_inicio='ACOUGUE' OR (bigmais_exp.producao_painel_preparo_v1(d.id) AND (d.modo_separacao='PEDIDO' OR pi.departamento=d.departamento) AND d.loja_id=p.loja_id AND bigmais_exp.producao_designacao_piloto_v1(d.id))) AND EXISTS(SELECT 1 FROM jsonb_array_elements(ctx->'lojas') x WHERE x->>'id'=d.loja_id) AND (d.canal_inicio='ACOUGUE' OR (d.canal_inicio IS NULL AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND d.situacao='RASCUNHO')) AND (CASE WHEN p_dados ? 'data' THEN (CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'data_prevista')::date ELSE p.data_prevista END)=(p_dados->>'data')::date
  ELSE (coalesce(p_dados->>'pedido','')='' AND (d.finalizado_em IS NULL OR d.finalizado_em >= date_trunc('day',now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo') OR (CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'pedido_id') ELSE p.pedido_id END)=p_dados->>'pedido') END);
  RETURN jsonb_build_object('modo','GESTAO_ACOUGUE','homologacao',true,'itens',r,'data_relatorio',p_dados->>'data','pode_enviar',ctx->>'administrador'='true' OR (ctx->'acoes') ?& ARRAY['consultar_separacao_producao','consultar_designacoes_producao','gerenciar_designacoes_producao']);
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
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.pedidos_itens pi JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk WHERE pi.id=iid AND p.loja_id=d.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND pi.departamento=CASE WHEN d.modo_separacao='PEDIDO' THEN i.departamento_origem ELSE d.departamento END AND (d.modo_separacao IS DISTINCT FROM 'PEDIDO' OR i.rota_origem IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END) AND bigmais_exp.producao_painel_preparo_v1(d.id) AND pi.item_cortado IS NOT TRUE AND pi.qtd_origem>0 AND (gestor OR p.data_prevista=(now() AT TIME ZONE 'America/Sao_Paulo')::date) AND i.revisao_origem=md5((to_jsonb(pi)-'atualizado_em')::text))
 AND NOT (
   NOT gestor AND p_canal='ACOUGUE' AND p_operacao='resolver'
   AND i.concluido_em IS NOT NULL AND i.quantidade_separada=0 AND i.complemento_de IS NULL
   AND coalesce(i.saldo_anterior,0)=0 AND coalesce(i.retirado_acumulado,0)=0
   AND EXISTS (
    SELECT 1
    FROM bigmais_exp.pedidos_itens pi
    JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk
    JOIN bigmais_exp.producao_acougue_sugestoes s ON s.designacao_id=did AND s.item_id=iid
    WHERE pi.id=iid AND p.loja_id=d.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL
     AND p.status_origem=ANY(bigmais_exp.producao_status_elegiveis_v1())
     AND p.data_prevista=(now() AT TIME ZONE 'America/Sao_Paulo')::date
     AND pi.departamento=CASE WHEN d.modo_separacao='PEDIDO' THEN i.departamento_origem ELSE d.departamento END
     AND pi.unidade=i.unidade
     AND (CASE WHEN d.modo_separacao='PEDIDO' THEN i.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END
     AND bigmais_exp.producao_painel_preparo_v1(d.id)
     AND pi.item_cortado IS TRUE AND pi.qtd_origem=0
     AND s.id::text=p_dados->>'sugestao_id' AND s.situacao='PENDENTE' AND s.decisao_cliente='APROVADA'
     AND s.quantidade_autorizada>0 AND s.sku<>pi.sku
     AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=p.id AND sub.sku=s.sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1
     AND EXISTS(SELECT 1 FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=p.id AND sub.sku=s.sku AND sub.ean=s.ean AND sub.departamento=pi.departamento AND sub.unidade=s.unidade AND sub.qtd_origem=s.quantidade_autorizada AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z WHERE z.item_id=sub.id AND z.ativo))
     AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes outra JOIN bigmais_exp.pedidos_itens ori ON ori.id=outra.item_id JOIN bigmais_exp.producao_designacoes od ON od.id=outra.designacao_id WHERE outra.id<>s.id AND ori.pedido_pk=p.id AND outra.sku=s.sku AND outra.decisao_cliente='APROVADA' AND outra.situacao IN ('PENDENTE','PREPARADO') AND od.situacao<>'CANCELADA')
   )
 ) THEN RAISE EXCEPTION 'Origem alterada; consulte a gestão';END IF;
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

-- Ajuste apenas a fixture antiga para exercitar a abertura legada no dia vigente.
UPDATE bigmais_exp.pedidos SET data_prevista=(now() AT TIME ZONE 'America/Sao_Paulo')::date WHERE id=(SELECT pedido_pk FROM bigmais_exp.pedidos_itens WHERE id=14);
UPDATE bigmais_exp.producao_designacao_itens SET departamento_origem=(SELECT departamento FROM bigmais_exp.pedidos_itens WHERE id=14) WHERE designacao_id=35 AND item_id=14;
REVOKE ALL ON FUNCTION public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text) TO service_role;
\ir ../../supabase/producao/designacoes-independentes-acougue-fase3f-v740.sql
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (12,'9','1012',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',1),
 (13,'9','1013',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',1),
 (14,'9','1014',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',1);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade) VALUES
 (70,12,'70','00070','Original selado','ACOUGUE',1,'KG'),(71,13,'71','00071','Pedido a retirar','ACOUGUE',2,'KG'),
 (72,14,'72','00072','Separação comum','PERECIVEIS',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001'; sess uuid:='00000000-0000-4000-8000-000000000002'; did bigint; normal bigint; sid bigint; tentativa bigint; r jsonb; j jsonb; dados jsonb; dt timestamptz; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[70,71]::bigint[],'00000000-0000-4000-8000-000000000070');did:=(r->>'id')::bigint;
 r:=bigmais_exp.producao_designar_rascunho_v2(uid,sess,uid,'9','ROTA 07','PERECIVEIS',ARRAY[72]::bigint[],'00000000-0000-4000-8000-000000000071');normal:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=did;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial alterado',qtd_origem=0,item_cortado=true WHERE id=70;
 UPDATE bigmais_exp.pedidos SET status_origem='PRONTO PARA ENTREGA',data_prevista=data_prevista+1 WHERE id=12;
 r:=public.bigmais_exp_acougue_v1(uid,sess,'listar','{}','ACOUGUE');
 IF r->>'modo' IS DISTINCT FROM 'DEPARTAMENTOS' OR r->>'homologacao' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Contrato do tablet alterado: modo=%, homologacao=%, tipo=%',r->>'modo',r->>'homologacao',jsonb_typeof(r);END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='70';
 IF j->>'descricao' IS DISTINCT FROM 'Original selado' OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR j->>'snapshot_versao' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Listagem não independente';END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 THEN RAISE EXCEPTION 'Linhas duplicadas';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'='35' AND x->>'descricao'='LEGADO') THEN RAISE EXCEPTION 'Designação anterior omitida';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=normal::text) THEN RAISE EXCEPTION 'Separação comum no tablet';END IF;
 r:=public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id','35'),'ACOUGUE');
 IF r->>'legado' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Fluxo antigo alterado';END IF;
 BEGIN
  PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
  RAISE EXCEPTION 'Canal indevido aceito';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Execução independente do coletor%' THEN RAISE;END IF;END;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'ACOUGUE');
 dados:=jsonb_build_object('designacao_id',did::text,'item_id','70');
 r:=public.bigmais_exp_acougue_v1(uid,sess,'buscar',dados||jsonb_build_object('codigo','39487'),'ACOUGUE');
 IF r->'produtos'->0->>'sku' IS DISTINCT FROM '39487' THEN RAISE EXCEPTION 'Busca não encaminhada';END IF;
 r:=public.bigmais_exp_acougue_v1(uid,sess,'baixar',dados||jsonb_build_object('quantidade','0','motivo','Indisponível','sugestao','39487','quantidade_sugestao','','observacao_sugestao',''),'ACOUGUE');sid:=(r->>'sugestao_id')::bigint;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'decidir_sugestao',dados||jsonb_build_object('sugestao_id',sid::text,'decisao','APROVADA','quantidade_autorizada','1','observacao_autorizada','Moído'),'GESTAO');
 SELECT decisao_em INTO dt FROM bigmais_exp.producao_acougue_sugestoes WHERE id=sid;
 -- SKU incluído no pedido real: não pode ser enviado novamente, inclusive com quantidade divergente.
 UPDATE bigmais_exp.pedidos SET status_origem='EM SEPARACAO' WHERE id=12;
 INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade,item_incluido) VALUES(73,12,'39487','00016391','Alternativa incluída','ACOUGUE',1,'KG',true);
 BEGIN
  PERFORM bigmais_exp.producao_designar_rascunho_v2(uid,sess,uid,'9','ROTA 13','ACOUGUE',ARRAY[73]::bigint[],'00000000-0000-4000-8000-000000000073');
  RAISE EXCEPTION 'Duplicação aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Itens indisponíveis, incompatíveis ou já designados%' THEN RAISE;END IF;END;
 -- Criação normal já exclui item_incluido. Exercitar o gatilho diretamente
 -- como defesa adicional para outros caminhos internos de criação.
 BEGIN
  INSERT INTO bigmais_exp.producao_designacoes(loja_id,separador_auth_id,rota_retirada,departamento) VALUES('9',uid,'ROTA 13','ACOUGUE') RETURNING id INTO tentativa;
  INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade,revisao_origem) VALUES(tentativa,73,1,'KG','rev');
  RAISE EXCEPTION 'Duplicação aceita pelo gatilho';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Produto incluído corresponde a alternativa%' THEN RAISE;END IF;END;
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE item_id=73) THEN RAISE EXCEPTION 'Designação duplicada persistiu';END IF;
 -- O mesmo SKU normal de outro pedido não é bloqueado.
 INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade,item_incluido) VALUES(74,14,'39487','00016391','Outro pedido','ACOUGUE',1,'KG',false);
 PERFORM bigmais_exp.producao_designar_rascunho_v2(uid,sess,uid,'9','ROTA 07','ACOUGUE',ARRAY[74]::bigint[],'00000000-0000-4000-8000-000000000074');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'resolver',dados||jsonb_build_object('sugestao_id',sid::text,'situacao','PREPARADO','decisao_em',dt),'ACOUGUE');
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=13;
 r:=public.bigmais_exp_acougue_v1(uid,sess,'listar',jsonb_build_object('pedido','1013'),'GESTAO');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='71';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_pk' IS DISTINCT FROM '13' THEN RAISE EXCEPTION 'Gestão não reconheceu cancelamento';END IF;
 r:=public.bigmais_exp_acougue_v1(uid,sess,'retirar_pedido',jsonb_build_object('designacao_id',did::text,'pedido_pk','13','motivo','Cancelado','confirmacao',true),'GESTAO');
 IF r->>'modo' IS DISTINCT FROM 'PEDIDO_RETIRADO' OR r->>'homologacao' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Retirada não confirmada';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'ACOUGUE');
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=did) THEN RAISE EXCEPTION 'Cópia de envio modificada';END IF;
 IF has_function_privilege('anon','public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)','EXECUTE') OR NOT has_function_privilege('service_role','public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)','EXECUTE') THEN RAISE EXCEPTION 'Grants do RPC alterados';END IF;
 RAISE NOTICE 'OK: RPC real, fluxo legado, separação de canais, sugestão, duplicidade, gestão e retirada';
END $$;
