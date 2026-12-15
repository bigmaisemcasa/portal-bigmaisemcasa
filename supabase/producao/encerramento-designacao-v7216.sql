BEGIN;
ALTER TABLE bigmais_exp.producao_designacao_itens ADD COLUMN registro_encerramento jsonb;
CREATE FUNCTION bigmais_exp.producao_fixar_encerramento_v1() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $f$
BEGIN
 UPDATE bigmais_exp.producao_designacao_itens di SET registro_encerramento=jsonb_build_object(
 'reconstituido',false,'capturado_em',clock_timestamp(),
 'pedido_id',p.pedido_id,'data_prevista',p.data_prevista,'status_origem',p.status_origem,
 'loja_id',d.loja_id,'loja','Loja '||l.numero||' - '||l.nome,
 'sku',i.sku,'ean',i.ean,'descricao',i.descricao,
 'departamento',coalesce(di.departamento_origem,CASE WHEN d.modo_separacao<>'PEDIDO' THEN d.departamento END,i.departamento),
 'rota',coalesce(di.rota_origem,CASE WHEN d.modo_separacao<>'PEDIDO' THEN d.rota_retirada END,CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END),
 'separador',a.nome,'separador_id',d.separador_auth_id::text,
 'quantidade_designada',di.quantidade,'unidade_designada',di.unidade,
 'quantidade_separada',di.quantidade_separada,'concluido_em',di.concluido_em,
 'motivo_divergencia',di.motivo_divergencia,'sugestao_sku',di.sugestao_sku,
 'sugestao_ean',di.sugestao_ean,'sugestao_descricao',di.sugestao_descricao,
 'observacao',i.observacao,'item_ajustado',i.item_ajustado,'item_cortado',i.item_cortado,
 'qtd_origem',i.qtd_origem,'historico_retiradas',di.historico_retiradas,
 'conciliacoes_fisicas',jsonb_array_length(di.historico_conciliacoes),
 'situacao_separacao',CASE WHEN di.concluido_em IS NULL OR di.quantidade_separada IS NULL THEN 'NAO_ELEGIVEL'
 WHEN di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END)
 FROM bigmais_exp.producao_designacoes d JOIN bigmais_exp.lojas l ON l.id=d.loja_id
 LEFT JOIN bigmais_exp.producao_identidades_separacao_v1 a ON a.auth_id=d.separador_auth_id,
 bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
 WHERE di.designacao_id=d.id AND i.id=di.item_id AND d.loja_id=p.loja_id AND di.ativo
 AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.registro_encerramento IS NULL AND d.id=NEW.id;
 RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_fixar_encerramento_v1() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER producao_fixar_encerramento_v1 AFTER UPDATE OF finalizado_em ON bigmais_exp.producao_designacoes
 FOR EACH ROW WHEN (OLD.finalizado_em IS NULL AND NEW.finalizado_em IS NOT NULL AND NEW.situacao='RASCUNHO')
 EXECUTE FUNCTION bigmais_exp.producao_fixar_encerramento_v1();
-- O legado preserva a execução original; os metadados de origem são reconstituídos na migração.
UPDATE bigmais_exp.producao_designacao_itens di SET registro_encerramento=jsonb_build_object(
 'reconstituido',true,'capturado_em',clock_timestamp(),
 'pedido_id',p.pedido_id,'data_prevista',p.data_prevista,'status_origem',p.status_origem,
 'loja_id',d.loja_id,'loja','Loja '||l.numero||' - '||l.nome,
 'sku',i.sku,'ean',i.ean,'descricao',i.descricao,
 'departamento',coalesce(di.departamento_origem,CASE WHEN d.modo_separacao<>'PEDIDO' THEN d.departamento END,i.departamento),
 'rota',coalesce(di.rota_origem,CASE WHEN d.modo_separacao<>'PEDIDO' THEN d.rota_retirada END,CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END),
 'separador',a.nome,'separador_id',d.separador_auth_id::text,
 'quantidade_designada',di.quantidade,'unidade_designada',di.unidade,
 'quantidade_separada',di.quantidade_separada,'concluido_em',di.concluido_em,
 'motivo_divergencia',di.motivo_divergencia,'sugestao_sku',di.sugestao_sku,
 'sugestao_ean',di.sugestao_ean,'sugestao_descricao',di.sugestao_descricao,
 'observacao',i.observacao,'item_ajustado',i.item_ajustado,'item_cortado',i.item_cortado,
 'qtd_origem',i.qtd_origem,'historico_retiradas',di.historico_retiradas,
 'conciliacoes_fisicas',jsonb_array_length(di.historico_conciliacoes),
 'situacao_separacao',CASE WHEN di.concluido_em IS NULL OR di.quantidade_separada IS NULL THEN 'NAO_ELEGIVEL'
 WHEN di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END)
 FROM bigmais_exp.producao_designacoes d JOIN bigmais_exp.lojas l ON l.id=d.loja_id
 LEFT JOIN bigmais_exp.producao_identidades_separacao_v1 a ON a.auth_id=d.separador_auth_id,
 bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
 WHERE di.designacao_id=d.id AND i.id=di.item_id AND d.loja_id=p.loja_id AND di.ativo
 AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.registro_encerramento IS NULL ;
