\set ON_ERROR_STOP on
-- Banco descartável, sem credenciais nem dados de produção.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA bigmais_exp;
CREATE TABLE bigmais_exp.lojas(id text PRIMARY KEY,numero text,nome text);
CREATE TABLE bigmais_exp.pedidos(id bigint PRIMARY KEY,loja_id text,pedido_id text,data_prevista date,modalidade text,rota text,turno text,hora_prevista_inicio time,hora_prevista_fim time,status_origem text,opcao_troca text);
CREATE TABLE bigmais_exp.pedidos_itens(id bigint PRIMARY KEY,pedido_pk bigint REFERENCES bigmais_exp.pedidos(id),sku text,ean text,descricao text,departamento text,observacao text,qtd_origem numeric,preco_venda numeric,unidade text,item_cortado boolean DEFAULT false);
CREATE TABLE bigmais_exp.producao_identidades_separacao_v1(auth_id uuid PRIMARY KEY,nome text);
CREATE TABLE bigmais_exp.producao_designacoes(id bigint PRIMARY KEY,loja_id text,separador_auth_id uuid,modo_separacao text,criado_em timestamptz DEFAULT now());
CREATE TABLE bigmais_exp.producao_designacao_itens(designacao_id bigint REFERENCES bigmais_exp.producao_designacoes(id),item_id bigint REFERENCES bigmais_exp.pedidos_itens(id),quantidade numeric,unidade text,grupo_origem jsonb,revisao_origem text,complemento_de bigint,quantidade_separada numeric,saldo_anterior numeric DEFAULT 0,alvo_origem numeric,PRIMARY KEY(designacao_id,item_id));
CREATE TABLE bigmais_exp.producao_designacoes_grupos_v1(designacao_id bigint PRIMARY KEY REFERENCES bigmais_exp.producao_designacoes(id),grupo jsonb);
INSERT INTO bigmais_exp.lojas VALUES ('9','9','Loja de teste');
INSERT INTO bigmais_exp.producao_identidades_separacao_v1 VALUES ('00000000-0000-4000-8000-000000000001','Separador de teste');
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem) VALUES (1,'9','1001','2026-12-16','ENTREGA','ROTA 13','EM SEPARACAO'),(2,'9','1002','2026-12-16','RETIRADA',null,'EM SEPARACAO');
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,observacao,qtd_origem,preco_venda,unidade) VALUES (10,1,'10563','000730594','Original','ACOUGUE','PECA.',1,40,'KG'),(11,2,'20','00001234','Balcão','PERECIVEIS','2 unidades',2,5,'UN');
INSERT INTO bigmais_exp.producao_designacoes(id,loja_id,separador_auth_id,modo_separacao) VALUES (35,'9','00000000-0000-4000-8000-000000000001','PEDIDO'),(36,'9','00000000-0000-4000-8000-000000000001','DEPARTAMENTO'),(37,'9','00000000-0000-4000-8000-000000000001','PEDIDO'),(38,'8','00000000-0000-4000-8000-000000000001','PEDIDO');
-- Duas designações anteriores à migração: açougue (#35) e coletor (#34).
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade) VALUES (13,2,'13','00013','Legado coletor','MERCEARIA',1,'UN');
INSERT INTO bigmais_exp.producao_designacoes(id,loja_id,separador_auth_id,modo_separacao) VALUES (34,'9','00000000-0000-4000-8000-000000000001','PEDIDO');
INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade) VALUES (34,13,1,'UN');
-- Linha antiga: item distinto para respeitar o índice real de exclusividade.
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,observacao,qtd_origem,preco_venda,unidade) SELECT 14,pedido_pk,sku,ean,descricao,departamento,observacao,qtd_origem,preco_venda,unidade FROM bigmais_exp.pedidos_itens WHERE id=10;
INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade) VALUES (35,14,1,'KG');
INSERT INTO bigmais_exp.producao_designacoes_grupos_v1 VALUES (36,'{"nome":"Carnes"}');
\ir ../../supabase/producao/designacoes-independentes-fase1-v740.sql
INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade,grupo_origem,revisao_origem) VALUES (36,10,1,'KG',null,'rev1'),(37,11,2,'UN','{"nome":"Perecíveis de balcão"}','rev2');
-- Simula reimportação, substituição e alteração de rota/status.
UPDATE bigmais_exp.pedidos_itens SET qtd_origem=0,item_cortado=true,descricao='Descrição alterada',preco_venda=55,observacao='Outra instrução' WHERE id=10;
UPDATE bigmais_exp.pedidos SET rota='ROTA 99',status_origem='CANCELADO',data_prevista='2026-12-17' WHERE id=1;
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade) VALUES (12,1,'39487','16391','Alternativa','ACOUGUE',1,'KG');
-- Registro operacional continua mutável sem tocar a cópia de envio.
UPDATE bigmais_exp.producao_designacao_itens SET quantidade_separada=0 WHERE designacao_id=36;
DO $$
DECLARE s bigmais_exp.producao_designacao_snapshot_v1%ROWTYPE; n int;
BEGIN
 SELECT * INTO STRICT s FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=36 AND item_id=10;
 IF s.quantidade<>1 OR s.unidade<>'KG' OR s.origem->>'descricao'<>'Original' OR s.origem->>'ean'<>'000730594' OR s.origem->>'observacao'<>'PECA.' OR s.origem->>'rota'<>'ROTA 13' OR s.origem->>'data_prevista'<>'2026-12-16' OR s.origem->>'status_origem_no_envio'<>'EM SEPARACAO' OR s.origem->>'preco_venda_no_envio'<>'40' THEN RAISE EXCEPTION 'Origem não preservada';END IF;
 IF s.origem->'grupo_origem'->>'nome'<>'Carnes' THEN RAISE EXCEPTION 'Grupo não preservado';END IF;
 IF (SELECT origem->>'rota' FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=37)<>'RETIRADA' THEN RAISE EXCEPTION 'Retirada inválida';END IF;
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=35 OR item_id=12) THEN RAISE EXCEPTION 'Captura histórica ou duplicação indevida';END IF;
 BEGIN
  UPDATE bigmais_exp.producao_designacao_snapshot_v1 SET quantidade=5 WHERE designacao_id=36;
  RAISE EXCEPTION 'Atualização indevidamente aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Snapshot de envio imutável%' THEN RAISE;END IF;END;
 BEGIN
  DELETE FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=36;
  RAISE EXCEPTION 'Exclusão indevidamente aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Snapshot de envio imutável%' THEN RAISE;END IF;END;
 BEGIN
  INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade) VALUES (38,11,1,'UN');
  RAISE EXCEPTION 'Outra loja indevidamente aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Não foi possível capturar%' THEN RAISE;END IF;END;
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=38) THEN RAISE EXCEPTION 'Inserção não atômica';END IF;
 IF has_table_privilege('anon','bigmais_exp.producao_designacao_snapshot_v1','SELECT') OR has_table_privilege('authenticated','bigmais_exp.producao_designacao_snapshot_v1','SELECT') OR has_table_privilege('service_role','bigmais_exp.producao_designacao_snapshot_v1','INSERT') THEN RAISE EXCEPTION 'Privilégio indevido';END IF;
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='bigmais_exp.producao_designacao_snapshot_v1'::regclass) THEN RAISE EXCEPTION 'RLS desativada';END IF;
 SELECT count(*) INTO n FROM bigmais_exp.producao_designacao_snapshot_v1;
 IF n<>2 THEN RAISE EXCEPTION 'Total incorreto';END IF;
 RAISE NOTICE 'OK: captura, reimportação, isolamento, imutabilidade, atomicidade, legado e permissões';
END $$;
