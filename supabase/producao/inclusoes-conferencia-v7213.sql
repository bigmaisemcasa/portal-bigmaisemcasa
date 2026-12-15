BEGIN;
-- Inclusões do relatório importado são consideradas separadas na conferência,
-- sem criar designação nem atribuir execução a um separador.
-- Preserva designações existentes e cortes/substituições não comprovados na origem.
DO $migration$
DECLARE r record; d text; antes text; depois text; total int:=0;
 a text:=$a$(di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL AND di.complemento_de IS NULL AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE'))$a$;
 b text:=$b$(di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL) OR (di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1 AND NOT EXISTS (SELECT 1 FROM bigmais_exp.pedidos_itens sub JOIN bigmais_exp.producao_designacao_itens si ON si.item_id=sub.id AND si.ativo WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND si.concluido_em IS NULL))) AND di.complemento_de IS NULL AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE'))$b$;
BEGIN
 FOR r IN SELECT p.oid,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','bigmais_exp') AND p.proname IN ('producao_itens_internos_v2','bigmais_exp_producao_coletor_v1','bigmais_exp_producao_consulta_v2','bigmais_exp_producao_departamentos_v1') LOOP
  d:=pg_get_functiondef(r.oid);
  IF (length(d)-length(replace(d,a,'')))/length(a)<>1 THEN RAISE EXCEPTION 'Regra de corte divergente: %',r.proname;END IF;
  d:=replace(d,a,b);
  antes:=$old$WHEN p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.qtd_origem>0 AND i.item_cortado IS NOT TRUE AND i.departamento IS NOT NULL$old$;
  depois:=$new$WHEN di.item_id IS NULL AND i.item_incluido IS TRUE AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') THEN 'SEPARADO'
   WHEN p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.qtd_origem>0 AND i.item_cortado IS NOT TRUE AND i.departamento IS NOT NULL$new$;
  IF (length(d)-length(replace(d,antes,'')))/length(antes)<>1 THEN RAISE EXCEPTION 'Regra de pendência divergente: %',r.proname;END IF;
  d:=replace(d,antes,depois);
  EXECUTE d;total:=total+1;
 END LOOP;
 IF total<>4 THEN RAISE EXCEPTION 'Projeções inesperadas: %',total;END IF;
 total:=0;
 FOR r IN SELECT p.oid,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='bigmais_exp' AND p.proname IN ('producao_designar_pedidos_v1','producao_designar_rascunho_v1','producao_designar_rascunho_v2') LOOP
  d:=pg_get_functiondef(r.oid);
  antes:=$old$AND i.qtd_origem>0 AND i.unidade IN ('UN','KG') AND i.item_cortado IS NOT TRUE$old$;
  depois:=antes||' AND i.item_incluido IS NOT TRUE';
  IF (length(d)-length(replace(d,antes,'')))/length(antes)<>1 THEN RAISE EXCEPTION 'Regra de designação divergente: %',r.proname;END IF;
  EXECUTE replace(d,antes,depois);total:=total+1;
 END LOOP;
 IF total<>3 THEN RAISE EXCEPTION 'Designações inesperadas: %',total;END IF;
END $migration$;
COMMIT;
