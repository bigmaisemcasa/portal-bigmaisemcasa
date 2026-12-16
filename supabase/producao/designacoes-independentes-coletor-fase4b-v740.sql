-- Fase 4B: operações convencionais sobre a designação independente.
-- CANDIDATA: somente homologação; não aplicar enquanto os demais fluxos não estiverem prontos.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE FUNCTION bigmais_exp.producao_coletor_operar_v740(p_auth_id uuid,p_session_id uuid,p_operacao text,p_dados jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE v_id bigint;v_item_id bigint;v_d bigmais_exp.producao_designacoes%ROWTYPE;
 v_item jsonb;v_result jsonb;v_q numeric;v_motivo text;v_sug jsonb;v_codigo text;v_catalogo jsonb;
 v_final timestamptz;v_bloco text;v_sku_balanca text;v_dv integer;v_erro_sug text;
BEGIN
 IF coalesce(p_operacao,'') NOT IN ('abrir','iniciar','concluir','baixar','corrigir','sugerir','finalizar','conciliar','finalizar_revisao')
  OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR octet_length(p_dados::text)>60000 THEN RAISE EXCEPTION 'Requisição inválida';END IF;
 -- Mesma trava das rotinas de criação, importação, retirada e execução.
 PERFORM pg_advisory_xact_lock(6192026,2);
 v_result:=bigmais_exp.producao_coletor_envios_v740(p_auth_id,p_session_id);
 IF p_operacao IN ('conciliar','finalizar_revisao') THEN
  -- A cópia de envio não entra em revisão comercial. Nunca use a conciliação
  -- de origem antiga para sobrescrever uma divergência física de um envio selado.
  RAISE EXCEPTION 'Designação independente: preserve a fila local e confira o registro físico na gestão';
 END IF;
 IF coalesce(p_dados->>'designacao_id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Designação inválida';END IF;
 v_id:=(p_dados->>'designacao_id')::bigint;
 SELECT * INTO v_d FROM bigmais_exp.producao_designacoes WHERE id=v_id FOR UPDATE;
 IF NOT FOUND OR v_d.separador_auth_id IS DISTINCT FROM p_auth_id OR v_d.situacao IS DISTINCT FROM 'RASCUNHO'
  OR v_d.canal_inicio='ACOUGUE' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'designacao_id'=v_id::text)
  THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Designação indisponível para este separador';END IF;
 IF p_operacao IN ('abrir','finalizar') THEN
  IF (p_dados-ARRAY['designacao_id'])<>'{}' THEN RAISE EXCEPTION 'Campos inesperados';END IF;
  IF p_operacao='finalizar' AND v_d.finalizado_em IS NOT NULL AND v_d.canal_inicio='COLETOR' THEN
   RETURN jsonb_build_object('modo','FINALIZACAO','homologacao',true,'designacao_id',v_id::text,'finalizado_em',v_d.finalizado_em);
  END IF;
  IF v_d.finalizado_em IS NOT NULL THEN RAISE EXCEPTION 'Designação encerrada';END IF;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'designacao_id'=v_id::text
   AND x->>'pedido_retirado' IS DISTINCT FROM 'true' AND x->>'situacao_separacao' IN ('DESIGNADO','EM_SEPARACAO','SEPARADO','DIVERGENCIA'))
   THEN RAISE EXCEPTION 'Sem pedidos restantes; consulte a gestão';END IF;
  IF p_operacao='abrir' THEN
   UPDATE bigmais_exp.producao_designacoes SET canal_inicio='COLETOR',iniciado_coletor_em=coalesce(iniciado_coletor_em,clock_timestamp()) WHERE id=v_id;
   RETURN jsonb_build_object('modo','ABERTURA','homologacao',true,'designacao_id',v_id::text);
  END IF;
  IF v_d.canal_inicio IS DISTINCT FROM 'COLETOR' OR v_d.iniciado_coletor_em IS NULL THEN RAISE EXCEPTION 'Abra a designação antes de operar';END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'designacao_id'=v_id::text AND x->>'pedido_retirado' IS DISTINCT FROM 'true' AND (x->>'situacao_separacao' NOT IN ('SEPARADO','DIVERGENCIA') OR x->>'concluido_em' IS NULL OR x->>'quantidade_separada' IS NULL))
   OR EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes z WHERE z.designacao_id=v_id AND z.situacao='PENDENTE' AND NOT bigmais_exp.producao_pedido_retirado_v740(v_id,z.item_id))
   THEN RAISE EXCEPTION 'Existem itens ou sugestões pendentes';END IF;
  v_final:=clock_timestamp();
  -- Congelar o resultado antes do gatilho legado de encerramento.
  UPDATE bigmais_exp.producao_designacao_itens di SET registro_encerramento=
   (x-ARRAY['alertas_origem','registro_encerramento'])||jsonb_build_object('reconstituido',false,'capturado_em',v_final,'finalizado_em',v_final,
    'historico_retiradas',di.historico_retiradas,'conciliacoes_fisicas',jsonb_array_length(di.historico_conciliacoes))
  FROM jsonb_array_elements(v_result->'itens') x
  WHERE di.designacao_id=v_id AND x->>'designacao_id'=v_id::text AND x->>'item_id'=di.item_id::text AND di.registro_encerramento IS NULL;
  UPDATE bigmais_exp.producao_designacoes SET finalizado_em=v_final,finalizado_por=p_auth_id WHERE id=v_id;
  RETURN jsonb_build_object('modo','FINALIZACAO','homologacao',true,'designacao_id',v_id::text,'finalizado_em',v_final);
 END IF;
 IF v_d.finalizado_em IS NOT NULL OR v_d.canal_inicio IS DISTINCT FROM 'COLETOR' OR v_d.iniciado_coletor_em IS NULL THEN RAISE EXCEPTION 'Abra uma designação vigente antes de operar';END IF;
 IF coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}$' OR (p_dados-ARRAY['designacao_id','item_id','quantidade','motivo','sugestao','codigo','revisao'])<>'{}' THEN RAISE EXCEPTION 'Item inválido';END IF;
 v_item_id:=(p_dados->>'item_id')::bigint;
 SELECT x INTO v_item FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'item_id'=v_item_id::text AND x->>'designacao_id'=v_id::text;
 IF v_item IS NULL OR v_item->>'pedido_retirado'='true' OR v_item->>'origem_superada'='true' OR v_item->>'situacao_separacao' NOT IN ('DESIGNADO','EM_SEPARACAO','SEPARADO','DIVERGENCIA') THEN RAISE EXCEPTION 'Item indisponível ou pedido retirado';END IF;
 IF p_operacao='corrigir' AND v_item->>'situacao_separacao' NOT IN ('SEPARADO','DIVERGENCIA') THEN RAISE EXCEPTION 'Correção indisponível';END IF;
 -- Reutilização literal da validação de catálogo, quantidades, revisão e gravação
 -- do coletor 7.3.0; a variável v_item vem exclusivamente da cópia de envio.
  IF p_operacao IN ('sugerir','baixar','corrigir') THEN
   IF p_operacao='sugerir' THEN
    IF (p_dados-ARRAY['designacao_id','item_id','codigo'])<>'{}' THEN RAISE EXCEPTION 'Campos inesperados';END IF;
    IF v_item->>'finalizado_em' IS NOT NULL OR v_item->>'situacao_separacao' NOT IN ('DESIGNADO','EM_SEPARACAO','SEPARADO','DIVERGENCIA') THEN RAISE EXCEPTION 'Sugestão indisponível';END IF;
    v_codigo:=btrim(coalesce(p_dados->>'codigo',''));
   ELSE
    IF (p_dados-CASE WHEN p_operacao='corrigir' THEN ARRAY['designacao_id','item_id','quantidade','motivo','sugestao','revisao'] ELSE ARRAY['designacao_id','item_id','quantidade','motivo','sugestao'] END)<>'{}' OR jsonb_typeof(p_dados->'sugestao') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Campos inesperados';END IF;
    v_codigo:=btrim(p_dados->>'sugestao');
   END IF;
   IF length(v_codigo)>64 THEN RAISE EXCEPTION 'Código inválido';END IF;
   IF v_codigo<>'' THEN
    -- Catálogo oficial. Prioridade ao código completo (SKU/EAN).
    -- Etiqueta de balança: 2 + 6 de identificação + 5 variáveis + DV.
    -- O campo variável não representa uma quantidade confiável.
    v_bloco:=NULL;v_sku_balanca:=NULL;
    IF v_codigo ~ '^2[0-9]{12}$' AND bigmais_exp.producao_piloto_real_ativo() THEN
     SELECT (10-(sum(substring(v_codigo from n for 1)::int * CASE WHEN n%2=0 THEN 3 ELSE 1 END)%10))%10 INTO v_dv FROM generate_series(1,12) n;
     IF v_dv=substring(v_codigo from 13 for 1)::int THEN
      v_bloco:=substring(v_codigo from 2 for 6);
     END IF;
    END IF;
    WITH catalogo AS (
     SELECT pr.sku,pr.ean,pr.descricao,CASE pr.unidade WHEN 'PESO' THEN 'KG' ELSE 'UN' END AS unidade,
     CASE WHEN pr.sku=v_codigo OR pr.ean=v_codigo THEN 1
     WHEN pr.ean ~ '^[0-9]{8,14}$' AND v_codigo ~ '^[0-9]{8,14}$' AND ltrim(pr.ean,'0')<>'' AND ltrim(pr.ean,'0')=ltrim(v_codigo,'0') THEN 2
     WHEN v_bloco IS NOT NULL AND pr.unidade='PESO' AND (pr.ean=v_bloco OR (pr.ean~'^[0-9]+$' AND length(ltrim(pr.ean,'0')) BETWEEN 2 AND 6 AND ltrim(substring(v_bloco from 1 for 5),'0')<>'' AND ltrim(left(pr.ean,-1),'0')=ltrim(substring(v_bloco from 1 for 5),'0'))) THEN 3 END AS prioridade
     FROM bigmais_exp.produtos pr
     WHERE bigmais_exp.producao_piloto_real_ativo() AND pr.unidade IN ('PESO','UNIDADE') AND pr.sku~'^[0-9]{1,32}$'
     AND NOT (pr.sku BETWEEN '990001' AND '990035' AND length(pr.sku)=6)
    ), encontrados AS (
     SELECT sku,ean,descricao,unidade FROM catalogo WHERE prioridade=(SELECT min(prioridade) FROM catalogo)
    )
    SELECT coalesce(jsonb_agg(to_jsonb(c)),'[]') INTO v_catalogo FROM encontrados c;
    -- Sugestão apenas informativa: KG/UN podem diferir, sem conversão ou alteração do pedido.
    v_erro_sug:=CASE
     WHEN jsonb_array_length(v_catalogo)>1 THEN 'AMBIGUO'
     WHEN jsonb_array_length(v_catalogo)=0 THEN CASE
      WHEN v_codigo ~ '^2[0-9]{12}$' AND bigmais_exp.producao_piloto_real_ativo() AND v_dv IS DISTINCT FROM substring(v_codigo from 13 for 1)::int THEN 'DV_INVALIDO'
      WHEN v_codigo ~ '^2[0-9]{12}$' THEN 'SEM_VINCULO'
      ELSE 'NAO_LOCALIZADO' END
     WHEN v_catalogo->0->>'sku'=v_item->>'sku' THEN 'MESMO_PRODUTO'
     ELSE NULL END;
    IF v_erro_sug IS NOT NULL THEN
     IF p_operacao='sugerir' THEN RETURN jsonb_build_object('modo','SUGESTAO','homologacao',true,'produto',NULL,'motivo',v_erro_sug);END IF;
     RAISE EXCEPTION 'Sugestão inválida';
    END IF;
    v_sug:=v_catalogo->0;
   END IF;
   IF p_operacao='sugerir' THEN
    IF v_sug IS NULL OR v_item->>'finalizado_em' IS NOT NULL OR v_item->>'situacao_separacao' NOT IN ('DESIGNADO','EM_SEPARACAO','SEPARADO','DIVERGENCIA') THEN RAISE EXCEPTION 'Sugestão indisponível';END IF;
    RETURN jsonb_build_object('modo','SUGESTAO','homologacao',true,'produto',v_sug);
   END IF;
  END IF;
  IF p_operacao='iniciar' THEN
   IF (p_dados-ARRAY['designacao_id','item_id'])<>'{}' THEN RAISE EXCEPTION 'Campos inesperados';END IF;
   IF v_item->>'situacao_separacao'='DESIGNADO' THEN
    UPDATE bigmais_exp.producao_designacao_itens SET iniciado_em=clock_timestamp(),iniciado_por=p_auth_id WHERE designacao_id=v_id AND item_id=v_item_id AND ativo AND iniciado_em IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Início não confirmado';END IF;
   ELSIF v_item->>'situacao_separacao'<>'EM_SEPARACAO' THEN RAISE EXCEPTION 'Item já concluído';END IF;
  ELSE
   IF p_operacao='concluir' AND (p_dados-ARRAY['designacao_id','item_id','quantidade','motivo'])<>'{}' THEN RAISE EXCEPTION 'Campos inesperados';END IF;
   IF jsonb_typeof(p_dados->'quantidade') IS DISTINCT FROM 'string' OR coalesce(p_dados->>'quantidade','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?$' OR jsonb_typeof(p_dados->'motivo') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Quantidade ou motivo inválido';END IF;
   v_q:=(p_dados->>'quantidade')::numeric;v_motivo:=nullif(btrim(p_dados->>'motivo'),'');
   IF (v_item->>'unidade_designada'<>'KG' AND v_q>(v_item->>'quantidade_designada')::numeric) OR (v_item->>'unidade_designada'='UN' AND v_q<>trunc(v_q)) OR coalesce(length(v_motivo),0)>300 THEN RAISE EXCEPTION 'Confira a quantidade';END IF;
   IF v_sug IS NOT NULL AND v_q>=(v_item->>'quantidade_designada')::numeric THEN RAISE EXCEPTION 'Sugestão somente em divergência';END IF;
   IF p_operacao='corrigir' THEN
    IF jsonb_typeof(p_dados->'revisao') IS DISTINCT FROM 'string' OR coalesce(p_dados->>'revisao','') !~ '^[0-9]{1,9}$' OR p_dados->>'revisao' IS DISTINCT FROM v_item->>'revisao_execucao' THEN RAISE EXCEPTION 'Registro atualizado, consulte novamente';END IF;
    IF (v_item->>'quantidade_separada')::numeric IS DISTINCT FROM v_q OR v_item->>'motivo_divergencia' IS DISTINCT FROM v_motivo OR v_item->>'sugestao_sku' IS DISTINCT FROM v_sug->>'sku' THEN
     UPDATE bigmais_exp.producao_designacao_itens SET historico_correcoes=historico_correcoes||jsonb_build_array(jsonb_build_object('em',clock_timestamp(),'por',p_auth_id,'revisao',revisao_execucao,'anterior',jsonb_build_object('quantidade',quantidade_separada,'motivo',motivo_divergencia,'sku',sugestao_sku,'ean',sugestao_ean,'descricao',sugestao_descricao),'novo',jsonb_build_object('quantidade',v_q,'motivo',v_motivo,'sku',v_sug->>'sku','ean',v_sug->>'ean','descricao',v_sug->>'descricao'))),revisao_execucao=revisao_execucao+1,quantidade_separada=v_q,motivo_divergencia=v_motivo,sugestao_sku=v_sug->>'sku',sugestao_ean=v_sug->>'ean',sugestao_descricao=v_sug->>'descricao' WHERE designacao_id=v_id AND item_id=v_item_id AND ativo AND concluido_em IS NOT NULL AND revisao_execucao=(p_dados->>'revisao')::int;
     IF NOT FOUND THEN RAISE EXCEPTION 'Registro atualizado, consulte novamente';END IF;
    END IF;
    RETURN jsonb_build_object('modo','EXECUCAO','homologacao',true,'designacao_id',v_id::text,'item_id',v_item_id::text);
   END IF;
   IF p_operacao='baixar' AND v_item->>'situacao_separacao'='DESIGNADO' THEN
    UPDATE bigmais_exp.producao_designacao_itens SET iniciado_em=clock_timestamp(),iniciado_por=p_auth_id WHERE designacao_id=v_id AND item_id=v_item_id AND ativo AND iniciado_em IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Início não confirmado';END IF;
    v_item:=jsonb_set(v_item,'{situacao_separacao}','"EM_SEPARACAO"');
   END IF;
   IF v_item->>'situacao_separacao'='EM_SEPARACAO' THEN
    UPDATE bigmais_exp.producao_designacao_itens SET concluido_em=clock_timestamp(),concluido_por=p_auth_id,quantidade_separada=v_q,motivo_divergencia=v_motivo,sugestao_sku=v_sug->>'sku',sugestao_ean=v_sug->>'ean',sugestao_descricao=v_sug->>'descricao' WHERE designacao_id=v_id AND item_id=v_item_id AND ativo AND iniciado_em IS NOT NULL AND concluido_em IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Conclusão não confirmada';END IF;
   ELSIF v_item->>'situacao_separacao' NOT IN ('SEPARADO','DIVERGENCIA') OR (v_item->>'quantidade_separada')::numeric IS DISTINCT FROM v_q OR v_item->>'motivo_divergencia' IS DISTINCT FROM v_motivo OR v_item->>'sugestao_sku' IS DISTINCT FROM v_sug->>'sku' THEN RAISE EXCEPTION 'Inicie o item ou confira o registro já concluído';END IF;
  END IF;
  RETURN jsonb_build_object('modo','EXECUCAO','homologacao',true,'designacao_id',v_id::text,'item_id',v_item_id::text);
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_coletor_operar_v740(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;

-- Integração ao RPC já usado pelo handler, sem expor função nova aos clientes.
DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'::regprocedure) INTO f;
 antigo:=$a$IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes d WHERE d.canal_inicio='ACOUGUE') THEN$a$;
 novo:=$b$IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes d WHERE d.canal_inicio='ACOUGUE') AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1) THEN$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Desvio no fallback do coletor';END IF;
 f:=replace(f,antigo,novo);
 antigo:=$a$   produtos:=produtos||(item->'itens');
  END IF;$a$;
 novo:=$b$   produtos:=produtos||(item->'itens');
  ELSIF p_canal='COLETOR' THEN
   item:=bigmais_exp.producao_coletor_envios_v740(p_auth_id,p_session_id);
   IF jsonb_typeof(item->'itens') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Lista independente inválida';END IF;
   produtos:=produtos||(item->'itens');
  END IF;$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Desvio na lista do coletor';END IF;
 f:=replace(f,antigo,novo);
 antigo:=$a$IF p_canal='COLETOR' THEN RAISE EXCEPTION 'Execução independente do coletor ainda não habilitada';END IF;$a$;
 novo:=$b$IF p_canal='COLETOR' THEN RETURN bigmais_exp.producao_coletor_operar_v740(p_auth_id,p_session_id,p_operacao,p_dados);END IF;$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Desvio no despacho do coletor';END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;
COMMIT;
