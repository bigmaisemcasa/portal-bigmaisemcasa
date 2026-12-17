-- 7.3.1: filtrar pedidos antes da projeção custosa.
-- Designações de QUALQUER data continuam incluídas; somente não designados
-- fora da janela operacional são omitidos da consulta de produção.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE INDEX IF NOT EXISTS pedidos_itens_pedido_sku_v731
 ON bigmais_exp.pedidos_itens(pedido_pk,sku);
DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('bigmais_exp.producao_itens_internos_v2(bigmais_exp.acessos_auth_exp)'::regprocedure) INTO f;
 antigo:=$a$  WITH base AS ($a$;
 novo:=$b$  WITH pedidos_relevantes AS MATERIALIZED (
   SELECT p.id FROM bigmais_exp.pedidos p
   WHERE p.arquivo_id IS NULL AND (
     p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date-2
                         AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+2
     OR EXISTS(
       SELECT 1 FROM bigmais_exp.pedidos_itens pi
       JOIN bigmais_exp.producao_designacao_itens dx ON dx.item_id=pi.id
       WHERE pi.pedido_pk=p.id
     )
   )
  ), itens_relevantes AS MATERIALIZED (
   SELECT i.* FROM bigmais_exp.pedidos_itens i
   JOIN pedidos_relevantes pr ON pr.id=i.pedido_pk
  ), base AS ($b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1
 THEN RAISE EXCEPTION 'Contrato da consulta principal divergente';END IF;
 f:=replace(f,antigo,novo);
 antigo:=$a$FROM bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk$a$;
 novo:=$b$FROM itens_relevantes i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1
 THEN RAISE EXCEPTION 'Contrato da origem dos itens divergente';END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;
COMMIT;