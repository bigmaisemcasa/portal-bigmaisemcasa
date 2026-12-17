-- Garantir que um item selado siga a designação original, não o pedido editado.
-- Permissões e bloqueio de pedido cancelado continuam obrigatórios.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'::regprocedure) INTO f;
 antigo:=$a$ -- Revalida origem do pedido e loja antes de aceitar qualquer sugestão ou baixa.
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.pedidos_itens pi$a$;
 novo:=$b$ -- Envio selado: validar a loja e o cancelamento, nunca a edição comercial.
 IF EXISTS (SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s
   WHERE s.designacao_id=did AND s.item_id=iid) THEN
   IF NOT EXISTS(
      SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s
      JOIN bigmais_exp.pedidos p ON p.id=s.pedido_pk
      WHERE s.designacao_id=did AND s.item_id=iid AND s.loja_id=d.loja_id
        AND p.status_origem<>'CANCELADO'
   ) THEN RAISE EXCEPTION 'Pedido cancelado ou fora do escopo da designação';END IF;
 ELSE
 -- Legado permanece com a validação anterior.
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.pedidos_itens pi$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN
  RAISE EXCEPTION 'Ponto de validação do açougue divergente';END IF;
 f:=replace(f,antigo,novo);
 antigo:=$a$ ) THEN RAISE EXCEPTION 'Origem alterada; consulte a gestão';END IF;
 IF gestor THEN$a$;
 novo:=$b$ ) THEN RAISE EXCEPTION 'Origem alterada; consulte a gestão';END IF;
 END IF;
 IF gestor THEN$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN
  RAISE EXCEPTION 'Fechamento da validação divergente';END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;
COMMIT;