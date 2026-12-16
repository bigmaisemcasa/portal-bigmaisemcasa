\set ON_ERROR_STOP on
-- Fase 3E, depois das fixtures anteriores, exclusivamente PostgreSQL descartável.
CREATE TABLE bigmais_exp.produtos(sku text,ean text,descricao text,unidade text);
CREATE SEQUENCE bigmais_exp.fixture_sugestoes_seq START 100;
ALTER TABLE bigmais_exp.producao_acougue_sugestoes
 ALTER COLUMN id SET DEFAULT nextval('bigmais_exp.fixture_sugestoes_seq'),
 ALTER COLUMN situacao SET DEFAULT 'PENDENTE',
 ALTER COLUMN decisao_cliente SET DEFAULT 'AGUARDANDO',
 ADD COLUMN sku text,ADD COLUMN ean text,ADD COLUMN unidade text,ADD COLUMN quantidade numeric,
 ADD COLUMN observacao text,ADD COLUMN origem text,ADD COLUMN observacao_autorizada text,
 ADD CONSTRAINT fixture_falha_inclusao CHECK (observacao IS DISTINCT FROM 'FALHA_TESTE');
\ir ../../supabase/producao/designacoes-independentes-acougue-fase3e-v740.sql
INSERT INTO bigmais_exp.produtos VALUES
 ('60','0000609','Original A','PESO'),('61','0000619','Original B','PESO'),
 ('39487','00016391','Músculo Bovino','PESO'),('12345','00012456','Balcão UN','UNIDADE');
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (10,'9','1010',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',1),
 (11,'9','1011',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',1);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade) VALUES
 (60,10,'60','0000609','Original A','ACOUGUE',1,'KG'),(61,10,'61','0000619','Original B','ACOUGUE',2,'KG'),
 (62,11,'62','0000629','Outro pedido','ACOUGUE',1,'KG');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001'; sess uuid:='00000000-0000-4000-8000-000000000002'; did bigint; outro bigint; sid bigint; sid2 bigint; j jsonb; r jsonb; dados jsonb; baixa jsonb; decisao jsonb; dt timestamptz; copia jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[60,61]::bigint[],'00000000-0000-4000-8000-000000000060');did:=(r->>'id')::bigint;
 r:=bigmais_exp.producao_designar_rascunho_v2(uid,sess,uid,'9','ROTA 07','ACOUGUE',ARRAY[62]::bigint[],'00000000-0000-4000-8000-000000000061');outro:=(r->>'id')::bigint;
 dados:=jsonb_build_object('designacao_id',did::text,'item_id','60');
 SELECT origem INTO copia FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=did AND item_id=60;
 PERFORM bigmais_exp.producao_acougue_operar_v740(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text));
 UPDATE bigmais_exp.pedidos_itens SET sku='99999',qtd_origem=0,item_cortado=true WHERE id=60;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=data_prevista+1,status_origem='PRONTO PARA ENTREGA' WHERE id=10;
 r:=bigmais_exp.producao_acougue_sugestoes_operar_v740(uid,sess,'buscar',dados||jsonb_build_object('codigo','60'),'ACOUGUE');
 IF jsonb_array_length(r->'produtos')<>0 THEN RAISE EXCEPTION 'SKU original do envio não excluído';END IF;
 r:=bigmais_exp.producao_acougue_sugestoes_operar_v740(uid,sess,'buscar',dados||jsonb_build_object('codigo','1639'),'ACOUGUE');
 IF r->'produtos'->0->>'sku' IS DISTINCT FROM '39487' THEN RAISE EXCEPTION 'EAN de balança não encontrado';END IF;
 r:=bigmais_exp.producao_acougue_sugestoes_operar_v740(uid,sess,'buscar',dados||jsonb_build_object('codigo','Músculo'),'ACOUGUE');
 IF r->'produtos'->0->>'sku' IS DISTINCT FROM '39487' THEN RAISE EXCEPTION 'Descrição não encontrada';END IF;
 baixa:=dados||jsonb_build_object('quantidade','0','motivo','Indisponível','sugestao','39487','quantidade_sugestao','','observacao_sugestao','');
 BEGIN
  PERFORM bigmais_exp.producao_acougue_sugestoes_operar_v740(uid,sess,'baixar',baixa||jsonb_build_object('observacao_sugestao','FALHA_TESTE'),'ACOUGUE');
  RAISE EXCEPTION 'Falha simulada não ocorreu';
 EXCEPTION WHEN check_violation THEN NULL;END;
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=did AND item_id=60 AND concluido_em IS NOT NULL) THEN RAISE EXCEPTION 'Baixa não revertida';END IF;
 r:=bigmais_exp.producao_acougue_sugestoes_operar_v740(uid,sess,'baixar',baixa,'ACOUGUE');sid:=(r->>'sugestao_id')::bigint;
 IF sid IS NULL OR NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes WHERE id=sid AND decisao_cliente='AGUARDANDO' AND quantidade IS NULL) THEN RAISE EXCEPTION 'Sugestão não registrada';END IF;
 r:=bigmais_exp.producao_acougue_sugestoes_operar_v740(uid,sess,'baixar',baixa,'ACOUGUE');
 IF r->>'reenvio' IS DISTINCT FROM 'true' OR (r->>'sugestao_id')::bigint<>sid THEN RAISE EXCEPTION 'Sugestão duplicada';END IF;
 PERFORM bigmais_exp.producao_acougue_operar_v740(uid,sess,'abrir',jsonb_build_object('designacao_id',outro::text));
 PERFORM bigmais_exp.producao_acougue_operar_v740(uid,sess,'baixar',jsonb_build_object('designacao_id',outro::text,'item_id','62','quantidade','1','motivo',''));
 PERFORM bigmais_exp.producao_acougue_operar_v740(uid,sess,'finalizar',jsonb_build_object('designacao_id',outro::text));
 decisao:=dados||jsonb_build_object('sugestao_id',sid::text,'decisao','APROVADA','quantidade_autorizada','1.2','observacao_autorizada','Moído');
 BEGIN
  PERFORM bigmais_exp.producao_acougue_sugestoes_operar_v740(uid,sess,'decidir_sugestao',decisao,'ACOUGUE');
  RAISE EXCEPTION 'Tablet autorizou cliente';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 r:=bigmais_exp.producao_acougue_sugestoes_operar_v740(uid,sess,'decidir_sugestao',decisao,'GESTAO');
 SELECT decisao_em INTO dt FROM bigmais_exp.producao_acougue_sugestoes WHERE id=sid;
 r:=bigmais_exp.producao_acougue_sugestoes_operar_v740(uid,sess,'decidir_sugestao',decisao,'GESTAO');
 IF r->>'reenvio' IS DISTINCT FROM 'true' OR dt IS DISTINCT FROM (SELECT decisao_em FROM bigmais_exp.producao_acougue_sugestoes WHERE id=sid) THEN RAISE EXCEPTION 'Reenvio mudou autorização';END IF;
 PERFORM bigmais_exp.producao_acougue_operar_v740(uid,sess,'resolver',dados||jsonb_build_object('sugestao_id',sid::text,'situacao','PREPARADO','decisao_em',dt));
 dados:=jsonb_build_object('designacao_id',did::text,'item_id','61');
 PERFORM bigmais_exp.producao_acougue_sugestoes_operar_v740(uid,sess,'baixar',dados||jsonb_build_object('quantidade','0','motivo','Indisponível','sugestao','','quantidade_sugestao','','observacao_sugestao',''),'ACOUGUE');
 r:=bigmais_exp.producao_acougue_sugestoes_operar_v740(uid,sess,'enviar',dados||jsonb_build_object('sugestao','12345','quantidade_sugestao','2','observacao_sugestao','Fatiado'),'GESTAO');sid2:=(r->>'sugestao_id')::bigint;
 PERFORM bigmais_exp.producao_acougue_sugestoes_operar_v740(uid,sess,'decidir_sugestao',dados||jsonb_build_object('sugestao_id',sid2::text,'decisao','RECUSADA'),'GESTAO');
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes WHERE id=sid2 AND situacao='INDISPONIVEL' AND decisao_cliente='RECUSADA') THEN RAISE EXCEPTION 'Recusa não registrada';END IF;
 PERFORM bigmais_exp.producao_acougue_operar_v740(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text));
 IF copia IS DISTINCT FROM (SELECT origem FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=did AND item_id=60) THEN RAISE EXCEPTION 'Snapshot alterado';END IF;
 IF has_function_privilege('anon','bigmais_exp.producao_acougue_sugestoes_operar_v740(uuid,uuid,text,jsonb,text)','EXECUTE') OR has_function_privilege('authenticated','bigmais_exp.producao_acougue_sugestoes_operar_v740(uuid,uuid,text,jsonb,text)','EXECUTE') THEN RAISE EXCEPTION 'Rotina privada exposta';END IF;
 RAISE NOTICE 'OK: catálogo, falta atômica, reenvio, autorização, recusa, outras designações e histórico';
END $$;
