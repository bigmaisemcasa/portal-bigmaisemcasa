-- Fase 3B: selo imutável do envio, separado do registro operacional.
-- Aplicar somente à candidata, depois das fases 1 e 3A. Legado não é reconstruído.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION bigmais_exp.producao_proteger_envio_item_v740()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  -- Todos os itens de um envio são criados na mesma transação.
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s
    WHERE s.designacao_id=NEW.designacao_id AND s.transacao_envio<>txid_current()) THEN
    RAISE EXCEPTION 'Designação enviada: não é permitido acrescentar produtos';
  END IF;
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s JOIN bigmais_exp.producao_designacoes d ON d.id=s.designacao_id WHERE d.id=NEW.designacao_id AND (d.situacao='CANCELADA' OR d.finalizado_em IS NOT NULL OR d.iniciado_coletor_em IS NOT NULL)) THEN
   RAISE EXCEPTION 'Designação enviada: não é permitido acrescentar produtos';
  END IF;
  RETURN NEW;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s
   WHERE s.designacao_id=OLD.designacao_id AND s.item_id=OLD.item_id) THEN
   IF TG_OP='DELETE' THEN RETURN OLD; END IF;
   RETURN NEW;
 END IF;
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Designação enviada: preserve o histórico do item'; END IF;
 IF ROW(NEW.designacao_id,NEW.item_id,NEW.quantidade,NEW.unidade,NEW.revisao_origem,
        NEW.rota_origem,NEW.departamento_origem,NEW.grupo_origem,NEW.complemento_de,
        NEW.saldo_anterior,NEW.alvo_origem,NEW.origem_superada)
    IS DISTINCT FROM
    ROW(OLD.designacao_id,OLD.item_id,OLD.quantidade,OLD.unidade,OLD.revisao_origem,
        OLD.rota_origem,OLD.departamento_origem,OLD.grupo_origem,OLD.complemento_de,
        OLD.saldo_anterior,OLD.alvo_origem,OLD.origem_superada) THEN
   RAISE EXCEPTION 'Designação enviada: instruções e composição são imutáveis';
 END IF;
 IF NOT OLD.ativo AND NEW.ativo THEN RAISE EXCEPTION 'Designação enviada: item desativado não pode ser reativado'; END IF;
 IF OLD.ativo AND NOT NEW.ativo AND (OLD.iniciado_em IS NOT NULL OR OLD.concluido_em IS NOT NULL OR OLD.quantidade_separada IS NOT NULL) THEN
  RAISE EXCEPTION 'Designação enviada: preservar registro de execução';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_proteger_envio_item_v740() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER producao_proteger_envio_item_v740 BEFORE INSERT OR UPDATE OR DELETE
 ON bigmais_exp.producao_designacao_itens FOR EACH ROW EXECUTE FUNCTION bigmais_exp.producao_proteger_envio_item_v740();

-- O cancelamento existente desativa itens antes de alterar o cabeçalho.
-- Conferir ao fim da mesma transação, não permitir retirada isolada.
CREATE FUNCTION bigmais_exp.producao_conferir_cancelamento_item_v740()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s
   WHERE s.designacao_id=OLD.designacao_id AND s.item_id=OLD.item_id)
 AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes d
   WHERE d.id=OLD.designacao_id AND d.situacao='CANCELADA') THEN
  RAISE EXCEPTION 'Designação enviada: retirada de item exige cancelamento da designação';
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_conferir_cancelamento_item_v740() FROM PUBLIC,anon,authenticated,service_role;
CREATE CONSTRAINT TRIGGER producao_conferir_cancelamento_item_v740 AFTER UPDATE OF ativo
 ON bigmais_exp.producao_designacao_itens DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
 WHEN (OLD.ativo AND NOT NEW.ativo) EXECUTE FUNCTION bigmais_exp.producao_conferir_cancelamento_item_v740();

CREATE FUNCTION bigmais_exp.producao_proteger_envio_cabecalho_v740()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=OLD.id) THEN
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
 END IF;
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Designação enviada: preserve o histórico';END IF;
 IF ROW(NEW.id,NEW.chave_requisicao,NEW.separador_auth_id,NEW.criado_por,NEW.loja_id,
        NEW.rota_retirada,NEW.departamento,NEW.modo_separacao,NEW.criado_em)
    IS DISTINCT FROM
    ROW(OLD.id,OLD.chave_requisicao,OLD.separador_auth_id,OLD.criado_por,OLD.loja_id,
        OLD.rota_retirada,OLD.departamento,OLD.modo_separacao,OLD.criado_em) THEN
  RAISE EXCEPTION 'Designação enviada: cabeçalho imutável';
 END IF;
 IF OLD.finalizado_em IS NOT NULL AND NEW.finalizado_em IS DISTINCT FROM OLD.finalizado_em THEN
  RAISE EXCEPTION 'Designação encerrada: preserve o encerramento';
 END IF;
 IF OLD.canal_inicio IS NOT NULL AND NEW.canal_inicio IS DISTINCT FROM OLD.canal_inicio THEN
  RAISE EXCEPTION 'Designação iniciada: preserve o canal de execução';
 END IF;
 IF OLD.situacao='CANCELADA' AND NEW.situacao IS DISTINCT FROM OLD.situacao THEN
  RAISE EXCEPTION 'Designação cancelada não pode ser reaberta';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_proteger_envio_cabecalho_v740() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER producao_proteger_envio_cabecalho_v740 BEFORE UPDATE OR DELETE
 ON bigmais_exp.producao_designacoes FOR EACH ROW EXECUTE FUNCTION bigmais_exp.producao_proteger_envio_cabecalho_v740();

CREATE FUNCTION bigmais_exp.producao_proteger_envio_grupo_v740()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE did bigint;
BEGIN
 did:=CASE WHEN TG_OP='INSERT' THEN NEW.designacao_id ELSE OLD.designacao_id END;
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=did) THEN
  IF TG_OP='INSERT' AND EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes_grupos_v1 g WHERE g.designacao_id=did AND g.grupo=NEW.grupo) THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' AND NEW IS NOT DISTINCT FROM OLD THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Designação enviada: grupo imutável';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_proteger_envio_grupo_v740() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER producao_proteger_envio_grupo_v740 BEFORE INSERT OR UPDATE OR DELETE
 ON bigmais_exp.producao_designacoes_grupos_v1 FOR EACH ROW EXECUTE FUNCTION bigmais_exp.producao_proteger_envio_grupo_v740();
COMMIT;
