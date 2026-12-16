-- Fase 5A: separar importação comercial da execução de envios selados.
-- CANDIDATA. Não aplicar isoladamente em produção.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('bigmais_exp.producao_reconciliar_origem_v1()'::regprocedure) INTO f;
 -- O trigger antigo ajusta o hash de origem mesmo em alterações apenas de preço.
 -- Excluir somente a linha selada; uma linha legada do mesmo item continua legada.
 antigo:=$a$WHERE item_id=NEW.id AND ativo AND NOT EXISTS (SELECT 1 FROM bigmais_exp.producao_designacoes dx$a$;
 novo:=$b$WHERE item_id=NEW.id AND ativo
    AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 ss WHERE ss.designacao_id=producao_designacao_itens.designacao_id AND ss.item_id=producao_designacao_itens.item_id)
    AND NOT EXISTS (SELECT 1 FROM bigmais_exp.producao_designacoes dx$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Reconciliação de preço divergente; revisar migração';END IF;
 f:=replace(f,antigo,novo);
 -- A segunda regra antiga altera a quantidade de designações ainda não iniciadas.
 antigo:=$a$WHERE di.item_id=NEW.id AND di.ativo AND di.designacao_id=d.id AND p.id=NEW.pedido_pk$a$;
 novo:=$b$WHERE di.item_id=NEW.id AND di.ativo AND di.designacao_id=d.id AND p.id=NEW.pedido_pk
   AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 ss WHERE ss.designacao_id=di.designacao_id AND ss.item_id=di.item_id)$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Reconciliação de quantidade divergente; revisar migração';END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;
COMMIT;
