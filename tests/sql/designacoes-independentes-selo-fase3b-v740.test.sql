\set ON_ERROR_STOP on
-- Fase 3B, após as fixtures 1, 2 e 3A. Banco descartável.
\ir ../../supabase/producao/designacoes-independentes-selo-fase3b-v740.sql
DO $$
DECLARE did bigint; pe bigint; r jsonb; uid uuid:='00000000-0000-4000-8000-000000000001';
BEGIN
 SELECT designacao_id INTO STRICT did FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE item_id=20 AND quantidade=1;
 SELECT designacao_id INTO STRICT pe FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE item_id=22;
 -- Importação comercial não pode mudar a execução, nem a composição.
 r:=bigmais_exp.producao_acougue_estado_v740(did,21);
 IF r->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' THEN RAISE EXCEPTION 'A origem bloqueou o preparo';END IF;
 BEGIN
  UPDATE bigmais_exp.producao_designacao_itens SET quantidade=3 WHERE designacao_id=did AND item_id=21;
  RAISE EXCEPTION 'Alteração de quantidade aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Designação enviada:%imutáveis' THEN RAISE;END IF;END;
 BEGIN
  UPDATE bigmais_exp.producao_designacao_itens SET origem_superada=true WHERE designacao_id=did AND item_id=20;
  RAISE EXCEPTION 'Alteração indireta aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Designação enviada:%imutáveis' THEN RAISE;END IF;END;
 BEGIN
  UPDATE bigmais_exp.producao_designacao_itens SET ativo=false WHERE designacao_id=did AND item_id=21;
  SET CONSTRAINTS bigmais_exp.producao_conferir_cancelamento_item_v740 IMMEDIATE;
  RAISE EXCEPTION 'Retirada sem cancelamento aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%retirada de item exige cancelamento%' THEN RAISE;END IF;END;
 BEGIN
  INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade,revisao_origem) VALUES(pe,25,1,'KG','novo');
  RAISE EXCEPTION 'Inclusão tardia aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%não é permitido acrescentar produtos%' THEN RAISE;END IF;END;
 BEGIN
  UPDATE bigmais_exp.producao_designacoes SET rota_retirada='ROTA 99' WHERE id=did;
  RAISE EXCEPTION 'Rota alterada';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%cabeçalho imutável%' THEN RAISE;END IF;END;
 BEGIN
  UPDATE bigmais_exp.producao_designacoes SET separador_auth_id='00000000-0000-4000-8000-000000000099' WHERE id=did;
  RAISE EXCEPTION 'Responsável alterado';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%cabeçalho imutável%' THEN RAISE;END IF;END;
 BEGIN
  UPDATE bigmais_exp.producao_designacoes_grupos_v1 SET grupo='{"nome":"Outro"}' WHERE designacao_id=did;
  RAISE EXCEPTION 'Grupo alterado';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%grupo imutável%' THEN RAISE;END IF;END;
 -- Baixas continuam registráveis, mesmo com as divergências comerciais da fase 3A.
 UPDATE bigmais_exp.producao_designacao_itens SET iniciado_em=now(),concluido_em=now(),quantidade_separada=2 WHERE designacao_id=did AND item_id=21;
 IF bigmais_exp.producao_acougue_estado_v740(did,21)->>'situacao_separacao' IS DISTINCT FROM 'SEPARADO' THEN RAISE EXCEPTION 'Baixa operacional bloqueada';END IF;
 UPDATE bigmais_exp.producao_acougue_sugestoes SET situacao='PREPARADO' WHERE designacao_id=did AND item_id=20;
 IF bigmais_exp.producao_acougue_estado_v740(did,20)->'sugestoes'->0->>'situacao' IS DISTINCT FROM 'PREPARADO' THEN RAISE EXCEPTION 'Alternativa não preservada';END IF;
 -- Cancelamento explícito permite retirar pendentes na mesma transação.
 UPDATE bigmais_exp.producao_designacao_itens SET ativo=false WHERE designacao_id=pe AND item_id=22;
 UPDATE bigmais_exp.producao_designacoes SET situacao='CANCELADA' WHERE id=pe;
 SET CONSTRAINTS bigmais_exp.producao_conferir_cancelamento_item_v740 IMMEDIATE;
 IF bigmais_exp.producao_acougue_estado_v740(pe,22)->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Cancelamento não registrado';END IF;
 BEGIN
  UPDATE bigmais_exp.producao_designacoes SET situacao='RASCUNHO' WHERE id=pe;
  RAISE EXCEPTION 'Reabertura aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%não pode ser reaberta%' THEN RAISE;END IF;END;
 -- A composição da designação cancelada continua disponível no histórico.
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=pe AND item_id=22) THEN RAISE EXCEPTION 'Histórico apagado';END IF;
 RAISE NOTICE 'OK: imutabilidade, baixa, alternativa, cancelamento explícito, histórico e reabertura bloqueada';
END $$;
-- Novo envio: vários itens na mesma transação, após o selo ser instalado.
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES (5,'9','1005','2026-12-16','ENTREGA','ROTA 13','EM SEPARACAO',1);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade) VALUES (30,5,'30','00030','Novo A','ACOUGUE',1,'KG'),(31,5,'31','00031','Novo B','ACOUGUE',2,'KG');
DO $$
DECLARE r jsonb; did bigint; uid uuid:='00000000-0000-4000-8000-000000000001';
BEGIN
 r:=bigmais_exp.producao_designar_rascunho_v2(uid,'00000000-0000-4000-8000-000000000002',uid,'9','ROTA 13','ACOUGUE',ARRAY[30,31]::bigint[],'00000000-0000-4000-8000-000000000030');
 did:=(r->>'id')::bigint;
 IF (SELECT count(*) FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=did)<>2 THEN RAISE EXCEPTION 'Envio de múltiplos itens bloqueado';END IF;
END $$;
