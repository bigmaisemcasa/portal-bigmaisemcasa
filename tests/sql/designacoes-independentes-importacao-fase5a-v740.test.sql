\set ON_ERROR_STOP on
-- Fase 5A, após fixtures anteriores. Importador e gatilho reais, schema comercial sintético.
ALTER TABLE bigmais_exp.importacoes_pedidos ADD COLUMN hash_completo text,ADD COLUMN hash_rotas text,
 ADD COLUMN iniciado_por text,ADD COLUMN criado_em timestamptz DEFAULT now(),ADD COLUMN concluido_em timestamptz;
CREATE SEQUENCE bigmais_exp.fixture_importacoes_seq START 100;
ALTER TABLE bigmais_exp.importacoes_pedidos ALTER COLUMN id SET DEFAULT nextval('bigmais_exp.fixture_importacoes_seq');
ALTER TABLE bigmais_exp.pedidos ADD COLUMN pedido_erp text,ADD COLUMN data_pedido date,
 ADD COLUMN nota_fiscal text,ADD COLUMN data_nota_fiscal date,ADD COLUMN valor_original numeric,
 ADD COLUMN valor_origem numeric,ADD COLUMN taxa_origem numeric,ADD COLUMN desconto_promocao numeric,
 ADD COLUMN desconto_cupom numeric,ADD COLUMN desconto_total_produtos numeric,ADD COLUMN desconto_frete numeric,
 ADD COLUMN cashback numeric,ADD COLUMN criado_em timestamptz DEFAULT now(),ADD COLUMN atualizado_em timestamptz DEFAULT now();
CREATE SEQUENCE bigmais_exp.fixture_pedidos_seq START 1000;
ALTER TABLE bigmais_exp.pedidos ALTER COLUMN id SET DEFAULT nextval('bigmais_exp.fixture_pedidos_seq');
ALTER TABLE bigmais_exp.pedidos_itens ADD COLUMN chave_item text,ADD COLUMN produto_id text,
 ADD COLUMN valor_original numeric,ADD COLUMN desconto numeric,ADD COLUMN motivo_corte text,
 ADD COLUMN motivo_ajuste text,ADD COLUMN categorias text,ADD COLUMN marca text,ADD COLUMN promocao text,
 ADD COLUMN promocao_vinculada text,ADD COLUMN atualizado_em timestamptz DEFAULT now();
CREATE SEQUENCE bigmais_exp.fixture_itens_seq START 1000;
ALTER TABLE bigmais_exp.pedidos_itens ALTER COLUMN id SET DEFAULT nextval('bigmais_exp.fixture_itens_seq');
CREATE TABLE bigmais_exp.pedidos_detalhes(pedido_pk bigint PRIMARY KEY,nome_cliente text,forma_pagamento text,status_pagamento text,motivo_cancelamento text);
CREATE TABLE bigmais_exp.pedidos_historico(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,pedido_pk bigint,importacao_id bigint,registrado_em timestamptz DEFAULT now(),tipo text,alteracoes jsonb);
ALTER TABLE bigmais_exp.produtos ADD COLUMN id text,ADD COLUMN departamento text;
UPDATE bigmais_exp.produtos SET id=sku,departamento='ACOUGUE';
INSERT INTO bigmais_exp.produtos(sku,ean,descricao,unidade,id,departamento) VALUES
 ('1000','00001000','Carne original','PESO','1000','ACOUGUE'),('1001','00001001','Mercearia original','UNIDADE','1001','MERCEARIA'),
 ('1002','00001002','Alternativa','PESO','1002','ACOUGUE');
-- Prepara a linha legada anterior à captura; apenas dados sintéticos.
UPDATE bigmais_exp.pedidos SET status_origem='EM SEPARACAO' WHERE id=2;
UPDATE bigmais_exp.producao_designacao_itens di SET rota_origem='RETIRADA',departamento_origem='MERCEARIA',
 revisao_origem=md5((to_jsonb(i)-'atualizado_em')::text) FROM bigmais_exp.pedidos_itens i
 WHERE di.designacao_id=34 AND di.item_id=i.id;
