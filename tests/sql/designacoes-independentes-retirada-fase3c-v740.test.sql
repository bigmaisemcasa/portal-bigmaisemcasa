\set ON_ERROR_STOP on
-- Fase 3C, depois das fixtures anteriores. Sem acesso ao banco oficial.
CREATE FUNCTION bigmais_exp.producao_exigir_lojas_v2(a bigmais_exp.acessos_auth_exp,p_lojas text[]) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF a.auth_id IS NULL OR p_lojas IS DISTINCT FROM ARRAY['9']::text[] THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Fixture: loja não autorizada';END IF;
END $$;
CREATE TABLE bigmais_exp.producao_coletores_monitor_v1(sessao_id uuid,equipamento uuid,pendentes int,ultima_comunicacao timestamptz);
\ir ../../supabase/producao/designacoes-independentes-retirada-fase3c-v740.sql
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES (6,'9','1006','2026-12-16','ENTREGA','ROTA 13','EM SEPARACAO',1),(7,'9','1007','2026-12-16','ENTREGA','ROTA 07','EM SEPARACAO',1);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade) VALUES (40,6,'40','00040','Item preparado','ACOUGUE',1,'KG'),(41,6,'41','00041','Item pendente','ACOUGUE',2,'KG'),(42,7,'42','00042','Outro pedido','ACOUGUE',3,'KG');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001'; sess uuid:='00000000-0000-4000-8000-000000000002'; did bigint; j jsonb; resp jsonb; antes jsonb;
BEGIN
 resp:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[40,41,42]::bigint[],'00000000-0000-4000-8000-000000000040');did:=(resp->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.producao_designacoes SET canal_inicio='ACOUGUE',iniciado_coletor_em=now() WHERE id=did;
 UPDATE bigmais_exp.producao_designacao_itens SET iniciado_em=now(),concluido_em=now(),quantidade_separada=0 WHERE designacao_id=did AND item_id=40;
 INSERT INTO bigmais_exp.producao_acougue_sugestoes(id,designacao_id,item_id,situacao,decisao_cliente,quantidade_autorizada,descricao) VALUES(3,did,40,'PENDENTE','APROVADA',1,'Alternativa autorizada');
 BEGIN
  PERFORM bigmais_exp.producao_retirar_pedido_cancelado_v740(uid,sess,did,6,'Teste',true);
  RAISE EXCEPTION 'Pedido ativo retirado';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Somente pedido comprovadamente cancelado%' THEN RAISE;END IF;END;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=6;
 IF bigmais_exp.producao_acougue_estado_efetivo_v740(did,41)->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' THEN RAISE EXCEPTION 'Importação retirou automaticamente';END IF;
 BEGIN
  PERFORM bigmais_exp.producao_retirar_pedido_cancelado_v740(uid,sess,did,6,'Teste',false);
  RAISE EXCEPTION 'Retirada sem confirmação';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Confirme a conferência%' THEN RAISE;END IF;END;
 BEGIN
  PERFORM bigmais_exp.producao_retirar_pedido_cancelado_v740(uid,'00000000-0000-4000-8000-000000000099',did,6,'Teste',true);
  RAISE EXCEPTION 'Retirada sem sessão';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN
  UPDATE bigmais_exp.producao_designacao_itens SET iniciado_em=now() WHERE designacao_id=did AND item_id=41;
  PERFORM bigmais_exp.producao_retirar_pedido_cancelado_v740(uid,sess,did,6,'Teste',true);
  RAISE EXCEPTION 'Retirada sem baixa de trabalho iniciado';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Concilie os itens iniciados%' THEN RAISE;END IF;END;
 resp:=bigmais_exp.producao_retirar_pedido_cancelado_v740(uid,sess,did,6,'Cancelamento confirmado',true);
 IF resp->>'modo' IS DISTINCT FROM 'PEDIDO_RETIRADO' OR (resp->>'itens')::int<>2 OR (resp->>'baixas_preservadas')::int<>1 THEN RAISE EXCEPTION 'Retirada incompleta';END IF;
 j:=bigmais_exp.producao_acougue_estado_efetivo_v740(did,41);
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Pendente não retirado';END IF;
 j:=bigmais_exp.producao_acougue_estado_efetivo_v740(did,40);
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'DIVERGENCIA' OR j->'sugestoes'->0->>'decisao_cliente' IS DISTINCT FROM 'APROVADA' THEN RAISE EXCEPTION 'Baixa ou autorização apagada';END IF;
 j:=bigmais_exp.producao_acougue_estado_efetivo_v740(did,42);
 IF j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric<>3 THEN RAISE EXCEPTION 'Outro pedido afetado';END IF;
 IF (SELECT situacao FROM bigmais_exp.producao_designacoes WHERE id=did)<>'RASCUNHO' THEN RAISE EXCEPTION 'Designação inteira cancelada';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Snapshot alterado';END IF;
 UPDATE bigmais_exp.pedidos SET status_origem='EM SEPARACAO' WHERE id=6;
 IF NOT bigmais_exp.producao_pedido_retirado_v740(did,41) THEN RAISE EXCEPTION 'Reimportação reativou pedido retirado';END IF;
 resp:=bigmais_exp.producao_retirar_pedido_cancelado_v740(uid,sess,did,6,'Reenvio',true);
 IF resp->>'reenvio' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Reenvio não idempotente';END IF;
 IF has_function_privilege('anon','bigmais_exp.producao_retirar_pedido_cancelado_v740(uuid,uuid,bigint,bigint,text,boolean)','EXECUTE') OR has_table_privilege('authenticated','bigmais_exp.producao_designacao_pedidos_retirados_v740','INSERT') THEN RAISE EXCEPTION 'Retirada exposta';END IF;
 RAISE NOTICE 'OK: retirada auditada somente de cancelado, preservação de baixa, sugestão e demais pedidos';
END $$;
-- Proteção da fila offline: designação existente no coletor, com registro ainda não sincronizado.
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001'; sess uuid:='00000000-0000-4000-8000-000000000002'; did bigint;
BEGIN
 SELECT designacao_id INTO STRICT did FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE item_id=30;
 UPDATE bigmais_exp.producao_designacoes SET canal_inicio='COLETOR',iniciado_coletor_em=now() WHERE id=did;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=5;
 INSERT INTO bigmais_exp.producao_coletores_monitor_v1 VALUES(sess,'00000000-0000-4000-8000-000000000080',1,now());
 BEGIN
  PERFORM bigmais_exp.producao_retirar_pedido_cancelado_v740(uid,sess,did,5,'Teste',true);
  RAISE EXCEPTION 'Retirada com fila offline aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Concilie a sincronização%' THEN RAISE;END IF;END;
 IF bigmais_exp.producao_pedido_retirado_v740(did,30) THEN RAISE EXCEPTION 'Retirada parcial após falha';END IF;
END $$;
