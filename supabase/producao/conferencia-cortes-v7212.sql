BEGIN;
-- Não altera registros de execução nem confirma fisicamente uma substituição.
-- As quatro projeções compartilham os mesmos critérios de revisão.
DO $migration$
DECLARE r record; d text; antes text; depois text; total int:=0; a text:=$auto$(di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL AND di.complemento_de IS NULL AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE'))$auto$; m text:=$manual$(di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL AND (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0))>0) OR (di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.complemento_de IS NULL AND di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1)))$manual$;
BEGIN
 FOR r IN SELECT p.oid,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','bigmais_exp') AND p.proname IN ('producao_itens_internos_v2','bigmais_exp_producao_coletor_v1','bigmais_exp_producao_consulta_v2','bigmais_exp_producao_departamentos_v1') LOOP
  d:=pg_get_functiondef(r.oid);
  antes:=$old$conciliacoes_fisicas,
   CASE WHEN$old$;
  depois:=$new$conciliacoes_fisicas,
   CASE WHEN $new$||m||$new$ THEN 'CONFERIR' WHEN$new$;
  IF (length(d)-length(replace(d,antes,'')))/length(antes)<>1 THEN RAISE EXCEPTION 'Projeção de ação divergente: %',r.proname;END IF;
  d:=replace(d,antes,depois);
  antes:=$old$END acao_retirada,
   CASE WHEN$old$;
  depois:=$new$END acao_retirada,
   CASE WHEN $new$||m||$new$ THEN (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0)) WHEN$new$;
  IF (length(d)-length(replace(d,antes,'')))/length(antes)<>1 THEN RAISE EXCEPTION 'Projeção de retirada divergente: %',r.proname;END IF;
  d:=replace(d,antes,depois);
  antes:=$old$END quantidade_retirar,
   CASE WHEN$old$;
  depois:=$new$END quantidade_retirar,
   CASE WHEN $new$||m||$new$ THEN 0::numeric WHEN$new$;
  IF (length(d)-length(replace(d,antes,'')))/length(antes)<>1 THEN RAISE EXCEPTION 'Projeção de alvo divergente: %',r.proname;END IF;
  d:=replace(d,antes,depois);
  antes:=$old$WHEN di.item_id IS NOT NULL AND di.alvo_conferido IS NOT NULL AND p.status_origem IN $old$;
  depois:=$new$WHEN $new$||a||$new$ THEN 'DIVERGENCIA'
   WHEN di.item_id IS NOT NULL AND di.alvo_conferido IS NOT NULL AND p.status_origem IN $new$;
  IF (length(d)-length(replace(d,antes,'')))/length(antes)<>1 THEN RAISE EXCEPTION 'Projeção de situação divergente: %',r.proname;END IF;
  d:=replace(d,antes,depois);
  EXECUTE d; total:=total+1;
 END LOOP;
 IF total<>4 THEN RAISE EXCEPTION 'Número de projeções inesperado: %',total;END IF;
END $migration$;
COMMIT;