CREATE OR REPLACE FUNCTION bigmais_exp.producao_reconciliar_origem_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE antigos jsonb;novos jsonb;
BEGIN
 antigos:=to_jsonb(OLD)-ARRAY['atualizado_em','preco_venda','valor_original','valor_origem','desconto'];
 novos:=to_jsonb(NEW)-ARRAY['atualizado_em','preco_venda','valor_original','valor_origem','desconto'];
 IF antigos=novos THEN
  UPDATE bigmais_exp.producao_designacao_itens SET revisao_origem=md5((to_jsonb(NEW)-'atualizado_em')::text)
   WHERE item_id=NEW.id AND ativo AND NOT EXISTS (SELECT 1 FROM bigmais_exp.producao_designacoes dx WHERE dx.id=producao_designacao_itens.designacao_id AND dx.finalizado_em IS NOT NULL) AND revisao_origem=md5((to_jsonb(OLD)-'atualizado_em')::text);
 ELSIF (antigos-ARRAY['qtd_origem','qtd_original','item_ajustado','motivo_ajuste'])=(novos-ARRAY['qtd_origem','qtd_original','item_ajustado','motivo_ajuste'])
   AND NEW.qtd_origem>0 AND NEW.item_cortado IS NOT TRUE THEN
  UPDATE bigmais_exp.producao_designacao_itens di SET quantidade=NEW.qtd_origem,revisao_origem=md5((to_jsonb(NEW)-'atualizado_em')::text)
  FROM bigmais_exp.producao_designacoes d,bigmais_exp.pedidos p
  WHERE di.item_id=NEW.id AND di.ativo AND di.designacao_id=d.id AND p.id=NEW.pedido_pk
   AND d.situacao='RASCUNHO' AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND di.iniciado_em IS NULL AND di.concluido_em IS NULL
   AND NOT di.origem_superada AND di.complemento_de IS NULL AND di.revisao_origem=md5((to_jsonb(OLD)-'atualizado_em')::text)
   AND p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND p.arquivo_id IS NULL AND p.loja_id=d.loja_id AND NEW.departamento=(CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)
   AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END)=CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END;
 END IF;
 RETURN NEW;