DO $migration$
DECLARE r record; d text; antes text; depois text; total int:=0;
BEGIN
 FOR r IN SELECT p.oid,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','bigmais_exp') AND p.proname IN ('producao_itens_internos_v2','bigmais_exp_producao_coletor_v1','bigmais_exp_producao_consulta_v2','bigmais_exp_producao_departamentos_v1') LOOP
  d:=pg_get_functiondef(r.oid);
  antes:=$old$di.revisao_conferida,di.historico_retiradas,jsonb_array_length(di.historico_conciliacoes) conciliacoes_fisicas,$old$;
  depois:=antes||'di.registro_encerramento,';
  IF (length(d)-length(replace(d,antes,'')))/length(antes)<>1 THEN RAISE EXCEPTION 'Campos divergentes: %',r.proname;END IF;
  d:=replace(d,antes,depois);
  antes:=$old$CASE WHEN di.origem_superada AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL THEN$old$;
  depois:=$new$CASE WHEN d.finalizado_em IS NOT NULL AND di.item_id IS NOT NULL AND d.situacao='RASCUNHO' THEN
     coalesce(di.registro_encerramento->>'situacao_separacao',CASE WHEN di.concluido_em IS NULL OR di.quantidade_separada IS NULL THEN 'NAO_ELEGIVEL' WHEN di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END)
   WHEN di.origem_superada AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL THEN$new$;
  IF (length(d)-length(replace(d,antes,'')))/length(antes)<>1 THEN RAISE EXCEPTION 'Situação divergente: %',r.proname;END IF;
  d:=replace(d,antes,depois);
  antes:=$old$conciliacoes_fisicas,di.registro_encerramento,
   CASE WHEN$old$;
  depois:=$new$conciliacoes_fisicas,di.registro_encerramento,
   CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN$new$;
  IF (length(d)-length(replace(d,antes,'')))/length(antes)<>1 THEN RAISE EXCEPTION 'Ação divergente: %',r.proname;END IF;
  d:=replace(d,antes,depois);
  FOREACH antes IN ARRAY ARRAY['END acao_retirada,','END quantidade_retirar,','END alvo_retirada,'] LOOP
   antes:=antes||E'\n   CASE WHEN';
   depois:=replace(antes,'CASE WHEN','CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN');
   IF (length(d)-length(replace(d,antes,'')))/length(antes)<>1 THEN RAISE EXCEPTION 'Saldo divergente: %',r.proname;END IF;
   d:=replace(d,antes,depois);
  END LOOP;
  EXECUTE d; total:=total+1;
 END LOOP;
 IF total<>4 THEN RAISE EXCEPTION 'Projeções inesperadas: %',total;END IF;
 SELECT pg_get_functiondef('bigmais_exp.producao_reconciliar_origem_v1()'::regprocedure) INTO d;
 antes:=$old$WHERE item_id=NEW.id AND ativo AND revisao_origem=$old$;
 depois:=$new$WHERE item_id=NEW.id AND ativo AND NOT EXISTS (SELECT 1 FROM bigmais_exp.producao_designacoes dx WHERE dx.id=producao_designacao_itens.designacao_id AND dx.finalizado_em IS NOT NULL) AND revisao_origem=$new$;
 IF (length(d)-length(replace(d,antes,'')))/length(antes)<>1 THEN RAISE EXCEPTION 'Reconciliação divergente';END IF;
 EXECUTE replace(d,antes,depois);
END $migration$;
COMMIT;
