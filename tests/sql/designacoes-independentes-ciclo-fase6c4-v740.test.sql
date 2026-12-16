\set ON_ERROR_STOP on
-- Fase 6C.4 após 6C.3: ciclo de complementos em PostgreSQL descartável.
\ir ../../supabase/producao/designacoes-independentes-ciclo-fase6c4-v740.sql
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';
 k1 uuid:='00000000-0000-4000-8000-000000000202';k2 uuid:='00000000-0000-4000-8000-000000000203';
 k3 uuid:='00000000-0000-4000-8000-000000000204';k4 uuid:='00000000-0000-4000-8000-000000000205';
 did bigint;primeiro bigint;cancelado bigint;segundo bigint;terceiro bigint;r jsonb;conf text;orig jsonb;hist jsonb;baixas jsonb; antes jsonb; n int;
BEGIN
 SELECT designacao_origem INTO STRICT did FROM bigmais_exp.producao_reservas_complemento_v740 WHERE chave=k1;
 SELECT designacao_id INTO STRICT primeiro FROM bigmais_exp.producao_designacao_itens WHERE reserva_complemento_v740=k1;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY designacao_id) INTO orig FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE item_id=140;
 SELECT jsonb_agg(to_jsonb(di) ORDER BY designacao_id) INTO baixas FROM bigmais_exp.producao_designacao_itens di WHERE item_id=140;
 UPDATE bigmais_exp.pedidos_itens SET qtd_origem=10 WHERE id=140;
 IF bigmais_exp.producao_previa_complemento_v740(did,140)->>'motivo' IS DISTINCT FROM 'CONFERENCIA_ESPECIFICA' THEN RAISE EXCEPTION 'Saldo não conferido liberado';END IF;
 BEGIN
  PERFORM bigmais_exp.producao_conferir_complemento_encerrado_v740(uid,sess,k1,'Teste',false);
  RAISE EXCEPTION 'Conferência sem confirmação aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Confirme a conferência%' THEN RAISE;END IF;END;
 UPDATE bigmais_exp.producao_coletores_monitor_v1 SET pendentes=1 WHERE sessao_id=sess;
 BEGIN
  PERFORM bigmais_exp.producao_conferir_complemento_encerrado_v740(uid,sess,k1,'Teste',true);
  RAISE EXCEPTION 'Conferência com fila pendente aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Concilie a sincronização%' THEN RAISE;END IF;END;
 UPDATE bigmais_exp.producao_coletores_monitor_v1 SET pendentes=0 WHERE sessao_id=sess;
 r:=bigmais_exp.producao_conferir_complemento_encerrado_v740(uid,sess,k1,'Conferência integral',true);
 IF r->>'situacao' IS DISTINCT FROM 'CONFERIDO' THEN RAISE EXCEPTION 'Conferência não confirmada';END IF;
 r:=bigmais_exp.producao_consumir_reserva_v740(uid,sess,k1,true);
 IF r->>'reenvio' IS DISTINCT FROM 'true' OR (r->>'id')::bigint IS DISTINCT FROM primeiro THEN RAISE EXCEPTION 'Consumo anterior recriado';END IF;
 r:=bigmais_exp.producao_previa_complemento_v740(did,140);
 IF (r->>'quantidade_registrada')::numeric IS DISTINCT FROM 7 OR (r->>'quantidade_complementar')::numeric IS DISTINCT FROM 3 THEN RAISE EXCEPTION 'Saldo cumulativo incorreto: %',r;END IF;
 conf:=r->>'conferencia';
 PERFORM bigmais_exp.producao_reservar_complemento_v740(uid,sess,did,140,conf,k2,true);
 r:=bigmais_exp.producao_consumir_reserva_v740(uid,sess,k2,true);cancelado:=(r->>'id')::bigint;
 BEGIN
  PERFORM bigmais_exp.producao_liberar_reserva_complemento_v740(uid,sess,k2,'Teste');
  RAISE EXCEPTION 'Liberação comum de consumo aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Reserva consumida%' THEN RAISE;END IF;END;
 BEGIN
  PERFORM bigmais_exp.producao_conferir_complemento_encerrado_v740(uid,sess,k2,'Teste',true);
  RAISE EXCEPTION 'Conferência de envio aberto aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Encerre o complemento%' THEN RAISE;END IF;END;
 BEGIN
  PERFORM bigmais_exp.producao_gestao_cancelar_v740(uid,sess,jsonb_build_object('id',cancelado::text));
  RAISE EXCEPTION 'Cancelamento sem confirmação aceito';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Complemento exige revisão%' THEN RAISE;END IF;END;
 r:=public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',cancelado::text,'interrupcao','cancelar_aberta','confirmacao',true,'motivo','Sem execução'));
 IF r->>'situacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Cancelamento não confirmado: %',r;END IF;
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE designacao_id=cancelado AND item_id=140 AND NOT ativo AND quantidade_separada IS NULL AND registro_encerramento->>'situacao_separacao'='CANCELADA') THEN RAISE EXCEPTION 'Histórico cancelado ausente';END IF;
 IF bigmais_exp.producao_previa_complemento_v740(did,140)->>'disponivel' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Saldo liberado sem conferência';END IF;
 PERFORM bigmais_exp.producao_conferir_complemento_encerrado_v740(uid,sess,k2,'Conferido sem execução',true);
 r:=bigmais_exp.producao_previa_complemento_v740(did,140);
 IF (r->>'quantidade_registrada')::numeric IS DISTINCT FROM 7 OR (r->>'quantidade_complementar')::numeric IS DISTINCT FROM 3 OR r->>'conferencia'=conf THEN RAISE EXCEPTION 'Cancelamento alterou saldo físico ou não alterou conferência: %',r;END IF;
 SELECT to_jsonb(di) INTO hist FROM bigmais_exp.producao_designacao_itens di WHERE designacao_id=cancelado AND item_id=140;
 PERFORM bigmais_exp.producao_reservar_complemento_v740(uid,sess,did,140,r->>'conferencia',k3,true);
 r:=bigmais_exp.producao_consumir_reserva_v740(uid,sess,k3,true);segundo:=(r->>'id')::bigint;
 IF segundo IN (did,primeiro,cancelado) THEN RAISE EXCEPTION 'Id de complemento repetido';END IF;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'item_id'='140')<>1 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'item_id'='140' AND x->>'designacao_id'=segundo::text) THEN RAISE EXCEPTION 'Consulta comercial não priorizou envio vigente';END IF;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'item_id'='140')<>4 THEN RAISE EXCEPTION 'Histórico de cadeia omitido';END IF;
 PERFORM bigmais_exp.producao_coletor_operar_v740(uid,sess,'abrir',jsonb_build_object('designacao_id',segundo::text));
 PERFORM bigmais_exp.producao_coletor_operar_v740(uid,sess,'baixar',jsonb_build_object('designacao_id',segundo::text,'item_id','140','quantidade','3','motivo','','sugestao',''));
 PERFORM bigmais_exp.producao_coletor_operar_v740(uid,sess,'finalizar',jsonb_build_object('designacao_id',segundo::text));
 PERFORM bigmais_exp.producao_conferir_complemento_encerrado_v740(uid,sess,k3,'Conferência integral',true);
 IF bigmais_exp.producao_previa_complemento_v740(did,140)->>'motivo' IS DISTINCT FROM 'SEM_SALDO' THEN RAISE EXCEPTION 'Complemento indevido sem aumento';END IF;
 UPDATE bigmais_exp.pedidos_itens SET qtd_origem=12 WHERE id=140;
 r:=bigmais_exp.producao_previa_complemento_v740(did,140);
 IF (r->>'quantidade_registrada')::numeric IS DISTINCT FROM 10 OR (r->>'quantidade_complementar')::numeric IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'Terceiro saldo incorreto: %',r;END IF;
 PERFORM bigmais_exp.producao_reservar_complemento_v740(uid,sess,did,140,r->>'conferencia',k4,true);
 r:=bigmais_exp.producao_consumir_reserva_v740(uid,sess,k4,true);terceiro:=(r->>'id')::bigint;
 PERFORM bigmais_exp.producao_coletor_operar_v740(uid,sess,'abrir',jsonb_build_object('designacao_id',terceiro::text));
 PERFORM bigmais_exp.producao_coletor_operar_v740(uid,sess,'baixar',jsonb_build_object('designacao_id',terceiro::text,'item_id','140','quantidade','1','motivo','Parcial','sugestao',''));
 PERFORM bigmais_exp.producao_coletor_operar_v740(uid,sess,'finalizar',jsonb_build_object('designacao_id',terceiro::text));
 BEGIN
  PERFORM bigmais_exp.producao_conferir_complemento_encerrado_v740(uid,sess,k4,'Parcial',true);
  RAISE EXCEPTION 'Complemento parcial liberado sem revisão específica';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Reserva consumida exige encerramento físico%' THEN RAISE;END IF;END;
 IF orig IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY designacao_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE item_id=140 AND designacao_id IN (did,primeiro))
 OR baixas IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(di) ORDER BY designacao_id) FROM bigmais_exp.producao_designacao_itens di WHERE item_id=140 AND designacao_id IN (did,primeiro))
 OR hist IS DISTINCT FROM (SELECT to_jsonb(di) FROM bigmais_exp.producao_designacao_itens di WHERE designacao_id=cancelado AND item_id=140) THEN RAISE EXCEPTION 'Histórico anterior alterado';END IF;
 IF has_function_privilege('anon','bigmais_exp.producao_conferir_complemento_encerrado_v740(uuid,uuid,uuid,text,boolean)','EXECUTE') OR has_function_privilege('service_role','bigmais_exp.producao_conferir_complemento_encerrado_v740(uuid,uuid,uuid,text,boolean)','EXECUTE') THEN RAISE EXCEPTION 'Conferência privada exposta';END IF;
 RAISE NOTICE 'OK: conferência, saldo cumulativo, cancelamento, reenvio, novo complemento, baixa parcial bloqueada e histórico';
END $$;
