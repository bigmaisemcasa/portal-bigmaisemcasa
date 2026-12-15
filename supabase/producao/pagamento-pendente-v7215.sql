BEGIN;
-- Permite armazenar o status na origem, sem alterar a lista de elegibilidade.
DO $migration$
DECLARE r record; d text; antes text:=$old$h.status_origem NOT IN ('ENTREGUE','CANCELADO','PAGAMENTO AUTORIZADO','PRONTO PARA ENTREGA','EM SEPARACAO','EM FATURAMENTO','DISPONIVEL PARA RETIRADA','AGUARDANDO LIBERACAO')$old$; depois text:=$new$h.status_origem NOT IN ('ENTREGUE','CANCELADO','PAGAMENTO AUTORIZADO','PRONTO PARA ENTREGA','EM SEPARACAO','EM FATURAMENTO','DISPONIVEL PARA RETIRADA','AGUARDANDO LIBERACAO','PAGAMENTO PENDENTE')$new$; total int:=0;
BEGIN
 FOR r IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='bigmais_exp' AND p.proname='importar_pedidos_lote_v1' LOOP
  d:=pg_get_functiondef(r.oid);
  IF (length(d)-length(replace(d,antes,'')))/length(antes)<>1 THEN RAISE EXCEPTION 'Validação de status alterada'; END IF;
  EXECUTE replace(d,antes,depois);total:=total+1;
 END LOOP;
 IF total<>1 THEN RAISE EXCEPTION 'Importador inesperado: %',total;END IF;
 IF 'PAGAMENTO PENDENTE'=ANY(bigmais_exp.producao_status_elegiveis_v1()) THEN RAISE EXCEPTION 'Pagamento pendente não pode ser elegível';END IF;
END $migration$;
COMMIT;
