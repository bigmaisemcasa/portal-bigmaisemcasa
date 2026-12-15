-- Encerramento administrativo com confirmação expressa e pendência antiga preservada.
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
DO $guard$ BEGIN IF pg_get_functiondef('public.bigmais_exp_producao_mutacao_v2(uuid,uuid,text,jsonb)'::regprocedure) IS DISTINCT FROM $old$CREATE OR REPLACE FUNCTION public.bigmais_exp_producao_mutacao_v2(p_auth_id uuid, p_session_id uuid, p_operacao text, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_acesso bigmais_exp.acessos_auth_exp%ROWTYPE;v_rev bigint;v_result jsonb;v_ids bigint[];v_chave uuid;v_sep uuid;v_id bigint;v_d bigmais_exp.producao_designacoes%ROWTYPE;v_item jsonb;v_q numeric;v_motivo text;v_item_id bigint;
BEGIN
 v_acesso:=bigmais_exp.producao_autorizar_escrita_v2(p_auth_id,p_session_id,p_operacao);
 IF jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR octet_length(p_dados::text)>60000 THEN RAISE EXCEPTION 'Requisição inválida';END IF;
 IF NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação oficial não habilitada';END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 SELECT coalesce(max(id),0) INTO v_rev FROM bigmais_exp.importacoes_pedidos WHERE status='CONCLUIDA';
 IF p_operacao='designar' THEN
  IF (p_dados-ARRAY['revisao','chave','separador','loja','rota','departamento','itens','grupo','revisao_grupo','modo_separacao'])<>'{}' OR jsonb_typeof(p_dados->'itens') IS DISTINCT FROM 'array' OR jsonb_array_length(p_dados->'itens') NOT BETWEEN 1 AND 1000 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_dados->'itens') x WHERE jsonb_typeof(x)<>'string' OR x#>>'{}' !~ '^[1-9][0-9]{0,17}$') THEN RAISE EXCEPTION 'Seleção inválida';END IF;
  v_chave:=(p_dados->>'chave')::uuid;v_sep:=(p_dados->>'separador')::uuid;
  SELECT array_agg((x#>>'{}')::bigint) INTO v_ids FROM jsonb_array_elements(p_dados->'itens') x;
  PERFORM bigmais_exp.producao_exigir_itens_v2(v_acesso,v_ids,p_dados->>'loja');
  IF p_dados->>'revisao' IS DISTINCT FROM v_rev::text AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes WHERE chave_requisicao=v_chave) THEN RAISE EXCEPTION 'Importação alterada. Atualize a lista';END IF;
  IF coalesce(p_dados->>'modo_separacao','DEPARTAMENTO') NOT IN ('DEPARTAMENTO','PEDIDO') THEN RAISE EXCEPTION 'Modo de separação inválido'; END IF;
  IF p_dados->>'modo_separacao'='PEDIDO' THEN
   RETURN bigmais_exp.producao_designar_pedidos_v1(p_auth_id,p_session_id,v_sep,p_dados->>'loja',p_dados->>'rota',p_dados->>'departamento',v_ids,v_chave)||jsonb_build_object('modo','DESIGNACAO','homologacao',true);
  END IF;
  PERFORM bigmais_exp.producao_validar_grupo_designacao_v1(v_ids,v_chave,p_dados->>'grupo',p_dados->>'revisao_grupo');
  RETURN bigmais_exp.producao_designar_rascunho_v2(p_auth_id,p_session_id,v_sep,p_dados->>'loja',p_dados->>'rota',p_dados->>'departamento',v_ids,v_chave)||jsonb_build_object('modo','DESIGNACAO','homologacao',true);
 ELSIF p_operacao='conferir_retirada' THEN
  IF (p_dados-ARRAY['designacao_id','item_id','revisao','conferencia','chave','quantidade','motivo'])<>'{}' OR coalesce(p_dados->>'designacao_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'conferencia','') !~ '^[a-f0-9]{32}$' OR coalesce(p_dados->>'chave','') !~ '^[a-fA-F0-9-]{36}$' OR jsonb_typeof(p_dados->'quantidade') IS DISTINCT FROM 'string' OR coalesce(p_dados->>'quantidade','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?$' OR jsonb_typeof(p_dados->'motivo') IS DISTINCT FROM 'string' OR length(btrim(p_dados->>'motivo')) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'Conferência inválida';END IF;
  v_id:=(p_dados->>'designacao_id')::bigint;v_item_id:=(p_dados->>'item_id')::bigint;v_chave:=(p_dados->>'chave')::uuid;v_q:=(p_dados->>'quantidade')::numeric;v_motivo:=btrim(p_dados->>'motivo');
  PERFORM bigmais_exp.producao_exigir_designacao_v2(v_acesso,v_id,v_item_id);
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di CROSS JOIN LATERAL jsonb_array_elements(di.historico_retiradas) h WHERE di.designacao_id=v_id AND di.item_id=v_item_id AND h->>'chave'=v_chave::text AND h->>'por'=p_auth_id::text AND h->>'conferencia'=p_dados->>'conferencia' AND (h->>'retirada')::numeric=v_q AND h->>'motivo'=v_motivo) THEN
   RETURN jsonb_build_object('modo','RETIRADA','homologacao',true,'id',v_id::text,'reenvio',true);
  END IF;
  IF p_dados->>'revisao' IS DISTINCT FROM v_rev::text THEN RAISE EXCEPTION 'Importação alterada. Atualize a lista';END IF;
  v_result:=bigmais_exp.producao_itens_internos_v2(v_acesso);
  SELECT x INTO v_item FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'designacao_id'=v_id::text AND x->>'item_id'=v_item_id::text;
  IF v_item IS NULL OR v_item->>'situacao_separacao'<>'REVISAR' OR v_item->>'revisao_conferencia' IS DISTINCT FROM p_dados->>'conferencia' OR v_item->>'acao_retirada' IS NULL THEN RAISE EXCEPTION 'Item indisponível para conferência';END IF;
  IF v_q>(v_item->>'saldo_separado_acumulado')::numeric OR (v_item->>'unidade_designada'='UN' AND (v_q<>trunc(v_q) OR v_q<>(v_item->>'quantidade_retirar')::numeric)) OR ((v_item->>'alvo_retirada')::numeric=0 AND v_q<>(v_item->>'saldo_separado_acumulado')::numeric) OR ((v_item->>'quantidade_retirar')::numeric=0 AND v_q<>0) THEN RAISE EXCEPTION 'Confira a quantidade retirada';END IF;
  -- As baixas originais nunca são editadas. O movimento físico é registrado separadamente.
  UPDATE bigmais_exp.producao_designacao_itens di SET
   retirado_acumulado=di.retirado_acumulado+v_q,alvo_conferido=(v_item->>'alvo_retirada')::numeric,revisao_conferida=p_dados->>'conferencia',
   revisao_origem=md5((to_jsonb(i)-'atualizado_em')::text),
   ativo=CASE WHEN v_item->>'acao_retirada'='LIBERAR' THEN false ELSE di.ativo END,
   historico_retiradas=di.historico_retiradas||jsonb_build_array(jsonb_build_object('chave',v_chave,'por',p_auth_id,'em',clock_timestamp(),'conferencia',p_dados->>'conferencia','acao',v_item->>'acao_retirada','motivo',v_motivo,'anterior',coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade),'atual',(v_item->>'alvo_retirada')::numeric,'retirada',v_q,'saldo_antes',(v_item->>'saldo_separado_acumulado')::numeric,'saldo_depois',(v_item->>'saldo_separado_acumulado')::numeric-v_q))
   FROM bigmais_exp.pedidos_itens i WHERE di.designacao_id=v_id AND di.item_id=v_item_id AND di.ativo AND NOT di.origem_superada AND i.id=di.item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Conferência não registrada';END IF;
  IF v_item->>'acao_retirada'='LIBERAR' AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND ativo) THEN UPDATE bigmais_exp.producao_designacoes SET situacao='CANCELADA' WHERE id=v_id AND iniciado_coletor_em IS NULL AND finalizado_em IS NULL;END IF;
  RETURN jsonb_build_object('modo','RETIRADA','homologacao',true,'id',v_id::text,'retirada',v_q,'reenvio',false);
 ELSIF p_operacao='complementar' THEN
  IF (p_dados-ARRAY['designacao_id','item_id','revisao','conferencia','chave'])<>'{}' OR coalesce(p_dados->>'designacao_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'conferencia','') !~ '^[a-f0-9]{32}$' OR coalesce(p_dados->>'chave','') !~ '^[a-fA-F0-9-]{36}$' THEN RAISE EXCEPTION 'Revisão inválida';END IF;
  v_id:=(p_dados->>'designacao_id')::bigint;v_item_id:=(p_dados->>'item_id')::bigint;v_chave:=(p_dados->>'chave')::uuid;
  PERFORM bigmais_exp.producao_exigir_designacao_v2(v_acesso,v_id,v_item_id);
  SELECT * INTO v_d FROM bigmais_exp.producao_designacoes WHERE chave_requisicao=v_chave;
  IF FOUND THEN
   PERFORM bigmais_exp.producao_exigir_designacao_v2(v_acesso,v_d.id,v_item_id);
   IF v_d.criado_por<>p_auth_id OR NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_d.id AND item_id=v_item_id AND complemento_de=v_id) THEN RAISE EXCEPTION 'Chave em conflito';END IF;
   RETURN jsonb_build_object('modo','COMPLEMENTO','homologacao',true,'id',v_d.id::text,'reenvio',true);
  END IF;
  IF p_dados->>'revisao' IS DISTINCT FROM v_rev::text THEN RAISE EXCEPTION 'Importação alterada. Atualize a lista';END IF;
  v_result:=bigmais_exp.producao_itens_internos_v2(v_acesso);
  SELECT x INTO v_item FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'designacao_id'=v_id::text AND x->>'item_id'=v_item_id::text;
  IF v_item IS NULL OR v_item->>'situacao_separacao'<>'REVISAR' OR v_item->>'revisao_conferencia' IS DISTINCT FROM p_dados->>'conferencia' OR v_item->>'quantidade_complementar' IS NULL THEN RAISE EXCEPTION 'Item indisponível para complemento. Atualize a consulta';END IF;
  v_q:=(v_item->>'quantidade_complementar')::numeric;
  IF v_q<=0 THEN RAISE EXCEPTION 'Saldo inválido';END IF;
  UPDATE bigmais_exp.producao_designacao_itens SET origem_superada=true WHERE designacao_id=v_id AND item_id=v_item_id AND ativo AND NOT origem_superada AND concluido_em IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Revisão já tratada';END IF;
  INSERT INTO bigmais_exp.producao_designacoes(chave_requisicao,separador_auth_id,criado_por,loja_id,rota_retirada,departamento,modo_separacao)
  SELECT v_chave,separador_auth_id,p_auth_id,loja_id,rota_retirada,departamento,modo_separacao FROM bigmais_exp.producao_designacoes WHERE id=v_id AND finalizado_em IS NOT NULL AND situacao='RASCUNHO'
  RETURNING id INTO v_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Designação anterior não finalizada';END IF;
  INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade,revisao_origem,complemento_de,saldo_anterior,alvo_origem)
  SELECT v_id,i.id,v_q,i.unidade,md5((to_jsonb(i)-'atualizado_em')::text),(p_dados->>'designacao_id')::bigint,(v_item->>'saldo_separado_acumulado')::numeric,i.qtd_origem FROM bigmais_exp.pedidos_itens i WHERE i.id=v_item_id;
  RETURN jsonb_build_object('modo','COMPLEMENTO','homologacao',true,'id',v_id::text,'quantidade',v_q,'reenvio',false);
 ELSIF p_operacao IN ('iniciar','concluir') THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='A execução deve ser realizada exclusivamente pelo coletor';
 ELSIF p_operacao='cancelar' THEN
  IF (p_dados-ARRAY['id','motivo','confirmacao','interrupcao'])<>'{}' OR coalesce(p_dados->>'id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Designação inválida';END IF;
  v_id:=(p_dados->>'id')::bigint;
  PERFORM bigmais_exp.producao_exigir_designacao_v2(v_acesso,v_id);
  SELECT * INTO v_d FROM bigmais_exp.producao_designacoes WHERE id=v_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Designação indisponível';END IF;
  -- Não liberar itens com registros de execução ainda não conciliados.
  IF v_d.situacao='RASCUNHO' AND v_d.finalizado_em IS NULL AND (p_dados ? 'motivo' OR v_d.iniciado_coletor_em IS NOT NULL) THEN
   IF EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=v_id AND s.situacao='PENDENTE') THEN RAISE EXCEPTION 'Resolva as sugestões pendentes antes de interromper a designação';END IF;
   IF EXISTS(SELECT 1 FROM (SELECT DISTINCT ON (m.equipamento) m.pendentes FROM bigmais_exp.producao_coletores_monitor_v1 m JOIN auth.sessions s ON s.id=m.sessao_id WHERE s.user_id=v_d.separador_auth_id AND m.pendentes IS NOT NULL ORDER BY m.equipamento,m.ultima_comunicacao DESC) q WHERE q.pendentes>0) THEN RAISE EXCEPTION 'Existem registros do coletor aguardando sincronização; sincronize antes de interromper';END IF;
  END IF;
  IF p_dados ? 'interrupcao' OR p_dados ? 'confirmacao' THEN
   IF p_dados->>'interrupcao' NOT IN ('cancelar_aberta','encerrar_parcial') OR p_dados->>'interrupcao' IS NULL OR p_dados->'confirmacao' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_dados->'motivo') IS DISTINCT FROM 'string' OR length(btrim(p_dados->>'motivo')) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'Confirme a sincronização, a conferência física e informe a justificativa';END IF;
   IF v_d.situacao='CANCELADA' AND v_d.motivo_encerramento_admin IS NOT NULL THEN RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','CANCELADA');END IF;
   IF v_d.situacao<>'RASCUNHO' OR v_d.finalizado_em IS NOT NULL THEN RAISE EXCEPTION 'Designação já encerrada';END IF;
   IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND ativo) OR EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND (complemento_de IS NOT NULL OR (ativo AND concluido_em IS NULL AND (iniciado_em IS NOT NULL OR quantidade_separada IS NOT NULL)))) THEN RAISE EXCEPTION 'Complemento ou item em execução sem baixa confirmada; confira antes de interromper';END IF;
   IF p_dados->>'interrupcao'='cancelar_aberta' AND EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND concluido_em IS NOT NULL) THEN RAISE EXCEPTION 'Existem registros concluídos; utilize o encerramento parcial';END IF;
   IF p_dados->>'interrupcao'='encerrar_parcial' AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND ativo AND concluido_em IS NOT NULL) THEN RAISE EXCEPTION 'Nenhum item concluído; utilize o cancelamento';END IF;
   -- Preservar baixas ativas. Liberar somente itens sem execução confirmada.
   UPDATE bigmais_exp.producao_designacao_itens SET ativo=false WHERE designacao_id=v_id AND ativo AND iniciado_em IS NULL AND concluido_em IS NULL;
   -- O trigger existente captura os itens concluídos enquanto a situação ainda é RASCUNHO.
   UPDATE bigmais_exp.producao_designacoes SET finalizado_em=clock_timestamp(),finalizado_por=p_auth_id WHERE id=v_id;
   UPDATE bigmais_exp.producao_designacoes SET situacao='CANCELADA',motivo_encerramento_admin=btrim(p_dados->>'motivo') WHERE id=v_id;
   RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','CANCELADA');
  END IF;
  IF p_dados ? 'motivo' THEN
   IF jsonb_typeof(p_dados->'motivo') IS DISTINCT FROM 'string' OR length(btrim(p_dados->>'motivo')) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'Justificativa inválida'; END IF;
   IF v_d.situacao='CANCELADA' AND v_d.motivo_encerramento_admin IS NOT NULL THEN RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','CANCELADA'); END IF;
   IF v_d.situacao<>'RASCUNHO' OR v_d.finalizado_em IS NOT NULL THEN RAISE EXCEPTION 'Designação já encerrada'; END IF;
   IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND ativo) OR EXISTS(
    SELECT 1 FROM bigmais_exp.producao_designacao_itens di JOIN bigmais_exp.pedidos_itens i ON i.id=di.item_id JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
    WHERE di.designacao_id=v_id AND di.ativo AND (p.status_origem IS NULL OR p.status_origem NOT IN ('EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') OR di.complemento_de IS NOT NULL OR (di.iniciado_em IS NOT NULL AND di.concluido_em IS NULL))
   ) THEN RAISE EXCEPTION 'Há pedidos ainda elegíveis, complementos ou execução parcial; confira antes de encerrar'; END IF;
   UPDATE bigmais_exp.producao_designacao_itens SET ativo=false WHERE designacao_id=v_id AND ativo AND iniciado_em IS NULL AND concluido_em IS NULL;
   UPDATE bigmais_exp.producao_designacoes SET situacao='CANCELADA',finalizado_em=clock_timestamp(),finalizado_por=p_auth_id,motivo_encerramento_admin=btrim(p_dados->>'motivo') WHERE id=v_id;
   RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','CANCELADA');
  END IF;
  IF v_d.situacao='RASCUNHO' THEN
   IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND complemento_de IS NOT NULL) THEN RAISE EXCEPTION 'Complemento exige revisão específica; não pode ser cancelado por esta operação';END IF;
   IF v_d.finalizado_em IS NOT NULL OR v_d.iniciado_coletor_em IS NOT NULL OR EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND (iniciado_em IS NOT NULL OR concluido_em IS NOT NULL OR quantidade_separada IS NOT NULL)) THEN RAISE EXCEPTION 'Designação com execução iniciada não pode ser cancelada';END IF;
   UPDATE bigmais_exp.producao_designacao_itens SET ativo=false WHERE designacao_id=v_id AND ativo;
   UPDATE bigmais_exp.producao_designacoes SET situacao='CANCELADA' WHERE id=v_id;
  END IF;
  RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','CANCELADA');
 ELSE RAISE EXCEPTION 'Operação inválida';END IF;
