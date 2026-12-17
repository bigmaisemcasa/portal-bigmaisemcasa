-- Hotfix 7.3.1: um envio é prova física, não uma cópia viva do pedido comercial.
-- Sem reprocessar, excluir ou converter designações anteriores.
BEGIN;
SET LOCAL lock_timeout='3s';

-- O trigger comercial do legado recalculava quantidade/revisão após importações.
-- A partir daqui nenhum dado comercial reescreve um envio já registrado.
CREATE OR REPLACE FUNCTION bigmais_exp.producao_reconciliar_origem_v1()
RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  RETURN NEW;
END $$;

DO $guard$
BEGIN
 IF EXISTS (SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1) THEN
   RAISE EXCEPTION 'Snapshots existentes: revisar antes de alterar gatilhos';
 END IF;
END $guard$;

-- Captura da composição em uma única transação no ato da designação.
ALTER TABLE bigmais_exp.producao_designacao_itens ENABLE TRIGGER producao_capturar_snapshot_v1;
ALTER TABLE bigmais_exp.producao_designacao_itens ENABLE TRIGGER producao_proteger_envio_item_v740;
ALTER TABLE bigmais_exp.producao_designacoes ENABLE TRIGGER producao_proteger_envio_cabecalho_v740;
ALTER TABLE bigmais_exp.producao_designacoes_grupos_v1 ENABLE TRIGGER producao_proteger_envio_grupo_v740;
COMMIT;