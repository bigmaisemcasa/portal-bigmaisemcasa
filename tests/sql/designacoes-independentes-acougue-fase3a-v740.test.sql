\set ON_ERROR_STOP on
-- Após fixtures das fases 1 e 2, somente banco descartável.
ALTER TABLE bigmais_exp.pedidos ADD COLUMN arquivado_em timestamptz;
ALTER TABLE bigmais_exp.producao_designacoes ADD COLUMN canal_inicio text,ADD COLUMN iniciado_coletor_em timestamptz,ADD COLUMN finalizado_em timestamptz;
ALTER TABLE bigmais_exp.producao_designacao_itens ADD COLUMN origem_superada boolean NOT NULL DEFAULT false,ADD COLUMN iniciado_em timestamptz,ADD COLUMN concluido_em timestamptz,ADD COLUMN motivo_divergencia text,ADD COLUMN revisao_execucao int NOT NULL DEFAULT 0;
CREATE TABLE bigmais_exp.producao_acougue_sugestoes(id bigint PRIMARY KEY,designacao_id bigint,item_id bigint,situacao text,decisao_cliente text,quantidade_autorizada numeric,descricao text,criado_por uuid,concluido_por uuid,decisao_por uuid);
\ir ../../supabase/producao/designacoes-independentes-acougue-fase3a-v740.sql
DO $$
DECLARE de bigint; pe bigint; j jsonb; r jsonb;
BEGIN
 SELECT designacao_id INTO STRICT de FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE item_id=20 AND quantidade=1;
 SELECT designacao_id INTO STRICT pe FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE item_id=22;
 j:=bigmais_exp.producao_acougue_estado_v740(de,20);
 IF j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 1 OR NOT (j->'alertas_origem' ? 'QUANTIDADE_ALTERADA') THEN RAISE EXCEPTION 'Quantidade alterada não pode mudar a instrução'; END IF;
 -- Preço é metadado da cópia; não gera aviso, revisão ou alteração do peso.
 UPDATE bigmais_exp.pedidos_itens SET preco_venda=90 WHERE id=22;
 j:=bigmais_exp.producao_acougue_estado_v740(pe,22);
 IF j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'preco_venda')::numeric IS DISTINCT FROM 5 OR jsonb_array_length(j->'alertas_origem')<>0 THEN RAISE EXCEPTION 'Preço interferiu no preparo'; END IF;
 -- Rota/previsão/observação são avisos, não sobrescrevem a origem.
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista='2026-12-17',status_origem='EM FATURAMENTO' WHERE id=3;
 UPDATE bigmais_exp.pedidos_itens SET observacao='Moído' WHERE id=20;
 j:=bigmais_exp.producao_acougue_estado_v740(de,20);
 IF j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM '2026-12-16' OR j->>'observacao' IS DISTINCT FROM 'Bife' OR NOT (j->'alertas_origem' ?& ARRAY['ROTA_ALTERADA','PREVISAO_ALTERADA','OBSERVACAO_ALTERADA']) THEN RAISE EXCEPTION 'Alteração comercial sobrescreveu instrução'; END IF;
 -- Registros do item original e da autorização são independentes da reimportação.
 UPDATE bigmais_exp.producao_designacao_itens SET iniciado_em=now(),concluido_em=now(),quantidade_separada=0,motivo_divergencia='Indisponível' WHERE designacao_id=de AND item_id=20;
 INSERT INTO bigmais_exp.producao_acougue_sugestoes(id,designacao_id,item_id,situacao,decisao_cliente,quantidade_autorizada,descricao) VALUES(1,de,20,'PENDENTE','AGUARDANDO',NULL,'Alternativa');
 UPDATE bigmais_exp.pedidos_itens SET qtd_origem=0,item_cortado=true WHERE id=20;
 j:=bigmais_exp.producao_acougue_estado_v740(de,20);
 IF j->>'situacao_separacao' IS DISTINCT FROM 'DIVERGENCIA' OR j->>'aguardando_cliente' IS DISTINCT FROM 'true' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') OR jsonb_array_length(j->'sugestoes')<>0 THEN RAISE EXCEPTION 'Pendência do cliente alterada'; END IF;
 UPDATE bigmais_exp.producao_acougue_sugestoes SET decisao_cliente='APROVADA',quantidade_autorizada=1 WHERE id=1;
 j:=bigmais_exp.producao_acougue_estado_v740(de,20);
 IF j->>'aguardando_cliente' IS DISTINCT FROM 'false' OR j->'sugestoes'->0->>'decisao_cliente' IS DISTINCT FROM 'APROVADA' OR j->>'bloqueio_origem' IS NOT NULL THEN RAISE EXCEPTION 'Alternativa autorizada não preservada';END IF;
 -- Cancelamento comercial é aviso: não desfaz baixa, não bloqueia preparo ou alternativa.
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=3;
 j:=bigmais_exp.producao_acougue_estado_v740(de,20);r:=bigmais_exp.producao_acougue_estado_v740(de,21);
 IF j->>'situacao_separacao' IS DISTINCT FROM 'DIVERGENCIA' OR j->>'bloqueio_origem' IS NOT NULL OR r->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR NOT (r->'alertas_origem' ? 'PEDIDO_CANCELADO') THEN RAISE EXCEPTION 'Cancelamento não isolado';END IF;
 UPDATE bigmais_exp.pedidos SET arquivo_id=7,loja_id='outra',pedido_id='ALTERADO',status_origem='DESCONHECIDO' WHERE id=3;
 UPDATE bigmais_exp.pedidos_itens SET sku='OUTRO',unidade='UN' WHERE id=21;
 r:=bigmais_exp.producao_acougue_estado_v740(de,21);
 IF r->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR r->>'sku' IS DISTINCT FROM '21' OR r->>'unidade_designada' IS DISTINCT FROM 'KG' OR r->>'pedido_id' IS DISTINCT FROM '1003' OR r->>'bloqueio_origem' IS NOT NULL OR NOT (r->'alertas_origem' ?& ARRAY['PEDIDO_INDISPONIVEL','IDENTIDADE_PEDIDO','IDENTIDADE_PRODUTO','STATUS_DESCONHECIDO']) THEN RAISE EXCEPTION 'Origem comercial interferiu na designação';END IF;
 IF bigmais_exp.producao_acougue_estado_v740(pe,22)->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' THEN RAISE EXCEPTION 'Outro pedido afetado';END IF;
 IF bigmais_exp.producao_acougue_estado_v740(35,10) IS NOT NULL THEN RAISE EXCEPTION 'Legado reconstruído indevidamente';END IF;
 IF has_function_privilege('anon','bigmais_exp.producao_acougue_estado_v740(bigint,bigint)','EXECUTE') OR has_function_privilege('authenticated','bigmais_exp.producao_acougue_estado_v740(bigint,bigint)','EXECUTE') OR has_function_privilege('service_role','bigmais_exp.producao_acougue_instrucao_v740(bigint,bigint)','EXECUTE') THEN RAISE EXCEPTION 'Núcleo privado exposto';END IF;
 RAISE NOTICE 'OK: instruções, status, preço, autorização, cancelamento, outros pedidos e legado';
END $$;