END $function$
$old$ THEN RAISE EXCEPTION 'Contrato alterado';END IF;END $guard$;
CREATE OR REPLACE FUNCTION public.bigmais_exp_producao_mutacao_v2(p_auth_id uuid, p_session_id uuid, p_operacao text, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_acesso bigmais_exp.acessos_auth_exp%ROWTYPE;v_rev bigint;v_result jsonb;v_ids bigint[];v_chave uuid;v_sep uuid;v_id bigint;v_d bigmais_exp.producao_designacoes%ROWTYPE;v_item jsonb;v_q numeric;v_motivo text;v_item_id bigint;v_fora boolean:=false;v_pendentes boolean:=false;v_recente boolean:=false;
BEGIN
 v_acesso:=bigmais_exp.producao_autorizar_escrita_v2(p_auth_id,p_session_id,p_operacao);
 IF jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR octet_length(p_dados::text)>60000 THEN RAISE EXCEPTION 'Requisição inválida';END IF;
 IF NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação oficial não habilitada';END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 SELECT coalesce(max(id),0) INTO v_rev FROM bigmais_exp.importacoes_pedidos WHERE status='CONCLUIDA';
 IF p_operacao='designar' THEN
  IF (p_dados-ARRAY['revisao','chave','separador','loja','rota','departamento','itens','grupo','revisao_grupo','modo_separacao'])<>'{}' OR jsonb_typeof(p_dados->'itens') IS DISTINCT FROM 'array' OR jsonb_array_length(p_dados->'itens') NOT BETWEEN 1 AND 1000 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_dados->'itens') x WHERE jsonb_typeof(x)<>'string' OR x#>>'{}' !~ '^[1-9][0-9]{0,17}$') THEN RAISE EXCEPTION 'Seleção inválida';END IF;
  v_chave:=(p_dados->>'chave')::uuid;v_sep:=(p_dados->>'separador')::uuid;
  SELECT array_agg((x#>>'{}')::bigint) INTO v_ids FROM jsonb_array_elements(p_dados->'itens') x;
  PERFORM bigmais_exp.producao_exigir_itens_v2(v_acesso,v_ids,p_dados->>'loja');
  IF p_dados->>'revisao' IS DISTINCT FROM v_rev::text AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes WHERE chave_requisicao=v_chave) THEN RAISE EXCEPTION 'Importação alterada. Atualize a lista';END IF;
  IF coalesce(p_dados->>'modo_separacao','DEPARTAMENTO') NOT IN ('DEPARTAMENTO','PEDIDO') THEN RAISE EXCEPTION 'Modo de separação inválido'; END IF;
  IF p_dados->>'modo_separacao'='PEDIDO' THEN
   RETURN bigmais_exp.producao_designar_pedidos_v1(p_auth_id,p_session_id,v_sep,p_dados->>'loja',p_dados->>'rota',p_dados->>'departamento',v_ids,v_chave)||jsonb_build_object('modo','DESIGNACAO','homologacao',true);
  END IF;
  PERFORM bigmais_exp.producao_validar_grupo_designacao_v1(v_ids,v_chave,p_dados->>'grupo',p_dados->>'revisao_grupo');
  RETURN bigmais_exp.producao_designar_rascunho_v2(p_auth_id,p_session_id,v_sep,p_dados->>'loja',p_dados->>'rota',p_dados->>'departamento',v_ids,v_chave)||jsonb_build_object('modo','DESIGNACAO','homologacao',true);
 ELSIF p_operacao='conferir_retirada' THEN
  IF (p_dados-ARRAY['designacao_id','item_id','revisao','conferencia','chave','quantidade','motivo'])<>'{}' OR coalesce(p_dados->>'designacao_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'conferencia','') !~ '^[a-f0-9]{32}$' OR coalesce(p_dados->>'chave','') !~ '^[a-fA-F0-9-]{36}$' OR jsonb_typeof(p_dados->'quantidade') IS DISTINCT FROM 'string' OR coalesce(p_dados->>'quantidade','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?$' OR jsonb_typeof(p_dados->'motivo') IS DISTINCT FROM 'string' OR length(btrim(p_dados->>'motivo')) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'Conferência inválida';END IF;
  v_id:=(p_dados->>'designacao_id')::bigint;v_item_id:=(p_dados->>'item_id')::bigint;v_chave:=(p_dados->>'chave')::uuid;v_q:=(p_dados->>'quantidade')::numeric;v_motivo:=btrim(p_dados->>'motivo');
  PERFORM bigmais_exp.producao_exigir_designacao_v2(v_acesso,v_id,v_item_id);
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di CROSS JOIN LATERAL jsonb_array_elements(di.historico_retiradas) h WHERE di.designacao_id=v_id AND di.item_id=v_item_id AND h->>'chave'=v_chave::text AND h->>'por'=p_auth_id::text AND h->>'conferencia'=p_dados->>'conferencia' AND (h->>'retirada')::numeric=v_q AND h->>'motivo'=v_motivo) THEN
   RETURN jsonb_build_object('modo','RETIRADA','homologacao',true,'id',v_id::text,'reenvio',true);
  END IF;
  IF p_dados->>'revisao' IS DISTINCT FROM v_rev::text THEN RAISE EXCEPTION 'Importação alterada. Atualize a lista';END IF;
  v_result:=bigmais_exp.producao_itens_internos_v2(v_acesso);
  SELECT x INTO v_item FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'designacao_id'=v_id::text AND x->>'item_id'=v_item_id::text;
  IF v_item IS NULL OR v_item->>'situacao_separacao'<>'REVISAR' OR v_item->>'revisao_conferencia' IS DISTINCT FROM p_dados->>'conferencia' OR v_item->>'acao_retirada' IS NULL THEN RAISE EXCEPTION 'Item indisponível para conferência';END IF;
  IF v_q>(v_item->>'saldo_separado_acumulado')::numeric OR (v_item->>'unidade_designada'='UN' AND (v_q<>trunc(v_q) OR v_q<>(v_item->>'quantidade_retirar')::numeric)) OR ((v_item->>'alvo_retirada')::numeric=0 AND v_q<>(v_item->>'saldo_separado_acumulado')::numeric) OR ((v_item->>'quantidade_retirar')::numeric=0 AND v_q<>0) THEN RAISE EXCEPTION 'Confira a quantidade retirada';END IF;
  -- As baixas originais nunca são editadas. O movimento físico é registrado separadamente.
  UPDATE bigmais_exp.producao_designacao_itens di SET
   retirado_acumulado=di.retirado_acumulado+v_q,alvo_conferido=(v_item->>'alvo_retirada')::numeric,revisao_conferida=p_dados->>'conferencia',
   revisao_origem=md5((to_jsonb(i)-'atualizado_em')::text),
   ativo=CASE WHEN v_item->>'acao_retirada'='LIBERAR' THEN false ELSE di.ativo END,
   historico_retiradas=di.historico_retiradas||jsonb_build_array(jsonb_build_object('chave',v_chave,'por',p_auth_id,'em',clock_timestamp(),'conferencia',p_dados->>'conferencia','acao',v_item->>'acao_retirada','motivo',v_motivo,'anterior',coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade),'atual',(v_item->>'alvo_retirada')::numeric,'retirada',v_q,'saldo_antes',(v_item->>'saldo_separado_acumulado')::numeric,'saldo_depois',(v_item->>'saldo_separado_acumulado')::numeric-v_q))
   FROM bigmais_exp.pedidos_itens i WHERE di.designacao_id=v_id AND di.item_id=v_item_id AND di.ativo AND NOT di.origem_superada AND i.id=di.item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Conferência não registrada';END IF;
  IF v_item->>'acao_retirada'='LIBERAR' AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND ativo) THEN UPDATE bigmais_exp.producao_designacoes SET situacao='CANCELADA' WHERE id=v_id AND iniciado_coletor_em IS NULL AND finalizado_em IS NULL;END IF;
  RETURN jsonb_build_object('modo','RETIRADA','homologacao',true,'id',v_id::text,'retirada',v_q,'reenvio',false);
 ELSIF p_operacao='complementar' THEN
  IF (p_dados-ARRAY['designacao_id','item_id','revisao','conferencia','chave'])<>'{}' OR coalesce(p_dados->>'designacao_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}$' OR coalesce(p_dados->>'conferencia','') !~ '^[a-f0-9]{32}$' OR coalesce(p_dados->>'chave','') !~ '^[a-fA-F0-9-]{36}$' THEN RAISE EXCEPTION 'Revisão inválida';END IF;
  v_id:=(p_dados->>'designacao_id')::bigint;v_item_id:=(p_dados->>'item_id')::bigint;v_chave:=(p_dados->>'chave')::uuid;
  PERFORM bigmais_exp.producao_exigir_designacao_v2(v_acesso,v_id,v_item_id);
  SELECT * INTO v_d FROM bigmais_exp.producao_designacoes WHERE chave_requisicao=v_chave;
  IF FOUND THEN
   PERFORM bigmais_exp.producao_exigir_designacao_v2(v_acesso,v_d.id,v_item_id);
   IF v_d.criado_por<>p_auth_id OR NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_d.id AND item_id=v_item_id AND complemento_de=v_id) THEN RAISE EXCEPTION 'Chave em conflito';END IF;
   RETURN jsonb_build_object('modo','COMPLEMENTO','homologacao',true,'id',v_d.id::text,'reenvio',true);
  END IF;
  IF p_dados->>'revisao' IS DISTINCT FROM v_rev::text THEN RAISE EXCEPTION 'Importação alterada. Atualize a lista';END IF;
  v_result:=bigmais_exp.producao_itens_internos_v2(v_acesso);
  SELECT x INTO v_item FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'designacao_id'=v_id::text AND x->>'item_id'=v_item_id::text;
  IF v_item IS NULL OR v_item->>'situacao_separacao'<>'REVISAR' OR v_item->>'revisao_conferencia' IS DISTINCT FROM p_dados->>'conferencia' OR v_item->>'quantidade_complementar' IS NULL THEN RAISE EXCEPTION 'Item indisponível para complemento. Atualize a consulta';END IF;
  v_q:=(v_item->>'quantidade_complementar')::numeric;
  IF v_q<=0 THEN RAISE EXCEPTION 'Saldo inválido';END IF;
  UPDATE bigmais_exp.producao_designacao_itens SET origem_superada=true WHERE designacao_id=v_id AND item_id=v_item_id AND ativo AND NOT origem_superada AND concluido_em IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Revisão já tratada';END IF;
  INSERT INTO bigmais_exp.producao_designacoes(chave_requisicao,separador_auth_id,criado_por,loja_id,rota_retirada,departamento,modo_separacao)
  SELECT v_chave,separador_auth_id,p_auth_id,loja_id,rota_retirada,departamento,modo_separacao FROM bigmais_exp.producao_designacoes WHERE id=v_id AND finalizado_em IS NOT NULL AND situacao='RASCUNHO'
  RETURNING id INTO v_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Designação anterior não finalizada';END IF;
  INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade,revisao_origem,complemento_de,saldo_anterior,alvo_origem)
  SELECT v_id,i.id,v_q,i.unidade,md5((to_jsonb(i)-'atualizado_em')::text),(p_dados->>'designacao_id')::bigint,(v_item->>'saldo_separado_acumulado')::numeric,i.qtd_origem FROM bigmais_exp.pedidos_itens i WHERE i.id=v_item_id;
  RETURN jsonb_build_object('modo','COMPLEMENTO','homologacao',true,'id',v_id::text,'quantidade',v_q,'reenvio',false);
 ELSIF p_operacao IN ('iniciar','concluir') THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='A execução deve ser realizada exclusivamente pelo coletor';
 ELSIF p_operacao='cancelar' THEN
  IF (p_dados-ARRAY['id','motivo','confirmacao','interrupcao'])<>'{}' OR coalesce(p_dados->>'id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Designação inválida';END IF;
  v_id:=(p_dados->>'id')::bigint;
  PERFORM bigmais_exp.producao_exigir_designacao_v2(v_acesso,v_id);
  SELECT * INTO v_d FROM bigmais_exp.producao_designacoes WHERE id=v_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Designação indisponível';END IF;
  -- Exceção expressa apenas para encerramento de pedidos que já saíram da separação.
  v_fora:=coalesce(p_dados->>'interrupcao'='encerrar_fora_separacao',false);
  IF v_fora THEN
   IF p_dados->'confirmacao' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_dados->'motivo') IS DISTINCT FROM 'string' OR length(btrim(p_dados->>'motivo')) NOT BETWEEN 1 AND 240 THEN
    RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','BLOQUEADA','motivo_bloqueio','CONFIRMACAO');
   END IF;
   IF v_d.situacao='RASCUNHO' AND v_d.finalizado_em IS NULL AND (NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND ativo) OR EXISTS(
    SELECT 1 FROM bigmais_exp.producao_designacao_itens di LEFT JOIN bigmais_exp.pedidos_itens i ON i.id=di.item_id LEFT JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
    WHERE di.designacao_id=v_id AND di.ativo AND (p.status_origem IS NULL OR p.loja_id IS DISTINCT FROM v_d.loja_id OR p.status_origem=ANY(bigmais_exp.producao_status_elegiveis_v1()) OR p.status_origem NOT IN ('EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') OR di.complemento_de IS NOT NULL OR (di.iniciado_em IS NOT NULL AND di.concluido_em IS NULL))
   )) THEN RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','BLOQUEADA','motivo_bloqueio','PEDIDOS_OU_EXECUCAO');END IF;
  END IF;
  -- Não liberar itens com registros de execução ainda não conciliados.
  IF v_d.situacao='RASCUNHO' AND v_d.finalizado_em IS NULL AND (p_dados ? 'motivo' OR v_d.iniciado_coletor_em IS NOT NULL) THEN
   IF EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=v_id AND s.situacao='PENDENTE') THEN RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','BLOQUEADA','motivo_bloqueio','SUGESTOES');END IF;
   SELECT coalesce(bool_or(q.pendentes>0),false),coalesce(bool_or(q.pendentes>0 AND (q.ultima_comunicacao IS NULL OR q.ultima_comunicacao>=clock_timestamp()-interval '30 minutes')),false) INTO v_pendentes,v_recente
   FROM (SELECT DISTINCT ON (m.equipamento) m.pendentes,m.ultima_comunicacao FROM bigmais_exp.producao_coletores_monitor_v1 m JOIN auth.sessions s ON s.id=m.sessao_id WHERE s.user_id=v_d.separador_auth_id AND m.pendentes IS NOT NULL ORDER BY m.equipamento,m.ultima_comunicacao DESC NULLS FIRST) q;
   IF v_pendentes AND (NOT v_fora OR v_recente) THEN RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','BLOQUEADA','motivo_bloqueio',CASE WHEN v_fora THEN 'SINCRONIZACAO_RECENTE' ELSE 'SINCRONIZACAO' END);END IF;
  END IF;
  IF NOT v_fora AND (p_dados ? 'interrupcao' OR p_dados ? 'confirmacao') THEN
   IF p_dados->>'interrupcao' NOT IN ('cancelar_aberta','encerrar_parcial') OR p_dados->>'interrupcao' IS NULL OR p_dados->'confirmacao' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_dados->'motivo') IS DISTINCT FROM 'string' OR length(btrim(p_dados->>'motivo')) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'Confirme a sincronização, a conferência física e informe a justificativa';END IF;
   IF v_d.situacao='CANCELADA' AND v_d.motivo_encerramento_admin IS NOT NULL THEN RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','CANCELADA');END IF;
   IF v_d.situacao<>'RASCUNHO' OR v_d.finalizado_em IS NOT NULL THEN RAISE EXCEPTION 'Designação já encerrada';END IF;
   IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND ativo) OR EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND (complemento_de IS NOT NULL OR (ativo AND concluido_em IS NULL AND (iniciado_em IS NOT NULL OR quantidade_separada IS NOT NULL)))) THEN RAISE EXCEPTION 'Complemento ou item em execução sem baixa confirmada; confira antes de interromper';END IF;
   IF p_dados->>'interrupcao'='cancelar_aberta' AND EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND concluido_em IS NOT NULL) THEN RAISE EXCEPTION 'Existem registros concluídos; utilize o encerramento parcial';END IF;
   IF p_dados->>'interrupcao'='encerrar_parcial' AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND ativo AND concluido_em IS NOT NULL) THEN RAISE EXCEPTION 'Nenhum item concluído; utilize o cancelamento';END IF;
   -- Preservar baixas ativas. Liberar somente itens sem execução confirmada.
   UPDATE bigmais_exp.producao_designacao_itens SET ativo=false WHERE designacao_id=v_id AND ativo AND iniciado_em IS NULL AND concluido_em IS NULL;
   -- O trigger existente captura os itens concluídos enquanto a situação ainda é RASCUNHO.
   UPDATE bigmais_exp.producao_designacoes SET finalizado_em=clock_timestamp(),finalizado_por=p_auth_id WHERE id=v_id;
   UPDATE bigmais_exp.producao_designacoes SET situacao='CANCELADA',motivo_encerramento_admin=btrim(p_dados->>'motivo') WHERE id=v_id;
   RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','CANCELADA');
  END IF;
  IF p_dados ? 'motivo' THEN
   IF jsonb_typeof(p_dados->'motivo') IS DISTINCT FROM 'string' OR length(btrim(p_dados->>'motivo')) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'Justificativa inválida'; END IF;
   IF v_d.situacao='CANCELADA' AND v_d.motivo_encerramento_admin IS NOT NULL THEN RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','CANCELADA'); END IF;
   IF v_d.situacao<>'RASCUNHO' OR v_d.finalizado_em IS NOT NULL THEN RAISE EXCEPTION 'Designação já encerrada'; END IF;
   IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND ativo) OR EXISTS(
    SELECT 1 FROM bigmais_exp.producao_designacao_itens di JOIN bigmais_exp.pedidos_itens i ON i.id=di.item_id JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
    WHERE di.designacao_id=v_id AND di.ativo AND (p.status_origem IS NULL OR p.status_origem NOT IN ('EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') OR di.complemento_de IS NOT NULL OR (di.iniciado_em IS NOT NULL AND di.concluido_em IS NULL))
   ) THEN RAISE EXCEPTION 'Há pedidos ainda elegíveis, complementos ou execução parcial; confira antes de encerrar'; END IF;
   UPDATE bigmais_exp.producao_designacao_itens SET ativo=false WHERE designacao_id=v_id AND ativo AND iniciado_em IS NULL AND concluido_em IS NULL;
   UPDATE bigmais_exp.producao_designacoes SET finalizado_em=clock_timestamp(),finalizado_por=p_auth_id WHERE id=v_id;
   UPDATE bigmais_exp.producao_designacoes SET situacao='CANCELADA',motivo_encerramento_admin=CASE WHEN v_fora AND v_pendentes THEN '[Pendência antiga mantida; conferência confirmada] ' ELSE '' END||btrim(p_dados->>'motivo') WHERE id=v_id;
   RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','CANCELADA');
  END IF;
  IF v_d.situacao='RASCUNHO' THEN
   IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND complemento_de IS NOT NULL) THEN RAISE EXCEPTION 'Complemento exige revisão específica; não pode ser cancelado por esta operação';END IF;
   IF v_d.finalizado_em IS NOT NULL OR v_d.iniciado_coletor_em IS NOT NULL OR EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND (iniciado_em IS NOT NULL OR concluido_em IS NOT NULL OR quantidade_separada IS NOT NULL)) THEN RAISE EXCEPTION 'Designação com execução iniciada não pode ser cancelada';END IF;
   UPDATE bigmais_exp.producao_designacao_itens SET ativo=false WHERE designacao_id=v_id AND ativo;
   UPDATE bigmais_exp.producao_designacoes SET situacao='CANCELADA' WHERE id=v_id;
  END IF;
  RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','CANCELADA');
 ELSE RAISE EXCEPTION 'Operação inválida';END IF;
