-- Hotfix 29/12/2026: cancelamento posterior na origem, sem reabrir pedidos finalizados.
-- Preserva integralmente a função instalada, permissões, locks, histórico e idempotência.
SET LOCAL lock_timeout = '3s';
DO $hotfix$
DECLARE
  v_def text := pg_get_functiondef('bigmais_exp.importar_pedidos_lote_v1(text,text,bigint,text,jsonb)'::regprocedure);
  v_old text := $old$IF old_h.data_pedido IS DISTINCT FROM h.data_pedido OR (old_h.status_origem IN ('ENTREGUE','CANCELADO') AND old_h.status_origem<>h.status_origem) THEN RAISE EXCEPTION 'Identidade ou situação final divergente; revisão necessária'; END IF;$old$;
  v_new text := $new$-- Cancelamento posterior confirmado na origem: mantém identidade e trilha de auditoria.
   IF old_h.data_pedido IS DISTINCT FROM h.data_pedido THEN
    RAISE EXCEPTION 'Data original divergente no pedido %; revisão necessária', h.pedido_id;
   END IF;
   IF old_h.status_origem IN ('ENTREGUE','CANCELADO') AND old_h.status_origem<>h.status_origem
      AND NOT (old_h.status_origem='ENTREGUE' AND h.status_origem='CANCELADO'
               AND coalesce(btrim(d.motivo_cancelamento),'')<>'') THEN
    RAISE EXCEPTION 'Situação final divergente no pedido % (% -> %); revisão necessária', h.pedido_id, old_h.status_origem, h.status_origem;
   END IF;$new$;
BEGIN
  IF strpos(v_def,v_new)>0 THEN RETURN; END IF;
  IF (length(v_def)-length(replace(v_def,v_old,'')))<>length(v_old) THEN
    RAISE EXCEPTION 'Versão inesperada do importador; hotfix não aplicado';
  END IF;
  EXECUTE replace(v_def,v_old,v_new);
END
$hotfix$;
