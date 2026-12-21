-- Registro da definição de produção após atualização pontual do catálogo de etiquetas.
-- Preserva autorização, histórico, revisão e fluxo operacional existentes.
CREATE OR REPLACE FUNCTION bigmais_exp.producao_coletor_operar_v740(p_auth_id uuid, p_session_id uuid, p_operacao text, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
     WHEN v_bloco IS NOT NULL AND pr.unidade IN ('PESO','UNIDADE') AND (pr.ean=v_bloco OR (pr.ean~'^[0-9]+$' AND length(ltrim(pr.ean,'0')) BETWEEN 2 AND 6 AND ltrim(substring(v_bloco from 1 for 5),'0')<>'' AND ltrim(left(pr.ean,-1),'0')=ltrim(substring(v_bloco from 1 for 5),'0'))) THEN 3 END AS prioridade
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
END $function$


CREATE OR REPLACE FUNCTION public.bigmais_exp_producao_coletor_v1(p_auth_id uuid, p_session_id uuid, p_operacao text, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_rev bigint;v_result jsonb;v_ids bigint[];v_chave uuid;v_sep uuid;v_id bigint;v_d bigmais_exp.producao_designacoes%ROWTYPE;v_item jsonb;v_q numeric;v_motivo text;v_item_id bigint;v_sug jsonb;v_codigo text;v_catalogo jsonb;v_final timestamptz;v_bloco text;v_sku_balanca text;v_dv integer;v_erro_sug text;v_conciliar boolean:=false;v_antes jsonb;v_chave_conc uuid;v_payload jsonb;v_estado text;v_fisico jsonb;v_encerrar_revisao boolean:=false;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_identidades_separacao_v1 a JOIN auth.sessions s ON s.user_id=a.auth_id WHERE a.auth_id=p_auth_id AND s.id=p_session_id AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) AND a.ativo) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso não autorizado';END IF;
 IF p_operacao NOT IN ('listar','iniciar','concluir','baixar','sugerir','finalizar','corrigir','abrir','conciliar','finalizar_revisao') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação não autorizada';END IF;
 IF jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR octet_length(p_dados::text)>60000 THEN RAISE EXCEPTION 'Requisição inválida';END IF;
 IF NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação oficial não habilitada';END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 SELECT coalesce(max(id),0) INTO v_rev FROM bigmais_exp.importacoes_pedidos WHERE status='CONCLUIDA';
 -- Operação própria do coletor: baixa física anterior à alteração, com comparação otimista e auditoria.
 IF p_operacao='conciliar' THEN
  IF (p_dados-ARRAY['acao','antes','chave','registro'])<>'{}' OR p_dados->>'acao' NOT IN ('baixar','corrigir') OR jsonb_typeof(p_dados->'antes') IS DISTINCT FROM 'array' OR jsonb_array_length(p_dados->'antes')<>12 OR jsonb_typeof(p_dados->'registro') IS DISTINCT FROM 'object' OR coalesce(p_dados->>'chave','') !~ '^[a-fA-F0-9-]{36}$' THEN RAISE EXCEPTION 'Conciliação inválida';END IF;
  v_conciliar:=true;v_antes:=p_dados->'antes';v_chave_conc:=(p_dados->>'chave')::uuid;v_payload:=p_dados;p_operacao:=p_dados->>'acao';p_dados:=p_dados->'registro';
 END IF;
 IF p_operacao='finalizar_revisao' THEN
  IF (p_dados-ARRAY['designacao_id','antes'])<>'{}' OR jsonb_typeof(p_dados->'antes') IS DISTINCT FROM 'array' OR jsonb_array_length(p_dados->'antes') NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Encerramento inválido';END IF;
  v_encerrar_revisao:=true;v_antes:=p_dados->'antes';p_operacao:='finalizar';p_dados:=p_dados-'antes';
 END IF;
 IF p_operacao='listar' THEN
  IF p_dados<>'{}'::jsonb THEN
   IF (p_dados-ARRAY['monitor'])<>'{}'::jsonb OR jsonb_typeof(p_dados->'monitor') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Campos inesperados';END IF;
   -- Telemetria opcional, separada da autorização e dos registros de separação.
   IF ((p_dados->'monitor')-ARRAY['equipamento','revisao','pendentes','falha'])='{}'::jsonb
    AND coalesce(p_dados->'monitor'->>'equipamento','') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    AND jsonb_typeof(p_dados->'monitor'->'revisao')='number'
    AND coalesce(p_dados->'monitor'->>'revisao','') ~ '^[0-9]{2,4}$'
    AND jsonb_typeof(p_dados->'monitor'->'falha')='boolean'
    AND (p_dados->'monitor'->'pendentes'='null'::jsonb OR
     (jsonb_typeof(p_dados->'monitor'->'pendentes')='number' AND coalesce(p_dados->'monitor'->>'pendentes','') ~ '^[0-9]{1,4}$'))
    THEN
    BEGIN
     INSERT INTO bigmais_exp.producao_coletores_monitor_v1(sessao_id,equipamento,revisao,pendentes,ultima_comunicacao,ultima_falha)
     SELECT p_session_id,(m->>'equipamento')::uuid,(m->>'revisao')::integer,(m->>'pendentes')::integer,clock_timestamp(),CASE WHEN (m->>'falha')::boolean THEN clock_timestamp() END
     FROM (SELECT p_dados->'monitor' m) v
     WHERE (m->>'revisao')::integer BETWEEN 39 AND 9999 AND ((m->>'pendentes') IS NULL OR (m->>'pendentes')::integer BETWEEN 0 AND 2000)
     ON CONFLICT(sessao_id) DO UPDATE SET equipamento=excluded.equipamento,revisao=excluded.revisao,pendentes=excluded.pendentes,
      ultima_comunicacao=excluded.ultima_comunicacao,ultima_falha=coalesce(excluded.ultima_falha,producao_coletores_monitor_v1.ultima_falha)
     WHERE producao_coletores_monitor_v1.ultima_comunicacao<clock_timestamp()-interval '10 seconds';
    EXCEPTION WHEN foreign_key_violation OR check_violation OR insufficient_privilege THEN NULL;
    END;
   END IF;
  END IF;
  WITH base AS (
   SELECT i.id::text item_id,p.loja_id,'Loja '||l.numero||' - '||l.nome loja,p.pedido_id,p.pedido_erp,p.data_prevista,p.status_origem,p.modalidade,CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END rota,p.turno,
   i.sku,i.ean,i.descricao,i.departamento,i.unidade,i.qtd_original,i.qtd_origem,i.valor_origem::text valor_origem,i.preco_venda::text preco_venda,bigmais_exp.producao_piloto_real_ativo() piloto_real,i.item_incluido,i.item_ajustado,i.item_cortado,i.observacao,
   di.designacao_id::text designacao_id,d.modo_separacao modo_separacao,d.separador_auth_id::text separador_id,a.nome separador,di.quantidade quantidade_designada,di.unidade unidade_designada,di.iniciado_em,di.concluido_em,di.quantidade_separada,di.motivo_divergencia,di.sugestao_sku,di.sugestao_ean,di.sugestao_descricao,d.finalizado_em,d.iniciado_coletor_em,di.revisao_execucao,(di.concluido_por=d.separador_auth_id) concluido_pelo_separador,
   di.origem_superada,di.complemento_de::text complemento_de,di.saldo_anterior,di.alvo_origem,(coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0)) saldo_separado_acumulado,md5(jsonb_build_array(to_jsonb(i)-ARRAY['atualizado_em','preco_venda','valor_original','valor_origem','desconto'],p.status_origem,p.loja_id,p.rota,p.modalidade,p.data_prevista)::text) revisao_conferencia,
   di.retirado_acumulado,di.alvo_conferido,di.revisao_conferida,di.historico_retiradas,jsonb_array_length(di.historico_conciliacoes) conciliacoes_fisicas,di.registro_encerramento,
   CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL AND (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0))>0) OR (di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.complemento_de IS NULL AND di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1))) THEN 'CONFERIR' WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND (p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND di.iniciado_em IS NULL AND di.concluido_em IS NULL AND di.complemento_de IS NULL AND d.situacao='RASCUNHO' THEN 'LIBERAR' WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL THEN 'CONFERIR' ELSE NULL END acao_retirada,
   CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL AND (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0))>0) OR (di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.complemento_de IS NULL AND di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1))) THEN (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0)) WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL THEN greatest(0,(coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0))-(CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)) WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND (p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND di.iniciado_em IS NULL AND di.concluido_em IS NULL AND di.complemento_de IS NULL AND d.situacao='RASCUNHO' THEN 0 ELSE NULL END quantidade_retirar,
   CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL AND (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0))>0) OR (di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.complemento_de IS NULL AND di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1))) THEN 0::numeric WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL OR di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND (p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND di.iniciado_em IS NULL AND di.concluido_em IS NULL AND di.complemento_de IS NULL AND d.situacao='RASCUNHO' THEN (CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END) ELSE NULL END alvo_retirada,
   CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0
   AND i.qtd_origem>coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade) AND i.qtd_origem>(coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0))
   AND di.sugestao_sku IS NULL AND (i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade')
   AND a.ativo IS TRUE AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)
   THEN i.qtd_origem-(coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0)) ELSE NULL END quantidade_complementar,
   CASE WHEN d.finalizado_em IS NOT NULL AND di.item_id IS NOT NULL AND d.situacao='RASCUNHO' THEN
     coalesce(di.registro_encerramento->>'situacao_separacao',CASE WHEN di.concluido_em IS NULL OR di.quantidade_separada IS NULL THEN 'NAO_ELEGIVEL' WHEN di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END)
   WHEN di.origem_superada AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL THEN CASE WHEN (di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade)) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END
   WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND di.complemento_de IS NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (d.finalizado_em IS NOT NULL OR (a.ativo IS TRUE AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome))) AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND i.item_cortado IS NOT TRUE AND i.item_ajustado IS TRUE AND i.qtd_origem>0 AND di.quantidade_separada=i.qtd_origem AND di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL) THEN 'SEPARADO'
   WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND di.complemento_de IS NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (d.finalizado_em IS NOT NULL OR (a.ativo IS TRUE AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome))) AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.quantidade_separada=0 AND ((i.item_cortado IS TRUE AND i.qtd_origem=0) OR (i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku))) THEN 'DIVERGENCIA'
   WHEN di.item_id IS NOT NULL AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL AND di.revisao_conferida=md5(jsonb_build_array(to_jsonb(i)-ARRAY['atualizado_em','preco_venda','valor_original','valor_origem','desconto'],p.status_origem,p.loja_id,p.rota,p.modalidade,p.data_prevista)::text) AND di.revisao_origem=md5((to_jsonb(i)-'atualizado_em')::text) THEN CASE WHEN (di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade)) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END
   WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL) OR (di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1 AND NOT EXISTS (SELECT 1 FROM bigmais_exp.pedidos_itens sub JOIN bigmais_exp.producao_designacao_itens si ON si.item_id=sub.id AND si.ativo WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND si.concluido_em IS NULL))) AND di.complemento_de IS NULL AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE')) THEN 'DIVERGENCIA'
   WHEN di.item_id IS NOT NULL AND di.alvo_conferido IS NOT NULL AND p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)<>di.alvo_conferido THEN 'REVISAR'
   WHEN di.item_id IS NOT NULL AND (di.revisao_origem<>md5((to_jsonb(i)-'atualizado_em')::text) OR a.ativo IS NOT TRUE OR NOT bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome) OR d.loja_id<>p.loja_id OR (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END) IS DISTINCT FROM i.departamento OR (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END OR (p.status_origem NOT IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND NOT (di.concluido_em IS NOT NULL AND p.status_origem IN ('EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE'))) OR p.arquivo_id IS NOT NULL) THEN 'REVISAR'
   WHEN di.concluido_em IS NOT NULL THEN CASE WHEN (di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade)) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END
   WHEN di.iniciado_em IS NOT NULL THEN 'EM_SEPARACAO'
   WHEN di.item_id IS NOT NULL THEN 'DESIGNADO'
   WHEN di.item_id IS NULL AND i.item_incluido IS TRUE AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') THEN 'SEPARADO'
   WHEN p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.qtd_origem>0 AND i.item_cortado IS NOT TRUE AND i.departamento IS NOT NULL AND btrim(i.departamento)<>'' AND (p.modalidade='RETIRADA' OR nullif(btrim(p.rota),'') IS NOT NULL) THEN 'PENDENTE'
   ELSE 'NAO_ELEGIVEL' END situacao_separacao
   FROM bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk JOIN bigmais_exp.lojas l ON l.id=p.loja_id JOIN bigmais_exp.importacoes_pedidos imp ON imp.id=p.ultima_importacao_id AND imp.status='CONCLUIDA'
   LEFT JOIN bigmais_exp.producao_designacao_itens di ON di.item_id=i.id AND di.ativo LEFT JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id LEFT JOIN bigmais_exp.producao_identidades_separacao_v1 a ON a.auth_id=d.separador_auth_id
   WHERE di.ativo AND a.ativo IS TRUE AND d.loja_id=ANY(a.lojas_adicionais) AND p.loja_id=ANY(a.lojas_adicionais) AND d.separador_auth_id=p_auth_id AND d.situacao='RASCUNHO' AND p.arquivo_id IS NULL AND (bigmais_exp.producao_piloto_real_ativo() AND bigmais_exp.producao_lote_piloto_v1(imp.resumo,p.loja_id))
  )
  SELECT jsonb_build_object('modo','DEPARTAMENTOS','homologacao',true,'revisao',v_rev::text,
    'itens',(SELECT coalesce(jsonb_agg(to_jsonb(b) ORDER BY b.loja_id,b.departamento,b.rota,b.pedido_id,b.sku),'[]') FROM base b),
    'colaboradores','[]'::jsonb,'designacoes','[]'::jsonb)
 INTO v_result;
  v_result:=bigmais_exp.producao_projetar_envios_v731(v_result,true);
  RETURN v_result;
 ELSIF p_operacao='abrir' THEN
  IF (p_dados-ARRAY['designacao_id'])<>'{}' OR coalesce(p_dados->>'designacao_id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Designação inválida';END IF;
  v_id:=(p_dados->>'designacao_id')::bigint;
  v_result:=public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,'listar','{}');
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'designacao_id'=v_id::text AND x->>'situacao_separacao' IN ('DESIGNADO','EM_SEPARACAO','SEPARADO','DIVERGENCIA')) THEN RAISE EXCEPTION 'Designação indisponível';END IF;
  UPDATE bigmais_exp.producao_designacoes SET iniciado_coletor_em=coalesce(iniciado_coletor_em,clock_timestamp()) WHERE id=v_id AND separador_auth_id=p_auth_id AND situacao='RASCUNHO' AND finalizado_em IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Designação indisponível';END IF;
  RETURN jsonb_build_object('modo','ABERTURA','homologacao',true,'designacao_id',v_id::text);
 ELSIF p_operacao='finalizar' THEN
  IF (p_dados-ARRAY['designacao_id'])<>'{}' OR coalesce(p_dados->>'designacao_id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Designação inválida';END IF;
  v_id:=(p_dados->>'designacao_id')::bigint;
  v_result:=public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,'listar','{}');
  SELECT count(*) INTO v_item_id FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND ativo;
  IF v_encerrar_revisao THEN
   IF v_item_id=0 OR v_item_id<>jsonb_array_length(v_antes) OR v_item_id<>(SELECT count(*) FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'designacao_id'=v_id::text AND x->>'concluido_em' IS NOT NULL AND x->>'finalizado_em' IS NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements(v_antes) a WHERE a=jsonb_build_array(x->>'designacao_id',x->>'item_id',x->>'sku',x->>'pedido_id',x->>'unidade_designada',(x->>'quantidade_designada')::numeric,CASE WHEN x->>'situacao_separacao'<>'REVISAR' THEN x->>'situacao_separacao' WHEN x->>'concluido_em' IS NOT NULL THEN CASE WHEN (x->>'quantidade_separada')::numeric>=(x->>'quantidade_designada')::numeric THEN 'SEPARADO' ELSE 'DIVERGENCIA' END WHEN x->>'iniciado_em' IS NOT NULL THEN 'EM_SEPARACAO' ELSE 'DESIGNADO' END,(x->>'quantidade_separada')::numeric,coalesce(x->>'motivo_divergencia',''),coalesce(x->>'sugestao_sku',''),coalesce((x->>'revisao_execucao')::int,0),x->>'finalizado_em' IS NOT NULL))) OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'designacao_id'=v_id::text AND x->>'situacao_separacao'='REVISAR') THEN RAISE EXCEPTION 'Existem registros pendentes ou alterados; atualize a conferência';END IF;
  ELSIF v_item_id=0 OR v_item_id<>(SELECT count(*) FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'designacao_id'=v_id::text AND x->>'situacao_separacao' IN ('SEPARADO','DIVERGENCIA')) THEN RAISE EXCEPTION 'Existem itens pendentes ou em revisão';END IF;
  UPDATE bigmais_exp.producao_designacoes SET finalizado_em=coalesce(finalizado_em,clock_timestamp()),finalizado_por=coalesce(finalizado_por,p_auth_id) WHERE id=v_id AND separador_auth_id=p_auth_id AND situacao='RASCUNHO' RETURNING finalizado_em INTO v_final;
  IF NOT FOUND THEN RAISE EXCEPTION 'Designação indisponível';END IF;
  RETURN jsonb_build_object('modo','FINALIZACAO','homologacao',true,'designacao_id',v_id::text,'finalizado_em',v_final);
 ELSIF p_operacao IN ('iniciar','concluir','baixar','sugerir','corrigir') THEN
  IF (p_dados-ARRAY['designacao_id','item_id','quantidade','motivo','sugestao','codigo','revisao'])<>'{}' OR coalesce(p_dados->>'designacao_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Item inválido';END IF;
  v_id:=(p_dados->>'designacao_id')::bigint;v_item_id:=(p_dados->>'item_id')::bigint;
  v_result:=public.bigmais_exp_producao_coletor_v1(p_auth_id,p_session_id,'listar','{}');
  SELECT x INTO v_item FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'item_id'=v_item_id::text AND x->>'designacao_id'=v_id::text;
  IF v_conciliar THEN
   IF v_item IS NULL OR v_item->>'finalizado_em' IS NOT NULL OR v_item->>'iniciado_coletor_em' IS NULL OR v_item->>'origem_superada'='true' THEN RAISE EXCEPTION 'Conciliação indisponível';END IF;
   IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di CROSS JOIN LATERAL jsonb_array_elements(di.historico_conciliacoes) h WHERE di.designacao_id=v_id AND di.item_id=v_item_id AND h->>'chave'=v_chave_conc::text AND h->>'por'=p_auth_id::text AND h->'payload'=v_payload) THEN
    RETURN jsonb_build_object('modo','EXECUCAO','homologacao',true,'designacao_id',v_id::text,'item_id',v_item_id::text);
   END IF;
   IF v_item->>'situacao_separacao'<>'REVISAR' THEN RAISE EXCEPTION 'Item não está em revisão';END IF;
   -- Valida vínculo e unidade original; não autoriza execução em outra loja, por usuário revogado ou rota transferida.
   IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id JOIN bigmais_exp.pedidos_itens i ON i.id=di.item_id JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk JOIN bigmais_exp.lojas l ON l.id=p.loja_id JOIN bigmais_exp.producao_identidades_separacao_v1 a ON a.auth_id=d.separador_auth_id WHERE di.designacao_id=v_id AND di.item_id=v_item_id AND di.ativo AND NOT di.origem_superada AND d.separador_auth_id=p_auth_id AND a.ativo AND d.situacao='RASCUNHO' AND d.finalizado_em IS NULL AND d.loja_id=p.loja_id AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)) THEN RAISE EXCEPTION 'Vínculo ou unidade alterados. Conferência manual necessária';END IF;
   SELECT jsonb_build_array(x->>'designacao_id',x->>'item_id',x->>'sku',x->>'pedido_id',x->>'unidade_designada',(x->>'quantidade_designada')::numeric,CASE WHEN x->>'situacao_separacao'<>'REVISAR' THEN x->>'situacao_separacao' WHEN x->>'concluido_em' IS NOT NULL THEN CASE WHEN (x->>'quantidade_separada')::numeric>=(x->>'quantidade_designada')::numeric THEN 'SEPARADO' ELSE 'DIVERGENCIA' END WHEN x->>'iniciado_em' IS NOT NULL THEN 'EM_SEPARACAO' ELSE 'DESIGNADO' END,(x->>'quantidade_separada')::numeric,coalesce(x->>'motivo_divergencia',''),coalesce(x->>'sugestao_sku',''),coalesce((x->>'revisao_execucao')::int,0),x->>'finalizado_em' IS NOT NULL) INTO v_fisico FROM jsonb_array_elements(jsonb_build_array(v_item)) x;
   IF v_fisico IS DISTINCT FROM v_antes THEN RAISE EXCEPTION 'Registro físico alterado. Conferência manual necessária';END IF;
   v_estado:=v_fisico->>6;
   IF (p_operacao='baixar' AND v_estado NOT IN ('DESIGNADO','EM_SEPARACAO')) OR (p_operacao='corrigir' AND v_estado NOT IN ('SEPARADO','DIVERGENCIA')) THEN RAISE EXCEPTION 'Estado físico inválido';END IF;
   v_item:=jsonb_set(v_item,'{situacao_separacao}',to_jsonb(v_estado));
  END IF;
  IF v_item IS NULL OR v_item->>'situacao_separacao' NOT IN ('DESIGNADO','EM_SEPARACAO','SEPARADO','DIVERGENCIA') THEN RAISE EXCEPTION 'Item indisponível ou em revisão';END IF;
  IF v_item->>'finalizado_em' IS NOT NULL OR v_item->>'origem_superada'='true' THEN RAISE EXCEPTION 'Designação finalizada';END IF;
  IF p_operacao='corrigir' AND (v_item->>'finalizado_em' IS NOT NULL OR v_item->>'situacao_separacao' NOT IN ('SEPARADO','DIVERGENCIA')) THEN RAISE EXCEPTION 'Correção indisponível';END IF;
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
     WHEN v_bloco IS NOT NULL AND pr.unidade IN ('PESO','UNIDADE') AND (pr.ean=v_bloco OR (pr.ean~'^[0-9]+$' AND length(ltrim(pr.ean,'0')) BETWEEN 2 AND 6 AND ltrim(substring(v_bloco from 1 for 5),'0')<>'' AND ltrim(left(pr.ean,-1),'0')=ltrim(substring(v_bloco from 1 for 5),'0'))) THEN 3 END AS prioridade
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
    IF v_conciliar THEN UPDATE bigmais_exp.producao_designacao_itens SET historico_conciliacoes=historico_conciliacoes||jsonb_build_array(jsonb_build_object('chave',v_chave_conc,'por',p_auth_id,'em',clock_timestamp(),'payload',v_payload)) WHERE designacao_id=v_id AND item_id=v_item_id AND ativo;END IF;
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
  IF v_conciliar THEN UPDATE bigmais_exp.producao_designacao_itens SET historico_conciliacoes=historico_conciliacoes||jsonb_build_array(jsonb_build_object('chave',v_chave_conc,'por',p_auth_id,'em',clock_timestamp(),'payload',v_payload)) WHERE designacao_id=v_id AND item_id=v_item_id AND ativo;END IF;
  RETURN jsonb_build_object('modo','EXECUCAO','homologacao',true,'designacao_id',v_id::text,'item_id',v_item_id::text);
 ELSE RAISE EXCEPTION 'Operação inválida';END IF;
END $function$