END $function$;
DO $check$ BEGIN IF has_function_privilege('anon','public.bigmais_exp_producao_mutacao_v2(uuid,uuid,text,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_mutacao_v2(uuid,uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Permissões inesperadas'; END IF;END $check$;

-- Verificação transacional dos registros reais elegíveis, sem persistir encerramentos.
DO $test$
DECLARE g record; d record; ret jsonb; n int; testados int:=0; pend_antes jsonb; pend_depois jsonb;
BEGIN
 SELECT a.auth_id uid,s.id sid INTO g FROM bigmais_exp.acessos_auth_exp a CROSS JOIN LATERAL (SELECT id FROM auth.sessions WHERE user_id=a.auth_id AND (not_after IS NULL OR not_after>now()) LIMIT 1) s WHERE a.ativo AND a.tipo_acesso='admin' AND a.perfil='admin' AND 'gerenciar_usuarios'=ANY(a.acoes) LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'Sem sessão administrativa para testar';END IF;
 FOR d IN SELECT de.id,de.separador_auth_id FROM bigmais_exp.producao_designacoes de WHERE de.situacao='RASCUNHO' AND de.finalizado_em IS NULL AND EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.designacao_id=de.id AND di.ativo)
 AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di LEFT JOIN bigmais_exp.pedidos_itens i ON i.id=di.item_id LEFT JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk WHERE di.designacao_id=de.id AND di.ativo AND (p.status_origem IS NULL OR p.loja_id IS DISTINCT FROM de.loja_id OR p.status_origem=ANY(bigmais_exp.producao_status_elegiveis_v1()) OR p.status_origem NOT IN ('EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') OR di.complemento_de IS NOT NULL OR di.iniciado_em IS NOT NULL OR di.concluido_em IS NOT NULL))
 AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.situacao='PENDENTE')
 AND bigmais_exp.producao_designacao_piloto_v1(de.id)
 AND EXISTS(SELECT 1 FROM (SELECT DISTINCT ON (m.equipamento) m.pendentes,m.ultima_comunicacao FROM bigmais_exp.producao_coletores_monitor_v1 m JOIN auth.sessions s ON s.id=m.sessao_id WHERE s.user_id=de.separador_auth_id AND m.pendentes IS NOT NULL ORDER BY m.equipamento,m.ultima_comunicacao DESC NULLS FIRST) q WHERE q.pendentes>0)
 AND NOT EXISTS(SELECT 1 FROM (SELECT DISTINCT ON (m.equipamento) m.pendentes,m.ultima_comunicacao FROM bigmais_exp.producao_coletores_monitor_v1 m JOIN auth.sessions s ON s.id=m.sessao_id WHERE s.user_id=de.separador_auth_id AND m.pendentes IS NOT NULL ORDER BY m.equipamento,m.ultima_comunicacao DESC NULLS FIRST) q WHERE q.pendentes>0 AND (q.ultima_comunicacao IS NULL OR q.ultima_comunicacao>=clock_timestamp()-interval '30 minutes'))
 LOOP
 SELECT count(*) INTO n FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=d.id AND ativo;
 SELECT jsonb_agg(to_jsonb(m) ORDER BY m.sessao_id,m.equipamento) INTO pend_antes FROM bigmais_exp.producao_coletores_monitor_v1 m JOIN auth.sessions s ON s.id=m.sessao_id WHERE s.user_id=d.separador_auth_id;
 ret:=public.bigmais_exp_producao_mutacao_v2(g.uid,g.sid,'cancelar',jsonb_build_object('id',d.id::text,'motivo','Teste revertido'));
 IF ret->>'motivo_bloqueio' IS DISTINCT FROM 'SINCRONIZACAO' THEN RAISE EXCEPTION 'Bloqueio convencional não preservado'; END IF;
 ret:=public.bigmais_exp_producao_mutacao_v2(g.uid,g.sid,'cancelar',jsonb_build_object('id',d.id::text,'motivo','Teste revertido','confirmacao',false,'interrupcao','encerrar_fora_separacao'));
 IF ret->>'motivo_bloqueio' IS DISTINCT FROM 'CONFIRMACAO' THEN RAISE EXCEPTION 'Confirmação não exigida'; END IF;
 BEGIN
  UPDATE bigmais_exp.producao_coletores_monitor_v1 m SET ultima_comunicacao=clock_timestamp() FROM auth.sessions s WHERE s.id=m.sessao_id AND s.user_id=d.separador_auth_id AND m.pendentes>0;
  ret:=public.bigmais_exp_producao_mutacao_v2(g.uid,g.sid,'cancelar',jsonb_build_object('id',d.id::text,'motivo','Teste revertido','confirmacao',true,'interrupcao','encerrar_fora_separacao'));
  IF ret->>'motivo_bloqueio' IS DISTINCT FROM 'SINCRONIZACAO_RECENTE' THEN RAISE EXCEPTION 'Pendência recente não bloqueada'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Reverter simulação recente';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
 BEGIN
  ret:=public.bigmais_exp_producao_mutacao_v2(g.uid,g.sid,'cancelar',jsonb_build_object('id',d.id::text,'motivo','Teste revertido','confirmacao',true,'interrupcao','encerrar_fora_separacao'));
  IF ret->>'situacao' IS DISTINCT FROM 'CANCELADA' OR EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=d.id AND ativo) OR NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes WHERE id=d.id AND motivo_encerramento_admin LIKE '[Pendência antiga mantida;%') THEN RAISE EXCEPTION 'Encerramento autorizado não confirmado';END IF;
  SELECT jsonb_agg(to_jsonb(m) ORDER BY m.sessao_id,m.equipamento) INTO pend_depois FROM bigmais_exp.producao_coletores_monitor_v1 m JOIN auth.sessions s ON s.id=m.sessao_id WHERE s.user_id=d.separador_auth_id;
  IF pend_depois IS DISTINCT FROM pend_antes THEN RAISE EXCEPTION 'Pendências modificadas';END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Reverter encerramento';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes WHERE id=d.id AND situacao='RASCUNHO' AND finalizado_em IS NULL) OR (SELECT count(*) FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=d.id AND ativo)<>n THEN RAISE EXCEPTION 'Teste não revertido';END IF;
 testados:=testados+1;
 END LOOP;
 IF testados=0 THEN RAISE EXCEPTION 'Sem designação elegível para homologação transacional';END IF;
 RAISE NOTICE 'Designações validadas e revertidas: %',testados;
END $test$;
