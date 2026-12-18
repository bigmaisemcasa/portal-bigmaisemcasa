-- 2026-12-18: aceitar o status de origem EM ANALISE na importação CSV.
-- O novo status permanece fora da configuração de elegibilidade para separação.
-- Não modifica pedidos nem designações históricas.
DO $migration$
DECLARE
  r record;
  d text;
  antes text := $old$h.status_origem NOT IN ('ENTREGUE','CANCELADO','PAGAMENTO AUTORIZADO','PRONTO PARA ENTREGA','EM SEPARACAO','EM FATURAMENTO','DISPONIVEL PARA RETIRADA','AGUARDANDO LIBERACAO','PAGAMENTO PENDENTE')$old$;
  depois text := $new$h.status_origem NOT IN ('ENTREGUE','CANCELADO','PAGAMENTO AUTORIZADO','PRONTO PARA ENTREGA','EM SEPARACAO','EM FATURAMENTO','DISPONIVEL PARA RETIRADA','AGUARDANDO LIBERACAO','PAGAMENTO PENDENTE','EM ANALISE')$new$;
  total integer := 0;
BEGIN
  FOR r IN
    SELECT p.oid
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'bigmais_exp' AND p.proname = 'importar_pedidos_lote_v1'
  LOOP
    d := pg_get_functiondef(r.oid);
    IF position(depois IN d) > 0 AND position(antes IN d) = 0 THEN
      total := total + 1; -- já aplicado
    ELSIF (length(d)-length(replace(d,antes,'')))/length(antes) = 1 THEN
      EXECUTE replace(d,antes,depois);
      total := total + 1;
    ELSE
      RAISE EXCEPTION 'A função importadora foi alterada; revisão manual necessária';
    END IF;
  END LOOP;
  IF total <> 1 THEN RAISE EXCEPTION 'Importador esperado: 1; encontrado: %',total; END IF;
  IF 'EM ANALISE' = ANY(bigmais_exp.producao_status_elegiveis_v1()) THEN
    RAISE EXCEPTION 'EM ANALISE não pode ser elegível para produção';
  END IF;
END $migration$;
