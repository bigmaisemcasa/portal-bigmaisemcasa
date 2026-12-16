\set ON_ERROR_STOP on
-- Fase 6C.1, após 6B; somente fixture descartável.
\ir ../../supabase/producao/designacoes-independentes-complemento-fase6c1-v740.sql
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id)
 VALUES(25,'9','2025',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade,observacao)
 VALUES(140,25,'140','1400','Complemento de teste','MERCEARIA',3,'UN',NULL);
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001'; sess uuid:='00000000-0000-4000-8000-000000000002';
 did bigint; r jsonb; antes jsonb; orig jsonb; conf text; n int; dados jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_rascunho_v2(uid,sess,uid,'9','ROTA 13','MERCEARIA',ARRAY[140]::bigint[],'00000000-0000-4000-8000-000000000140');did:=(r->>'id')::bigint;
 r:=bigmais_exp.producao_previa_complemento_v740(did,140);
 IF r->>'motivo' IS DISTINCT FROM 'ENVIO_NAO_ELEGIVEL' THEN RAISE EXCEPTION 'Prévia aceita antes de finalizar: %',r;END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','140','quantidade','2','motivo','Parcial','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 SELECT to_jsonb(s) INTO orig FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did AND item_id=140;
 SELECT to_jsonb(di) INTO antes FROM bigmais_exp.producao_designacao_itens di WHERE designacao_id=did AND item_id=140;
 SELECT count(*) INTO n FROM bigmais_exp.producao_designacoes;
 r:=bigmais_exp.producao_previa_complemento_v740(did,140);
 IF r->>'motivo' IS DISTINCT FROM 'SEM_SALDO' THEN RAISE EXCEPTION 'Falta anterior gerou complemento: %',r;END IF;
 UPDATE bigmais_exp.pedidos_itens SET qtd_origem=5 WHERE id=140;
 r:=bigmais_exp.producao_previa_complemento_v740(did,140);conf:=r->>'conferencia';
 IF r->>'disponivel' IS DISTINCT FROM 'true' OR (r->>'quantidade_complementar')::numeric IS DISTINCT FROM 3
  OR (r->>'quantidade_original')::numeric IS DISTINCT FROM 3 OR (r->>'quantidade_registrada')::numeric IS DISTINCT FROM 2
  OR r->>'cria_designacao' IS DISTINCT FROM 'false' OR conf IS NULL THEN RAISE EXCEPTION 'Saldo incorreto: %',r;END IF;
 IF r IS DISTINCT FROM bigmais_exp.producao_previa_complemento_v740(did,140) THEN RAISE EXCEPTION 'Prévia instável';END IF;
 UPDATE bigmais_exp.pedidos_itens SET qtd_origem=6 WHERE id=140;
 r:=bigmais_exp.producao_previa_complemento_v740(did,140);
 IF (r->>'quantidade_complementar')::numeric IS DISTINCT FROM 4 OR r->>'conferencia' IS NOT DISTINCT FROM conf THEN RAISE EXCEPTION 'Conferência desatualizada não identificada';END IF;
 UPDATE bigmais_exp.pedidos_itens SET qtd_origem=2 WHERE id=140;
 IF bigmais_exp.producao_previa_complemento_v740(did,140)->>'motivo' IS DISTINCT FROM 'SEM_SALDO' THEN RAISE EXCEPTION 'Redução gerou saldo';END IF;
 UPDATE bigmais_exp.pedidos_itens SET qtd_origem=5,observacao='Alterada' WHERE id=140;
 IF bigmais_exp.producao_previa_complemento_v740(did,140)->>'motivo' IS DISTINCT FROM 'CONFERENCIA_ESPECIFICA' THEN RAISE EXCEPTION 'Mudança de instrução aceita';END IF;
 UPDATE bigmais_exp.pedidos_itens SET observacao=NULL WHERE id=140;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99' WHERE id=25;
 IF bigmais_exp.producao_previa_complemento_v740(did,140)->>'motivo' IS DISTINCT FROM 'CONFERENCIA_ESPECIFICA' THEN RAISE EXCEPTION 'Mudança de rota aceita';END IF;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 13',status_origem='CANCELADO' WHERE id=25;
 IF bigmais_exp.producao_previa_complemento_v740(did,140)->>'motivo' IS DISTINCT FROM 'PEDIDO_NAO_ELEGIVEL' THEN RAISE EXCEPTION 'Cancelado gerou saldo';END IF;
 UPDATE bigmais_exp.pedidos SET status_origem='EM SEPARACAO' WHERE id=25;
 UPDATE bigmais_exp.pedidos_itens SET item_cortado=true WHERE id=140;
 IF bigmais_exp.producao_previa_complemento_v740(did,140)->>'motivo' IS DISTINCT FROM 'PEDIDO_NAO_ELEGIVEL' THEN RAISE EXCEPTION 'Cortado gerou saldo';END IF;
 UPDATE bigmais_exp.pedidos_itens SET item_cortado=false WHERE id=140;
 IF bigmais_exp.producao_previa_complemento_v740(34,13)->>'motivo' IS DISTINCT FROM 'SEM_SNAPSHOT' THEN RAISE EXCEPTION 'Legado convertido';END IF;
 IF orig IS DISTINCT FROM (SELECT to_jsonb(s) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did AND item_id=140)
  OR antes IS DISTINCT FROM (SELECT to_jsonb(di) FROM bigmais_exp.producao_designacao_itens di WHERE designacao_id=did AND item_id=140)
  OR n<>(SELECT count(*) FROM bigmais_exp.producao_designacoes) THEN RAISE EXCEPTION 'Prévia modificou registros';END IF;
 IF has_function_privilege('anon','bigmais_exp.producao_previa_complemento_v740(bigint,bigint)','EXECUTE') OR has_function_privilege('authenticated','bigmais_exp.producao_previa_complemento_v740(bigint,bigint)','EXECUTE') OR has_function_privilege('service_role','bigmais_exp.producao_previa_complemento_v740(bigint,bigint)','EXECUTE') THEN RAISE EXCEPTION 'Prévia privada exposta';END IF;
 RAISE NOTICE 'OK: saldo, falta, aumento, redução, revisão, cancelamento, corte, legado e imutabilidade';
END $$;
