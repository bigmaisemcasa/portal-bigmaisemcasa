\set ON_ERROR_STOP on
-- Fase 3D, após as fixtures anteriores, em banco descartável.
ALTER TABLE bigmais_exp.producao_identidades_separacao_v1 ADD COLUMN habilitado boolean DEFAULT true;
ALTER TABLE bigmais_exp.producao_designacoes ADD COLUMN finalizado_por uuid;
ALTER TABLE bigmais_exp.producao_designacao_itens ADD COLUMN iniciado_por uuid,ADD COLUMN concluido_por uuid,ADD COLUMN registro_encerramento jsonb,ADD COLUMN historico_retiradas jsonb NOT NULL DEFAULT '[]',ADD COLUMN historico_conciliacoes jsonb NOT NULL DEFAULT '[]';
ALTER TABLE bigmais_exp.producao_acougue_sugestoes ADD COLUMN decisao_em timestamptz,ADD COLUMN concluido_em timestamptz;
CREATE TABLE bigmais_exp.producao_acougue_config_v1(id boolean PRIMARY KEY,ativo boolean);
INSERT INTO bigmais_exp.producao_acougue_config_v1 VALUES(true,true);
\ir ../../supabase/producao/designacoes-independentes-acougue-fase3d-v740.sql
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (8,'9','1008',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',1),
 (9,'9','1009',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',1);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade) VALUES
 (50,8,'50','00050','Original A','ACOUGUE',1,'KG'),(51,8,'51','00051','Original B','ACOUGUE',2,'KG'),(52,9,'52','00052','Pedido cancelado','ACOUGUE',3,'KG');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001'; sess uuid:='00000000-0000-4000-8000-000000000002'; did bigint; j jsonb; resp jsonb; dados jsonb; decisao timestamptz:=clock_timestamp();
BEGIN
 resp:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[50,51,52]::bigint[],'00000000-0000-4000-8000-000000000050');did:=(resp->>'id')::bigint;
 dados:=jsonb_build_object('designacao_id',did::text);
 -- Reimportar antes de abrir: quantidade, identidade, rota, previsão e situação.
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=data_prevista+1,status_origem='ENTREGUE' WHERE id=8;
 UPDATE bigmais_exp.pedidos_itens SET sku='99999',qtd_origem=0,item_cortado=true,descricao='Alterado' WHERE id=50;
 resp:=bigmais_exp.producao_acougue_operar_v740(uid,sess,'listar','{}');
 SELECT x INTO j FROM jsonb_array_elements(resp->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='50';
 IF j->>'descricao' IS DISTINCT FROM 'Original A' OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' THEN RAISE EXCEPTION 'Leitura não preservada';END IF;
 BEGIN
  PERFORM bigmais_exp.producao_acougue_operar_v740(uid,'00000000-0000-4000-8000-000000000099','abrir',dados);
  RAISE EXCEPTION 'Sessão inválida abriu designação';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 resp:=bigmais_exp.producao_acougue_operar_v740(uid,sess,'abrir',dados);
 IF resp->>'modo' IS DISTINCT FROM 'ABERTURA' THEN RAISE EXCEPTION 'Abertura rejeitada';END IF;
 BEGIN
  PERFORM bigmais_exp.producao_acougue_operar_v740(uid,sess,'baixar',dados||jsonb_build_object('item_id','50','quantidade','2','motivo',''));
  RAISE EXCEPTION 'Quantidade diferente aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Baixa inválida' THEN RAISE;END IF;END;
 resp:=bigmais_exp.producao_acougue_operar_v740(uid,sess,'baixar',dados||jsonb_build_object('item_id','50','quantidade','1','motivo',''));
 IF resp->>'modo' IS DISTINCT FROM 'EXECUCAO' THEN RAISE EXCEPTION 'Baixa rejeitada';END IF;
 PERFORM bigmais_exp.producao_acougue_operar_v740(uid,sess,'baixar',dados||jsonb_build_object('item_id','50','quantidade','1','motivo',''));
 PERFORM bigmais_exp.producao_acougue_operar_v740(uid,sess,'baixar',dados||jsonb_build_object('item_id','51','quantidade','0','motivo','Indisponível'));
 INSERT INTO bigmais_exp.producao_acougue_sugestoes(id,designacao_id,item_id,situacao,decisao_cliente,quantidade_autorizada,descricao,decisao_em) VALUES(4,did,51,'PENDENTE','APROVADA',2,'Alternativa',decisao);
 UPDATE bigmais_exp.pedidos_itens SET qtd_origem=0,item_cortado=true WHERE id=51;
 BEGIN
  PERFORM bigmais_exp.producao_acougue_operar_v740(uid,sess,'resolver',dados||jsonb_build_object('item_id','51','sugestao_id','4','situacao','PREPARADO','decisao_em',decisao-interval '1 second'));
  RAISE EXCEPTION 'Autorização antiga aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Instruções alteradas%' THEN RAISE;END IF;END;
 PERFORM bigmais_exp.producao_acougue_operar_v740(uid,sess,'resolver',dados||jsonb_build_object('item_id','51','sugestao_id','4','situacao','PREPARADO','decisao_em',decisao));
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=9;
 BEGIN
  PERFORM bigmais_exp.producao_acougue_operar_v740(uid,sess,'finalizar',dados);
  RAISE EXCEPTION 'Encerramento prematuro';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Existem itens ou sugestões pendentes%' THEN RAISE;END IF;END;
 PERFORM bigmais_exp.producao_retirar_pedido_cancelado_v740(uid,sess,did,9,'Cancelado',true);
 BEGIN
  PERFORM bigmais_exp.producao_acougue_operar_v740(uid,sess,'baixar',dados||jsonb_build_object('item_id','52','quantidade','3','motivo',''));
  RAISE EXCEPTION 'Baixa de pedido retirado aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Item indisponível ou pedido retirado%' THEN RAISE;END IF;END;
 resp:=bigmais_exp.producao_acougue_operar_v740(uid,sess,'finalizar',dados);
 IF resp->>'modo' IS DISTINCT FROM 'FINALIZACAO' OR resp->>'finalizado_em' IS NULL THEN RAISE EXCEPTION 'Encerramento rejeitado';END IF;
 SELECT registro_encerramento INTO j FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=did AND item_id=50;
 IF j->>'descricao' IS DISTINCT FROM 'Original A' OR j->>'sku' IS DISTINCT FROM '50' OR j->>'situacao_separacao' IS DISTINCT FROM 'SEPARADO' THEN RAISE EXCEPTION 'Histórico não preservado';END IF;
 SELECT registro_encerramento INTO j FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=did AND item_id=52;
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não registrada no histórico';END IF;
 IF has_function_privilege('anon','bigmais_exp.producao_acougue_operar_v740(uuid,uuid,text,jsonb)','EXECUTE') OR has_function_privilege('authenticated','bigmais_exp.producao_acougue_operar_v740(uuid,uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Núcleo exposto';END IF;
 RAISE NOTICE 'OK: operações online independentes, reimportação, retirada, encerramento e histórico';
END $$;
