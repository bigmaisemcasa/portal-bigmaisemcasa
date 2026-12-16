\set ON_ERROR_STOP on
-- Fase 4A: apenas PostgreSQL descartável, depois dos testes 3F.
ALTER TABLE bigmais_exp.producao_designacao_itens ADD COLUMN retirado_acumulado numeric NOT NULL DEFAULT 0,
 ADD COLUMN sugestao_sku text,ADD COLUMN sugestao_ean text,ADD COLUMN sugestao_descricao text;
ALTER TABLE bigmais_exp.pedidos_itens ADD COLUMN qtd_original numeric,ADD COLUMN valor_origem numeric,ADD COLUMN item_ajustado boolean DEFAULT false;
\ir ../../supabase/producao/designacoes-independentes-coletor-fase4a-v740.sql
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id)
 VALUES(15,'9','1015',current_date,'ENTREGA','ROTA 03','EM SEPARACAO',1),(16,'9','1016',current_date,'ENTREGA','ROTA 07','EM SEPARACAO',1);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade,qtd_original,valor_origem,item_ajustado,observacao)
 VALUES(80,15,'80','0000000000080','Produto de envio','MERCEARIA',2,'UN',3,12,true,'Observação original'),
 (81,16,'81','0000000000081','Produto a retirar','PERECIVEIS',1,'KG',1,20,false,NULL);
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001'; sess uuid:='00000000-0000-4000-8000-000000000002'; did bigint; r jsonb; antes jsonb; depois jsonb; j jsonb; campos text[]:=ARRAY['designacao_id','item_id','sku','pedido_id','unidade_designada','quantidade_designada','situacao_separacao','quantidade_separada','motivo_divergencia','sugestao_sku','revisao_execucao','finalizado_em'];
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[80,81]::bigint[],'00000000-0000-4000-8000-000000000080');did:=(r->>'id')::bigint;
 r:=bigmais_exp.producao_coletor_envios_v740(uid,sess);
 IF r->>'modo' IS DISTINCT FROM 'DEPARTAMENTOS' OR r->>'homologacao' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Contrato de leitura inválido';END IF;
 SELECT x INTO antes FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='80';
 IF antes->>'descricao' IS DISTINCT FROM 'Produto de envio' OR antes->>'ean' IS DISTINCT FROM '0000000000080' OR antes->>'modo_separacao' IS DISTINCT FROM 'PEDIDO' OR (antes->>'qtd_original')::numeric IS DISTINCT FROM 3 OR (antes->>'valor_origem')::numeric IS DISTINCT FROM 12 OR antes->>'item_ajustado' IS DISTINCT FROM 'true' OR antes->>'piloto_real' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Metadados originais ausentes: %',antes;END IF;
 UPDATE bigmais_exp.pedidos SET status_origem='ENTREGUE',rota='ROTA 99',data_prevista=data_prevista+1 WHERE id=15;
 UPDATE bigmais_exp.pedidos_itens SET sku='ALTERADO',ean='999',descricao='Mudou',qtd_origem=0,item_cortado=true,observacao='Mudou',valor_origem=99 WHERE id=80;
 r:=bigmais_exp.producao_coletor_envios_v740(uid,sess);
 SELECT x INTO depois FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='80';
 IF (SELECT jsonb_agg(antes->k ORDER BY n) FROM unnest(campos) WITH ORDINALITY t(k,n)) IS DISTINCT FROM (SELECT jsonb_agg(depois->k ORDER BY n) FROM unnest(campos) WITH ORDINALITY t(k,n)) THEN RAISE EXCEPTION 'Assinatura física mudou após importação';END IF;
 IF depois->>'descricao' IS DISTINCT FROM 'Produto de envio' OR depois->>'rota' IS DISTINCT FROM 'ROTA 03' OR depois->>'item_cortado' IS DISTINCT FROM 'false' OR depois->>'observacao' IS DISTINCT FROM 'Observação original' OR NOT (depois->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Dados de envio sobrescritos';END IF;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=16;
 PERFORM bigmais_exp.producao_retirar_pedido_cancelado_v740(uid,sess,did,16,'Cancelado',true);
 r:=bigmais_exp.producao_coletor_envios_v740(uid,sess);
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='81';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Marcador de retirada ausente';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='80' AND x->>'situacao_separacao'='DESIGNADO') THEN RAISE EXCEPTION 'Outro pedido afetado';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'='35' OR x->>'canal_inicio'='ACOUGUE') THEN RAISE EXCEPTION 'Legado ou canal do açougue misturado à projeção';END IF;
 BEGIN
  PERFORM bigmais_exp.producao_coletor_envios_v740(uid,'00000000-0000-4000-8000-000000000099');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 UPDATE bigmais_exp.producao_identidades_separacao_v1 SET lojas_adicionais=ARRAY['8'] WHERE auth_id=uid;
 IF jsonb_array_length(bigmais_exp.producao_coletor_envios_v740(uid,sess)->'itens')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.producao_identidades_separacao_v1 SET lojas_adicionais=ARRAY['9'] WHERE auth_id=uid;
 IF has_function_privilege('anon','bigmais_exp.producao_coletor_envios_v740(uuid,uuid)','EXECUTE') OR has_function_privilege('authenticated','bigmais_exp.producao_coletor_envios_v740(uuid,uuid)','EXECUTE') OR has_function_privilege('service_role','bigmais_exp.producao_coletor_envios_v740(uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'Projeção privada exposta';END IF;
 RAISE NOTICE 'OK: contrato, assinatura física, reimportação, retirada, sessão, loja e canal';
END $$;