END $function$;
CREATE OR REPLACE FUNCTION bigmais_exp.importar_pedidos_lote_v1(p_hash_completo text, p_hash_rotas text, p_revisao bigint, p_ator text, p_lote jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 v_imp bigint; v_prev bigint; v_hash text; v_ja bigmais_exp.importacoes_pedidos%ROWTYPE;
 v_p jsonb; v_item jsonb; v_pk bigint; v_n int; v_ni int:=0; v_novos int:=0; v_alterados int:=0; v_iguais int:=0; v_sem_catalogo int:=0;
 h bigmais_exp.pedidos%ROWTYPE; old_h bigmais_exp.pedidos%ROWTYPE;
 d bigmais_exp.pedidos_detalhes%ROWTYPE; old_d bigmais_exp.pedidos_detalhes%ROWTYPE;
 i bigmais_exp.pedidos_itens%ROWTYPE; old_i bigmais_exp.pedidos_itens%ROWTYPE;
 v_header jsonb; v_old_header jsonb; v_det jsonb; v_old_det jsonb; v_ih jsonb; v_old_ih jsonb; v_delta jsonb; v_item_delta jsonb; v_resumo jsonb;
 v_new boolean; v_changed boolean; v_count int;
BEGIN
 IF current_user <> 'postgres' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Importador interno não autorizado'; END IF;
 IF p_hash_completo IS NULL OR p_hash_completo !~ '^[0-9a-f]{64}$' OR p_hash_rotas IS NULL OR p_hash_rotas !~ '^[0-9a-f]{64}$' OR p_revisao IS NULL OR p_revisao<0 OR p_ator IS NULL OR length(btrim(p_ator)) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Identificação do lote inválida'; END IF;
 IF jsonb_typeof(p_lote) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Lote inválido'; END IF;
 v_n:=jsonb_array_length(p_lote);
 IF v_n NOT BETWEEN 1 AND 2000 OR octet_length(p_lote::text)>30000000 THEN RAISE EXCEPTION 'Limite de lote excedido'; END IF;
 v_hash:=encode(sha256(convert_to(p_lote::text,'UTF8')),'hex');
 PERFORM pg_advisory_xact_lock(6192026,2);
 LOCK TABLE bigmais_exp.importacoes_pedidos,bigmais_exp.pedidos,bigmais_exp.pedidos_detalhes,bigmais_exp.pedidos_itens,bigmais_exp.pedidos_historico IN SHARE ROW EXCLUSIVE MODE;
 SELECT * INTO v_ja FROM bigmais_exp.importacoes_pedidos WHERE hash_completo=p_hash_completo AND hash_rotas=p_hash_rotas AND status='CONCLUIDA';
 IF FOUND THEN
  IF v_ja.resumo->>'hash_lote' IS DISTINCT FROM v_hash THEN RAISE EXCEPTION 'Par de arquivos já registrado com conteúdo diferente'; END IF;
  RETURN v_ja.resumo||jsonb_build_object('importacao_id',v_ja.id,'reenvio',true);
 END IF;
 SELECT coalesce(max(id),0) INTO v_prev FROM bigmais_exp.importacoes_pedidos WHERE status='CONCLUIDA';
 IF v_prev<>p_revisao THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Prévia desatualizada: revise o lote novamente'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_lote) x GROUP BY x->'pedido'->>'loja_id',x->'pedido'->>'pedido_id' HAVING count(*)>1) THEN RAISE EXCEPTION 'Pedido duplicado no lote'; END IF;
 INSERT INTO bigmais_exp.importacoes_pedidos(hash_completo,hash_rotas,iniciado_por,status) VALUES(p_hash_completo,p_hash_rotas,btrim(p_ator),'PROCESSANDO') RETURNING id INTO v_imp;
 FOR v_p IN SELECT value FROM jsonb_array_elements(p_lote) LOOP
  IF jsonb_typeof(v_p) IS DISTINCT FROM 'object' OR (v_p - ARRAY['pedido','detalhes','itens']::text[]) <> '{}'::jsonb OR jsonb_typeof(v_p->'pedido') IS DISTINCT FROM 'object' OR jsonb_typeof(v_p->'detalhes') IS DISTINCT FROM 'object' OR jsonb_typeof(v_p->'itens') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Estrutura de pedido inválida'; END IF;
  IF ((v_p->'pedido') - ARRAY['loja_id','pedido_id','pedido_erp','data_pedido','data_prevista','status_origem','modalidade','rota','turno','hora_prevista_inicio','hora_prevista_fim','opcao_troca','nota_fiscal','data_nota_fiscal','valor_original','valor_origem','taxa_origem','desconto_promocao','desconto_cupom','desconto_total_produtos','desconto_frete','cashback']::text[])<>'{}'::jsonb OR ((v_p->'detalhes') - ARRAY['forma_pagamento','status_pagamento','motivo_cancelamento']::text[])<>'{}'::jsonb THEN RAISE EXCEPTION 'Campos de pedido não autorizados'; END IF;
  IF jsonb_array_length(v_p->'itens') NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Quantidade de linhas inválida'; END IF;
  v_ni:=v_ni+jsonb_array_length(v_p->'itens'); IF v_ni>50000 THEN RAISE EXCEPTION 'Limite de itens excedido'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(v_p->'itens') x GROUP BY x->>'sku' HAVING count(*)>1) THEN RAISE EXCEPTION 'SKU repetido no pedido; revisão necessária'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each(v_p->'pedido') x WHERE x.key=ANY(ARRAY['valor_original','valor_origem','taxa_origem','desconto_promocao','desconto_cupom','desconto_total_produtos','desconto_frete','cashback']::text[]) AND x.value<>'null'::jsonb AND (jsonb_typeof(x.value)<>'string' OR x.value#>>'{}' !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$')) THEN RAISE EXCEPTION 'Valor monetário inválido'; END IF;
  h:=jsonb_populate_record(NULL::bigmais_exp.pedidos,v_p->'pedido');
  -- Normaliza após o hash do lote, preservando reenvios antigos.
  IF h.nota_fiscal ~ '^0+$' THEN h.nota_fiscal:=NULL; END IF;
  d:=jsonb_populate_record(NULL::bigmais_exp.pedidos_detalhes,v_p->'detalhes');
  IF h.loja_id IS NULL OR h.pedido_id IS NULL OR h.pedido_id !~ '^[0-9]{1,24}$' OR h.data_pedido IS NULL OR h.data_prevista IS NULL OR h.status_origem IS NULL OR h.status_origem NOT IN ('ENTREGUE','CANCELADO','PAGAMENTO AUTORIZADO','PRONTO PARA ENTREGA','EM SEPARACAO','EM FATURAMENTO','DISPONIVEL PARA RETIRADA','AGUARDANDO LIBERACAO','PAGAMENTO PENDENTE') OR h.modalidade IS NULL OR h.modalidade NOT IN ('ENTREGA','RETIRADA') THEN RAISE EXCEPTION 'Cabeçalho inválido'; END IF;
  SELECT * INTO old_h FROM bigmais_exp.pedidos WHERE loja_id=h.loja_id AND pedido_id=h.pedido_id FOR UPDATE;
  v_new:=NOT FOUND; v_header:=to_jsonb(h) - ARRAY['id','criado_em','atualizado_em','ultima_importacao_id','arquivo_id','arquivado_em']::text[];
  v_old_header:=NULL;v_old_det:=NULL;v_item_delta:='[]'::jsonb;
  v_det:=to_jsonb(d)-ARRAY['pedido_pk','nome_cliente']::text[];
  IF v_new THEN
   INSERT INTO bigmais_exp.pedidos(loja_id,pedido_id,pedido_erp,data_pedido,data_prevista,status_origem,modalidade,rota,turno,hora_prevista_inicio,hora_prevista_fim,opcao_troca,nota_fiscal,data_nota_fiscal,valor_original,valor_origem,taxa_origem,desconto_promocao,desconto_cupom,desconto_total_produtos,desconto_frete,cashback,ultima_importacao_id) VALUES(h.loja_id,h.pedido_id,h.pedido_erp,h.data_pedido,h.data_prevista,h.status_origem,h.modalidade,h.rota,h.turno,h.hora_prevista_inicio,h.hora_prevista_fim,h.opcao_troca,h.nota_fiscal,h.data_nota_fiscal,h.valor_original,h.valor_origem,h.taxa_origem,h.desconto_promocao,h.desconto_cupom,h.desconto_total_produtos,h.desconto_frete,h.cashback,v_imp) RETURNING id INTO v_pk;
   INSERT INTO bigmais_exp.pedidos_detalhes(pedido_pk,forma_pagamento,status_pagamento,motivo_cancelamento) VALUES(v_pk,d.forma_pagamento,d.status_pagamento,d.motivo_cancelamento);
   v_changed:=true;v_novos:=v_novos+1;
  ELSE
   v_pk:=old_h.id;
   IF old_h.arquivo_id IS NOT NULL THEN RAISE EXCEPTION 'Pedido arquivado exige recuperação controlada'; END IF;
   IF old_h.data_pedido IS DISTINCT FROM h.data_pedido OR (old_h.status_origem IN ('ENTREGUE','CANCELADO') AND old_h.status_origem<>h.status_origem) THEN RAISE EXCEPTION 'Identidade ou situação final divergente; revisão necessária'; END IF;
   IF EXISTS(SELECT 1 FROM bigmais_exp.pedidos_itens t WHERE t.pedido_pk=v_pk AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v_p->'itens') x WHERE x->>'chave_item'=t.chave_item)) THEN RAISE EXCEPTION 'Item ausente na reimportação; não será excluído automaticamente'; END IF;
   v_old_header:=to_jsonb(old_h)-ARRAY['id','criado_em','atualizado_em','ultima_importacao_id','arquivo_id','arquivado_em']::text[];
   SELECT * INTO old_d FROM bigmais_exp.pedidos_detalhes WHERE pedido_pk=v_pk;
   IF FOUND THEN v_old_det:=to_jsonb(old_d)-ARRAY['pedido_pk','nome_cliente']::text[]; END IF;
   v_changed:=v_header IS DISTINCT FROM v_old_header OR v_det IS DISTINCT FROM v_old_det;
   IF v_header IS DISTINCT FROM v_old_header THEN UPDATE bigmais_exp.pedidos SET pedido_erp=h.pedido_erp,data_pedido=h.data_pedido,data_prevista=h.data_prevista,status_origem=h.status_origem,modalidade=h.modalidade,rota=h.rota,turno=h.turno,hora_prevista_inicio=h.hora_prevista_inicio,hora_prevista_fim=h.hora_prevista_fim,opcao_troca=h.opcao_troca,nota_fiscal=h.nota_fiscal,data_nota_fiscal=h.data_nota_fiscal,valor_original=h.valor_original,valor_origem=h.valor_origem,taxa_origem=h.taxa_origem,desconto_promocao=h.desconto_promocao,desconto_cupom=h.desconto_cupom,desconto_total_produtos=h.desconto_total_produtos,desconto_frete=h.desconto_frete,cashback=h.cashback WHERE id=v_pk; END IF;
   IF v_det IS DISTINCT FROM v_old_det THEN INSERT INTO bigmais_exp.pedidos_detalhes(pedido_pk,forma_pagamento,status_pagamento,motivo_cancelamento) VALUES(v_pk,d.forma_pagamento,d.status_pagamento,d.motivo_cancelamento) ON CONFLICT(pedido_pk) DO UPDATE SET forma_pagamento=excluded.forma_pagamento,status_pagamento=excluded.status_pagamento,motivo_cancelamento=excluded.motivo_cancelamento; END IF;
  END IF;
  FOR v_item IN SELECT value FROM jsonb_array_elements(v_p->'itens') LOOP
   IF jsonb_typeof(v_item) IS DISTINCT FROM 'object' OR (v_item-ARRAY['chave_item','sku','ean','descricao','unidade','qtd_original','qtd_origem','preco_venda','valor_original','valor_origem','desconto','observacao','item_incluido','item_cortado','motivo_corte','item_ajustado','motivo_ajuste','categorias','marca','promocao','promocao_vinculada']::text[])<>'{}'::jsonb THEN RAISE EXCEPTION 'Campos de item não autorizados'; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_each(v_item) x WHERE x.key=ANY(ARRAY['qtd_original','qtd_origem','preco_venda','valor_original','valor_origem','desconto']) AND x.value<>'null'::jsonb AND (jsonb_typeof(x.value)<>'string' OR x.value#>>'{}' !~ CASE WHEN x.key IN ('qtd_original','qtd_origem') THEN '^[0-9]{1,11}(\.[0-9]{1,3})?$' WHEN x.key='preco_venda' THEN '^[0-9]{1,10}(\.[0-9]{1,4})?$' ELSE '^[0-9]{1,12}(\.[0-9]{1,2})?$' END)) THEN RAISE EXCEPTION 'Quantidade ou valor de item inválido'; END IF;
   i:=jsonb_populate_record(NULL::bigmais_exp.pedidos_itens,v_item);
   IF i.sku IS NULL OR i.sku !~ '^[0-9]{1,32}$' OR i.chave_item IS DISTINCT FROM 'sku:'||i.sku OR i.descricao IS NULL OR length(btrim(i.descricao))=0 OR i.unidade IS NULL OR i.unidade NOT IN ('UN','KG') OR i.qtd_origem IS NULL OR i.qtd_origem<0 OR (i.unidade='UN' AND (i.qtd_origem<>trunc(i.qtd_origem) OR (i.qtd_original<>trunc(i.qtd_original) AND i.item_ajustado IS DISTINCT FROM true))) THEN RAISE EXCEPTION 'Item inválido'; END IF;
   SELECT count(*),min(p.id),min(p.departamento) INTO v_count,i.produto_id,i.departamento FROM bigmais_exp.produtos p WHERE p.sku=i.sku;
   IF v_count>1 THEN RAISE EXCEPTION 'SKU ambíguo no catálogo'; END IF;
   IF v_count=0 THEN v_sem_catalogo:=v_sem_catalogo+1; END IF;
   SELECT * INTO old_i FROM bigmais_exp.pedidos_itens WHERE pedido_pk=v_pk AND chave_item=i.chave_item FOR UPDATE;
   v_ih:=to_jsonb(i) - ARRAY['id','pedido_pk','atualizado_em']::text[];
   IF NOT FOUND THEN
    INSERT INTO bigmais_exp.pedidos_itens(pedido_pk,produto_id,departamento,chave_item,sku,ean,descricao,unidade,qtd_original,qtd_origem,preco_venda,valor_original,valor_origem,desconto,observacao,item_incluido,item_cortado,motivo_corte,item_ajustado,motivo_ajuste,categorias,marca,promocao,promocao_vinculada) VALUES(v_pk,i.produto_id,i.departamento,i.chave_item,i.sku,i.ean,i.descricao,i.unidade,i.qtd_original,i.qtd_origem,i.preco_venda,i.valor_original,i.valor_origem,i.desconto,i.observacao,i.item_incluido,i.item_cortado,i.motivo_corte,i.item_ajustado,i.motivo_ajuste,i.categorias,i.marca,i.promocao,i.promocao_vinculada);
    v_changed:=true;
    v_item_delta:=v_item_delta||jsonb_build_array(jsonb_build_object('chave',i.chave_item,'tipo','ADICIONADO','qtd',i.qtd_origem,'cortado',i.item_cortado));
   ELSE
    v_old_ih:=to_jsonb(old_i)-ARRAY['id','pedido_pk','atualizado_em']::text[];
    IF v_ih IS DISTINCT FROM v_old_ih THEN
     UPDATE bigmais_exp.pedidos_itens SET produto_id=i.produto_id,departamento=i.departamento,sku=i.sku,ean=i.ean,descricao=i.descricao,unidade=i.unidade,qtd_original=i.qtd_original,qtd_origem=i.qtd_origem,preco_venda=i.preco_venda,valor_original=i.valor_original,valor_origem=i.valor_origem,desconto=i.desconto,observacao=i.observacao,item_incluido=i.item_incluido,item_cortado=i.item_cortado,motivo_corte=i.motivo_corte,item_ajustado=i.item_ajustado,motivo_ajuste=i.motivo_ajuste,categorias=i.categorias,marca=i.marca,promocao=i.promocao,promocao_vinculada=i.promocao_vinculada,atualizado_em=now() WHERE id=old_i.id;
     v_changed:=true;
     v_item_delta:=v_item_delta||jsonb_build_array(jsonb_build_object('chave',i.chave_item,'tipo','ALTERADO','qtd_anterior',old_i.qtd_origem,'qtd',i.qtd_origem,'cortado_anterior',old_i.item_cortado,'cortado',i.item_cortado,'campos',(SELECT coalesce(jsonb_agg(k ORDER BY k),'[]'::jsonb) FROM jsonb_object_keys(v_ih) k WHERE v_ih->k IS DISTINCT FROM v_old_ih->k)));
    END IF;
   END IF;
  END LOOP;
  UPDATE bigmais_exp.pedidos SET ultima_importacao_id=v_imp,atualizado_em=CASE WHEN v_changed THEN now() ELSE atualizado_em END WHERE id=v_pk;
  IF v_changed THEN
   v_delta:=jsonb_build_object('status_anterior',old_h.status_origem,'status_atual',h.status_origem,'campos_pedido',(SELECT coalesce(jsonb_agg(k ORDER BY k),'[]'::jsonb) FROM jsonb_object_keys(v_header) k WHERE v_header->k IS DISTINCT FROM v_old_header->k),'campos_detalhes',(SELECT coalesce(jsonb_agg(k ORDER BY k),'[]'::jsonb) FROM jsonb_object_keys(v_det) k WHERE v_det->k IS DISTINCT FROM v_old_det->k),'itens',v_item_delta);
   INSERT INTO bigmais_exp.pedidos_historico(pedido_pk,importacao_id,tipo,alteracoes) VALUES(v_pk,v_imp,CASE WHEN v_new THEN 'CRIADO' ELSE 'ATUALIZADO' END,v_delta);
   IF NOT v_new THEN v_alterados:=v_alterados+1; END IF;
  ELSE v_iguais:=v_iguais+1; END IF;
 END LOOP;
 v_resumo:=jsonb_build_object('hash_lote',v_hash,'pedidos',v_n,'itens',v_ni,'novos',v_novos,'alterados',v_alterados,'inalterados',v_iguais,'itens_sem_catalogo',v_sem_catalogo);
 UPDATE bigmais_exp.importacoes_pedidos SET status='CONCLUIDA',concluido_em=now(),resumo=v_resumo WHERE id=v_imp;
 RETURN v_resumo||jsonb_build_object('importacao_id',v_imp,'reenvio',false);
END $function$;

CREATE TRIGGER producao_reconciliar_origem_v1 AFTER UPDATE ON bigmais_exp.pedidos_itens
 FOR EACH ROW EXECUTE FUNCTION bigmais_exp.producao_reconciliar_origem_v1();
\ir ../../supabase/producao/designacoes-independentes-importacao-fase5a-v740.sql
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001'; sess uuid:='00000000-0000-4000-8000-000000000002';
 dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; rev bigint; r jsonb; lote jsonb;
 pa bigint; pc bigint; ia bigint; ic bigint; da bigint; dc bigint; antes jsonb; original jsonb; j jsonb; n int;
BEGIN
 SELECT coalesce(max(id),0) INTO rev FROM bigmais_exp.importacoes_pedidos WHERE status='CONCLUIDA';
 lote:=jsonb_build_array(
 jsonb_build_object('pedido',jsonb_build_object('loja_id','9','pedido_id','2001','data_pedido',dia,'data_prevista',dia,'status_origem','EM SEPARACAO','modalidade','ENTREGA','rota','ROTA 13'),'detalhes','{}'::jsonb,'itens',jsonb_build_array(jsonb_build_object('chave_item','sku:1000','sku','1000','ean','00001000','descricao','Carne original','unidade','KG','qtd_original','1','qtd_origem','1','preco_venda','40','valor_origem','40','item_cortado',false,'item_incluido',false,'item_ajustado',false,'observacao','Bife'))),
 jsonb_build_object('pedido',jsonb_build_object('loja_id','9','pedido_id','2002','data_pedido',dia,'data_prevista',dia,'status_origem','EM SEPARACAO','modalidade','ENTREGA','rota','ROTA 07'),'detalhes','{}'::jsonb,'itens',jsonb_build_array(jsonb_build_object('chave_item','sku:1001','sku','1001','ean','00001001','descricao','Mercearia original','unidade','UN','qtd_original','2','qtd_origem','2','preco_venda','5','valor_origem','10','item_cortado',false,'item_incluido',false,'item_ajustado',false))));
 r:=bigmais_exp.importar_pedidos_lote_v1(repeat('a',64),repeat('b',64),rev,'Fixture',lote);rev:=(r->>'importacao_id')::bigint;
 IF (r->>'novos')::int<>2 THEN RAISE EXCEPTION 'Importação inicial incompleta';END IF;
 SELECT p.id,i.id INTO pa,ia FROM bigmais_exp.pedidos p JOIN bigmais_exp.pedidos_itens i ON i.pedido_pk=p.id WHERE p.pedido_id='2001';
 SELECT p.id,i.id INTO pc,ic FROM bigmais_exp.pedidos p JOIN bigmais_exp.pedidos_itens i ON i.pedido_pk=p.id WHERE p.pedido_id='2002';
 r:=bigmais_exp.producao_designar_rascunho_v2(uid,sess,uid,'9','ROTA 13','ACOUGUE',ARRAY[ia],'00000000-0000-4000-8000-000000000101');da:=(r->>'id')::bigint;
 r:=bigmais_exp.producao_designar_rascunho_v2(uid,sess,uid,'9','ROTA 07','MERCEARIA',ARRAY[ic],'00000000-0000-4000-8000-000000000102');dc:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(di) ORDER BY designacao_id,item_id) INTO antes FROM bigmais_exp.producao_designacao_itens di WHERE designacao_id IN (da,dc);
 SELECT jsonb_agg(to_jsonb(s) ORDER BY designacao_id,item_id) INTO original FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id IN (da,dc);
 -- Preço isolado: a revisão selada deve permanecer intacta.
 lote:=jsonb_set(lote,'{0,itens,0,preco_venda}','"42"');
 lote:=jsonb_set(lote,'{0,itens,0,valor_origem}','"42"');
 r:=bigmais_exp.importar_pedidos_lote_v1(repeat('c',64),repeat('d',64),rev,'Fixture',lote);rev:=(r->>'importacao_id')::bigint;
 IF (SELECT preco_venda FROM bigmais_exp.pedidos_itens WHERE id=ia)<>42 THEN RAISE EXCEPTION 'Preço comercial não atualizado';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(di) ORDER BY designacao_id,item_id) FROM bigmais_exp.producao_designacao_itens di WHERE designacao_id IN (da,dc)) THEN RAISE EXCEPTION 'Preço modificou a designação';END IF;
 -- Quantidade isolada: antes de qualquer abertura, a regra antiga tentaria alterar o envio.
 lote:=jsonb_set(lote,'{1,itens,0,qtd_origem}','"3"');
 r:=bigmais_exp.importar_pedidos_lote_v1(repeat('e',64),repeat('f',64),rev,'Fixture',lote);rev:=(r->>'importacao_id')::bigint;
 IF (SELECT qtd_origem FROM bigmais_exp.pedidos_itens WHERE id=ic)<>3 OR (SELECT quantidade FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=dc AND item_id=ic)<>2 THEN RAISE EXCEPTION 'Quantidade comercial ou designada incorreta';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(di) ORDER BY designacao_id,item_id) FROM bigmais_exp.producao_designacao_itens di WHERE designacao_id IN (da,dc)) THEN RAISE EXCEPTION 'Quantidade modificou a designação';END IF;
 -- Abrir ambos os canais antes da edição comercial seguinte.
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',da::text),'ACOUGUE');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',dc::text),'COLETOR');
 -- Corte, inclusão de substituto, rota/previsão e cancelamento comercial.
 lote:=jsonb_set(lote,'{0,itens,0,qtd_origem}','"0"');
 lote:=jsonb_set(lote,'{0,itens,0,item_cortado}','true');
 lote:=jsonb_set(lote,'{0,itens,0,observacao}','"Alterada"');
 lote:=jsonb_set(lote,'{0,itens}',(lote->0->'itens')||jsonb_build_array(jsonb_build_object('chave_item','sku:1002','sku','1002','ean','00001002','descricao','Alternativa','unidade','KG','qtd_original','1','qtd_origem','1','item_incluido',true,'item_cortado',false)));
 lote:=jsonb_set(lote,'{0,pedido,rota}','"ROTA 99"');
 lote:=jsonb_set(lote,'{0,pedido,data_prevista}',to_jsonb(dia+1));
 lote:=jsonb_set(lote,'{1,pedido,status_origem}','"CANCELADO"');
 r:=bigmais_exp.importar_pedidos_lote_v1(repeat('1',64),repeat('2',64),rev,'Fixture',lote);rev:=(r->>'importacao_id')::bigint;
 IF (r->>'alterados')::int<>2 THEN RAISE EXCEPTION 'Atualização comercial incompleta';END IF;
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.pedidos_itens WHERE pedido_pk=pa AND sku='1002' AND item_incluido) THEN RAISE EXCEPTION 'Inclusão comercial perdida';END IF;
 IF original IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY designacao_id,item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id IN (da,dc)) THEN RAISE EXCEPTION 'Snapshot alterado pela importação';END IF;
 j:=bigmais_exp.producao_acougue_estado_efetivo_v740(da,ia);
 IF j->>'observacao' IS DISTINCT FROM 'Bife' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Açougue afetado';END IF;
 j:=bigmais_exp.producao_acougue_estado_efetivo_v740(dc,ic);
 IF j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR NOT (j->'alertas_origem' ? 'PEDIDO_CANCELADO') THEN RAISE EXCEPTION 'Cancelamento automático indevido';END IF;
 r:=bigmais_exp.importar_pedidos_lote_v1(repeat('1',64),repeat('2',64),0,'Fixture',lote);
 IF r->>'reenvio' IS DISTINCT FROM 'true' OR (r->>'importacao_id')::bigint<>rev THEN RAISE EXCEPTION 'Reenvio não idempotente';END IF;
 -- O importador mantém sua proteção contra exclusão silenciosa.
 SELECT count(*) INTO n FROM bigmais_exp.importacoes_pedidos;
 BEGIN
  PERFORM bigmais_exp.importar_pedidos_lote_v1(repeat('3',64),repeat('4',64),rev,'Fixture',jsonb_set(lote,'{0,itens}',(lote->0->'itens')-0));
  RAISE EXCEPTION 'Item ausente aceito';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Item ausente na reimportação%' THEN RAISE;END IF;END;
 IF (SELECT count(*) FROM bigmais_exp.importacoes_pedidos)<>n THEN RAISE EXCEPTION 'Lote inválido persistiu';END IF;
 -- A operação continua pelo RPC real após a importação.
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',da::text,'item_id',ia::text,'quantidade','1','motivo','','sugestao','','quantidade_sugestao','','observacao_sugestao',''),'ACOUGUE');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',dc::text,'item_id',ic::text,'quantidade','2','motivo','','sugestao',''),'COLETOR');
 -- A mesma rotina antiga segue reconciliando as linhas não seladas.
 UPDATE bigmais_exp.pedidos_itens SET preco_venda=15 WHERE id=13;
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di JOIN bigmais_exp.pedidos_itens i ON i.id=di.item_id WHERE di.designacao_id=34 AND di.revisao_origem=md5((to_jsonb(i)-'atualizado_em')::text)) THEN RAISE EXCEPTION 'Reconciliação de preço do legado perdida';END IF;
 UPDATE bigmais_exp.pedidos_itens SET qtd_origem=2 WHERE id=13;
 IF (SELECT quantidade FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=34 AND item_id=13)<>2 THEN RAISE EXCEPTION 'Reconciliação de quantidade do legado perdida';END IF;
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=34) THEN RAISE EXCEPTION 'Legado reconstruído';END IF;
 RAISE NOTICE 'OK: importador real, preço, quantidade, corte, inclusão, cancelamento, reenvio, rollback, execução e legado';
END $$;
